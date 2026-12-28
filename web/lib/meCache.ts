// The last family screen this tab loaded (GET /me), so going back to Today, Family or Show shows it at
// once while a fresh copy loads quietly.
// - Kept in sessionStorage: it is gone when the tab is closed.
// - Tagged with whose it is. It is only shown to the same guest token or the same Google-account family,
//   so another family's data can never appear, even if a clean-up was missed.
// - Wiped whenever this phone's family or sign-in changes (see api.ts and account.ts).
import type { Me } from "./api";

const KEY = "family-radio-last-me";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Whose data this is: the Google-account family that is open, or else the guest token. Null if neither. */
export function ownerOf(token: string | null, accountFamily: string | null): string | null {
  if (accountFamily) return `family:${accountFamily}`;
  if (token) return `guest:${fingerprint(token)}`;
  return null;
}

/** A short fingerprint, so the token itself is not copied. It is only compared on this phone. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5; // FNV-1a, 32 bit
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

export function readSavedMe(store: Store | null, owner: string | null): Me | null {
  if (!store || !owner) return null;
  try {
    const saved = JSON.parse(store.getItem(KEY) || "null");
    return saved?.owner === owner && saved.me ? (saved.me as Me) : null;
  } catch {
    return null; // broken or unreadable: just load as usual
  }
}

/** Save a fresh copy. `ownerNow` is who is signed in when it arrived: if that changed while it was
 * loading (signed out, or another family opened), it is not saved. */
export function saveMe(store: Store | null, owner: string | null, me: Me, ownerNow: string | null = owner) {
  if (!store || !owner || owner !== ownerNow) return;
  try {
    store.setItem(KEY, JSON.stringify({ owner, me }));
  } catch {
    /* storage full or blocked: nothing is lost, the page just loads as usual next time */
  }
}

export function forgetSavedMe(store: Store | null) {
  try {
    store?.removeItem(KEY);
  } catch {
    /* blocked storage holds nothing to forget */
  }
}

/** This tab's sessionStorage, or null on the server or where storage is blocked. */
export function tabStorage(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}
