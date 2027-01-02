import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { autoNickname, myLook, type Post, posts } from "./sample-looklog";

/** 올린 내 룩. 사진은 예시 하나라서 고친 것만 남긴다. */
type MyPost = { text: string; tags: string[]; itemIds: string[] };
type State = {
  nickname: string;
  /** 처음 올릴 때 한 번만 닉네임을 확인한다. */
  isNicknameAsked: boolean;
  mine: MyPost | null;
  likes: string[];
  /** 목록 위에 한 번 보여 줄 알림. 지운 룩은 되돌릴 수 있게 함께 둔다. */
  news: { kind: "posted" } | { kind: "removed"; post: MyPost } | null;
};

/** 임시: 서버가 없어서 올린 룩, 닉네임, 좋아요를 이 탭에만 둔다. 룩로그를 서버에 이을 때 지운다. */
export const useLooklog = create<State>()(persist((): State => ({ nickname: autoNickname, isNicknameAsked: false, mine: null, likes: [], news: null }), {
  name: "v2-looklog", storage: createJSONStorage(() => sessionStorage),
  partialize: ({ nickname, isNicknameAsked, mine, likes }) => ({ nickname, isNicknameAsked, mine, likes }),
}));

export const MY_ID = "me";
const toPost = ({ text, tags, itemIds }: MyPost, who: string): Post => ({ id: MY_ID, who, photo: myLook.photo, text, tags, likes: 0, items: myLook.items.filter(({ id }) => itemIds.includes(id)), daysAgo: 0, isMine: true });

export function usePosts(): Post[] {
  const { mine, nickname } = useLooklog();
  return mine ? [toPost(mine, nickname), ...posts] : posts;
}

export const addMine = (mine: MyPost) => useLooklog.setState({ mine, news: { kind: "posted" } });
export const removeMine = () => useLooklog.setState(({ mine, likes }) => ({ mine: null, likes: likes.filter((id) => id !== MY_ID), news: mine && { kind: "removed", post: mine } }));
export const restoreMine = (mine: MyPost) => useLooklog.setState({ mine });
export const saveNickname = (text: string) => useLooklog.setState({ nickname: text.trim() || autoNickname });
export const pressLike = (id: string) => useLooklog.setState(({ likes }) => ({ likes: likes.includes(id) ? likes.filter((other) => other !== id) : [...likes, id] }));
