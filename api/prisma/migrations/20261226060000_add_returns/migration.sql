-- CreateEnum
CREATE TYPE "return_reason" AS ENUM ('misfit', 'changed', 'defect', 'wrong');

-- CreateEnum
CREATE TYPE "return_status" AS ENUM ('asked', 'question', 'accepted');

-- CreateTable
CREATE TABLE "return_requests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "order_item_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" "return_reason" NOT NULL,
    "misfit" TEXT,
    "tried_fit" TEXT,
    "status" "return_status" NOT NULL DEFAULT 'asked',
    "question" TEXT,
    "answer" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "return_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "return_requests_order_item_id_idx" ON "return_requests"("order_item_id");

-- AddForeignKey
ALTER TABLE "return_requests" ADD CONSTRAINT "return_requests_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 아래는 Prisma로 적을 수 없어 직접 쓴 규칙입니다. 잘못된 값이 들어오면 DB가 저장을 거절합니다.
ALTER TABLE "return_requests"
  ADD CONSTRAINT "return_requests_quantity" CHECK ("quantity" > 0),
  ADD CONSTRAINT "return_requests_misfit" CHECK ("misfit" IS NULL OR "reason" = 'misfit'),
  ADD CONSTRAINT "return_requests_question" CHECK ("status" <> 'question' OR "question" IS NOT NULL);
