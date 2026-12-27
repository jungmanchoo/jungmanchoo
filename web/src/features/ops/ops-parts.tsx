import type { ReactNode } from "react";

export const Card = ({ urgent, done, children }: { urgent?: boolean; done?: boolean; children: ReactNode }) => <li className={`rounded-xl border-2 p-5 ${done ? "border-stone-300" : urgent ? "border-ink bg-sunlight" : "border-ink"}`}>{children}</li>;
export const Actions = ({ children }: { children: ReactNode }) => <div className="mt-4 flex flex-wrap justify-end gap-2">{children}</div>;
export const Done = ({ text, onUndo }: { text: string; onUndo: () => void }) => <p className="mt-1"><b>{text}</b> <button type="button" onClick={onUndo} className="ml-2 min-h-11 underline underline-offset-4">되돌리기</button></p>;
