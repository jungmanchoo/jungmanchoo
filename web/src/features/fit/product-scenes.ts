import type { Room } from "./scene";

/**
 * 상품 번호마다 어울리는 장소. 앞에 있는 것일수록 잘 어울린다.
 * 2026-12-29에 3D로 입혀 볼 수 있는 상품 23개의 대표 사진과 이름을 멀티모달 AI(Claude)에 보여 주고 한 번 분류한 결과다. 손님이 쓸 때 AI를 부르지 않는다.
 * 여기 없는 상품은 이름으로 짐작한다(scene.ts의 rules).
 */
export const productRooms: Record<string, Room[]> = {
  "01a2ac12-1347-7834-bfc2-f3accdb7c902": ["climb", "mountain"],
  "01a2ac12-1436-79c2-818f-e9a18632019a": ["mountain", "out"],
  "01a2ac12-33f7-708a-9561-c154b1751ccd": ["office", "interview", "wedding"],
  "01a2ac12-0121-7a65-9695-2895707fb097": ["cafe", "out"],
  "01a2ac12-1231-7d92-89ce-bb10290385cc": ["gym", "mountain", "out"],
  "01a2ac12-2ab7-7127-9c4e-085b5c3eea91": ["out", "cafe"],
  "01a2ac12-2b7a-7c1a-82d1-4b902ef20be9": ["gym", "out"],
  "01a2ac12-1f89-7f2c-b075-cbb7c8c29909": ["cafe", "out"],
  "01a2ac12-2100-79ef-8734-998ae508b97f": ["out", "gym"],
  "01a2ac12-21a6-7b18-a0ca-b506f22b4ac1": ["gym", "out"],
  "01a2ac12-0238-7029-a747-a190c4e44197": ["cafe", "runway"],
  "01a2ac12-3b8a-754d-8d3d-ba735cca3bed": ["out"],
  "01a2ac12-17b8-7741-802a-93ee6e0af999": ["gym", "mountain", "out"],
  "01a2ac12-3cba-7b12-923d-5828736d240b": ["office", "cafe"],
  "01a2ac12-1526-752d-88c1-d4e800082ce0": ["mountain", "out"],
  "01a2ac12-2a49-7fe4-b28a-80d9757d8050": ["out", "runway"],
  "01a2ac12-3c21-7580-ab2f-779c11866b31": ["cafe", "out"],
  "01a2ac12-3d7d-74ce-a674-3a6e7e5184c1": ["out"],
  "01a2ac12-3e3e-7c71-a5b3-7f332456f8a7": ["cafe", "out"],
  "01a2ac12-02fe-7263-9432-c327fe9f846d": ["cafe", "out"],
  "01a2ac12-3221-714b-b750-8f5a9746f0e3": ["office", "cafe"],
  "01a2ac12-3578-75b7-8ba5-1a7d1f9e6916": ["cafe", "out"],
  "01a2ac12-330b-799e-b75c-7e10b63740d5": ["out", "cafe"],
};
