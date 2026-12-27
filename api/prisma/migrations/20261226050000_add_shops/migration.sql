-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('member', 'operator');

-- CreateEnum
CREATE TYPE "shop_status" AS ENUM ('review', 'needsInfo', 'approved');

-- AlterTable
ALTER TABLE "brands" ADD COLUMN     "owner_id" UUID,
ADD COLUMN     "request_note" TEXT,
ADD COLUMN     "status" "shop_status" NOT NULL DEFAULT 'approved';

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "stock_taken" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "request_note" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" "user_role" NOT NULL DEFAULT 'member';

-- CreateIndex
CREATE UNIQUE INDEX "brands_owner_id_key" ON "brands"("owner_id");

-- AddForeignKey
ALTER TABLE "brands" ADD CONSTRAINT "brands_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 재고를 적는 주소가 생기기 전의 주문입니다. 지금 재고를 모르는 옷은 주문할 때도 몰랐으니 줄인 적이 없습니다.
UPDATE "order_items" SET "stock_taken" = false
FROM "product_variants" v WHERE v."id" = "order_items"."variant_id" AND v."stock" IS NULL;
