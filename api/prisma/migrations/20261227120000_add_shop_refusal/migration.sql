-- 운영자가 입점을 거절하고, 판매자가 한 번 다시 신청할 수 있게 한다.
ALTER TYPE "shop_status" ADD VALUE 'refused';

ALTER TABLE "brands" ADD COLUMN "reapplied_at" TIMESTAMPTZ(3);
