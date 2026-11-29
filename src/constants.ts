export const SHEET_SESSIONS = "Сессии";
export const SHEET_SCHEDULE = "Расписание";
export const SHEET_LEADS = "Записи";

/** Column letters / 0-based indices for «Сессии». */
export const SESSION_COLS = {
  chat_id: 0,
  state: 1,
  complaints: 2,
  analyses: 3,
  slot_time: 4,
  full_name: 5,
  username: 6,
} as const;

export type SessionField = keyof typeof SESSION_COLS;

export const START_TEXT =
  "Здравствуйте! Я виртуальный помощник Арюны. Здесь вы можете заполнить " +
  "анкету предзаписи на нутрициологический разбор питания, анализов и " +
  "образа жизни.";

export const STEP_COMPLAINTS =
  "Кратко опишите, что вас беспокоит (симптомы, лишний вес, проблемы с ЖКТ)?";

export const STEP_ANALYSES =
  "Делали ли вы недавно УЗИ брюшной полости или сдавали анализы крови?";

export const STEP_TIME = "Выберите удобное время для онлайн-консультации:";

export const STEP_NAME = "Напишите ваши Фамилию и Имя:";

export const STEP_PHONE =
  "Нажмите кнопку ниже, чтобы оставить контактный номер телефона:";

export const NO_SLOTS_TEXT = "К сожалению, сейчас нет свободных окошек.";

export const PHONE_BUTTON = "📱 Отправить мой номер";

export const CONFIRM_TEXT_PREFIX = "✅ Запись подтверждена. Вы записаны на ";

export const ANALYSES_OPTIONS = [
  "Да, есть свежие",
  "Нет",
  "Сдавал давно",
] as const;
