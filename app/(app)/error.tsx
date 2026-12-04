"use client";

import { AlertCircle, RefreshCw } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { reset: () => void }) {
  const { t } = useTranslation();

  return (
    <div className="mx-auto w-full max-w-xl rounded-2xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-red-100 text-red-700">
        <AlertCircle className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-lg font-bold text-stone-900">
        {t("error.title")}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
        {t("error.hint")}
      </p>
      <Button
        type="button"
        onClick={reset}
        className="mt-5 h-11 gap-2 rounded-xl bg-orange-700 text-sm font-bold text-white hover:bg-orange-800"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        {t("products.tryAgain")}
      </Button>
    </div>
  );
}
