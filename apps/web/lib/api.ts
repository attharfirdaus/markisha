import type { paths } from "@markisha/contracts";

// Paths with a GET that returns JSON on 200, and that JSON's type — all from the generated contract.
type JsonGetPath = {
  [P in keyof paths]: paths[P] extends {
    get: { responses: { 200: { content: { "application/json": unknown } } } };
  }
    ? P
    : never;
}[keyof paths];
type Op<P extends JsonGetPath> = paths[P]["get"];
type Ok<P extends JsonGetPath> = Op<P>["responses"][200]["content"]["application/json"];
type Params<P extends JsonGetPath> = Op<P>["parameters"];
type PathParams<P extends JsonGetPath> = Params<P> extends { path?: infer T } ? NonNullable<T> : never;
type QueryParams<P extends JsonGetPath> = Params<P> extends { query?: infer T } ? NonNullable<T> : never;

const BASE_URL = process.env.MARKISHA_API_BASE_URL ?? "http://localhost:3001/api/v1";

/** Typed GET against the Markisha API. Throws on non-2xx (body is RFC 9457 problem+json). */
export async function apiGet<P extends JsonGetPath>(
  path: P,
  options: { path?: PathParams<P>; query?: QueryParams<P>; init?: RequestInit } = {},
): Promise<Ok<P>> {
  const resolved = path.replace(/\{(\w+)\}/g, (_, key: string) =>
    encodeURIComponent(String((options.path as Record<string, unknown> | undefined)?.[key])),
  );
  const url = new URL(BASE_URL + resolved);
  for (const [k, v] of Object.entries((options.query ?? {}) as Record<string, unknown>))
    if (v !== undefined) url.searchParams.set(k, String(v));

  const res = await fetch(url, { ...options.init, headers: { accept: "application/json", ...options.init?.headers } });
  if (!res.ok) throw new Error(`GET ${resolved} failed: ${res.status} ${await res.text()}`);
  return res.json() as Promise<Ok<P>>;
}
