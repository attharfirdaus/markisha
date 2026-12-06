import { buildApp } from "./app.ts";

const port = Number(process.env.PORT ?? 3001);
const app = buildApp();
await app.listen({ port, host: "0.0.0.0" });
console.log(`Markisha API listening on :${port}`);
