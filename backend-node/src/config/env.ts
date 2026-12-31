import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8000),
  CORS_ORIGIN: z.string().default("http://localhost:4200"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must contain at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("8h")
}).superRefine((value, ctx) => {
  if (value.NODE_ENV !== "production") return;

  const secret = value.JWT_SECRET.toLowerCase();
  if (["change-this", "replace-with", "development", "example", "ci-only"].some(marker => secret.includes(marker))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["JWT_SECRET"], message: "JWT_SECRET must be a non-placeholder production secret" });
  }
  if (!value.DATABASE_URL.startsWith("mysql://")) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["DATABASE_URL"], message: "DATABASE_URL must use the MySQL protocol" });
  }
  const origins = value.CORS_ORIGIN.split(",").map(origin => origin.trim()).filter(Boolean);
  if (!origins.length || origins.some(origin => {
    try { return new URL(origin).protocol !== "https:"; }
    catch { return true; }
  })) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["CORS_ORIGIN"], message: "Production CORS origins must be valid HTTPS origins" });
  }
  const duration = value.JWT_EXPIRES_IN.match(/^(\d+)(s|m|h|d)$/);
  const seconds = duration ? Number(duration[1]) * ({ s: 1, m: 60, h: 3600, d: 86400 }[duration[2] as "s" | "m" | "h" | "d"]) : 0;
  if (seconds < 60 || seconds > 86400) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["JWT_EXPIRES_IN"], message: "JWT_EXPIRES_IN must be between 1 minute and 24 hours" });
  }
});

export const env = envSchema.parse(process.env);
