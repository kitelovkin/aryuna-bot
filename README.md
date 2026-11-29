# Арюна — Telegram-бот предзаписи + лендинг

Бот предзаписи на нутрициологический разбор работает на **Cloudflare Workers** (webhook). Лендинг — статика на GitHub Pages.

Бот в Telegram: [@dc_aryuna_bot](https://t.me/dc_aryuna_bot).

## Cloudflare Worker (бот)

Код: `src/` (TypeScript). Конфиг: `wrangler.toml`. Логика FSM перенесена из Apps Script (`docs/code.gs` в Project store) без изменений сценария.

### Что нужно заранее

1. Аккаунт Cloudflare + `npx wrangler login`
2. Google Cloud service account с доступом к Sheets API
3. Таблица с листами **Сессии** / **Расписание** / **Записи** (тот же id, что раньше)
4. Токен бота от @BotFather

### Service account → таблица

1. В Google Cloud Console создайте проект (или возьмите существующий).
2. Включите **Google Sheets API**.
3. IAM → Service Accounts → Create → скачайте JSON-ключ.
4. Откройте таблицу  
   `https://docs.google.com/spreadsheets/d/192Jz8mr7AQVxQUccFQVdd-cVymrhwi6dWkvZR0ODonc`  
   и выдайте service account (**client_email**) права **Редактор**.
5. Из JSON понадобятся:
   - `client_email` → секрет `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → секрет `GOOGLE_PRIVATE_KEY` (можно вставить целиком, включая `-----BEGIN…-----`; переносы `\n` допустимы)

### Установка и деплой

```bash
npm install
npx wrangler login

# Секреты (значения не коммитить)
npx wrangler secret put BOT_TOKEN
npx wrangler secret put ADMIN_ID                    # Telegram id админа (опционально)
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_EMAIL
npx wrangler secret put GOOGLE_PRIVATE_KEY

npm run deploy
```

После деплоя Wrangler напечатает URL вида:

`https://aryuna-telegram-bot.<ваш-subdomain>.workers.dev`

Проверка health:

```bash
curl -sS "https://aryuna-telegram-bot.<subdomain>.workers.dev/"
```

Ожидается JSON с `"service":"aryuna-telegram-bot"` и `"configured":true`. Поле `sheets` должно показать `true` для всех трёх вкладок, если SA имеет доступ.

### setWebhook

Подставьте токен и URL воркера (без хвостового слэша или со слэшем — оба ок; POST идёт на тот же путь):

```bash
curl -sS "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  --data-urlencode "url=https://aryuna-telegram-bot.<subdomain>.workers.dev/" \
  --data-urlencode "drop_pending_updates=true"
```

Проверка webhook:

```bash
curl -sS "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

### Проверка /start

1. Откройте [@dc_aryuna_bot](https://t.me/dc_aryuna_bot).
2. Отправьте `/start`.
3. Бот должен ответить приветствием и вопросом про жалобы.
4. На листе **Сессии** появится строка с `chat_id` и state `COMPLAINTS`.

Логи: `npm run tail`.

### Секреты и переменные

| Имя | Тип | Описание |
|-----|-----|----------|
| `BOT_TOKEN` | secret | Токен Telegram |
| `ADMIN_ID` | secret | Chat id для уведомлений о записи (можно не задавать) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | secret | `client_email` SA |
| `GOOGLE_PRIVATE_KEY` | secret | PEM `private_key` SA |
| `GOOGLE_SHEET_ID` | var | Id таблицы (уже в `wrangler.toml`) |
| `SERVICE_NAME` | var | Имя в health (`aryuna-telegram-bot`) |

## Лендинг (GitHub Pages)

Публикуется из `taplink_html/` через GitHub Actions.

URL: `https://kitelovkin.github.io/aryuna-bot/`

## Структура

- `src/` — Cloudflare Worker (FSM-бот + Google Sheets API)
- `wrangler.toml` — конфиг Worker
- `taplink_html/` — лендинг для Pages
- `landing/` — исходники лендинга (если используются)
- `apps_script.gs`, `bot.py` — устаревшие варианты (не для продакшена webhook)
