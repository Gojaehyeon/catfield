import { redirect } from "next/navigation";
import Link from "next/link";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase-admin";
import { logoutAdmin } from "./actions";
import { DeleteCatButton } from "@/components/admin/DeleteCatButton";
import type { CatRow } from "@/lib/supabase";

export const metadata = {
  title: "catfield 관리",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("cats")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <main className="flex-1 p-8">
        <p className="text-rose-600">조회 실패: {error.message}</p>
      </main>
    );
  }

  const cats = (data ?? []) as CatRow[];
  const publicBase = process.env.NEXT_PUBLIC_SUPABASE_URL + "/storage/v1/object/public/cats/";

  return (
    <main className="flex-1 flex flex-col bg-zinc-50">
      <header className="px-4 md:px-8 py-4 border-b border-zinc-200 bg-white flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">catfield 관리</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            등록된 고양이 {cats.length}마리
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-sm text-zinc-600 hover:text-zinc-900 underline-offset-4 hover:underline"
          >
            풀밭으로
          </Link>
          <form action={logoutAdmin}>
            <button
              type="submit"
              className="text-sm text-zinc-600 hover:text-zinc-900 underline-offset-4 hover:underline"
            >
              로그아웃
            </button>
          </form>
        </div>
      </header>

      <div className="flex-1 p-4 md:p-8">
        {cats.length === 0 ? (
          <p className="text-zinc-500 text-center py-12">등록된 고양이가 없습니다.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {cats.map((c) => (
              <article
                key={c.id}
                className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col"
              >
                <div
                  className="aspect-square"
                  style={{
                    background:
                      "linear-gradient(180deg, #c8eed1 0%, #a7e4b3 60%, #8dd9a3 100%)",
                  }}
                >
                  <img
                    src={publicBase + c.image_path}
                    alt={c.nickname ?? ""}
                    className="w-full h-full object-contain p-4"
                  />
                </div>
                <div className="p-3 flex flex-col gap-2 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-zinc-900">
                      {c.nickname || <em className="text-zinc-400">익명</em>}
                    </span>
                    <span
                      className={`text-xs ${c.sex === "female" ? "text-rose-500" : "text-sky-500"}`}
                    >
                      {c.sex === "female" ? "♀" : "♂"}
                    </span>
                  </div>
                  {c.message && (
                    <p className="text-xs text-zinc-600 line-clamp-3">{c.message}</p>
                  )}
                  <div className="flex items-center justify-between text-xs text-zinc-400 mt-auto">
                    <span>♥ {c.likes}</span>
                    <span>{new Date(c.created_at).toLocaleDateString("ko-KR")}</span>
                  </div>
                  <DeleteCatButton catId={c.id} nickname={c.nickname} />
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
