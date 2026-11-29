import { handleUpdate } from "./bot";
import type { Env } from "./env";
import { getFreeSlots, sheetPresence } from "./sheets";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function missingSecrets(env: Env): string[] {
  const missing: string[] = [];
  if (!env.BOT_TOKEN) missing.push("BOT_TOKEN");
  if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL) missing.push("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  if (!env.GOOGLE_PRIVATE_KEY) missing.push("GOOGLE_PRIVATE_KEY");
  if (!env.GOOGLE_SHEET_ID) missing.push("GOOGLE_SHEET_ID");
  return missing;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET") {
      const missing = missingSecrets(env);
      let sheets = { sessions: false, schedule: false, leads: false };
      let slots: string[] = [];
      let sheetsError: string | undefined;

      if (missing.length === 0) {
        try {
          sheets = await sheetPresence(env);
          slots = await getFreeSlots(env);
        } catch (err) {
          sheetsError = err instanceof Error ? err.message : String(err);
        }
      }

      return json({
        ok: true,
        service: env.SERVICE_NAME || "aryuna-telegram-bot",
        path: url.pathname,
        configured: missing.length === 0,
        missing_secrets: missing,
        sheets,
        slots,
        ...(sheetsError ? { sheets_error: sheetsError } : {}),
      });
    }

    if (request.method === "POST") {
      const raw = await request.text();
      try {
        const missing = missingSecrets(env);
        if (missing.length) {
          console.error("Missing secrets:", missing.join(", "));
          return json({ ok: false, error: "misconfigured" }, 500);
        }

        if (!raw) {
          return json({ ok: true });
        }

        let update: unknown;
        try {
          update = JSON.parse(raw);
        } catch {
          return json({ ok: true });
        }

        await handleUpdate(env, update as Parameters<typeof handleUpdate>[1]);
        return json({ ok: true });
      } catch (err) {
        console.error("doPost error:", err);
        try {
          if (raw) {
            const u = JSON.parse(raw) as {
              message?: { chat?: { id?: number } };
            };
            const chatId = u.message?.chat?.id;
            if (chatId != null && env.BOT_TOKEN) {
              await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  chat_id: chatId,
                  text: "Техническая ошибка бота. Администратор уже видит лог. Попробуйте /start позже.",
                }),
              });
            }
          }
        } catch {
          // ignore secondary failures
        }
        return json({ ok: true });
      }
    }

    return json({ ok: false, error: "method_not_allowed" }, 405);
  },
} satisfies ExportedHandler<Env>;
