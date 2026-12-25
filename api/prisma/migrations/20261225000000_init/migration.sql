-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "taste" AS ENUM ('neat', 'easy', 'bold');

-- CreateEnum
CREATE TYPE "sex" AS ENUM ('female', 'male');

-- CreateEnum
CREATE TYPE "fit_preference" AS ENUM ('snug', 'relaxed', 'oversized');

-- CreateEnum
CREATE TYPE "body_part" AS ENUM ('shoulder', 'chest_girth', 'waist_girth', 'hip_girth', 'inseam');

-- CreateEnum
CREATE TYPE "body_source" AS ENUM ('tape', 'photo', 'estimated');

-- CreateEnum
CREATE TYPE "garment_kind" AS ENUM ('top', 'outer', 'pants', 'skirt', 'dress');

-- CreateEnum
CREATE TYPE "garment_part" AS ENUM ('length', 'shoulder', 'chest_flat', 'sleeve', 'waist_flat', 'hip_flat', 'thigh_flat', 'hem_flat', 'front_rise', 'back_rise', 'inseam');

-- CreateEnum
CREATE TYPE "color_family" AS ENUM ('black', 'gray', 'white', 'beige', 'brown', 'red', 'pink', 'khaki', 'blue', 'navy', 'yellow', 'green', 'purple');

-- CreateEnum
CREATE TYPE "product_status" AS ENUM ('review', 'fix', 'selling');

-- CreateEnum
CREATE TYPE "image_kind" AS ENUM ('front', 'back', 'worn', 'detail');

-- CreateEnum
CREATE TYPE "pay_way" AS ENUM ('card', 'bank', 'easy');

-- CreateEnum
CREATE TYPE "shipment_status" AS ENUM ('paid', 'preparing', 'shipped', 'delivered');

-- CreateEnum
CREATE TYPE "review_fit" AS ENUM ('small', 'right', 'large');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "taste" "taste",
    "personalized" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "body_profiles" (
    "user_id" UUID NOT NULL,
    "sex" "sex" NOT NULL,
    "height_cm" DOUBLE PRECISION NOT NULL,
    "weight_kg" DOUBLE PRECISION NOT NULL,
    "age" INTEGER NOT NULL,
    "preference" "fit_preference" NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "body_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "body_measurements" (
    "user_id" UUID NOT NULL,
    "part" "body_part" NOT NULL,
    "source" "body_source" NOT NULL,
    "cm" DOUBLE PRECISION NOT NULL,
    "measured_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "body_measurements_pkey" PRIMARY KEY ("user_id","part","source")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "brand_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "garment_kind" NOT NULL,
    "detail" TEXT NOT NULL DEFAULT 'plain',
    "price" INTEGER NOT NULL,
    "sale_price" INTEGER NOT NULL,
    "fabric" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "status" "product_status" NOT NULL DEFAULT 'review',
    "reserve_ship_date" DATE,
    "listed_at" TIMESTAMPTZ(3),
    "source_mall" TEXT,
    "source_product_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_colors" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "product_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "hex" TEXT NOT NULL,
    "family" "color_family" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_colors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_sizes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "product_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_sizes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "garment_measurements" (
    "size_id" UUID NOT NULL,
    "part" "garment_part" NOT NULL,
    "cm" DOUBLE PRECISION NOT NULL,
    "is_estimated" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "garment_measurements_pkey" PRIMARY KEY ("size_id","part")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "product_id" UUID NOT NULL,
    "color_id" UUID NOT NULL,
    "size_id" UUID NOT NULL,
    "stock" INTEGER,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "product_id" UUID NOT NULL,
    "color_id" UUID,
    "kind" "image_kind" NOT NULL,
    "url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wishes" (
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wishes_pkey" PRIMARY KEY ("user_id","product_id")
);

-- CreateTable
CREATE TABLE "product_views" (
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "viewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_views_pkey" PRIMARY KEY ("user_id","product_id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "hem_cut_cm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "checked" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "minus" INTEGER NOT NULL,
    "over" INTEGER NOT NULL DEFAULT 0,
    "needs_hem" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_coupons" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "coupon_id" UUID NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repair_shops" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,
    "extra_price" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "repair_shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "goods" INTEGER NOT NULL,
    "hems" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL,
    "shipping" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "pay_way" "pay_way" NOT NULL,
    "user_coupon_id" UUID,
    "repair_shop_id" UUID,
    "receiver_name" TEXT NOT NULL,
    "receiver_phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "address_detail" TEXT NOT NULL DEFAULT '',
    "memo" TEXT NOT NULL DEFAULT '',
    "ordered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceled_at" TIMESTAMPTZ(3),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "order_id" UUID NOT NULL,
    "brand_id" UUID NOT NULL,
    "status" "shipment_status" NOT NULL DEFAULT 'paid',
    "carrier" TEXT,
    "tracking_number" TEXT,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "shipment_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "color_name" TEXT NOT NULL,
    "color_hex" TEXT NOT NULL,
    "size_label" TEXT NOT NULL,
    "hem_cut_cm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "order_item_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "fit" "review_fit" NOT NULL,
    "text" TEXT NOT NULL,
    "answer" TEXT,
    "height_cm" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brands_name_key" ON "brands"("name");

-- CreateIndex
CREATE INDEX "products_brand_id_idx" ON "products"("brand_id");

-- CreateIndex
CREATE INDEX "products_status_listed_at_idx" ON "products"("status", "listed_at");

-- CreateIndex
CREATE UNIQUE INDEX "products_source_mall_source_product_id_key" ON "products"("source_mall", "source_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_colors_product_id_name_key" ON "product_colors"("product_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "product_colors_product_id_id_key" ON "product_colors"("product_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "product_sizes_product_id_label_key" ON "product_sizes"("product_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "product_sizes_product_id_id_key" ON "product_sizes"("product_id", "id");

-- CreateIndex
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_color_id_size_id_key" ON "product_variants"("color_id", "size_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_images_product_id_url_key" ON "product_images"("product_id", "url");

-- CreateIndex
CREATE INDEX "product_views_user_id_viewed_at_idx" ON "product_views"("user_id", "viewed_at");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_user_id_variant_id_hem_cut_cm_key" ON "cart_items"("user_id", "variant_id", "hem_cut_cm");

-- CreateIndex
CREATE UNIQUE INDEX "user_coupons_user_id_coupon_id_key" ON "user_coupons"("user_id", "coupon_id");

-- CreateIndex
CREATE INDEX "orders_user_id_ordered_at_idx" ON "orders"("user_id", "ordered_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_user_id_idempotency_key_key" ON "orders"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "shipments_brand_id_status_idx" ON "shipments"("brand_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_order_id_brand_id_key" ON "shipments"("order_id", "brand_id");

-- CreateIndex
CREATE INDEX "order_items_shipment_id_idx" ON "order_items"("shipment_id");

-- CreateIndex
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_order_item_id_key" ON "reviews"("order_item_id");

-- CreateIndex
CREATE INDEX "reviews_product_id_created_at_idx" ON "reviews"("product_id", "created_at");

-- AddForeignKey
ALTER TABLE "body_profiles" ADD CONSTRAINT "body_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "body_measurements" ADD CONSTRAINT "body_measurements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_colors" ADD CONSTRAINT "product_colors_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_sizes" ADD CONSTRAINT "product_sizes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "garment_measurements" ADD CONSTRAINT "garment_measurements_size_id_fkey" FOREIGN KEY ("size_id") REFERENCES "product_sizes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_color_id_fkey" FOREIGN KEY ("product_id", "color_id") REFERENCES "product_colors"("product_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_size_id_fkey" FOREIGN KEY ("product_id", "size_id") REFERENCES "product_sizes"("product_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_color_id_fkey" FOREIGN KEY ("color_id") REFERENCES "product_colors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_views" ADD CONSTRAINT "product_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_views" ADD CONSTRAINT "product_views_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_coupons" ADD CONSTRAINT "user_coupons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_coupons" ADD CONSTRAINT "user_coupons_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_coupon_id_fkey" FOREIGN KEY ("user_coupon_id") REFERENCES "user_coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_repair_shop_id_fkey" FOREIGN KEY ("repair_shop_id") REFERENCES "repair_shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 아래는 Prisma로 적을 수 없어 직접 쓴 규칙입니다. 잘못된 값이 들어오면 DB가 저장을 거절합니다.
ALTER TABLE "body_profiles"
  ADD CONSTRAINT "body_profiles_range" CHECK ("height_cm" BETWEEN 50 AND 250 AND "weight_kg" BETWEEN 10 AND 300 AND "age" BETWEEN 0 AND 120);
ALTER TABLE "body_measurements"
  ADD CONSTRAINT "body_measurements_cm" CHECK ("cm" > 0 AND "cm" < 300);
ALTER TABLE "products"
  ADD CONSTRAINT "products_price" CHECK ("price" >= 0 AND "sale_price" BETWEEN 0 AND "price"),
  ADD CONSTRAINT "products_listed" CHECK ("status" <> 'selling' OR "listed_at" IS NOT NULL),
  ADD CONSTRAINT "products_source" CHECK (("source_mall" IS NULL) = ("source_product_id" IS NULL));
ALTER TABLE "product_colors"
  ADD CONSTRAINT "product_colors_hex" CHECK ("hex" ~ '^#[0-9a-f]{6}$');
ALTER TABLE "garment_measurements"
  ADD CONSTRAINT "garment_measurements_cm" CHECK ("cm" > 0 AND "cm" < 300);
ALTER TABLE "product_variants"
  ADD CONSTRAINT "product_variants_stock" CHECK ("stock" >= 0);
ALTER TABLE "cart_items"
  ADD CONSTRAINT "cart_items_quantity" CHECK ("quantity" > 0),
  ADD CONSTRAINT "cart_items_hem" CHECK ("hem_cut_cm" >= 0);
ALTER TABLE "coupons"
  ADD CONSTRAINT "coupons_amount" CHECK ("minus" > 0 AND "over" >= 0);
ALTER TABLE "repair_shops"
  ADD CONSTRAINT "repair_shops_price" CHECK ("extra_price" >= 0 AND "days" > 0 AND "stars" BETWEEN 1 AND 5);
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_amount" CHECK ("goods" >= 0 AND "hems" >= 0 AND "discount" >= 0 AND "shipping" >= 0 AND "total" >= 0),
  ADD CONSTRAINT "orders_total" CHECK ("total" = "goods" + "hems" + "shipping" - "discount");
ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_amount" CHECK ("quantity" > 0 AND "price" >= 0 AND "hem_cut_cm" >= 0);
ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_stars" CHECK ("stars" BETWEEN 1 AND 5);

-- 쿠폰 하나는 취소하지 않은 주문 하나에만 쓸 수 있습니다.
CREATE UNIQUE INDEX "orders_user_coupon_once" ON "orders" ("user_coupon_id") WHERE "canceled_at" IS NULL;
