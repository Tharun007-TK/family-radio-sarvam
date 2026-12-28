"use client";

import { useEffect, useState } from "react";

/**
 * A typed value kept for this browser tab (sessionStorage), so going Back and coming forward again,
 * or a reload, doesn't lose it. Returns [value, setValue, clear]; call clear() once it has been used.
 */
export function useDraft(key: string): [string, (value: string) => void, () => void] {
  const storageKey = `family-radio-draft-${key}`;
  const [value, setValue] = useState("");
  useEffect(() => {
    // sessionStorage can only be read after the page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue((typed) => typed || sessionStorage.getItem(storageKey) || "");
  }, [storageKey]);
  return [
    value,
    (next) => { setValue(next); sessionStorage.setItem(storageKey, next); },
    () => sessionStorage.removeItem(storageKey),
  ];
}
