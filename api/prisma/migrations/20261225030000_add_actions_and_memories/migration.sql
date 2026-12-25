-- CreateEnum
CREATE TYPE "product_action_kind" AS ENUM ('view', 'try', 'cart', 'buy', 'return');

-- CreateTable
CREATE TABLE "product_actions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "action" "product_action_kind" NOT NULL,
    "size_label" TEXT,
    "color_name" TEXT,
    "hem_cut_cm" DOUBLE PRECISION,
    "order_item_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memories" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "likes" BOOLEAN NOT NULL,
    "conditions" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_actions_user_id_created_at_idx" ON "product_actions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "product_actions_product_id_action_created_at_idx" ON "product_actions"("product_id", "action", "created_at");

-- CreateIndex
CREATE INDEX "product_actions_order_item_id_idx" ON "product_actions"("order_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "memories_user_id_text_key" ON "memories"("user_id", "text");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_product_id_id_key" ON "order_items"("product_id", "id");

-- CreateIndex
CREATE INDEX "products_updated_at_id_idx" ON "products"("updated_at", "id");

-- AddForeignKey
ALTER TABLE "product_actions" ADD CONSTRAINT "product_actions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_actions" ADD CONSTRAINT "product_actions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_actions" ADD CONSTRAINT "product_actions_product_id_order_item_id_fkey" FOREIGN KEY ("product_id", "order_item_id") REFERENCES "order_items"("product_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memories" ADD CONSTRAINT "memories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 아래는 Prisma로 적을 수 없어 직접 쓴 규칙입니다. 잘못된 값이 들어오면 DB가 저장을 거절합니다.
ALTER TABLE "product_actions"
  ADD CONSTRAINT "product_actions_order" CHECK (("order_item_id" IS NOT NULL) = ("action" IN ('buy', 'return'))),
  ADD CONSTRAINT "product_actions_hem" CHECK ("hem_cut_cm" >= 0);
ALTER TABLE "memories"
  -- 길이를 막지 않으면 긴 한글을 비교하느라 DB가 멈출 수 있습니다.
  ADD CONSTRAINT "memories_text" CHECK (char_length("text") <= 100 AND btrim("text") <> ''),
  ADD CONSTRAINT "memories_conditions" CHECK (jsonb_typeof("conditions") = 'object');

-- 주문한 옷 하나에 산 기록은 하나입니다. 같은 요청을 두 번 처리해도 점수가 두 번 오르지 않습니다.
CREATE UNIQUE INDEX "product_actions_buy_once" ON "product_actions" ("order_item_id") WHERE "action" = 'buy';

-- 옷이나 옷에 딸린 표가 바뀌면 DB가 products.updated_at을 고칩니다. 서버가 빠뜨리거나 SQL로 직접 고쳐도 시각이 남습니다.
-- now()는 트랜잭션을 시작한 시각이라, 실제로 고친 시각인 clock_timestamp()를 씁니다.
CREATE FUNCTION set_product_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW IS DISTINCT FROM OLD THEN
    NEW.updated_at := clock_timestamp();
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION touch_product() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  changed record := COALESCE(NEW, OLD);
  target uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN
    RETURN NULL;
  END IF;
  IF TG_TABLE_NAME = 'garment_measurements' THEN
    SELECT product_id INTO target FROM product_sizes WHERE id = changed.size_id;
  ELSE
    target := changed.product_id;
  END IF;
  UPDATE products SET updated_at = clock_timestamp() WHERE id = target;
  RETURN NULL;
END $$;

CREATE TRIGGER "products_updated_at" BEFORE INSERT OR UPDATE ON "products"
  FOR EACH ROW EXECUTE FUNCTION set_product_updated_at();
CREATE TRIGGER "product_colors_touch" AFTER INSERT OR UPDATE OR DELETE ON "product_colors"
  FOR EACH ROW EXECUTE FUNCTION touch_product();
CREATE TRIGGER "product_sizes_touch" AFTER INSERT OR UPDATE OR DELETE ON "product_sizes"
  FOR EACH ROW EXECUTE FUNCTION touch_product();
CREATE TRIGGER "garment_measurements_touch" AFTER INSERT OR UPDATE OR DELETE ON "garment_measurements"
  FOR EACH ROW EXECUTE FUNCTION touch_product();
CREATE TRIGGER "product_images_touch" AFTER INSERT OR UPDATE OR DELETE ON "product_images"
  FOR EACH ROW EXECUTE FUNCTION touch_product();
CREATE TRIGGER "product_variants_touch" AFTER INSERT OR UPDATE OR DELETE ON "product_variants"
  FOR EACH ROW EXECUTE FUNCTION touch_product();
