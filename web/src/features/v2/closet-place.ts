import { useRouter, useSearchParams } from "next/navigation";
import { type ClosetKind, closetKinds, type ClosetTab, closetTabs } from "./sample-closet";

const windows = ["chat", "bag", "exit", "photo"] as const;
export type ClosetWindow = (typeof windows)[number];

/** 보는 목록, AR 거울, 열린 창을 주소에 적는다. 새로고침해도 그대로이고, 브라우저의 뒤로 가기는 창만 닫는다. */
export function useClosetPlace() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab");
  // 옷장에 들어온 뒤 창을 열어 쌓인 수. 창을 닫거나 옷장에서 나갈 때 이만큼 되돌아간다.
  const depth = () => (window.history.state as { closetDepth?: number } | null)?.closetDepth ?? 0;
  const address = (values: Record<string, string | null>) => {
    const url = new URL(window.location.href);
    for (const [name, value] of Object.entries(values)) { if (value === null) url.searchParams.delete(name); else url.searchParams.set(name, value); }
    return url;
  };
  const change = (values: Record<string, string | null>) => window.history.replaceState({ closetDepth: depth() }, "", address(values));
  const picks = params.get("picks");
  return {
    /** 껄룩이가 비슷한 옷을 골라 준 코디의 번호. 다른 목록을 봐도 남고, 다시 추천받으면 바뀐다. */
    picks,
    tab: tab !== null && tab in closetTabs ? (tab as ClosetTab) : tab === "similar" && picks !== null ? "similar" as const : undefined,
    kind: closetKinds.find((kind) => kind === params.get("kind")),
    isMirror: params.get("view") === "ar",
    open: windows.find((name) => name === params.get("open")),
    showTab: (next: ClosetTab | "similar" | null, kind: ClosetKind | null = null) => change({ tab: next, kind }),
    showMirror: (on: boolean) => change({ view: on ? "ar" : null }),
    /** 대화를 닫고 그 자리에 비슷한 옷을 꺼낸다. */
    showSimilar: (look: string) => change({ tab: "similar", picks: look, kind: null, open: null }),
    show: (name: ClosetWindow) => {
      if (params.has("open")) change({ open: name });
      else window.history.pushState({ closetDepth: depth() + 1 }, "", address({ open: name }));
    },
    close: () => { if (depth() > 0) window.history.back(); else change({ open: null }); },
    /** 옷장에 들어오기 전에 보던 화면으로 간다. 옷장을 바로 열었으면 홈으로 간다. */
    leave: () => {
      const steps = depth() + 1;
      if ((window.navigation?.currentEntry?.index ?? 0) >= steps) window.history.go(-steps);
      else router.replace("/v2");
    },
  };
}
