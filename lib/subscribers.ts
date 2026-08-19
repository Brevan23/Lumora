import "server-only";
import { getSupabaseAdmin } from "./supabase/admin";

/** Inserts the email if new; a duplicate is a silent no-op, not an error. */
export async function addSubscriber(email: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("email_subscribers")
    .upsert({ email }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw error;
}
