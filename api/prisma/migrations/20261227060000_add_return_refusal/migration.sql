-- 판매자가 반품을 거절하고, 손님이 운영자에게 확인을 부탁할 수 있게 한다.
ALTER TYPE "return_status" ADD VALUE 'refused';
ALTER TYPE "return_status" ADD VALUE 'disputed';

ALTER TABLE "return_requests" ADD COLUMN "refusal" TEXT, ADD COLUMN "dispute" TEXT, ADD COLUMN "settled_at" TIMESTAMPTZ(3);
