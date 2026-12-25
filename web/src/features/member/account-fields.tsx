import type { LoginInput } from "@/api/contract";

export type AccountErrors = Partial<Record<keyof LoginInput, string>>;
/** 가입할 때만 본다. 서버도 같은 기준으로 다시 본다(docs/api.md 2번). */
export const checkAccount = ({ email, password }: LoginInput): AccountErrors => ({
  ...(/^\S+@\S+\.\S+$/.test(email.trim()) ? {} : { email: "이메일을 끝까지 적어 주세요." }),
  ...(password.length >= 8 ? {} : { password: "8자부터 쓸 수 있어요." }),
});

/** 이메일과 비밀번호 칸. isNew를 켜면 브라우저가 새 비밀번호를 권한다. */
export function AccountFields({ value, errors = {}, isNew, onChange }: { value: LoginInput; errors?: AccountErrors; isNew?: boolean; onChange: (value: LoginInput) => void }) {
  const field = (key: keyof LoginInput, label: string, type: string, autoComplete: string, maxLength: number) => (
    <label htmlFor={`account-${key}`} className="block font-bold">{label}
      <input id={`account-${key}`} name={key} type={type} autoComplete={autoComplete} autoCapitalize="none" maxLength={maxLength} value={value[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `account-${key}-error` : undefined}
        onChange={(event) => onChange({ ...value, [key]: event.target.value })} className="field mt-2 aria-invalid:!border-alert" />
      {errors[key] && <span id={`account-${key}-error`} className="error">{errors[key]}</span>}
    </label>
  );
  return <>{field("email", "이메일", "email", isNew ? "email" : "username", 254)}{field("password", "비밀번호", "password", isNew ? "new-password" : "current-password", 100)}</>;
}
