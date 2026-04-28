import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata = {
  title: "관리자 로그인",
};

export default async function AdminLoginPage() {
  if (await isAdminAuthenticated()) {
    redirect("/admin");
  }
  return (
    <main className="flex-1 flex flex-col items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-sm flex flex-col items-center gap-6">
        <header className="text-center">
          <h1 className="text-xl font-semibold text-zinc-900">관리자 로그인</h1>
          <p className="text-sm text-zinc-500 mt-1">
            관리자 비밀번호를 입력해주세요.
          </p>
        </header>
        <LoginForm />
      </div>
    </main>
  );
}
