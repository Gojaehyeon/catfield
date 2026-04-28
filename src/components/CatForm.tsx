"use client";

import type { CatSex } from "@/lib/supabase";

type CatFormProps = {
  nickname: string;
  setNickname: (v: string) => void;
  sex: CatSex | null;
  setSex: (v: CatSex) => void;
  message: string;
  setMessage: (v: string) => void;
  disabled?: boolean;
};

const NICKNAME_MAX = 20;
const MESSAGE_MAX = 280;

export function CatForm({
  nickname,
  setNickname,
  sex,
  setSex,
  message,
  setMessage,
  disabled,
}: CatFormProps) {
  return (
    <div className="w-full md:w-1/2 flex flex-col gap-5">
      <Field label="별명 (선택)">
        <input
          type="text"
          placeholder="예: 코코"
          value={nickname}
          maxLength={NICKNAME_MAX}
          onChange={(e) => setNickname(e.target.value.slice(0, NICKNAME_MAX))}
          disabled={disabled}
          className="w-full px-4 py-2.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent disabled:bg-zinc-100"
        />
      </Field>

      <Field label="성별">
        <div
          role="radiogroup"
          aria-label="성별"
          className="flex gap-2"
        >
          <SexButton
            label="암컷"
            symbol="♀"
            selected={sex === "female"}
            disabled={disabled}
            color="rose"
            onClick={() => setSex("female")}
          />
          <SexButton
            label="수컷"
            symbol="♂"
            selected={sex === "male"}
            disabled={disabled}
            color="sky"
            onClick={() => setSex("male")}
          />
        </div>
      </Field>

      <Field label="메시지 (선택)">
        <textarea
          placeholder="방문자가 사진을 탭하면 표시됩니다."
          value={message}
          maxLength={MESSAGE_MAX}
          rows={4}
          onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX))}
          disabled={disabled}
          className="w-full px-4 py-3 rounded-lg border border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400 resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent disabled:bg-zinc-100"
        />
        <div className="text-right text-xs text-zinc-500 mt-1">
          {message.length} / {MESSAGE_MAX}
        </div>
      </Field>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-800">{label}</span>
      {children}
    </label>
  );
}

function SexButton({
  label,
  symbol,
  selected,
  disabled,
  color,
  onClick,
}: {
  label: string;
  symbol: string;
  selected: boolean;
  disabled?: boolean;
  color: "rose" | "sky";
  onClick: () => void;
}) {
  const palettes = {
    rose: {
      on: "bg-rose-500 text-white border-rose-500",
      off: "bg-white text-rose-600 border-rose-300 hover:bg-rose-50",
    },
    sky: {
      on: "bg-sky-500 text-white border-sky-500",
      off: "bg-white text-sky-600 border-sky-300 hover:bg-sky-50",
    },
  } as const;
  const c = palettes[color];

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      disabled={disabled}
      className={`flex-1 px-4 py-2.5 rounded-lg border font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${selected ? c.on : c.off}`}
    >
      <span className="mr-1">{symbol}</span>
      {label}
    </button>
  );
}
