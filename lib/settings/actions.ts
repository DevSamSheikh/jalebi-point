"use server";

import { createClient } from "@/lib/supabase/server";
import type { Settings } from "@/lib/supabase/database.types";

export async function getSettings(): Promise<Settings | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) {
    return null;
  }

  return data;
}
