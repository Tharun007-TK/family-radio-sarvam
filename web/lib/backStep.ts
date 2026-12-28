"use client";

import { useEffect, useRef } from "react";

/**
 * Gives a screen that opens over another one on the same page (the recorder, "You're on today's show")
 * its own step in the browser history, so the phone's Back button closes it instead of leaving the page.
 * `mayClose` is asked first (for example "Throw away your note?"); if it says no, the screen stays.
 * When the app closes the screen itself, its history step is removed again.
 */
export function useBackStep(open: boolean, close: () => void, mayClose: () => boolean = () => true) {
  const pushed = useRef(false);
  const ignoreNext = useRef(false);
  const latest = useRef({ close, mayClose });
  useEffect(() => {
    latest.current = { close, mayClose };
  });

  useEffect(() => {
    if (open && !pushed.current) {
      // The same address and the router's own state: only a step for Back to take.
      window.history.pushState(window.history.state, "");
      pushed.current = true;
    } else if (!open && pushed.current) {
      pushed.current = false;
      ignoreNext.current = true;
      window.history.back();
    }
  }, [open]);

  useEffect(() => {
    function onBack() {
      if (ignoreNext.current) {
        ignoreNext.current = false;
        return;
      }
      if (!pushed.current) return;
      if (!latest.current.mayClose()) {
        window.history.pushState(window.history.state, ""); // stay: put the step back
        return;
      }
      pushed.current = false;
      latest.current.close();
    }
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
}
