export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "0.0.0.0", // 0.0.0.0 so the Android emulator (10.0.2.2) and phone can reach it
  databaseUrl: process.env.DATABASE_URL ?? "postgres://swa:swa_dev_only@127.0.0.1:54329/swa",
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:5173").split(","),
  version: process.env.APP_VERSION ?? "0.1.0",
};
