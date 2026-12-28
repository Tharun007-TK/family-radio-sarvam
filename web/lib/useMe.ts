"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ApiError, OfflineError, api, clearAccountFamily, clearToken, forgetLastAccountFamily, getAccountFamily, getToken, type Me,
} from "./api";

export type MeState =
  | { kind: "loading" }
  | { kind: "signed-out" } // no token on this phone, or the token is no longer valid
  // A Google sign-in that ran out (expired), or that no longer opens this family (for example it was deleted).
  | { kind: "account-ended"; expired: boolean; message: string }
  | { kind: "offline" }
  | { kind: "error"; message: string }
  | { kind: "ready"; me: Me };

/** Loads the family, members and today's notes for the person using this phone. */
export function useMe() {
  const [state, setState] = useState<MeState>({ kind: "loading" });
  const [slow, setSlow] = useState(false);

  const load = useCallback(async () => {
    if (!getToken() && !getAccountFamily()) {
      setState({ kind: "signed-out" });
      return;
    }
    try {
      const me = await api<Me>("/me", {}, setSlow);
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
