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

// Match FastAPI's normal 404 behaviour for unknown API paths.
app.use("/api", (_req, res) => {
  res.status(404).json({ detail: "Not Found" });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : "Unexpected server error";
  res.status(500).json({ detail: message });
});
