import { createHmac, timingSafeEqual } from "node:crypto";

export type Action = "view" | "ack" | "resolve" | "photo";

export interface SignedAction {
  token: string;
  expiresAt: string;
}

function signature(secret: string, notificationId: string, action: Action, expires: number): string {
  return createHmac("sha256", secret)
    .update(`${notificationId}.${action}.${expires}`)
    .digest("base64url");
}

/** Signed, expiring action token embedded in Telegram action links (OQ-4). */
export function signAction(
  secret: string,
  notificationId: string,
  action: Action,
  now: Date,
  ttlSeconds = 900,
): SignedAction {
  const expires = Math.floor(now.getTime() / 1000) + ttlSeconds;
  return {
    token: `${expires}.${signature(secret, notificationId, action, expires)}`,
    expiresAt: new Date(expires * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
  };
}

export function verifyAction(
  secret: string,
  notificationId: string,
  action: Action,
  token: string | undefined,
  now: Date,
): boolean {
  if (!token) return false;
  const [expiresText, given] = token.split(".");
  const expires = Number(expiresText);
  if (!Number.isInteger(expires) || !given) return false;
  if (expires * 1000 < now.getTime()) return false;
  const expected = signature(secret, notificationId, action, expires);
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function actionKey(notificationId: string, action: Action, token: string): string {
  return `${notificationId}:${action}:${token}`;
}
