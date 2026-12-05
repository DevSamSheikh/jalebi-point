"use client";

import { useEffect, useState } from "react";

import { ClosingClient } from "@/app/(app)/closing/closing-client";
import { LocalLoading } from "@/components/local-loading";
import type { ClosingDay } from "@/lib/closing/compute";
import { getClosingDay, getClosingHistory } from "@/lib/closing/local";
import { useLocalDataVersion } from "@/lib/db/hooks";
import { businessDateKey } from "@/lib/db/dates";
import { getDayCutoffTime } from "@/lib/db/prefs";
import type { DailyClosing } from "@/lib/supabase/database.types";

export function ClosingScreen() {
  const dataVersion = useLocalDataVersion();
  const [initialDay, setInitialDay] = useState<ClosingDay | null>(null);
  const [initialHistory, setInitialHistory] = useState<DailyClosing[] | null>(
    null,
  );

  useEffect(() => {
    let active = true;

    void Promise.all([
      getDayCutoffTime().then((cutoff) =>
        getClosingDay(businessDateKey(new Date(), cutoff)),
      ),
      getClosingHistory(),
    ]).then(([day, history]) => {
      if (active) {
        setInitialDay((current) => current ?? day);
        setInitialHistory((current) => current ?? history);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (!initialDay || !initialHistory) {
    return <LocalLoading />;
  }

  return (
    <ClosingClient
      initialDay={initialDay}
      initialHistory={initialHistory}
      dataVersion={dataVersion}
    />
  );
}
