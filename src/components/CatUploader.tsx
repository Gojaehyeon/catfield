"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, type CatSex } from "@/lib/supabase";
import { cutoutBackground } from "@/lib/imageProcess";
import { PhotoSlot, type SlotState } from "./PhotoSlot";
import { CatForm } from "./CatForm";
import { FlyingCard } from "./FlyingCard";

function filenameFor(): string {
  const ts = Date.now();
  const rand = Math.random().toString(36).slice(2, 10);
  return `${ts}-${rand}.png`;
}

export function CatUploader() {
  const router = useRouter();

  const [slot, setSlot] = useState<SlotState>({ kind: "empty" });
  const [nickname, setNickname] = useState("");
  const [message, setMessage] = useState("");
  const [sex, setSex] = useState<CatSex | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [releasing, setReleasing] = useState(false);

  const cutoutBlobRef = useRef<Blob | null>(null);
  const cutoutUrlRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const processingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (cutoutUrlRef.current) URL.revokeObjectURL(cutoutUrlRef.current);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const resetSlot = () => {
    if (cutoutUrlRef.current) {
      URL.revokeObjectURL(cutoutUrlRef.current);
      cutoutUrlRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    cutoutBlobRef.current = null;
    setSlot({ kind: "empty" });
    setSubmitError(null);
  };

  const handlePick = async (file: File) => {
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const previewUrl = URL.createObjectURL(file);
      previewUrlRef.current = previewUrl;
      setSlot({ kind: "removing", previewUrl, progress: 0 });

      let cutout: Blob;
      try {
        cutout = await cutoutBackground(file, (ratio) => {
          setSlot({ kind: "removing", previewUrl, progress: ratio });
        });
      } catch (e) {
        console.error("[CatUploader] cutout failed", e);
        setSlot({
          kind: "error",
          message: "배경 제거 중 오류가 발생했습니다.",
          previewUrl,
        });
        return;
      }
      if (cutoutUrlRef.current) URL.revokeObjectURL(cutoutUrlRef.current);
      const cutoutUrl = URL.createObjectURL(cutout);
      cutoutBlobRef.current = cutout;
      cutoutUrlRef.current = cutoutUrl;
      setSlot({ kind: "cutout", cutoutUrl });
    } finally {
      processingRef.current = false;
    }
  };

  const ready = slot.kind === "cutout" && !!sex && !releasing;

  const submit = async () => {
    if (!ready || !cutoutBlobRef.current || !sex) return;
    setSubmitError(null);
    const path = filenameFor();
    const { error: upErr } = await supabase.storage
      .from("cats")
      .upload(path, cutoutBlobRef.current, {
        contentType: "image/png",
        upsert: false,
      });
    if (upErr) {
      console.error("[CatUploader] upload error", upErr);
      setSubmitError("업로드에 실패했습니다. 다시 시도해주세요.");
      return;
    }

    const { error: dbErr } = await supabase.from("cats").insert({
      image_path: path,
      nickname: nickname.trim() || null,
      message: message.trim() || null,
      sex,
    });
    if (dbErr) {
      console.error("[CatUploader] insert error", dbErr);
      setSubmitError("등록에 실패했습니다. 다시 시도해주세요.");
      return;
    }

    setReleasing(true);
  };

  const buttonLabel = !sex
    ? "성별을 선택하세요"
    : slot.kind !== "cutout"
      ? "사진을 선택하세요"
      : "풀밭에 게시";

  return (
    <div className="flex-1 w-full flex flex-col">
      <div className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-8 py-6 md:py-10">
        <div className="flex flex-col md:flex-row gap-6 md:gap-10">
          <PhotoSlot
            state={slot}
            onPick={handlePick}
            onReset={resetSlot}
          />
          <CatForm
            nickname={nickname}
            setNickname={setNickname}
            sex={sex}
            setSex={setSex}
            message={message}
            setMessage={setMessage}
            disabled={releasing}
          />
        </div>
        {submitError && (
          <p className="mt-4 text-sm text-rose-600 text-center">{submitError}</p>
        )}
      </div>

      <div className="sticky bottom-0 bg-gradient-to-t from-white via-white/95 to-white/0 px-4 md:px-8 pt-4 pb-4 md:pb-6">
        <div className="max-w-5xl mx-auto">
          <button
            type="button"
            onClick={submit}
            disabled={!ready}
            className="w-full md:w-auto md:min-w-[240px] md:mx-auto block px-8 py-3 rounded-full bg-emerald-600 text-white font-semibold disabled:bg-zinc-300 disabled:cursor-not-allowed hover:bg-emerald-700 transition"
          >
            {buttonLabel}
          </button>
        </div>
      </div>

      {releasing && cutoutUrlRef.current && sex && (
        <FlyingCard
          imageUrl={cutoutUrlRef.current}
          nickname={nickname.trim() || null}
          sex={sex}
          onDone={() => router.push("/")}
        />
      )}
    </div>
  );
}
