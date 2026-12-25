import { SERVER } from "@/api/server";

/** 개인정보를 암호화하는 방식을 정할 때까지, 적은 값이 서버에 저장되는 칸 앞에 붙인다. 정하면 지운다. */
export const NoRealInfo = ({ children }: { children: string }) => SERVER ? <p className="rounded-xl bg-sunlight px-4 py-3 font-bold">지금은 체험 중이에요. {children} 적지 마세요.</p> : null;
