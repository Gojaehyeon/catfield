"use client";

import { useRef, useState } from "react";

export type SlotState =
  | { kind: "empty" }
  | { kind: "removing"; previewUrl: string; progress: number }
  | { kind: "cutout"; cutoutUrl: string }
  | { kind: "error"; message: string; previewUrl?: string };

type PhotoSlotProps = {
  state: SlotState;
  disabled?: boolean;
  onPick: (file: File) => void;
  onReset: () => void;
};

const FIELD_BG =
  "linear-gradient(180deg, #c8eed1 0%, #a7e4b3 60%, #8dd9a3 100%)";

export function PhotoSlot({
  state,
  disabled,
  onPick,
  onReset,
}: PhotoSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handlePick = (file: File | null | undefined) => {
    if (!file || disabled) return;
    onPick(file);
  };

  return (
    <div className="w-full md:w-1/2 flex flex-col gap-3 max-w-[280px] mx-auto md:max-w-none md:mx-0">
      <div
        className={`relative w-full aspect-square rounded-2xl overflow-hidden border-2 transition ${
          dragOver
            ? "border-emerald-500 bg-emerald-50"
            : "border-zinc-200 bg-zinc-50"
        }`}
        style={{ background: state.kind === "cutout" ? FIELD_BG : undefined }}
        onDragOver={(e) => {
          e.preventDefault();
          if (state.kind === "empty") setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          handlePick(f);
        }}
      >
        {state.kind === "empty" && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-500 hover:bg-zinc-100/60 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="text-3xl md:text-4xl" aria-hidden="true">
              ＋
            </span>
            <span className="text-xs md:text-sm px-3 text-center">
              사진을 끌어다 놓거나 클릭하여 선택
            </span>
          </button>
        )}

        {state.kind === "removing" && (
          <>
            <img
              src={state.previewUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center text-white gap-3 p-6 text-center">
              <Spinner />
              <p className="font-medium">배경 제거 중</p>
              <div className="w-40 h-1.5 rounded-full bg-white/30 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-200"
                  style={{ width: `${Math.round(state.progress * 100)}%` }}
                />
              </div>
            </div>
          </>
        )}

        {state.kind === "cutout" && (
          <img
            src={state.cutoutUrl}
            alt="배경이 제거된 고양이"
            className="absolute inset-0 w-full h-full object-contain p-6"
          />
        )}

        {state.kind === "error" && (
          <>
            {state.previewUrl && (
              <img
                src={state.previewUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-40"
              />
            )}
            <div className="absolute inset-0 flex items-center justify-center text-rose-600 text-sm p-6 text-center">
              {state.message}
            </div>
          </>
        )}
      </div>

      <div className="flex gap-2 min-h-[44px]">
        {state.kind === "cutout" && (
          <button
            type="button"
            onClick={onReset}
            className="flex-1 px-4 py-2 rounded-full border border-zinc-300 bg-white text-zinc-700 text-sm font-medium hover:bg-zinc-50"
          >
            다른 사진
          </button>
        )}
        {state.kind === "error" && (
          <button
            type="button"
            onClick={onReset}
            className="flex-1 px-4 py-2 rounded-full border border-zinc-300 bg-white text-zinc-700 text-sm font-medium hover:bg-zinc-50"
          >
            다른 사진
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handlePick(e.target.files?.[0])}
        disabled={disabled}
      />
    </div>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block w-6 h-6 rounded-full border-2 border-white/30 border-t-white animate-spin"
      aria-hidden="true"
    />
  );
}
