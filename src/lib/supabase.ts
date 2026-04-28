import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const MISSING_ENV_MESSAGE =
  ".env.local 파일에 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 를 넣어줘. .env.local.example 참고.";

// Placeholder values prevent crash at import; actual calls will fail fast if not configured.
export const supabase: SupabaseClient = createClient(
  url ?? "https://placeholder.supabase.co",
  anonKey ?? "placeholder-anon-key",
);

export type CatSex = "female" | "male";

export type CatRow = {
  id: string;
  image_path: string;
  nickname: string | null;
  message: string | null;
  sex: CatSex;
  likes: number;
  created_at: string;
};

export function publicUrlFor(path: string): string {
  return supabase.storage.from("cats").getPublicUrl(path).data.publicUrl;
}
