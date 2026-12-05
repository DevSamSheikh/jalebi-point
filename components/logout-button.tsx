"use client";

import { Loader2, LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";

import { useTranslation } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/auth/actions";

type LogoutButtonProps = {
  variant?: "default" | "compact";
};

function LogoutSubmitButton({ variant = "default" }: LogoutButtonProps) {
  const { pending } = useFormStatus();
  const { t } = useTranslation();

  if (variant === "compact") {
    return (
      <Button
        type="submit"
        variant="ghost"
        size="sm"
        disabled={pending}
        className="h-8 w-8 shrink-0 gap-0 p-0 text-stone-500 hover:bg-orange-100 hover:text-orange-700"
        aria-label={t("common.logout")}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        )}
      </Button>
    );
  }

  return (
    <Button
      type="submit"
      variant="outline"
      disabled={pending}
      className="h-11 shrink-0 gap-2 rounded-lg border-orange-200 bg-white px-3 text-sm font-semibold text-stone-700 shadow-sm hover:bg-orange-50 hover:text-orange-700 sm:h-12 sm:px-4 sm:text-base"
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin sm:size-5" aria-hidden="true" />
      ) : (
        <LogOut
          className="size-4 rtl:-scale-x-100 sm:size-5"
          aria-hidden="true"
        />
      )}
      {pending ? t("common.signingOut") : t("common.logout")}
    </Button>
  );
}

export function LogoutButton({ variant = "default" }: LogoutButtonProps = {}) {
  return (
    <form action={logout}>
      <LogoutSubmitButton variant={variant} />
    </form>
  );
}
