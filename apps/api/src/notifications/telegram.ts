import type { TelegramOutbound } from "../domain/types.ts";

/** Notification channel adapter (PRD §8.1). The MVP uses a Telegram bot; WhatsApp can return later. */
export interface TelegramAdapter {
  send(message: TelegramOutbound): Promise<void> | void;
}

/** Default adapter for the prototype: records every outbound message instead of calling Telegram. */
export class RecordingTelegram implements TelegramAdapter {
  readonly sent: TelegramOutbound[] = [];

  send(message: TelegramOutbound): void {
    this.sent.push(structuredClone(message));
  }
}

/** Telegram Bot API adapter. Configure `TELEGRAM_BOT_TOKEN` to enable real delivery. */
export class TelegramBotAdapter implements TelegramAdapter {
  private readonly token: string;
  private readonly apiBase = "https://api.telegram.org";

  constructor(token: string) {
    this.token = token;
  }

  async send(message: TelegramOutbound): Promise<void> {
    const buttons: Array<{ text: string; url: string }> = [
      { text: "Terima", url: message.action_links.acknowledge },
    ];
    if (message.action_links.resolve) {
      buttons.push({ text: "Selesai", url: message.action_links.resolve });
    }

    // A single UPT K3L group can receive every alert during the demo. Leave TELEGRAM_CHAT_ID
    // empty to use each officer's own chat id.
    const chatId = process.env.TELEGRAM_CHAT_ID?.trim() || message.chat_id;
    const body: Record<string, unknown> = {
      chat_id: chatId,
      reply_markup: { inline_keyboard: [buttons] },
    };
    const method = message.photo_url ? "sendPhoto" : "sendMessage";
    if (message.photo_url) {
      body.photo = message.photo_url;
      body.caption = message.text;
    } else {
      body.text = message.text;
    }

    const response = await fetch(`${this.apiBase}/bot${this.token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Telegram ${method} failed: ${response.status} ${detail}`);
    }
  }
}
