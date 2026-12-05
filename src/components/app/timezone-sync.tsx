"use client";

import { useEffect } from "react";

import { saveTimezone } from "@/modules/gamification/actions";

/** Saves the browser's timezone when it differs from the stored one. Renders nothing. */
export function TimezoneSync({ serverTimezone }: { serverTimezone: string }) {
  useEffect(() => {
    let timeZone: string | undefined;
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (timeZone && timeZone !== serverTimezone) {
      saveTimezone(timeZone).catch(() => undefined);
    }
  }, [serverTimezone]);
  return null;
}
