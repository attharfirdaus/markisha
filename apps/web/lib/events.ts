// Event registry (F-09) for the dashboard. The store lives in apps/api; this module is the
// authenticated client for /admin/events and re-exports the pure rules used by the form.
import type { Event, EventCreate, EventPatch, Result } from "./event-rules";
import { adminCall, adminRead } from "./admin/store";

export type {
  Event,
  EventCreate,
  EventAlternative,
  EventPatch,
  Phase,
  Result,
  RuleError,
} from "./event-rules";
export { phaseOf, validateEventCreate, validateEventPatch } from "./event-rules";

const enc = encodeURIComponent;

export async function listEvents(): Promise<Event[]> {
  const out: Event[] = [];
  let cursor: string | null = null;
  do {
    const page: { data: Event[]; page: { next_cursor: string | null } } = await adminRead<{
      data: Event[];
      page: { next_cursor: string | null };
    }>(`/admin/events?limit=200${cursor ? `&cursor=${enc(cursor)}` : ""}`);
    out.push(...page.data);
    cursor = page.page.next_cursor;
  } while (cursor);
  return out;
}

export async function getEvent(id: string): Promise<Event | undefined> {
  const result = await adminCall<Event>("GET", `/admin/events/${enc(id)}`);
  if (result.ok) return result.data;
  if (result.status === 404) return undefined;
  throw new Error(result.detail);
}

export const createEvent = (input: EventCreate): Promise<Result<Event>> =>
  adminCall<Event>("POST", "/admin/events", input);

export const patchEvent = (id: string, patch: EventPatch): Promise<Result<Event>> =>
  adminCall<Event>("PATCH", `/admin/events/${enc(id)}`, patch);

export const deleteEvent = (id: string): Promise<Result<void>> =>
  adminCall<void>("DELETE", `/admin/events/${enc(id)}`);
