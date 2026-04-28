"use client";

import { useActionState } from "react";
import { loginAdmin, type LoginResult } from "@/app/admin/actions";

const initialState: LoginResult | null = null;

async function action(
  _prev: LoginResult | null,
  formData: FormData,
): Promise<LoginResult | null> {
  return await loginAdmin(formData);
}

export function LoginForm() {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form action={formAction} className="w-full max-w-sm flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-800">관리자 비밀번호</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={pending}
          className="w-full px-4 py-2.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </label>
      {state && !state.ok && (
        <p className="text-sm text-rose-600">{state.error}</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full px-4 py-2.5 rounded-lg bg-emerald-600 text-white font-medium disabled:opacity-50 hover:bg-emerald-700"
      >
        {pending ? "확인 중" : "로그인"}
      </button>
    </form>
  );
}
