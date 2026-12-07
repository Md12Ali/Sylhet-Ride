import { createServer } from "node:http";
import { config, bkashConfigured } from "./config.js";
import { createApp } from "./app.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { startRealtime } from "./realtime/socket.js";
import { dispatchDuePrebookings, expireStaleSearches } from "./modules/bookings/service.js";
import { reconcileBkashPayments } from "./modules/payments/routes.js";

const app = createApp();
const server = createServer(app);
startRealtime(server);

// Background jobs. For several API instances, move these to a single worker or a job queue.
const timers = [
  setInterval(() => expireStaleSearches().catch((err) => logger.error({ err }, "expire job failed")), 30_000),
  setInterval(() => dispatchDuePrebookings().catch((err) => logger.error({ err }, "pre-booking dispatch failed")), 30_000),
  setInterval(() => {
    if (bkashConfigured) reconcileBkashPayments().catch((err) => logger.error({ err }, "reconcile job failed"));
  }, 5 * 60_000),
];

server.listen(config.PORT, () => {
  logger.info({ port: config.PORT, demoMode: config.DEMO_MODE, bkash: bkashConfigured ? config.BKASH_MODE : "not configured" }, "Sylhet Ride API listening");
});

async function shutdown() {
  timers.forEach(clearInterval);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
