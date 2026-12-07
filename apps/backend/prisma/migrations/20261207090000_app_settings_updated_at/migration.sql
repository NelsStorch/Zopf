-- Align app_settings with lib/settings.ts (column updated_at, timestamptz, default now()).
-- 20261205120000 created the column as "updatedAt" (timestamp without time zone), while the
-- app writes updated_at. Idempotent, so it works on both variants of the table.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'app_settings' AND column_name = 'updatedAt'
  ) THEN
    ALTER TABLE "app_settings" RENAME COLUMN "updatedAt" TO "updated_at";
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'app_settings' AND column_name = 'updated_at'
      AND data_type = 'timestamp without time zone'
  ) THEN
    ALTER TABLE "app_settings" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(6) USING "updated_at" AT TIME ZONE 'UTC';
  END IF;
END $$;

ALTER TABLE "app_settings" ALTER COLUMN "updated_at" SET DEFAULT now();
