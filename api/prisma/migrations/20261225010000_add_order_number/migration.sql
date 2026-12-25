-- 순번은 DB가 하나씩 나눠 주므로 동시에 주문해도 겹치지 않습니다. 실패한 주문이 있으면 번호가 건너뛸 수 있습니다.
CREATE SEQUENCE "order_number_seq";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "order_number" TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'Asia/Seoul', 'YYYYMMDD') || '-' || to_char(nextval('order_number_seq'), 'FM999999990000');
ALTER SEQUENCE "order_number_seq" OWNED BY "orders"."order_number";

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
