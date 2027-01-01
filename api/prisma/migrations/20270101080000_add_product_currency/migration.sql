-- AlterTable
ALTER TABLE "products" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'KRW';

-- 화면, 주문, 껄룩이가 모두 가격을 원으로 읽습니다. 다른 돈을 다루게 만들기 전에는 원화가 아닌 옷을 팔지 못하게 막습니다.
ALTER TABLE "products"
  ADD CONSTRAINT "products_currency" CHECK ("currency" ~ '^[A-Z]{3}$' AND ("currency" = 'KRW' OR "status" <> 'selling'));
