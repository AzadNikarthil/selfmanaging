const env = process.env;
const isProd = env.NODE_ENV === "production";
if (isProd && !env.JWT_SECRET) throw new Error("JWT_SECRET must be set in production");

export const config = {
  port: Number(env.PORT ?? 3000),
  host: env.HOST ?? "0.0.0.0", // 0.0.0.0 so the Android emulator (10.0.2.2) and phone can reach it
  databaseUrl: env.DATABASE_URL ?? "postgres://swa:swa_dev_only@127.0.0.1:54329/swa",
  corsOrigins: (env.CORS_ORIGINS ?? "http://localhost:5173").split(","),
  version: env.APP_VERSION ?? "0.1.0",
  jwtSecret: env.JWT_SECRET ?? "dev-only-secret-change-me-0123456789abcdef",
  accessTtlSeconds: 15 * 60,
  refreshTtlDays: 30,
  smtpUrl: env.SMTP_URL ?? "smtp://127.0.0.1:1025", // mailpit in dev (docker compose `mail`)
  mailFrom: env.MAIL_FROM ?? "Self Managing <no-reply@selfmanaging.local>",
  authRateLimit: Number(env.AUTH_RATE_LIMIT ?? (env.NODE_ENV === "test" ? 10000 : 10)), // per IP per minute
};
