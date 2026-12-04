"use client";

import { Loader2, LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { logout } from "@/lib/auth/actions";

function LogoutSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant="outline"
      disabled={pending}
      className="h-11 shrink-0 gap-2 rounded-xl border-orange-200 bg-white px-3 text-sm font-semibold text-stone-700 shadow-sm hover:bg-orange-50 hover:text-orange-700 sm:h-12 sm:px-4 sm:text-base"
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin sm:size-5" aria-hidden="true" />
      ) : (
        <LogOut className="size-4 sm:size-5" aria-hidden="true" />
      )}
      {pending ? "Signing out..." : "Logout"}
    </Button>
  );
}

export function LogoutButton() {
  return (
    <form action={logout}>
      <LogoutSubmitButton />
    </form>
  );
}
