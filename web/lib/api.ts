// Talks to the Family Radio API. The browser only ever talks to api/, never to Sarvam or Supabase.

import { forgetSavedMe, tabStorage } from "./meCache";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

// `native`: the language's name in its own script, for people who don't read English.
export const LANGUAGES = [
  { code: "ta-IN", name: "Tamil", native: "தமிழ்" },
  { code: "en-IN", name: "English", native: "English" },
  { code: "hi-IN", name: "Hindi", native: "हिन्दी" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు" },
  { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml-IN", name: "Malayalam", native: "മലയാളം" },
] as const;

export type ShowLanguage = (typeof LANGUAGES)[number]["code"];

/**
 * The first show language in the browser's own list ("ta-IN", "ta", "en-GB"...), or Tamil.
 * Only a starting point: many phones are set to English, so the choice is always shown, never hidden.
 */
export function suggestLanguage(): ShowLanguage {
  const wanted = typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language];
  for (const tag of wanted) {
    const match = LANGUAGES.find((l) => l.code.split("-")[0] === tag.toLowerCase().split("-")[0]);
    if (match) return match.code;
  }
  return "ta-IN";
}

const SPOKEN_NAMES: Record<string, string> = {
  "ta-IN": "Tamil", "en-IN": "English", "hi-IN": "Hindi", "te-IN": "Telugu", "kn-IN": "Kannada",
  "ml-IN": "Malayalam", "bn-IN": "Bengali", "mr-IN": "Marathi", "gu-IN": "Gujarati", "pa-IN": "Punjabi",
  "od-IN": "Odia",
};

export function languageName(code: string | null | undefined): string {
  return (code && SPOKEN_NAMES[code]) || "another language";
}

// --- types: the shapes the API returns ---

export type Member = {
  id: string; name: string; language: string; phone: string | null;
  linked?: boolean; // only on my own member: saved to a Google account
};
/** One family in My families (GET /account/families). */
export type AccountFamily = { family_id: string; family_name: string; member_name: string };
export type Family = { id: string; name: string; invite_code: string; creator_id?: string | null };
export type Note = {
  id: string; member_id: string; member_name: string; duration: number;
  transcript: string; spoken_language: string; created_at: string;
};
export type Me = { member: Member; family: Family; members: Member[]; notes: Note[] };
// One fixed field per note: intro_1, intro_2... (the model never numbers the notes itself).
export type Script = {
  title: string; opening: string; closing: string;
  call_note_number: number; call_reason: string; call_member?: string;
  call_note_id?: string; // the note the call reason came from; shows made before 28 December have none
  timeline?: TimelinePart[]; // shows made before 26 December have none
  [intro: `intro_${number}`]: string;
};
/** One part of the show: the host speaking, or someone's own recording. Times in seconds. */
export type TimelinePart = { kind: "host" | "note"; name?: string; start: number; end: number };

/** The intro lines in order: intro_1, intro_2... */
export function introLines(script: Script): string[] {
  const lines: string[] = [];
  for (let i = 1; script[`intro_${i}`]; i++) lines.push(script[`intro_${i}`]);
  return lines;
}
export type Episode = {
  id: string; language: string; status: "queued" | "writing" | "recording" | "ready" | "failed";
  error: string | null; script: Script | null; call_member: Member | null;
  audio_url: string | null; created_at: string;
};
export type Joined = { token: string; family: Family; member: Member };
/** A finished show in the family's list (GET /episodes). Opening one asks for a fresh audio link. */
export type PastShow = { id: string; language: string; title: string; created_at: string; speakers: string[] };

/** "Mon, 28 Dec" in Indian time, whatever the phone's own time zone. */
export function showDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" })
    .format(new Date(iso));
}

// --- the member token: random, kept only on this phone ---

export const TOKEN_KEY = "family-radio-token";
const LISTEN_KEY = "family-radio-listen-in";
const LAST_SHOW_KEY = "family-radio-last-show";

export function getToken(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string) {
  forgetSavedMe(tabStorage());
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  forgetSavedMe(tabStorage());
  localStorage.removeItem(TOKEN_KEY);
}

// --- or a Google account (optional): which of its families this phone has open ---
// Set when a family is opened from My families. While it is set, requests carry the sign-in token and
// this family's id; the API checks both. Creating or joining as a guest clears it.

export const ACCOUNT_FAMILY_KEY = "family-radio-account-family";
// The last family opened from a Google account on this phone. Kept when another family is opened as a
// guest, so a signed-in person who comes back with nothing open gets the family they used last.
export const LAST_ACCOUNT_FAMILY_KEY = "family-radio-last-account-family";
/** Google sign-in is offered only once its two public values are set (Vercel settings, web/.env.local). */
export const ACCOUNTS_ON = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
export const SIGNED_OUT_MESSAGE = "Your sign-in has ended. Please sign in again.";

export function getAccountFamily(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(ACCOUNT_FAMILY_KEY);
}
export function setAccountFamily(familyId: string) {
  forgetSavedMe(tabStorage());
  localStorage.setItem(ACCOUNT_FAMILY_KEY, familyId);
  localStorage.setItem(LAST_ACCOUNT_FAMILY_KEY, familyId);
}
/** On sign-out, deleting everything, or when the account no longer opens that family. */
export function forgetLastAccountFamily() {
  localStorage.removeItem(LAST_ACCOUNT_FAMILY_KEY);
}
export function clearAccountFamily() {
  forgetSavedMe(tabStorage());
  localStorage.removeItem(ACCOUNT_FAMILY_KEY);
}
/** This phone has a family open, as a guest or through a Google account. */
export function hasFamilyHere(): boolean {
  return Boolean(getToken() || getAccountFamily());
}

// The listening language is kept on this phone only (the API can make a show in any language).
export function getListenIn(fallback: string): ShowLanguage {
  const saved = typeof window === "undefined" ? null : localStorage.getItem(LISTEN_KEY);
  const choice = saved || fallback;
  return LANGUAGES.some((l) => l.code === choice) ? (choice as ShowLanguage) : "ta-IN";
}
export function setListenIn(code: ShowLanguage) {
  localStorage.setItem(LISTEN_KEY, code);
}

// The last show that was ready, so "Replay the last show" works when the daily limit is reached.
export function getLastShow(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(LAST_SHOW_KEY);
}
export function setLastShow(id: string) {
  localStorage.setItem(LAST_SHOW_KEY, id);
}

// After Create or Join, Today opens straight on the recorder, with a short welcome line
// ("Your family is ready."). Kept in memory only: it is used once, on the next visit to Today.
let recordOnArrival: string | null = null;
export function recordOnNextToday(notice: string) {
  recordOnArrival = notice;
}
/** The welcome line, or null when Today should open as usual. */
export function shouldRecordOnArrival(): string | null {
  return recordOnArrival;
}
export function forgetRecordOnArrival() {
  recordOnArrival = null;
}

// --- errors ---

/** The API answered with an error. message is already a kind, plain sentence from the API. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** We could not reach the API at all: no signal, or the connection dropped. */
export class OfflineError extends Error {
  constructor() {
    super("No signal.");
  }
}

// --- requests ---

const SLOW_AFTER_MS = 3000; // after this, tell people the free server may be waking up
const WAKE_LIMIT_MS = 90_000; // keep retrying for up to 90 seconds while it wakes

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let woken = false;
/**
 * The free server sleeps when nobody uses it and takes up to a minute to wake. Home and Create call
 * this when they open, so the server is usually awake by the time someone taps a button.
 */
export function wakeApi() {
  if (woken || typeof window === "undefined") return;
  woken = true;
  fetch(`${API_URL}/health`).catch(() => {
    woken = false; // try again next time a page asks
  });
}

/**
 * One request to the API.
 * - onSlow(true) is called if it takes more than 3 seconds, so the screen can say the radio is waking up.
 * - If the server is still starting (no answer, or 502/503/504 from Render), it retries for up to 90 seconds.
 * - If the phone has no signal, it throws OfflineError straight away, so nothing is lost.
 */
export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown; asAccount?: boolean; withAccount?: boolean } = {},
  onSlow?: (slow: boolean) => void,
): Promise<T> {
  const headers = new Headers(init.headers);
  const accountFamily = getAccountFamily();
  // Only loaded for people who use Google sign-in, so guests never download it.
  const signIn = init.asAccount || init.withAccount || accountFamily
    ? await (await import("./account")).accountToken() : null;
  if (init.asAccount) {
    // My families: the sign-in token alone.
    if (!signIn) throw new ApiError(401, SIGNED_OUT_MESSAGE);
    headers.set("Authorization", `Bearer ${signIn}`);
  } else if (accountFamily) {
    if (!signIn) throw new ApiError(401, SIGNED_OUT_MESSAGE);
    headers.set("Authorization", `Bearer ${signIn}`);
    headers.set("X-Family-Id", accountFamily);
  } else {
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  // Create, Join and Save my family: also say which account, if someone is signed in.
  if (init.withAccount && signIn) headers.set("X-Account-Token", signIn);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(init.json);
  }

  const started = Date.now();
  const slowTimer = setTimeout(() => onSlow?.(true), SLOW_AFTER_MS);
  try {
    while (true) {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new OfflineError();
      let response: Response;
      try {
        // Give up on an answer that never comes: what is left of the 90 seconds, but at least 60 seconds,
        // so a slow upload on mobile data is not cut off.
        const left = Math.max(60_000, WAKE_LIMIT_MS - (Date.now() - started));
        const { json: _json, asAccount: _as, withAccount: _with, ...request } = init; // eslint-disable-line @typescript-eslint/no-unused-vars
        response = await fetch(`${API_URL}${path}`, { ...request, headers, body, signal: init.signal ?? AbortSignal.timeout(left) });
      } catch {
        // No answer. Either the phone lost signal, or the server is still waking up.
        if (typeof navigator !== "undefined" && !navigator.onLine) throw new OfflineError();
        if (Date.now() - started > WAKE_LIMIT_MS) throw new OfflineError();
        await sleep(3000);
        continue;
      }
      if ([502, 503, 504].includes(response.status) && Date.now() - started < WAKE_LIMIT_MS) {
        const detail = await readDetail(response);
        // Our own API also uses 503 for "couldn't listen to your note"; that one has a real message.
        if (!detail) {
          await sleep(3000);
          continue;
        }
        throw new ApiError(response.status, detail);
      }
      if (!response.ok) {
        throw new ApiError(response.status, (await readDetail(response)) || "Something went wrong. Please try again.");
      }
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    }
  } finally {
    clearTimeout(slowTimer);
    onSlow?.(false);
  }
}

async function readDetail(response: Response): Promise<string | null> {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string") return data.detail;
    // FastAPI validation errors: a list. Show the first message in plain words.
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return String(data.detail[0].msg).replace(/^Value error, /, "");
    }
  } catch {
    /* not JSON */
  }
  return null;
}

export function inviteLink(family: Family): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  // The family name rides along in the link, so the Join screen can greet people by it.
  return `${origin}/join/${family.invite_code}?f=${encodeURIComponent(family.name)}`;
}

export function whatsappLink(family: Family): string {
  const text = `Join ${family.name} on Family Radio. Leave a short voice note and hear everyone's day as one little radio show: ${inviteLink(family)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * A friendly nudge for someone who hasn't spoken today. It only opens WhatsApp with the message
 * ready; the person sending still taps Send. A direct chat needs the country code (+91...), so a
 * number without one opens WhatsApp's own contact picker instead: we never guess the country.
 */
/** True when a saved number has its country code (+91...). Numbers saved before 28 December may not. */
export function hasCountryCode(phone: string | null | undefined): boolean {
  return Boolean(phone && phone.trim().startsWith("+"));
}

/** Opens the phone's dialler. Works for older numbers without a country code too. */
export function callHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Opens a WhatsApp chat with this number, with nothing typed and nothing sent. Needs the country code. */
export function whatsappChat(phone: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}`;
}

/** For someone with no number saved: WhatsApp opens its contact picker with a kind note to send yourself. */
export function addNumberReminder(member: Member, familyName: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const text = `Hi ${member.name}, I heard you on ${familyName}'s Family Radio show and wanted to call you. Could you add your phone number in Family Radio? Open Family, then Edit my details: ${origin}/family`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function remindLink(member: Member, familyName: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const text = `Hi ${member.name}, ${familyName} is on Family Radio today. Leave a short voice note so we hear you in today's show: ${origin}/today`;
  const phone = (member.phone ?? "").trim();
  const digits = phone.replace(/\D/g, "");
  const direct = phone.startsWith("+") && digits.length >= 8;
  return `https://wa.me/${direct ? digits : ""}?text=${encodeURIComponent(text)}`;
}

export function formatInviteCode(code: string): string {
  return code.replace(/(.{4})(.{4})(.*)/, "$1-$2-$3");
}

/**
 * The family name carried in an invite link (?f=...). Anyone can edit a link, so it is untrusted:
 * control and direction-changing characters are removed, spaces are tidied, and it is cut to
 * 40 characters. React and Next.js escape it wherever it is shown. Empty means "no name".
 */
export function cleanFamilyName(raw: string | null | undefined): string | null {
  const text = (raw ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, "")
    .replace(/\s+/g, " ").trim();
  if (!text) return null;
  const letters = [...text]; // count letters, not UTF-16 halves, so an Indian-script name isn't cut mid-letter
  return letters.length > 40 ? `${letters.slice(0, 39).join("").trimEnd()}…` : text;
}
