import type { IngestAuth } from "./lib/auth.ts";
import type { EventBus } from "./events/bus.ts";
import type { TelegramAdapter } from "./notifications/telegram.ts";
import type { MemoryStore } from "./store/memory.ts";
import type { Thresholds } from "./domain/types.ts";

export interface Deps {
  store: MemoryStore;
  now: () => Date;
  bus: EventBus;
  thresholds: Thresholds;
  ingestAuth: IngestAuth;
  telegram: TelegramAdapter;
  actionSecret: string;
  authSecret: string;
  baseUrl: string;
  usedActionTokens: Set<string>;
}
