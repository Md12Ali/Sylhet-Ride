import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { logger } from "../../lib/logger.js";
import { emitToUser } from "../../realtime/bus.js";
import { sendSms } from "../sms/sms.js";

export interface NotifyInput {
  userId: string;
  template: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** Also send by SMS (records honestly whether it went out). */
  sms?: boolean;
}

/**
 * In-app notifications are always stored and pushed over the socket.
 * Push notifications (Expo/FCM) are added with the mobile apps; until then they are not attempted.
 */
export async function notify(input: NotifyInput) {
  try {
    const row = await prisma.notification.create({
      data: {
        userId: input.userId,
        channel: "IN_APP",
        status: "SENT",
        sentAt: new Date(),
        template: input.template,
        title: input.title,
        body: input.body,
        data: input.data as Prisma.InputJsonValue | undefined,
      },
    });
    emitToUser(input.userId, "notification", { id: row.id, template: row.template, title: row.title, body: row.body, data: input.data });

    if (input.sms) {
      const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { phone: true } });
      if (user) {
        const status = await sendSms(user.phone, `${input.title}: ${input.body}`);
        await prisma.notification.create({
          data: {
            userId: input.userId,
            channel: "SMS",
            status,
            sentAt: status === "SENT" ? new Date() : null,
            template: input.template,
            title: input.title,
            body: input.body,
            provider: process.env.SMS_PROVIDER || null,
          },
        });
      }
    }
  } catch (err) {
    // A notification failure must never roll back or break the ride flow.
    logger.error({ err, template: input.template }, "notify failed");
  }
}
