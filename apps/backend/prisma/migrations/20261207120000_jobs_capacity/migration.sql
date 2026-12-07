-- Capacity per size, reminder runs in the database, job leases and the login lock
-- shared by all backend replicas.

ALTER TABLE "product_sizes" ADD COLUMN "maxQuantity" INTEGER;

CREATE TABLE "reminder_runs" (
    "id" SERIAL NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "userId" INTEGER,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "stopReason" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "reminder_runs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "reminder_runs_campaignId_idx" ON "reminder_runs"("campaignId");
-- At most one unfinished run per campaign (not expressible in schema.prisma).
CREATE UNIQUE INDEX "reminder_runs_one_open" ON "reminder_runs"("campaignId") WHERE "finishedAt" IS NULL;

CREATE TABLE "job_leases" (
    "name" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "lockedUntil" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_leases_pkey" PRIMARY KEY ("name")
);

CREATE TABLE "login_throttles" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),

    CONSTRAINT "login_throttles_pkey" PRIMARY KEY ("key")
);
