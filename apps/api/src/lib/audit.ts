import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import type { Tx } from "./prisma.js";

/** Records a sensitive action. Call inside the same transaction as the change it describes. */
export async function audit(
  tx: Tx,
  params: {
    req?: Request;
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    before?: unknown;
    after?: unknown;
  },
) {
  await tx.auditLog.create({
    data: {
      actorId: params.actorId ?? params.req?.auth?.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      before: (params.before ?? undefined) as Prisma.InputJsonValue | undefined,
      after: (params.after ?? undefined) as Prisma.InputJsonValue | undefined,
      ip: params.req?.ip ?? null,
    },
  });
}
