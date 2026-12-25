-- AlterTable
ALTER TABLE "cart_items" ADD COLUMN     "guest_id" UUID,
ALTER COLUMN "user_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "guests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "guests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "guests_token_hash_key" ON "guests"("token_hash");

-- CreateIndex
CREATE INDEX "guests_expires_at_idx" ON "guests"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_guest_id_variant_id_hem_cut_cm_key" ON "cart_items"("guest_id", "variant_id", "hem_cut_cm");

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 장바구니의 주인은 회원이나 로그인하지 않은 손님 중 꼭 하나
ALTER TABLE "cart_items"
  ADD CONSTRAINT "cart_items_owner" CHECK (num_nonnulls("user_id", "guest_id") = 1);
