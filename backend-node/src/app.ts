import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { authRouter } from "./routes/auth.routes";
import { mastersRouter } from "./routes/masters.routes";
import { receiptsRouter } from "./routes/receipts.routes";
import { outwardRouter } from "./routes/outward.routes";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN.split(",").map((value) => value.trim()) }));
app.use(express.json({ limit: "1mb" }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "shree-setu-api", version: "2.0.0" });
});

app.use("/api", authRouter);
app.use("/api", mastersRouter);
app.use("/api", receiptsRouter);
app.use("/api", outwardRouter);

// Domains not yet migrated are deliberately explicit rather than silently
// falling through to a misleading success response.
app.use("/api", (_req, res) => {
  res.status(501).json({
    error: {
      code: "NOT_IMPLEMENTED",
      message: "This V1 endpoint has not yet been migrated to the Node.js backend."
    }
  });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : "Unexpected server error";
  res.status(500).json({ detail: message });
});
