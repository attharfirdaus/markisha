import { buildApp } from "./app.ts";
import { openPgStore } from "./store/pg.ts";

const port = Number(process.env.PORT ?? 3001);
// Without DATABASE_URL everything stays in memory and resets on restart (demo, tests).
const db = process.env.DATABASE_URL ? await openPgStore(process.env.DATABASE_URL) : null;
if (!db && process.env.NODE_ENV === "production") {
  throw new Error("DATABASE_URL is required in production.");
}
const app = buildApp({ store: db?.store });
await app.listen({ port, host: "0.0.0.0" });
console.log(`Markisha API listening on :${port} (${db ? "Postgres" : "in-memory store"})`);

// Let pending writes reach the database before exiting.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    await db?.close();
    process.exit(0);
  });
}
