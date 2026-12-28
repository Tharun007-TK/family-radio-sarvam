"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ApiError, OfflineError, api, clearAccountFamily, clearToken, forgetLastAccountFamily, getAccountFamily, getToken, type Me,
} from "./api";
import { ownerOf, readSavedMe, saveMe, tabStorage } from "./meCache";

export type MeState =
  | { kind: "loading" }
  | { kind: "signed-out" } // no token on this phone, or the token is no longer valid
  // A Google sign-in that ran out (expired), or that no longer opens this family (for example it was deleted).
  | { kind: "account-ended"; expired: boolean; message: string }
  | { kind: "offline" }
  | { kind: "error"; message: string }
  | { kind: "ready"; me: Me };

/**
 * Loads the family, members and today's notes for the person using this phone.
 * Coming back to a screen shows the copy this tab loaded last (only if it is this same person's), then
 * swaps in a fresh copy quietly. If the fresh copy can't be fetched, the saved one stays on screen.
 */
export function useMe() {
  const [state, setState] = useState<MeState>({ kind: "loading" });
  const [slow, setSlow] = useState(false);

  const load = useCallback(async () => {
    const owner = ownerOf(getToken(), getAccountFamily());
    if (!owner) {
      setState({ kind: "signed-out" });
      return;
    }
    const saved = readSavedMe(tabStorage(), owner);
    if (saved) setState((now) => (now.kind === "ready" ? now : { kind: "ready", me: saved }));
    try {
      // With a saved copy on screen, don't say the radio is waking up: the refresh is quiet.
      const me = await api<Me>("/me", {}, saved ? undefined : setSlow);
      const ownerNow = ownerOf(getToken(), getAccountFamily());
      if (ownerNow !== owner) return; // signed out or switched family while this was loading
      saveMe(tabStorage(), owner, me, ownerNow);
      setState({ kind: "ready", me });
    } catch (e) {
      if (e instanceof ApiError && getAccountFamily() && (e.status === 401 || e.status === 403 || e.status === 400)) {
        // The Google sign-in ran out or no longer opens this family. Keep the guest token, if any.
        clearAccountFamily();
        forgetLastAccountFamily(); // so / doesn't open it again
        setState({ kind: "account-ended", expired: e.status === 401, message: e.message });
      } else if (e instanceof ApiError && e.status === 401) {
        clearToken();
        setState({ kind: "signed-out" });
      } else if (saved) {
        // No signal or a passing error: keep showing what we have.
      } else if (e instanceof OfflineError) {
        setState({ kind: "offline" });
      } else {
        setState({ kind: "error", message: e instanceof Error ? e.message : "Something went wrong." });
      }
    }
  }, []);

  useEffect(() => {
    // Loading data when the screen opens is the job of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return { state, slow, reload: load };
}
