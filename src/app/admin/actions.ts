"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  getAdminPassword,
  isAdminAuthenticated,
  setAdminCookie,
  clearAdminCookie,
} from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase-admin";

export type LoginResult = { ok: true } | { ok: false; error: string };

export async function loginAdmin(formData: FormData): Promise<LoginResult> {
  const password = String(formData.get("password") ?? "");
  if (!password) {
    return { ok: false, error: "비밀번호를 입력해주세요." };
  }
  if (password !== getAdminPassword()) {
    return { ok: false, error: "비밀번호가 올바르지 않습니다." };
  }
  await setAdminCookie();
  redirect("/admin");
}

export async function logoutAdmin(): Promise<void> {
  await clearAdminCookie();
  redirect("/admin/login");
}

export async function deleteCat(catId: string): Promise<void> {
  if (!(await isAdminAuthenticated())) {
    throw new Error("Unauthorized");
  }
  const admin = getAdminSupabase();

  // Fetch image_path to remove from storage too
  const { data, error: getErr } = await admin
    .from("cats")
    .select("image_path")
    .eq("id", catId)
    .single();
  if (getErr) throw new Error("Cat lookup failed: " + getErr.message);

  if (data?.image_path) {
    const { error: rmErr } = await admin.storage
      .from("cats")
      .remove([data.image_path]);
    if (rmErr) {
      // Non-fatal: image already gone or path mismatch
      console.warn("[deleteCat] storage remove failed", rmErr);
    }
  }

  const { error: delErr } = await admin
    .from("cats")
    .delete()
    .eq("id", catId);
  if (delErr) throw new Error("Cat delete failed: " + delErr.message);

  revalidatePath("/admin");
  revalidatePath("/");
}
