import {
  SESSION_COLS,
  SHEET_LEADS,
  SHEET_SCHEDULE,
  SHEET_SESSIONS,
  type SessionField,
} from "./constants";
import type { Env } from "./env";
import { getGoogleAccessToken } from "./google-auth";

export interface Session {
  row: number; // 1-based sheet row
  chat_id: string;
  state: string;
  complaints: string;
  analyses: string;
  slot_time: string;
  full_name: string;
  username: string;
}

type SheetsClient = {
  sheetId: string;
  token: string;
};

async function client(env: Env): Promise<SheetsClient> {
  const token = await getGoogleAccessToken(
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    env.GOOGLE_PRIVATE_KEY,
  );
  return { sheetId: env.GOOGLE_SHEET_ID, token };
}

function encodeRange(sheetName: string, a1: string): string {
  return encodeURIComponent(`${sheetName}!${a1}`);
}

async function valuesGet(
  c: SheetsClient,
  sheetName: string,
  a1: string,
): Promise<unknown[][]> {
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${c.sheetId}/values/` +
    encodeRange(sheetName, a1);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${c.token}` },
  });
  const body = (await res.json()) as { values?: unknown[][]; error?: { message?: string } };
  if (!res.ok) {
    throw new Error(`Sheets get ${sheetName}: ${body.error?.message || res.status}`);
  }
  return body.values || [];
}

async function valuesAppend(
  c: SheetsClient,
  sheetName: string,
  row: unknown[],
): Promise<void> {
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${c.sheetId}/values/` +
    encodeRange(sheetName, "A:Z") +
    "?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS";
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [row] }),
  });
  if (!res.ok) {
    const body = (await res.json()) as { error?: { message?: string } };
    throw new Error(`Sheets append ${sheetName}: ${body.error?.message || res.status}`);
  }
}

async function valuesUpdate(
  c: SheetsClient,
  sheetName: string,
  a1: string,
  values: unknown[][],
): Promise<void> {
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${c.sheetId}/values/` +
    encodeRange(sheetName, a1) +
    "?valueInputOption=USER_ENTERED";
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${c.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values }),
  });
  if (!res.ok) {
    const body = (await res.json()) as { error?: { message?: string } };
    throw new Error(`Sheets update ${sheetName}: ${body.error?.message || res.status}`);
  }
}

/** Resolve sheetId (gid numeric) by title for deleteDimension. */
async function getSheetGid(c: SheetsClient, title: string): Promise<number> {
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${c.sheetId}` +
    `?fields=sheets.properties(sheetId,title)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${c.token}` },
  });
  const body = (await res.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(`Sheets meta: ${body.error?.message || res.status}`);
  }
  const found = (body.sheets || []).find((s) => s.properties?.title === title);
  if (found?.properties?.sheetId == null) {
    throw new Error(`Лист «${title}» не найден`);
  }
  return found.properties.sheetId;
}

async function deleteRows(
  c: SheetsClient,
  sheetTitle: string,
  startIndex0: number,
  endIndex0: number,
): Promise<void> {
  const gid = await getSheetGid(c, sheetTitle);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${c.sheetId}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: gid,
                dimension: "ROWS",
                startIndex: startIndex0,
                endIndex: endIndex0,
              },
            },
          },
        ],
      }),
    },
  );
  if (!res.ok) {
    const body = (await res.json()) as { error?: { message?: string } };
    throw new Error(`Sheets delete row: ${body.error?.message || res.status}`);
  }
}

function cellStr(row: unknown[] | undefined, idx: number): string {
  if (!row || row[idx] == null || row[idx] === "") return "";
  return String(row[idx]);
}

export async function sheetPresence(env: Env): Promise<{
  sessions: boolean;
  schedule: boolean;
  leads: boolean;
}> {
  try {
    const c = await client(env);
    const url =
      `https://sheets.googleapis.com/v4/spreadsheets/${c.sheetId}` +
      `?fields=sheets.properties.title`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${c.token}` },
    });
    const body = (await res.json()) as {
      sheets?: Array<{ properties?: { title?: string } }>;
    };
    if (!res.ok) {
      return { sessions: false, schedule: false, leads: false };
    }
    const titles = new Set(
      (body.sheets || []).map((s) => s.properties?.title || "").filter(Boolean),
    );
    return {
      sessions: titles.has(SHEET_SESSIONS),
      schedule: titles.has(SHEET_SCHEDULE),
      leads: titles.has(SHEET_LEADS),
    };
  } catch {
    return { sessions: false, schedule: false, leads: false };
  }
}

export async function getSession(
  env: Env,
  chatId: string | number,
): Promise<Session | null> {
  const c = await client(env);
  const data = await valuesGet(c, SHEET_SESSIONS, "A:G");
  const id = String(chatId);
  for (let i = 1; i < data.length; i++) {
    const row = data[i]!;
    if (cellStr(row, 0) === id) {
      return {
        row: i + 1,
        chat_id: cellStr(row, 0),
        state: cellStr(row, 1),
        complaints: cellStr(row, 2),
        analyses: cellStr(row, 3),
        slot_time: cellStr(row, 4),
        full_name: cellStr(row, 5),
        username: cellStr(row, 6),
      };
    }
  }
  return null;
}

export async function clearSession(env: Env, chatId: string | number): Promise<void> {
  const c = await client(env);
  const data = await valuesGet(c, SHEET_SESSIONS, "A:G");
  const id = String(chatId);
  // Delete from bottom so indices stay valid (same as Apps Script).
  for (let i = data.length - 1; i >= 1; i--) {
    if (cellStr(data[i], 0) === id) {
      await deleteRows(c, SHEET_SESSIONS, i, i + 1);
    }
  }
}

async function createSession(
  env: Env,
  chatId: string | number,
  state: string,
  username: string,
): Promise<void> {
  await clearSession(env, chatId);
  const c = await client(env);
  await valuesAppend(c, SHEET_SESSIONS, [
    String(chatId),
    state,
    "",
    "",
    "",
    "",
    username || "",
  ]);
}

export async function createSessionFresh(
  env: Env,
  chatId: string | number,
  state: string,
  username: string,
): Promise<void> {
  await createSession(env, chatId, state, username);
}

export async function updateSession(
  env: Env,
  chatId: string | number,
  key: SessionField,
  value: unknown,
): Promise<void> {
  const colIdx = SESSION_COLS[key];
  let session = await getSession(env, chatId);
  if (!session) {
    await createSession(env, chatId, key === "state" ? String(value) : "", "");
    session = await getSession(env, chatId);
    if (!session) {
      throw new Error("Не удалось создать сессию");
    }
  }
  const c = await client(env);
  const colLetter = String.fromCharCode("A".charCodeAt(0) + colIdx);
  await valuesUpdate(c, SHEET_SESSIONS, `${colLetter}${session.row}`, [[value]]);
}

export async function setSessionState(
  env: Env,
  chatId: string | number,
  state: string,
): Promise<void> {
  await updateSession(env, chatId, "state", state);
}

/** Free slots: column A, status B !== «Занято». */
export async function getFreeSlots(env: Env): Promise<string[]> {
  try {
    const c = await client(env);
    const data = await valuesGet(c, SHEET_SCHEDULE, "A:B");
    const free: string[] = [];
    for (let i = 1; i < data.length; i++) {
      const slot = data[i]?.[0];
      const status = data[i]?.[1];
      if (slot && String(status) !== "Занято") {
        free.push(String(slot));
      }
    }
    return free;
  } catch {
    return [];
  }
}

export async function slotExists(env: Env, slotTime: string): Promise<boolean> {
  try {
    const c = await client(env);
    const data = await valuesGet(c, SHEET_SCHEDULE, "A:B");
    for (let i = 1; i < data.length; i++) {
      if (data[i]?.[0] && String(data[i]![0]) === String(slotTime)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function markSlotTaken(env: Env, slotTime: string): Promise<void> {
  const c = await client(env);
  const data = await valuesGet(c, SHEET_SCHEDULE, "A:B");
  for (let i = 1; i < data.length; i++) {
    if (data[i]?.[0] && String(data[i]![0]) === String(slotTime)) {
      await valuesUpdate(c, SHEET_SCHEDULE, `B${i + 1}`, [["Занято"]]);
      break;
    }
  }
}

/** Lead columns: Время, ФИО, Телефон, Жалобы, Анализы, Username */
export async function appendLead(
  env: Env,
  slotTime: string,
  fullName: string,
  phone: string,
  complaints: string,
  analyses: string,
  username: string,
): Promise<void> {
  const c = await client(env);
  await valuesAppend(c, SHEET_LEADS, [
    slotTime,
    fullName,
    phone,
    complaints,
    analyses,
    username || "",
  ]);
}
