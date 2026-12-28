-- CreateTable
CREATE TABLE "lag_records" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "run" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "motion" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "top" TEXT,
    "pants" TEXT,
    "numbers" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lag_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lag_records_run_motion_key" ON "lag_records"("run", "motion");
