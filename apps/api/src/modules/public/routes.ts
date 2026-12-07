import { Router } from "express";
import { z } from "zod";
import { availablePaymentMethods, config } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { ah, notFound } from "../../lib/errors.js";
import { getSetting } from "../../lib/settings.js";

export const publicRouter = Router();

/** Settings the website needs before login. */
publicRouter.get(
  "/config",
  ah(async (_req, res) => {
    const [demoMode, maintenance, support, areas] = await Promise.all([
      getSetting("demo_mode", config.DEMO_MODE),
      getSetting("maintenance_mode", false),
      getSetting("support_info", null),
      prisma.operatingArea.findMany({ where: { isActive: true }, select: { id: true, name: true, nameBn: true, polygon: true } }),
    ]);
    res.json({
      demoMode,
      maintenance,
      support,
      operatingAreas: areas,
      // All methods the platform supports, and which are switched on right now.
      paymentMethods: (["CASH", "BKASH", "SSLCOMMERZ"] as const).map((code) => ({ code, available: availablePaymentMethods().includes(code) })),
    });
  }),
);

/**
 * Trip-sharing page data: someone the customer sent the link to can see the driver's
 * first name, vehicle number and live position — only while the trip is active.
 */
publicRouter.get(
  "/share/:token",
  ah(async (req, res) => {
    const token = z.string().min(20).max(64).parse(req.params.token);
    const b = await prisma.booking.findUnique({
      where: { shareToken: token },
      include: { driver: { include: { user: { select: { name: true } } } }, vehicle: { select: { registrationNumber: true } } },
    });
    if (!b || !["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(b.status)) throw notFound("Shared trip");
    res.json({
      code: b.code,
      status: b.status,
      driverFirstName: b.driver?.user.name?.split(" ")[0] ?? null,
      vehicle: b.vehicle?.registrationNumber ?? null,
      dropoffAddress: b.dropoffAddress,
      location: b.driver?.lastLat != null ? { lat: b.driver.lastLat, lng: b.driver.lastLng, updatedAt: b.driver.lastLocationAt } : null,
    });
  }),
);
