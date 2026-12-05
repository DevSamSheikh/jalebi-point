"use client";

import { useEffect, useState } from "react";

import { RevenueClient } from "@/app/(app)/revenue/revenue-client";
import { LocalLoading } from "@/components/local-loading";
import { useLocalDataVersion } from "@/lib/db/hooks";
import type { RevenueData } from "@/lib/revenue/compute";
import { getRevenueData } from "@/lib/revenue/local";

export function RevenueScreen() {
  const dataVersion = useLocalDataVersion();
  const [initialData, setInitialData] = useState<RevenueData | null>(null);

  useEffect(() => {
    let active = true;

    void getRevenueData("today").then((next) => {
      if (active) {
        // Only the first successful read sets the initial dataset.
        setInitialData((current) => current ?? next);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (!initialData) {
    return <LocalLoading />;
  }

  return (
    <RevenueClient
      initialPeriod="today"
      initialData={initialData}
      dataVersion={dataVersion}
    />
  );
}
