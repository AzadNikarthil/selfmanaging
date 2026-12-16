import { buildApp } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./db.js";

await migrate(config.databaseUrl);
const app = await buildApp();
await app.listen({ port: config.port, host: config.host });
