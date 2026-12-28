"use client";

import type { ReactNode } from "react";
import type { Me } from "@/lib/api";
import { useMe } from "@/lib/useMe";
import { Phone } from "./Phone";
import { StateScreen } from "./StateScreen";
import { Button, ButtonLink, Waking } from "./ui";

/** Loads the family, then shows the screen. Handles loading, signed out, no signal and errors in one place. */
export function MeGate({ children }: { children: (me: Me, reload: () => Promise<void>) => ReactNode }) {
  const { state, slow, reload } = useMe();
  if (state.kind === "ready") return <>{children(state.me, reload)}</>;
  // Loading, signed out, no signal and errors: phone screens, with their own wide layout from 768 px.
  return <Phone wide><GateState state={state} slow={slow} reload={reload} /></Phone>;
}

function GateState({ state, slow, reload }: Pick<ReturnType<typeof useMe>, "state" | "slow" | "reload">) {

  if (state.kind === "loading") {
    return (
      <main className="flex flex-1 flex-col justify-end gap-4 p-6 pb-10 md:px-[5%] md:pb-14" aria-busy="true">
        <h1 className="text-5xl md:text-[clamp(52px,6.4vw,92px)] md:leading-[0.88] md:tracking-[-0.04em]">Tuning in…</h1>
        <Waking show={slow} />
      </main>
    );
  }
  if (state.kind === "signed-out") {
    return (
      <StateScreen look="turmeric" title="Let's find your family."
        actions={<><ButtonLink tone="ink" href="/join">I have an invite</ButtonLink>
          <ButtonLink tone="white" href="/create">Start a family</ButtonLink></>}>
        <p>This phone isn&apos;t part of a family yet. Open the invite link your family sent you, or start a new family.</p>
      </StateScreen>
    );
  }
  if (state.kind === "account-ended") {
    return (
      <StateScreen look="turmeric" title={state.expired ? "Please sign in again." : "Let's find your family."}
        actions={<ButtonLink tone="ink" href="/account">{state.expired ? "Sign in" : "My families"}</ButtonLink>}>
        <p>{state.expired ? "Your sign-in has ended. Your families and shows are all still there." : state.message}</p>
      </StateScreen>
    );
  }
  if (state.kind === "offline") {
    return (
      <StateScreen look="ink" title="No signal right now."
        actions={<Button tone="turmeric" onClick={reload}>Try again</Button>}>
        <p>We couldn&apos;t reach the radio. Check your internet, then try again.</p>
      </StateScreen>
    );
  }
  if (state.kind === "error") {
    return (
      <StateScreen look="peacock" title="Something went wrong."
        actions={<Button tone="white" onClick={reload}>Try again</Button>}>
        <p>{state.message}</p>
      </StateScreen>
    );
  }
  return null;
}
