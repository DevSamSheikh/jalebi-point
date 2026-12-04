import { Check, Sparkles, type LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";

type PagePlaceholderProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  features: string[];
};

export function PagePlaceholder({
  icon: Icon,
  title,
  description,
  features,
}: PagePlaceholderProps) {
  return (
    <article className="mx-auto w-full max-w-4xl">
      <header className="flex items-start gap-4 sm:gap-5">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 ring-1 ring-orange-200/80 sm:size-16">
          <Icon className="size-7 sm:size-8" strokeWidth={2.2} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Coming soon
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            {title}
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            {description}
          </p>
        </div>
      </header>

      <Card className="mt-8 gap-0 overflow-hidden border-0 bg-white p-0 ring-1 ring-orange-100 shadow-[0_24px_60px_-34px_rgba(124,45,18,0.38)]">
        <CardContent className="grid p-0 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                <Check className="size-5" strokeWidth={2.8} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-stone-900 sm:text-xl">
                  What&apos;s coming
                </h2>
                <p className="text-sm text-stone-500">
                  Planned for this section
                </p>
              </div>
            </div>

            <ul className="mt-6 space-y-4">
              {features.map((feature) => (
                <li key={feature} className="flex gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                    <Check
                      className="size-3.5"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-base leading-6 text-stone-700">
                    {feature}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-7 rounded-xl bg-orange-50 px-4 py-3 text-sm leading-6 text-orange-950 ring-1 ring-orange-100">
              <span className="font-semibold">Placeholder only.</span> This
              screen is part of the foundation and does not save data yet.
            </div>
          </div>

          <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-orange-700 via-orange-700 to-orange-800 p-6 text-white sm:p-8">
            <div
              className="absolute -top-16 -right-12 size-44 rounded-full bg-orange-400/25 blur-2xl"
              aria-hidden="true"
            />
            <div
              className="absolute -bottom-16 -left-16 size-40 rounded-full bg-orange-950/20 blur-2xl"
              aria-hidden="true"
            />

            <div className="relative">
              <span className="inline-flex rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] text-orange-50 uppercase ring-1 ring-white/20">
                Foundation ready
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-balance sm:text-3xl">
                Built for the counter.
              </h2>
              <p className="mt-3 text-sm leading-6 text-orange-50/90 sm:text-base">
                This screen is ready on phone and laptop. Real data and actions
                will be added in the next phase.
              </p>

              <div className="mt-6 space-y-2.5">
                <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5 text-sm ring-1 ring-white/15">
                  <Check
                    className="size-4 shrink-0 text-orange-100"
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                  All amounts shown in Rs
                </div>
                <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5 text-sm ring-1 ring-white/15">
                  <Check
                    className="size-4 shrink-0 text-orange-100"
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                  Timezone: Asia/Karachi
                </div>
              </div>
            </div>

            <div className="relative mt-6 flex items-center gap-2 text-xs font-medium text-orange-100">
              <span className="size-2 rounded-full bg-orange-200" />
              No live data connected yet
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="mt-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs font-medium text-stone-500 sm:text-sm">
        <span>Amounts in Rs</span>
        <span aria-hidden="true">•</span>
        <span>Asia/Karachi</span>
        <span aria-hidden="true">•</span>
        <span>Supabase planned</span>
      </p>
    </article>
  );
}
