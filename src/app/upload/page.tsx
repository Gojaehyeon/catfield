import Link from "next/link";
import { CatUploader } from "@/components/CatUploader";

export const metadata = {
  title: "catfield — 고양이 등록",
};

export default function UploadPage() {
  return (
    <main className="flex-1 flex flex-col bg-white">
      <header className="px-4 md:px-8 py-4 border-b border-zinc-100 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">고양이 등록</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            사진을 등록하면 누끼 처리 후 풀밭에 자동 게시됩니다.
          </p>
        </div>
        <Link
          href="/"
          className="text-sm text-zinc-600 hover:text-zinc-900 underline-offset-4 hover:underline"
        >
          풀밭으로
        </Link>
      </header>
      <CatUploader />
    </main>
  );
}
