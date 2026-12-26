import type { BodyPart } from "@/api/contract";
import { type BasicInfo, type Body, type Sex, estimateBody } from "@/features/fit/body";
import { Choices } from "@/features/shell/ui";

// 서버도 같은 범위로 다시 본다(docs/api.md 2번).
const limits = { heightCm: [130, 210], weightKg: [30, 180], age: [14, 100] } as const;
const fields = [
  { key: "heightCm", label: "키", unit: "cm" },
  { key: "weightKg", label: "몸무게", unit: "kg" },
  { key: "age", label: "나이", unit: "세" },
] as const;

/** 적는 중인 값. 숫자 칸은 비어 있을 수 있어서 글자로 둔다. */
export type BodyDraft = { sex: Sex | null; heightCm: string; weightKg: string; age: string };
export const emptyDraft: BodyDraft = { sex: null, heightCm: "", weightKg: "", age: "" };
export const draftOf = ({ sex, heightCm, weightKg, age }: BasicInfo): BodyDraft => ({ sex, heightCm: String(heightCm), weightKg: String(weightKg), age: String(age) });

const isValid = (draft: BodyDraft, key: keyof typeof limits) => {
  const value = Number(draft[key]);
  return draft[key] !== "" && value >= limits[key][0] && value <= limits[key][1];
};
/** 네 칸을 모두 맞게 적었을 때만 값을 준다. */
export const infoOf = (draft: BodyDraft): BasicInfo | null =>
  draft.sex && fields.every(({ key }) => isValid(draft, key)) ? { sex: draft.sex, heightCm: Number(draft.heightCm), weightKg: Number(draft.weightKg), age: Number(draft.age) } : null;

/** 치수를 새로 짐작한다. 직접 잰 치수는 그대로 둔다. */
export const bodyFrom = (info: BasicInfo, body: Body | null, measuredParts: BodyPart[]): Body =>
  ({ ...estimateBody(info), ...(body && Object.fromEntries(measuredParts.map((part) => [part, body[part]]))) });

/** 성별, 키, 몸무게, 나이 칸. showErrors를 켜면 잘못 적은 칸에 까닭을 보여 준다. */
export function BodyFields({ value, showErrors, onChange }: { value: BodyDraft; showErrors: boolean; onChange: (value: BodyDraft) => void }) {
  return (
    <div className="grid gap-6">
      <div>
        <Choices legend="성별" options={[{ value: "female", label: "여성" }, { value: "male", label: "남성" }]} value={value.sex} onChange={(sex) => onChange({ ...value, sex })} />
        {showErrors && !value.sex && <span className="error">성별을 골라 주세요.</span>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {fields.map(({ key, label, unit }) => (
          <label key={key} htmlFor={`body-${key}`} className="font-bold">{label}
            <span className="relative mt-2 block">
              <input id={`body-${key}`} inputMode="numeric" value={value[key]} onChange={(event) => onChange({ ...value, [key]: event.target.value.replace(key === "age" ? /\D/g : /[^\d.]/g, "").slice(0, 5) })} className="field pr-12" />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-normal text-stone-600">{unit}</span>
            </span>
            {showErrors && !isValid(value, key) && <span className="error">{limits[key][0]}에서 {limits[key][1]} 사이로 적어 주세요.</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
