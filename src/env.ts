/** Bindings available to the Worker (vars + secrets). */
export interface Env {
  /** Telegram bot token (secret). */
  BOT_TOKEN: string;
  /** Admin Telegram chat id for new-lead alerts (secret, optional). */
  ADMIN_ID?: string;
  /** Google service account client_email (secret). */
  GOOGLE_SERVICE_ACCOUNT_EMAIL: string;
  /**
   * Service account private key PEM (secret).
   * May contain literal \n escapes from wrangler secret put.
   */
  GOOGLE_PRIVATE_KEY: string;
  /** Spreadsheet id (var). */
  GOOGLE_SHEET_ID: string;
  /** Identifiable service name for GET health. */
  SERVICE_NAME: string;
}
