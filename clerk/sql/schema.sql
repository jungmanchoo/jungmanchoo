-- 동환 님 "DB 설계와 크롤링 현황"의 상품에 검색용 값을 붙인 표. 옷을 넣을 때마다 새로 만든다.
create extension if not exists vector;

drop table if exists search_products;
create table search_products (
  id          text primary key,
  name        text not null,
  brand       text not null,
  target      text not null,            -- 남성, 여성, 유니섹스, 키즈
  price       integer not null,         -- 지금 파는 값(원)
  material    text not null default '',
  -- 아래 네 칸은 크롤링 결과에 없다. 상품을 올릴 때 언어 모델이 사진과 글을 보고 한 번 채운다.
  kind        text not null,            -- pants, skirt, top, outer, dress
  type        text not null,            -- 슬랙스, 니트 ...
  colors      text[] not null,          -- 색 묶음(black, gray ...)
  description text not null default '',
  sold_out    boolean not null default false,
  from_shop   boolean not null default false,  -- 쇼핑몰에서 받아 넣은 옷(garments/sync.ts). 사람이 넣은 옷이면 false
  color_names text[] not null default '{}',  -- 판매자가 적은 색 이름
  facts       jsonb not null default '{}',
  sizes       jsonb not null default '[]',   -- 없는 치수는 null
  words       tsvector not null,        -- 두 글자씩 자른 낱말
  meaning     vector(1024)              -- 글의 뜻을 나타내는 숫자
);
create index on search_products using gin (words);
create index on search_products (kind, price);
-- 쇼핑몰에 달린 후기를 옷마다 간추린 표(garments/reviews.ts). 옷을 다시 넣어도 지우지 않는다.
create table if not exists review_digests (
  product_id text primary key,
  count      integer not null,
  stars      real not null,             -- 별점 평균
  fits       jsonb not null,            -- 작았다(small), 맞았다(right), 컸다(large)고 한 수
  lines      text[] not null,           -- 후기 글. 최근 것부터
  opinions   jsonb not null             -- 의견(search/opinions.ts)마다 그렇게 말한 후기의 수
);
