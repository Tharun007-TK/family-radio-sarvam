"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { TextLink } from "@/components/ui";
import { OfflineError, api, languageName, showDate, type PastShow } from "@/lib/api";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; shows: PastShow[] };

/** "Meera", "Meera and Arjun", "Meera, Arjun and Paati". */
function names(list: string[]): string {
  return list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/**
 * The family's finished shows, newest first. Tapping one replays it in the Show player
 * (/show?id=...), which only fetches it: replaying never makes a new show or uses credits.
 */
export function PastShows() {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const { shows } = await api<{ shows: PastShow[] }>("/episodes");
      setState({ kind: "ready", shows });
    } catch (e) {
      setState({
        kind: "error",
        message: e instanceof OfflineError ? "No signal, so we couldn't load your past shows." : "We couldn't load your past shows.",
      });
    }
  }, []);

  useEffect(() => {
    // Loading the list when the section appears is the job of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <section id="past-shows" aria-labelledby="past-shows-title" className="bg-white px-6 pb-8 pt-7 text-ink md:px-[5%]">
      <h2 id="past-shows-title" className="text-[28px] font-semibold tracking-[-0.03em]">Past shows</h2>
      {state.kind === "loading" && <p className="mt-3 text-[17px]" aria-live="polite">Finding your past shows…</p>}
      {state.kind === "error" && (
        <div className="mt-3">
          <p className="text-[17px]" role="alert">{state.message}</p>
          <TextLink onClick={load}>Try again</TextLink>
        </div>
      )}
      {state.kind === "ready" && state.shows.length === 0 && (
        <p className="mt-3 text-[17px] leading-[1.4]">No shows yet. When someone taps Listen, the show is kept here for everyone.</p>
      )}
      {state.kind === "ready" && state.shows.length > 0 && (
        <ul className="mt-3 border-t-2 border-ink">
          {state.shows.map((show) => (
            <li key={show.id} className="border-b-2 border-ink">
              <Link href={`/show?id=${show.id}`} className="flex flex-col gap-1 py-4">
                <span className="text-[17px] font-semibold">{showDate(show.created_at)} · {languageName(show.language)}</span>
                {/* Titles are in the show's language, so Indian letters need Noto Sans. */}
                <span className="font-mixed text-[21px] font-semibold leading-[1.25] [overflow-wrap:anywhere]">
                  {show.title || "Today on Family Radio"}
                </span>
                {show.speakers.length > 0 && <span className="text-[17px]">{names(show.speakers)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
