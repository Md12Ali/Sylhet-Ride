import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { ah } from "../../lib/errors.js";
import { verifyAccessToken } from "../../lib/tokens.js";
import { createEstimates } from "./service.js";

export const faresRouter = Router();

export const pointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().trim().max(300).optional(),
});

// Estimates call a paid/limited routing service, so they are rate limited per IP.
const estimateLimiter = rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: "draft-7", legacyHeaders: false });

/** Public: anyone can see a fare estimate before logging in. */
faresRouter.post(
  "/estimate",
  estimateLimiter,
  ah(async (req, res) => {
    const body = z.object({ pickup: pointSchema, dropoff: pointSchema, scheduled: z.boolean().optional() }).parse(req.body);
    let userId: string | undefined;
    const h = req.headers.authorization;
    if (h?.startsWith("Bearer ")) {
      try {
        userId = verifyAccessToken(h.slice(7)).sub;
      } catch {
        /* anonymous estimate */
      }
    }
    res.json(await createEstimates({ ...body, userId }));
  }),
);
