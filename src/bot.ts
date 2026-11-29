import {
  ANALYSES_OPTIONS,
  CONFIRM_TEXT_PREFIX,
  NO_SLOTS_TEXT,
  PHONE_BUTTON,
  START_TEXT,
  STEP_ANALYSES,
  STEP_COMPLAINTS,
  STEP_NAME,
  STEP_PHONE,
  STEP_TIME,
} from "./constants";
import type { Env } from "./env";
import {
  appendLead,
  clearSession,
  createSessionFresh,
  getFreeSlots,
  getSession,
  markSlotTaken,
  setSessionState,
  slotExists,
  updateSession,
} from "./sheets";
import {
  analysesKeyboard,
  formatUsername,
  isStartCommand,
  phoneKeyboard,
  removeKeyboard,
  sendMessage,
  slotsKeyboard,
} from "./telegram";

interface TelegramContact {
  phone_number?: string;
}

interface TelegramMessage {
  chat: { id: number };
  text?: string;
  contact?: TelegramContact;
  from?: { username?: string };
}

interface TelegramUpdate {
  message?: TelegramMessage;
}

export async function handleUpdate(env: Env, update: TelegramUpdate): Promise<void> {
  const message = update.message;
  if (!message?.chat) return;

  const chatId = message.chat.id;
  const text = message.text ? String(message.text).trim() : "";
  const contact = message.contact || null;
  const username = formatUsername(message.from);

  if (isStartCommand(text)) {
    await createSessionFresh(env, chatId, "COMPLAINTS", username);
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      `${START_TEXT}\n\n${STEP_COMPLAINTS}`,
      removeKeyboard(),
    );
    return;
  }

  const session = await getSession(env, chatId);
  if (!session || !session.state) {
    await sendMessage(env.BOT_TOKEN, chatId, "Чтобы заполнить анкету, отправьте /start.");
    return;
  }

  const state = session.state;
  if (state === "COMPLAINTS") {
    await handleComplaints(env, chatId, text);
  } else if (state === "ANALYSES") {
    await handleAnalyses(env, chatId, text);
  } else if (state === "SLOT_TIME") {
    await handleSlotTime(env, chatId, text);
  } else if (state === "FULL_NAME") {
    await handleFullName(env, chatId, text);
  } else if (state === "PHONE") {
    await handlePhone(env, chatId, text, contact, username);
  } else {
    await sendMessage(env.BOT_TOKEN, chatId, "Чтобы заполнить анкету, отправьте /start.");
  }
}

async function handleComplaints(
  env: Env,
  chatId: number,
  text: string,
): Promise<void> {
  if (!text || text.charAt(0) === "/") {
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      "Пожалуйста, опишите жалобы обычным текстовым сообщением.",
    );
    return;
  }
  await updateSession(env, chatId, "complaints", text);
  await setSessionState(env, chatId, "ANALYSES");
  await sendMessage(env.BOT_TOKEN, chatId, STEP_ANALYSES, analysesKeyboard());
}

async function handleAnalyses(env: Env, chatId: number, text: string): Promise<void> {
  if (!(ANALYSES_OPTIONS as readonly string[]).includes(text)) {
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      "Пожалуйста, выберите один из вариантов на клавиатуре.",
      analysesKeyboard(),
    );
    return;
  }
  await updateSession(env, chatId, "analyses", text);

  const slots = await getFreeSlots(env);
  if (!slots.length) {
    await clearSession(env, chatId);
    await sendMessage(env.BOT_TOKEN, chatId, NO_SLOTS_TEXT, removeKeyboard());
    return;
  }

  await setSessionState(env, chatId, "SLOT_TIME");
  await sendMessage(env.BOT_TOKEN, chatId, STEP_TIME, slotsKeyboard(slots));
}

async function handleSlotTime(env: Env, chatId: number, text: string): Promise<void> {
  if (!text || text.charAt(0) === "/") {
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      "Пожалуйста, выберите время одной из кнопок на клавиатуре.",
    );
    return;
  }
  if (!(await slotExists(env, text))) {
    const slots = await getFreeSlots(env);
    if (!slots.length) {
      await clearSession(env, chatId);
      await sendMessage(env.BOT_TOKEN, chatId, NO_SLOTS_TEXT, removeKeyboard());
      return;
    }
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      "Это время недоступно. Пожалуйста, выберите другое удобное время:",
      slotsKeyboard(slots),
    );
    return;
  }
  await updateSession(env, chatId, "slot_time", text);
  await setSessionState(env, chatId, "FULL_NAME");
  await sendMessage(env.BOT_TOKEN, chatId, STEP_NAME, removeKeyboard());
}

async function handleFullName(env: Env, chatId: number, text: string): Promise<void> {
  if (!text || text.charAt(0) === "/") {
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      "Пожалуйста, напишите фамилию и имя текстом.",
    );
    return;
  }
  await updateSession(env, chatId, "full_name", text);
  await setSessionState(env, chatId, "PHONE");
  await sendMessage(env.BOT_TOKEN, chatId, STEP_PHONE, phoneKeyboard());
}

async function handlePhone(
  env: Env,
  chatId: number,
  text: string,
  contact: TelegramContact | null,
  username: string,
): Promise<void> {
  let phone = "";
  if (contact?.phone_number) {
    phone = String(contact.phone_number).trim();
  } else if (text && text !== PHONE_BUTTON && text.charAt(0) !== "/") {
    phone = text;
  }

  if (!phone) {
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      `Пожалуйста, отправьте номер телефона текстом или нажмите «${PHONE_BUTTON}».`,
      phoneKeyboard(),
    );
    return;
  }

  const session = await getSession(env, chatId);
  if (
    !session ||
    !session.slot_time ||
    !session.full_name ||
    !session.complaints ||
    !session.analyses
  ) {
    await clearSession(env, chatId);
    await sendMessage(
      env.BOT_TOKEN,
      chatId,
      "Не хватает ответов анкеты. Отправьте /start и заполните её ещё раз.",
      removeKeyboard(),
    );
    return;
  }

  const uname = session.username || username || "нет";
  await updateSession(env, chatId, "username", uname);

  await appendLead(
    env,
    session.slot_time,
    session.full_name,
    phone,
    session.complaints,
    session.analyses,
    uname,
  );
  await markSlotTaken(env, session.slot_time);

  await sendMessage(
    env.BOT_TOKEN,
    chatId,
    `${CONFIRM_TEXT_PREFIX}${session.slot_time}. Врач ознакомится с вашими ответами и свяжется с вами.`,
    removeKeyboard(),
  );

  if (env.ADMIN_ID && env.ADMIN_ID !== "YOUR_ADMIN_ID") {
    await sendMessage(
      env.BOT_TOKEN,
      env.ADMIN_ID,
      `Новая запись:\n⏱ ${session.slot_time}\n👤 ${session.full_name}\n📞 ${phone}\n💬 ${session.complaints}\n🧪 ${session.analyses}\n${uname}`,
    );
  }

  await clearSession(env, chatId);
}
