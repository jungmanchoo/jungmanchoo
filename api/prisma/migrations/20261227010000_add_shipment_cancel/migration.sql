-- 판매자가 보내지 못하는 배송 한 건만 까닭을 적어 취소할 수 있게 한다.
ALTER TABLE "shipments" ADD COLUMN "canceled_at" TIMESTAMPTZ(3), ADD COLUMN "cancel_reason" TEXT;

-- 아래는 Prisma로 적을 수 없어 직접 쓴 규칙입니다. 잘못된 값이 들어오면 DB가 저장을 거절합니다.
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_cancel" CHECK (("canceled_at" IS NULL) = ("cancel_reason" IS NULL));
