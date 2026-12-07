import { buildApp, type BuildOptions } from "../src/app.ts";
import { RecordingTelegram } from "../src/notifications/telegram.ts";

export const NOW = new Date("2026-12-06T02:15:00Z");
export const INGEST_TOKEN = "test-ingest-token";

export function recordingApp(options: Partial<BuildOptions> = {}) {
  const telegram = (options.telegram as RecordingTelegram | undefined) ?? new RecordingTelegram();
  const app = buildApp({
    now: () => NOW,
    ingestToken: INGEST_TOKEN,
    actionSecret: "test-secret",
    authSecret: "test-auth-secret",
    baseUrl: "https://api.test",
    ...options,
    telegram,
  });
  return { app, telegram };
}

export function auth(token = INGEST_TOKEN): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

export function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

export interface MultipartField {
  name: string;
  filename?: string;
  contentType?: string;
  data: Buffer | string;
}

export function multipart(fields: MultipartField[]): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----markisha-test-boundary";
  const chunks: Buffer[] = [];
  for (const field of fields) {
    const disposition = field.filename
      ? `form-data; name="${field.name}"; filename="${field.filename}"`
      : `form-data; name="${field.name}"`;
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: ${disposition}\r\nContent-Type: ${
          field.contentType ?? "application/octet-stream"
        }\r\n\r\n`,
      ),
    );
    chunks.push(Buffer.isBuffer(field.data) ? field.data : Buffer.from(field.data));
    chunks.push(Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

export function tokenFrom(url: string): string {
  const token = new URL(url).searchParams.get("token");
  if (!token) throw new Error(`No token in ${url}`);
  return token;
}
