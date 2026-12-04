"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSafeNextPath } from "@/lib/auth/redirects";
import type { LoginState } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";

export async function login(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (error.code === "email_not_confirmed") {
        return {
          error:
            "This owner account has not been confirmed yet. Confirm it in Supabase, then try again.",
        };
      }

      if (error.code === "invalid_credentials") {
        return { error: "The email or password is incorrect." };
      }

      return { error: "Unable to sign in. Please try again." };
    }
  } catch {
    return {
      error:
        "Supabase could not be reached. Check the environment variables and try again.",
    };
  }

  revalidatePath("/", "layout");
  redirect(getSafeNextPath(formData.get("next")) ?? "/generate-token");
}

export async function logout() {
  const supabase = await createClient();

  await supabase.auth.signOut();

  revalidatePath("/", "layout");
  redirect("/login");
}
