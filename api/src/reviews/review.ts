import type { Connection } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { ReviewFit } from "../generated/prisma/enums.js";

/** docs/api.md 5번의 Review */
export type Review = {
  id: string;
  product: { id: string; name: string };
  name: string;
  heightCm: number | null;
  size: string;
  stars: number;
  fit: ReviewFit;
  text: string;
  answer: string | null;
  mine: boolean;
  createdAt: string;
};

/** 후기는 로그인하지 않아도 보이므로 이름은 첫 글자만 남긴다. */
const hideName = (name: string) => {
  const [first = "", ...rest] = name;
  return first + "*".repeat(Math.max(1, rest.length));
};

/** 조건에 맞는 후기를 최근 것부터 읽는다. readerId는 지금 보는 회원 */
export async function readReviews(db: Connection, readerId: string | null, where: Prisma.ReviewWhereInput, take?: number): Promise<Review[]> {
  const rows = await db.review.findMany({
    where, take, orderBy: { id: "desc" },
    include: { user: { select: { name: true } }, product: { select: { name: true } }, orderItem: { select: { sizeLabel: true } } },
  });
  return rows.map(({ id, productId, product, userId, user, heightCm, orderItem, stars, fit, text, answer, createdAt }) => ({
    id, product: { id: productId, name: product.name }, name: hideName(user.name), heightCm, size: orderItem.sizeLabel, stars, fit, text, answer,
    mine: userId === readerId, createdAt: createdAt.toISOString(),
  }));
}
