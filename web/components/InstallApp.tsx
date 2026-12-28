"use client";

import { useEffect, useState } from "react";
import { ACCOUNTS_ON } from "@/lib/api";
import { isIphoneAgent } from "@/lib/install";
import { TextLink } from "./ui";

// Chrome's install event. Not in TypeScript's own list of browser types yet.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

type Way = "none" | "android" | "iphone";

// Off until the installed app has been tested on a real iPhone (storage and Google sign-in work
// differently there). While off, iPhones see no link and no steps. Set to true to show them.
export const IPHONE_STEPS_ON = false;

/** Already opened from the home screen? Then there is nothing to install. */
function installed(): boolean {
  return window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * "Install app", on Family only, and never a pop-up of its own.
 * - Android (Chrome): shown once the browser says the app can be installed. Chrome's own automatic
 *   install banner is held back; the browser's install box opens only when this is tapped.
 * - iPhone: there is no install button in Safari, so tapping shows the Add to Home Screen steps.
 *   Hidden for now (IPHONE_STEPS_ON).
 * - Already installed, or another browser: nothing is shown.
 */
export function InstallApp({ linked }: { linked?: boolean }) {
  const [way, setWay] = useState<Way>("none");
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (installed()) return;
    // Which phone this is is only known in the browser, after the page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (IPHONE_STEPS_ON && isIphoneAgent(navigator.userAgent, navigator.maxTouchPoints)) setWay("iphone");
    const ready = (e: Event) => {
      e.preventDefault(); // no automatic banner
      setEvent(e as InstallEvent);
      setWay("android");
    };
    const done = () => setWay("none");
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (way === "none") return null;

  if (way === "android") {
    return (
      <TextLink onClick={async () => {
        if (!event) return;
        await event.prompt(); // the browser's own "Install Family Radio?" box
        await event.userChoice;
        setEvent(null); // one box per event; Chrome sends a new event if it can ask again later
        setWay("none");
      }}>Install app</TextLink>
    );
  }

  return (
    <div>
      <button type="button" onClick={() => setSteps((open) => !open)} aria-expanded={steps}
        className="inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4">
        Install app
      </button>
      {steps && (
        <div className="pb-2 pt-1 text-[17px] leading-[1.4]">
          {ACCOUNTS_ON && !linked && (
            // An app on the iPhone home screen keeps its own storage, apart from Safari, so a guest
            // would have to join again there. With Google, they sign in once and their family is there.
            <p className="mb-3 font-semibold">First, save your family with Google above. The app on your home screen opens separately from Safari, and Google is how it finds your family.</p>
          )}
          <ol className="list-decimal pl-6">
            <li>In Safari, tap the Share button: the square with an arrow pointing up.</li>
            <li>Tap Add to Home Screen.</li>
            <li>Tap Add. Family Radio is now on your home screen.</li>
          </ol>
          {ACCOUNTS_ON && <p className="mt-3">Then open it and sign in with Google.</p>}
        </div>
      )}
    </div>
  );
}
