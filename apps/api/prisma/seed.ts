/**
 * Development / DEMO seed. Creates:
 *  - the Sylhet District operating area (all 13 upazilas) — narrow it if the BRTA approval covers less
 *  - ACTIVE demo fare configurations for CNG, Motorcycle, Noah and Hiace (flagged isDemo — NOT official fares)
 *  - admin roles and one super-admin user (phone from SEED_ADMIN_PHONE)
 *  - default system settings (demo mode ON)
 */
import { PrismaClient } from "@prisma/client";
import { DEMO_COMMISSION_BPS, DEMO_FARES, normaliseBdMobile, SYLHET_DISTRICT_POLYGON, VEHICLE_TYPES, VEHICLES } from "@sylhet-ride/core";

const prisma = new PrismaClient();

async function main() {
  // Whole of Sylhet District (13 upazilas). Boundary from nuhil/bangladesh-geocode (MIT), simplified.
  const area = await prisma.operatingArea.upsert({
    where: { name: "Sylhet District" },
    update: { polygon: SYLHET_DISTRICT_POLYGON, isActive: true },
    create: { name: "Sylhet District", nameBn: "সিলেট জেলা", polygon: SYLHET_DISTRICT_POLYGON },
  });
  await prisma.operatingArea.updateMany({ where: { name: { not: "Sylhet District" } }, data: { isActive: false } });

  // One DEMO fare configuration per vehicle type (examples only — NOT official or market rates).
  for (const type of VEHICLE_TYPES) {
    const active = await prisma.fareConfiguration.findFirst({ where: { isActive: true, vehicleType: type } });
    if (active) continue;
    const f = DEMO_FARES[type];
    await prisma.fareConfiguration.create({
      data: {
        name: `DEMO ${VEHICLES[type].en} fares — not official`,
        operatingAreaId: null,
        vehicleType: type,
        baseFarePoisha: f.baseFarePoisha,
        perKmPoisha: f.perKmPoisha,
        minimumFarePoisha: f.minimumFarePoisha,
        roundingStepPoisha: f.roundingStepPoisha,
        commissionBps: DEMO_COMMISSION_BPS,
        isActive: true,
        isDemo: true,
        activatedAt: new Date(),
      },
    });
  }

  const roles = {
    SUPER_ADMIN: ["*"],
    VERIFIER: ["dashboard:read", "drivers:read", "drivers:review"],
    FINANCE: ["dashboard:read", "finance:read", "finance:write", "bookings:read"],
    SUPPORT: ["dashboard:read", "bookings:read", "bookings:write", "drivers:read"],
    OPERATIONS: ["dashboard:read", "fares:read", "fares:write", "settings:write", "bookings:read"],
  };
  for (const [name, permissions] of Object.entries(roles)) {
    await prisma.adminRole.upsert({ where: { name }, update: { permissions }, create: { name, permissions } });
  }

  const adminPhone = process.env.SEED_ADMIN_PHONE ? normaliseBdMobile(process.env.SEED_ADMIN_PHONE) : null;
  if (adminPhone) {
    const user = await prisma.user.upsert({ where: { phone: adminPhone }, update: { role: "ADMIN" }, create: { phone: adminPhone, role: "ADMIN", name: "Admin", phoneVerified: false } });
    const role = await prisma.adminRole.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
    await prisma.adminUser.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, roleId: role.id } });
    console.log(`Super-admin set up for ${adminPhone}. Log in with an OTP to that number.`);
  } else {
    console.log("Set SEED_ADMIN_PHONE=01XXXXXXXXX to create the first admin.");
  }

  const settings: Record<string, unknown> = {
    demo_mode: true,
    maintenance_mode: false,
    acceptance_countdown_sec: 30,
    booking_search_timeout_sec: 300,
    match_radius_m: 3000,
    support_info: { phone: null, email: null, note: "PLACEHOLDER — add real support contact details before launch" },
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.systemSetting.upsert({ where: { key }, update: {}, create: { key, value: value as object } });
  }
  console.log(`Seeded operating area ${area.name}, demo fares and settings.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
