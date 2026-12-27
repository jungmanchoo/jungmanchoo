-- CreateTable
CREATE TABLE "search_counts" (
    "hour" TIMESTAMPTZ(3) NOT NULL,
    "word" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "search_counts_pkey" PRIMARY KEY ("hour","word")
);
