-- CreateEnum
CREATE TYPE "garment_gender" AS ENUM ('female', 'male', 'unisex');

-- DropForeignKey
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_variant_id_fkey";

-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_user_coupon_id_fkey";

-- DropForeignKey
ALTER TABLE "product_images" DROP CONSTRAINT "product_images_color_id_fkey";

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "gender" "garment_gender";

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_product_id_id_key" ON "product_variants"("product_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "user_coupons_user_id_id_key" ON "user_coupons"("user_id", "id");

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_color_id_fkey" FOREIGN KEY ("product_id", "color_id") REFERENCES "product_colors"("product_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_user_coupon_id_fkey" FOREIGN KEY ("user_id", "user_coupon_id") REFERENCES "user_coupons"("user_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_variant_id_fkey" FOREIGN KEY ("product_id", "variant_id") REFERENCES "product_variants"("product_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

