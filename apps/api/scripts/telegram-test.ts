// Run inside the API container after setting TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID:
//   podman exec markisha-api node scripts/telegram-test.ts
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

if (!token || !chatId) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in deploy/.env, then recreate the API container.");
  process.exit(1);
}

const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    chat_id: chatId,
    text: "Tes Markisha: bot dan grup UPT K3L sudah terhubung. Laporan pelanggaran parkir akan masuk ke grup ini.",
  }),
  signal: AbortSignal.timeout(10_000),
});

if (!response.ok) {
  console.error(`Telegram test failed: ${response.status} ${await response.text()}`);
  process.exit(1);
}

console.log(`Telegram test sent to chat ${chatId}.`);
