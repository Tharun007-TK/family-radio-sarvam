"use client";

import { useEffect, useState } from "react";
import { Coil } from "@/components/Coil";
import { ButtonLink } from "@/components/ui";
import { getToken } from "@/lib/api";

export default function Home() {
  const [member, setMember] = useState(false);
  useEffect(() => {
    // Reading this phone's saved token is only possible after the page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMember(Boolean(getToken()));
  }, []);

  return (
    <main className="on-dark relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-kumkum text-white">
      <Coil color="#ffb81c" className="pointer-events-none absolute -left-[12%] -top-[22%] w-[125%]" />
      <div className="relative mt-auto space-y-5 px-6 pb-8 pt-[70%]">
        <h1 className="text-6xl">Your family, on air.</h1>
        <p className="text-lg">
          Everyone leaves a short voice note. Tap Listen and hear them all in one small show, in your language.
        </p>
        <div className="space-y-3 pt-2">
          {member ? (
            <ButtonLink tone="ink" href="/today">Go to today</ButtonLink>
          ) : (
            <>
              <ButtonLink tone="ink" href="/create">Start your family</ButtonLink>
              <ButtonLink tone="white" href="/join" icon={null}>I have an invite</ButtonLink>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
