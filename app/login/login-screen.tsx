"use client";

import { Suspense } from "react";
import { Banknote, Clock3, ShieldCheck, Sparkles, Store } from "lucide-react";

import { LoginForm } from "@/app/login/login-form";
import { useTranslation } from "@/components/language-provider";

function LoginFormFallback() {
  return (
    <div className="mt-7 space-y-5" aria-hidden="true">
      <div className="space-y-2">
        <div className="h-4 w-28 rounded bg-orange-100" />
        <div className="h-12 rounded-xl bg-orange-50" />
      </div>
      <div className="space-y-2">
        <div className="h-4 w-20 rounded bg-orange-100" />
        <div className="h-12 rounded-xl bg-orange-50" />
      </div>
      <div className="h-12 rounded-xl bg-orange-100" />
    </div>
  );
}

export function LoginScreen() {
  const { t } = useTranslation();

  return (
    <main className="relative isolate flex min-h-svh items-center justify-center overflow-hidden px-4 py-6 sm:px-6 lg:py-10">
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-32 -start-24 size-96 rounded-full bg-orange-200/40 blur-3xl" />
        <div className="absolute -end-32 bottom-0 size-[28rem] rounded-full bg-orange-100/80 blur-3xl" />
      </div>

      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl bg-white shadow-[0_30px_80px_-36px_rgba(124,45,18,0.45)] ring-1 ring-orange-100 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-orange-700 via-orange-700 to-orange-800 p-10 text-white lg:flex xl:p-12">
          <div
            className="absolute -top-24 -end-20 size-72 rounded-full bg-orange-400/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="absolute -bottom-28 -start-20 size-80 rounded-full bg-orange-950/25 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-white text-orange-700 shadow-lg shadow-orange-950/20">
              <Store className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-extrabold tracking-tight">
                Jalebi Point
              </p>
              <p className="text-sm font-medium text-orange-100/80">
                {t("header.shopManager")}
              </p>
            </div>
          </div>

          <div className="relative mt-16">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] text-orange-50 uppercase ring-1 ring-white/20">
              <Sparkles className="size-3.5" aria-hidden="true" />
              {t("login.heroBadge")}
            </span>
            <h1 className="mt-5 max-w-md text-4xl leading-[1.08] font-extrabold tracking-tight text-balance xl:text-5xl">
              {t("login.heroTitle")}
            </h1>
            <p className="mt-4 max-w-md text-base leading-7 text-orange-50/90">
              {t("login.heroSubtitle")}
            </p>

            <ul className="mt-8 space-y-3.5 text-sm font-medium text-orange-50">
              <li className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
                {t("login.featureOwner")}
              </li>
              <li className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Clock3 className="size-5" aria-hidden="true" />
                </span>
                {t("login.featureTimezone")}
              </li>
              <li className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Banknote className="size-5" aria-hidden="true" />
                </span>
                {t("login.featureCurrency")}
              </li>
            </ul>
          </div>

          <p className="relative mt-16 text-xs font-medium text-orange-100/75">
            {t("login.footer")}
          </p>
        </section>

        <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-600/20">
              <Store className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-extrabold tracking-tight text-stone-900">
                Jalebi Point
              </p>
              <p className="text-sm font-medium text-stone-500">
                {t("header.shopManager")}
              </p>
            </div>
          </div>

          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {t("login.ownerLogin")}
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
              {t("login.welcomeBack")}
            </h2>
            <p className="mt-2 text-base leading-7 text-stone-500">
              {t("login.subtitle")}
            </p>
          </div>

          <Suspense fallback={<LoginFormFallback />}>
            <LoginForm />
          </Suspense>

          <div className="mt-7 flex items-start gap-2.5 rounded-xl bg-orange-50 px-3.5 py-3 text-sm leading-6 text-orange-950 ring-1 ring-orange-100">
            <ShieldCheck
              className="mt-0.5 size-5 shrink-0 text-orange-700"
              aria-hidden="true"
            />
            <p>
              <span className="font-bold">{t("login.ownerOnly")}</span>{" "}
              {t("login.ownerOnlyBody")}
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
