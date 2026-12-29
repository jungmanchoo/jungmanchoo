import { redirect } from "next/navigation";

/** 옛 주소. 3D 피팅룸이 하던 일은 옷장이 한다. */
export default function Page() {
  redirect("/closet?list=wearable");
}
