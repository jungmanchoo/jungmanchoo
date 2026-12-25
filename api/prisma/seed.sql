-- 내 컴퓨터의 DB에 넣는 연습 값입니다. 사람, 가게, 옷은 모두 지어냈습니다. 여러 번 실행해도 줄이 늘지 않습니다.
-- 번호를 외우기 쉽게 끝자리만 다르게 적었습니다. 실제 번호는 DB가 만듭니다.
BEGIN;

-- 세 사람 모두 비밀번호는 local-only입니다. 아래 긴 값은 그 비밀번호를 바꾼 값입니다.
INSERT INTO users (id, name, taste, email, password_hash)
SELECT v.id::uuid, v.name, v.taste::taste, v.email, 'scrypt:00112233445566778899aabbccddeeff:e1be43ddd9f51794dd06990109069acc2aa5323f5a9f709687616d07d281a1b6'
FROM (VALUES
  ('00000000-0000-7000-8000-000000000001', '민준', 'neat', 'minjun@example.com'),
  ('00000000-0000-7000-8000-000000000002', '하린', NULL, 'harin@example.com'),
  ('00000000-0000-7000-8000-000000000003', '운영자', NULL, 'operator@example.com')
) AS v (id, name, taste, email)
ON CONFLICT (id) DO UPDATE SET email = excluded.email, password_hash = excluded.password_hash;

UPDATE users SET role = 'operator' WHERE id = '00000000-0000-7000-8000-000000000003';

-- 민준은 체형을 넣었고, 하린은 건너뛰었습니다. 민준의 허리만 줄자로 쟀습니다.
INSERT INTO body_profiles (user_id, sex, height_cm, weight_kg, age, preference) VALUES
  ('00000000-0000-7000-8000-000000000001', 'male', 176, 70, 27, 'snug')
ON CONFLICT DO NOTHING;
INSERT INTO body_measurements (user_id, part, source, cm) VALUES
  ('00000000-0000-7000-8000-000000000001', 'shoulder', 'estimated', 45),
  ('00000000-0000-7000-8000-000000000001', 'chest_girth', 'estimated', 96),
  ('00000000-0000-7000-8000-000000000001', 'waist_girth', 'estimated', 78),
  ('00000000-0000-7000-8000-000000000001', 'waist_girth', 'tape', 80),
  ('00000000-0000-7000-8000-000000000001', 'hip_girth', 'estimated', 97),
  ('00000000-0000-7000-8000-000000000001', 'inseam', 'estimated', 79)
ON CONFLICT DO NOTHING;

INSERT INTO brands (id, name) VALUES
  ('00000000-0000-7000-8000-000000000011', '느린오후'),
  ('00000000-0000-7000-8000-000000000012', '달밤옷방')
ON CONFLICT DO NOTHING;

INSERT INTO products (id, brand_id, name, kind, gender, detail, price, sale_price, fabric, note, status, listed_at) VALUES
  ('00000000-0000-7000-8000-000000000021', '00000000-0000-7000-8000-000000000011', '일자 슬랙스', 'pants', 'unisex', 'crease', 39000, 39000,
   '폴리에스터 68%, 레이온 28%, 스판 4%', '앞주름을 잡아 다리 선이 곧게 떨어지는 바지예요.', 'selling', '2026-12-25T00:00:00Z'),
  ('00000000-0000-7000-8000-000000000022', '00000000-0000-7000-8000-000000000012', '셔츠 재킷', 'outer', 'unisex', 'jacket', 59000, 53100,
   '면 100%', '셔츠처럼 가볍게 걸치는 겉옷이에요.', 'selling', '2026-12-22T00:00:00Z')
ON CONFLICT DO NOTHING;

INSERT INTO product_colors (product_id, name, hex, family, sort_order) VALUES
  ('00000000-0000-7000-8000-000000000021', '차콜', '#6c6e74', 'gray', 0),
  ('00000000-0000-7000-8000-000000000021', '블랙', '#3a3a3e', 'black', 1),
  ('00000000-0000-7000-8000-000000000022', '카멜', '#a87b51', 'brown', 0)
ON CONFLICT DO NOTHING;

INSERT INTO product_sizes (product_id, label, sort_order)
SELECT p.id, s.label, s.sort_order
FROM products p CROSS JOIN (VALUES ('S', 0), ('M', 1), ('L', 2)) AS s (label, sort_order)
WHERE p.id IN ('00000000-0000-7000-8000-000000000021', '00000000-0000-7000-8000-000000000022')
ON CONFLICT DO NOTHING;

-- M 치수에서 한 사이즈마다 step만큼 커집니다.
INSERT INTO garment_measurements (size_id, part, cm)
SELECT s.id, m.part::garment_part, m.medium + (s.sort_order - 1) * m.step
FROM product_sizes s JOIN (VALUES
  ('00000000-0000-7000-8000-000000000021'::uuid, 'waist_flat', 40, 3),
  ('00000000-0000-7000-8000-000000000021', 'hip_flat', 51.5, 2.5),
  ('00000000-0000-7000-8000-000000000021', 'hem_flat', 20, 0.8),
  ('00000000-0000-7000-8000-000000000021', 'inseam', 83, 0.5),
  ('00000000-0000-7000-8000-000000000022', 'shoulder', 48, 1.5),
  ('00000000-0000-7000-8000-000000000022', 'chest_flat', 57, 2.5),
  ('00000000-0000-7000-8000-000000000022', 'length', 70, 1.5),
  ('00000000-0000-7000-8000-000000000022', 'sleeve', 61, 1)
) AS m (product_id, part, medium, step) ON m.product_id = s.product_id
ON CONFLICT DO NOTHING;

-- 색과 사이즈의 모든 조합을 만듭니다. 블랙 M은 품절입니다.
INSERT INTO product_variants (product_id, color_id, size_id, stock)
SELECT c.product_id, c.id, s.id, CASE WHEN c.name = '블랙' AND s.label = 'M' THEN 0 ELSE 10 END
FROM product_colors c JOIN product_sizes s ON s.product_id = c.product_id
WHERE c.product_id IN ('00000000-0000-7000-8000-000000000021', '00000000-0000-7000-8000-000000000022')
ON CONFLICT DO NOTHING;

-- 민준의 장바구니에 차콜 M을 밑단 4cm 줄여서 담아 둡니다.
INSERT INTO cart_items (user_id, variant_id, hem_cut_cm)
SELECT '00000000-0000-7000-8000-000000000001', v.id, 4
FROM product_variants v JOIN product_colors c ON c.id = v.color_id JOIN product_sizes s ON s.id = v.size_id
WHERE v.product_id = '00000000-0000-7000-8000-000000000021' AND c.name = '차콜' AND s.label = 'M'
ON CONFLICT DO NOTHING;

INSERT INTO coupons (id, name, minus, over, needs_hem) VALUES
  ('00000000-0000-7000-8000-000000000031', '첫 주문 5,000원', 5000, 30000, false),
  ('00000000-0000-7000-8000-000000000032', '수선비 무료', 3000, 0, true)
ON CONFLICT DO NOTHING;
INSERT INTO user_coupons (user_id, coupon_id) VALUES
  ('00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000031')
ON CONFLICT DO NOTHING;
INSERT INTO repair_shops (id, name, stars, days, extra_price) VALUES
  ('00000000-0000-7000-8000-000000000041', '동네바늘', 5, 2, 0),
  ('00000000-0000-7000-8000-000000000042', '고운수선', 4, 1, 2000)
ON CONFLICT DO NOTHING;

-- 민준은 일자 슬랙스를 보고 입어 봤고, 껄룩이에게 치마는 안 입는다고 기억해 달라고 했습니다.
INSERT INTO product_actions (id, user_id, product_id, action, size_label, color_name, hem_cut_cm) VALUES
  ('00000000-0000-7000-8000-000000000051', '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000021', 'view', NULL, NULL, NULL),
  ('00000000-0000-7000-8000-000000000052', '00000000-0000-7000-8000-000000000001', '00000000-0000-7000-8000-000000000021', 'try', 'M', '차콜', 4)
ON CONFLICT DO NOTHING;
INSERT INTO memories (user_id, text, likes, conditions) VALUES
  ('00000000-0000-7000-8000-000000000001', '치마는 안 입어요', false, '{"kinds": ["skirt"]}')
ON CONFLICT DO NOTHING;

COMMIT;
