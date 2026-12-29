-- CreateTable
CREATE TABLE "repair_reviews" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "order_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "repair_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "repair_reviews_order_id_key" ON "repair_reviews"("order_id");

-- AddForeignKey
ALTER TABLE "repair_reviews" ADD CONSTRAINT "repair_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 아래는 Prisma로 적을 수 없어 직접 쓴 규칙입니다.
ALTER TABLE "repair_reviews"
  ADD CONSTRAINT "repair_reviews_stars" CHECK ("stars" BETWEEN 1 AND 5);
