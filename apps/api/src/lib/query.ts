export type ParsedTime =
  | { ok: true; value: number | undefined }
  | { ok: false; message: string };

export function optionalTime(value: string | undefined, name: string): ParsedTime {
  if (value === undefined) return { ok: true, value: undefined };
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    return { ok: false, message: `Query parameter '${name}' must be an RFC 3339 timestamp.` };
  }
  return { ok: true, value: ms };
}

export type ParsedRange = { ok: true; fromMs: number; toMs: number } | { ok: false; message: string };

export function timeRange(
  from: string | undefined,
  to: string | undefined,
  defaultFromMs: number,
  defaultToMs: number,
): ParsedRange {
  const parsedFrom = optionalTime(from, "from");
  if (!parsedFrom.ok) return parsedFrom;
  const parsedTo = optionalTime(to, "to");
  if (!parsedTo.ok) return parsedTo;

  const fromMs = parsedFrom.value ?? defaultFromMs;
  const toMs = parsedTo.value ?? defaultToMs;
  if (toMs <= fromMs) {
    return { ok: false, message: "Query parameter 'to' must be later than 'from'." };
  }
  return { ok: true, fromMs, toMs };
}
