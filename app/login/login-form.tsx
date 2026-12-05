"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Loader2, Lock, LogIn, Mail } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { Input } from "@/components/ui/input";
import { login } from "@/lib/auth/actions";
import { getSafeNextPath } from "@/lib/auth/redirects";
import type { LoginState } from "@/lib/auth/types";

const initialState: LoginState = { error: null };

export function LoginForm() {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const [state, formAction, isPending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="mt-7 space-y-5">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      <div className="space-y-2">
        <label
          htmlFor="email"
          className="block text-sm font-bold text-stone-800"
        >
          {t("login.email")}
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute top-1/2 inset-s-3.5 size-5 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t("login.emailPlaceholder")}
            required
            disabled={isPending}
            className="h-12 rounded-lg border-orange-200 bg-orange-50/40 ps-11 text-base shadow-sm placeholder:text-stone-400 focus-visible:border-orange-500 focus-visible:ring-orange-500/25"
          />
        </div>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="password"
          className="block text-sm font-bold text-stone-800"
        >
          {t("login.password")}
        </label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute top-1/2 inset-s-3.5 size-5 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder={t("login.passwordPlaceholder")}
            required
            disabled={isPending}
            className="h-12 rounded-lg border-orange-200 bg-orange-50/40 ps-11 text-base shadow-sm placeholder:text-stone-400 focus-visible:border-orange-500 focus-visible:ring-orange-500/25"
          />
        </div>
      </div>

      {state.error ? (
        <div
          role="alert"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-800"
        >
          <AlertCircle
            className="mt-0.5 size-5 shrink-0"
            aria-hidden="true"
          />
          <span>{translateServerMessage(state.error, t)}</span>
        </div>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isPending}
        className="h-12 w-full rounded-lg bg-orange-700 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800"
      >
        {isPending ? (
          <>
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            {t("login.signingIn")}
          </>
        ) : (
          <>
            <LogIn className="size-5 rtl:-scale-x-100" aria-hidden="true" />
            {t("login.signIn")}
          </>
        )}
      </Button>
    </form>
  );
}
