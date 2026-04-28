"use client";

import { useEffect, useState } from "react";
import type { CatSex } from "@/lib/supabase";

type FlyingCardProps = {
  imageUrl: string;
  nickname: string | null;
  sex: CatSex;
  onDone: () => void;
};

export function FlyingCard({
  imageUrl,
  nickname,
  sex,
  onDone,
}: FlyingCardProps) {
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    const startTimer = setTimeout(() => setFlying(true), 50);
    const doneTimer = setTimeout(onDone, 1500);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(doneTimer);
    };
    // onDone reference change should not retrigger the animation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center"
      aria-hidden="true"
    >
      <div
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 bg-white rounded-2xl shadow-2xl p-3 ${
          flying ? "animate-fly" : ""
        }`}
      >
        <div
          className="w-full aspect-square rounded-lg overflow-hidden"
          style={{
            background:
              "linear-gradient(180deg, #c8eed1 0%, #a7e4b3 60%, #8dd9a3 100%)",
          }}
        >
          <img
            src={imageUrl}
            alt=""
            className="w-full h-full object-contain"
          />
        </div>
        <div className="flex items-center gap-2 mt-2 text-sm">
          <span className="font-semibold text-zinc-900">
            {nickname || "익명"}
          </span>
          <span
            className={sex === "female" ? "text-rose-500" : "text-sky-500"}
          >
            {sex === "female" ? "♀" : "♂"}
          </span>
        </div>
      </div>
    </div>
  );
}
