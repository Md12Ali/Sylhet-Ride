-- Constraints Prisma's schema language cannot express.
-- Applied after `prisma migrate deploy` by `pnpm --filter @sylhet-ride/api db:constraints`.
-- Every statement is idempotent so it can be re-run safely.

-- A customer may have only ONE active booking at a time (stops duplicate bookings).
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_per_customer
  ON bookings ("customerId")
  WHERE status IN ('SEARCHING','DRIVER_ASSIGNED','DRIVER_ACCEPTED','DRIVER_ARRIVING','DRIVER_ARRIVED','TRIP_STARTED');

-- A driver may be on only ONE active booking at a time (stops double acceptance across rides).
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_per_driver
  ON bookings ("driverId")
  WHERE "driverId" IS NOT NULL
    AND status IN ('DRIVER_ASSIGNED','DRIVER_ACCEPTED','DRIVER_ARRIVING','DRIVER_ARRIVED','TRIP_STARTED');

-- Only one fare configuration may be active per operating area AND vehicle type (NULL area = default).
DROP INDEX IF EXISTS fare_config_one_active_per_area; -- older version without vehicle type
CREATE UNIQUE INDEX IF NOT EXISTS fare_config_one_active_per_area_vehicle
  ON fare_configurations (COALESCE("operatingAreaId", '00000000-0000-0000-0000-000000000000'::uuid), "vehicleType")
  WHERE "isActive";

DO $$ BEGIN
  ALTER TABLE reviews ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE bookings ADD CONSTRAINT bookings_fares_non_negative
    CHECK ("estimatedFarePoisha" >= 0 AND ("finalFarePoisha" IS NULL OR "finalFarePoisha" >= 0));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- A driver must be assigned once a booking is past searching (pre-booked rides have none yet).
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_driver_required_after_search;
ALTER TABLE bookings ADD CONSTRAINT bookings_driver_required_after_search
  CHECK (status IN ('SCHEDULED','SEARCHING','CANCELLED') OR "driverId" IS NOT NULL);

DO $$ BEGIN
  ALTER TABLE bookings ADD CONSTRAINT bookings_scheduled_has_time
    CHECK (status <> 'SCHEDULED' OR "scheduledFor" IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE fare_configurations ADD CONSTRAINT fare_config_values_valid
    CHECK ("baseFarePoisha" >= 0 AND "perKmPoisha" >= 0 AND "minimumFarePoisha" >= 0
           AND "waitingPerMinutePoisha" >= 0 AND "freeWaitingMinutes" >= 0
           AND "roundingStepPoisha" >= 1 AND "commissionBps" BETWEEN 0 AND 10000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE payments ADD CONSTRAINT payments_amount_non_negative CHECK ("amountPoisha" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE refunds ADD CONSTRAINT refunds_amount_positive CHECK ("amountPoisha" > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Audit logs are append-only: block UPDATE and DELETE.
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_no_update ON audit_logs;
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
