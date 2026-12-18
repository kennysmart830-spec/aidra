"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useSync } from "./SyncProvider";

/** Refreshes the page when any device changes the calendar. */
export function CalendarRefresher() {
  const { events } = useSync();
  const router = useRouter();
  const seen = useRef<number | null>(null);

  useEffect(() => {
    const latest = events.filter((e) => e.entity === "event").at(-1)?.seq ?? 0;
    if (seen.current === null) {
      seen.current = latest; // what was already true when the page loaded
      return;
    }
    if (latest > seen.current) {
      seen.current = latest;
      router.refresh();
    }
  }, [events, router]);

  return null;
}
