import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readCrawl, readPhotos } from "./from-crawl.js";
import { typeRules } from "../search/words.js";
import { problemOf } from "./load.js";

const folder = mkdtempSync(join(tmpdir(), "crawl-"));
const file = join(folder, "crawl.db");
const otherFile = join(folder, "no-sizes.db");
const products = "create table products (mall text, id text, name text, price integer, sale_price integer, tab text, category text, material text, thickness text, stretch text, lining text, status text, waist_banding text, estimated text)";

beforeAll(() => {
  const db = new DatabaseSync(file);
  db.exec(`${products};
    insert into products values ('몰', '1', '[아무개착용] 와이드 슬랙스 블랙', 50000, 39000, '남성', null, '면 100%', null, '있음', null, '페이지 있음', '전체', 'stretch_level,waist_banding');
    insert into products values ('몰', '2KHX', 'Tapered 알 수 없는 물건', 10000, null, null, null, null, null, null, null, '목록 밖', '없음', null);
    create table size_table (mall text, product_id text, size text, part text, cm real, measure text, estimated text);
    insert into size_table values
      ('몰','1','L','허리',42,'단면','measure'), ('몰','1','S','허리 둘레',76,null,null), ('몰','1','S','힙둘레',101,'둘레',null), ('몰','1','S','밑단',20,null,null),
      ('몰','1','S','총장',100.5,null,null), ('몰','1','S','밑위',30,null,null), ('몰','1','S','앞밑위',28.2,null,null), ('몰','1','S','허벅지',30,'단면',null),
      ('몰','1','L','총장',102,null,null), ('몰','1','S','어깨너비',45,null,null),
      ('몰','2KHX','S','총장',60,null,null), ('몰','2KHX','2XL','총장',68,null,null), ('몰','2KHX','M(30)','총장',62,null,null), ('몰','2KHX','WL','총장',64,null,null), ('몰','2KHX','XL','총장',66,null,null), ('몰','2KHX','XXXL','총장',70,null,null), ('몰','2KHX','XS','총장',58,null,null);`);
  db.close();
  const other = new DatabaseSync(otherFile);
  other.exec(`${products}; create table photos (url text)`);
  other.close();
});
afterAll(() => rmSync(folder, { recursive: true }));

const empty = { waistFlatCm: null, hipFlatCm: null, hemFlatCm: null, inseamCm: null, shoulderCm: null, chestFlatCm: null, lengthCm: null, sleeveCm: null };

describe("readCrawl", () => {
  it("크롤링한 줄을 옷으로 바꾼다", () => {
    const [pants, unknown] = readCrawl(file, readPhotos({ "몰:1": { colors: ["gray"], mood: "단정한", fit: "넉넉한", when: ["출근", "면접"], detail: "주름" } }));
    expect(pants).toEqual({
      id: "몰:1", name: "와이드 슬랙스 블랙", brand: "몰", target: "남성", price: 39000, kind: "pants", type: "슬랙스", colors: ["black", "gray"], colorNames: [],
      material: "면 100%", description: "단정한 느낌, 넉넉한 옷, 주름. 출근, 면접에 어울림, 신축성 있음", soldOut: false, facts: { material: "면 100%", stretch: "있음", waistBanding: "전체 (사진을 보고 짐작함)" },
      sizes: [
        { ...empty, size: "S", inseamIsEstimate: true, waistFlatCm: 38, hipFlatCm: 50.5, lengthCm: 100.5, inseamCm: 72.3, shoulderCm: 45 },
        { ...empty, size: "L", inseamIsEstimate: false, waistFlatCm: 42, lengthCm: 102, guessed: ["waistFlatCm"] },
      ],
    });
    expect(unknown).toMatchObject({ id: "몰:2KHX", kind: "", type: "", colors: ["khaki"], target: "유니섹스", price: 10000, facts: { waistBanding: "없음" }, soldOut: true });
    expect(unknown!.sizes.map(({ size }) => size)).toEqual(["XS", "S", "M(30)", "WL", "XL", "2XL", "XXXL"]);
    expect(problemOf(unknown!)).toBe("종류를 알 수 없음");
  });

  it.each([["옥스포드 버튼다운 셔츠", "셔츠"], ["Dress Shirt White", "셔츠"], ["버튼다운 원피스", "원피스"], ["Button-Down Shirt Dress", "원피스"], ["버튼 다운 스커트", "스커트"], ["로고 스웨트셔츠", "맨투맨"], ["Logo T-Shirt", "긴팔티"], ["덕다운 점퍼", "패딩"], ["RIBBED KNIT DRESS", "원피스"]])("%s는 %s", (name, type) => {
    expect(typeRules.find(([word]) => word.test(name))?.[1]).toBe(type);
  });

  it("치수표가 없으면 있는 표를 알린다", () => {
    expect(() => readCrawl(otherFile)).toThrow("치수표(product_id, size, part, cm 칸)를 찾지 못했습니다. 있는 표: products, photos");
  });

  it("사진 값이 틀리면 어느 옷인지 알린다", () => {
    expect(() => readPhotos({ "몰:1": { colors: ["금색"] } })).toThrow("몰:1");
    expect(() => readPhotos([])).toThrow("사진 값 파일");
  });
});
