import { ANALYSES_OPTIONS, PHONE_BUTTON } from "./constants";

export type ReplyKeyboard =
  | { remove_keyboard: true }
  | {
      keyboard: Array<Array<{ text: string; request_contact?: boolean }>>;
      resize_keyboard: boolean;
      one_time_keyboard: boolean;
    };

export function removeKeyboard(): ReplyKeyboard {
  return { remove_keyboard: true };
}

export function analysesKeyboard(): ReplyKeyboard {
  return {
    keyboard: [
      [{ text: ANALYSES_OPTIONS[0] }],
      [{ text: ANALYSES_OPTIONS[1] }],
      [{ text: ANALYSES_OPTIONS[2] }],
    ],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

export function slotsKeyboard(slots: string[]): ReplyKeyboard {
  return {
    keyboard: slots.map((s) => [{ text: String(s) }]),
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

export function phoneKeyboard(): ReplyKeyboard {
  return {
    keyboard: [[{ text: PHONE_BUTTON, request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

export async function sendMessage(
  botToken: string,
  chatId: string | number,
  text: string,
  keyboard?: ReplyKeyboard | null,
): Promise<unknown> {
  const payload: Record<string, unknown> = {
    chat_id: String(chatId),
    text,
  };
  if (keyboard) {
    payload.reply_markup = keyboard;
  }

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.text();
  if (!res.ok) {
    console.error(`sendMessage HTTP ${res.status}: ${body}`);
  }
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

export function isStartCommand(text: string | undefined | null): boolean {
  if (!text) return false;
  const t = String(text).trim();
  if (t === "/start") return true;
  if (t.startsWith("/start@") || t.startsWith("/start ")) return true;
  return false;
}

export function formatUsername(fromUser?: { username?: string } | null): string {
  if (fromUser && fromUser.username) {
    return `@${fromUser.username}`;
  }
  return "нет";
}
