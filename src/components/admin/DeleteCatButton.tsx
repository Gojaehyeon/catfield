"use client";

import { useState, useTransition } from "react";
import { deleteCat } from "@/app/admin/actions";

type Props = {
  catId: string;
  nickname: string | null;
};

export function DeleteCatButton({ catId, nickname }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onClick = () => {
    const label = nickname || "이 고양이";
    if (!confirm(`${label}를 삭제하시겠습니까? 되돌릴 수 없습니다.`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteCat(catId);
      } catch (e) {
        setError(e instanceof Error ? e.message : "삭제에 실패했습니다.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="w-full px-3 py-1.5 rounded-md text-xs font-medium text-rose-600 border border-rose-300 hover:bg-rose-50 disabled:opacity-50"
      >
        {pending ? "삭제 중" : "삭제"}
      </button>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
