import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./lib/errors.js";
import { authRouter } from "./modules/auth/routes.js";
import { faresRouter } from "./modules/fares/routes.js";
import { bookingsRouter } from "./modules/bookings/routes.js";
import { driversRouter } from "./modules/drivers/routes.js";
import { paymentsRouter } from "./modules/payments/routes.js";
import { adminRouter } from "./modules/admin/routes.js";
import { publicRouter } from "./modules/public/routes.js";
import { placesRouter } from "./modules/places/routes.js";
import { customersRouter } from "./modules/customers/routes.js";
import { accountRouter } from "./modules/account/routes.js";

export function createApp() {
  const app = express();
  // Number of proxies in front of the API (hosting edge + the website's /api proxy), so rate limits see real client IPs.
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.disable("x-powered-by");

  app.use(helmet());
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  // Document uploads (base64, max 4 MB file) get a larger body limit; everything else stays small.
  app.use("/api/driver/me/documents", express.json({ limit: "6mb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/health" } }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/public", publicRouter);
  app.use("/api/places", placesRouter);
  app.use("/api/fares", faresRouter);
  app.use("/api/customers", customersRouter);
  app.use("/api/me", accountRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/driver", driversRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/admin", adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Not found" } });
  });
  app.use(errorHandler);
  return app;
}
