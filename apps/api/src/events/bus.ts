import type { LotSnapshotUpdated } from "../domain/types.ts";

export type StreamEvent = LotSnapshotUpdated;
export type StreamListener = (event: StreamEvent) => void;

/** In-process fan-out for `GET /api/v1/public/stream` (N-02). */
export class EventBus {
  private readonly listeners = new Set<StreamListener>();

  subscribe(listener: StreamListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(event: StreamEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
