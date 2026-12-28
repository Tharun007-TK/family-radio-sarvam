"use client";

import { LANGUAGES, type ShowLanguage } from "@/lib/api";

/**
 * The six show languages as large buttons, each written in its own script, with the English name
 * small underneath. They are real radio buttons, so a form sends the choice as `name`, and arrow keys
 * move between them. Square corners: only things you press to speak or play are round.
 */
export function LanguageChoice({ name = "language", value, onChange, label = "I'd like to listen in" }: {
  name?: string; value: ShowLanguage; onChange: (code: ShowLanguage) => void; label?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-[6px] block text-[17px] font-semibold">{label}</legend>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {LANGUAGES.map((l) => {
          const chosen = l.code === value;
          return (
            <label key={l.code}
              className={`relative flex min-h-[64px] cursor-pointer flex-col justify-center border-2 border-ink px-4 py-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-ink ${chosen ? "bg-ink text-white" : "bg-white text-ink"}`}>
              <input type="radio" name={name} value={l.code} checked={chosen} onChange={() => onChange(l.code)}
                className="absolute size-px opacity-0" />
              <span lang={l.code.split("-")[0]} className="font-mixed text-[22px] font-semibold leading-[1.45]">{l.native}</span>
              {l.native !== l.name && <span className="text-[15px] font-medium leading-[1.3]">{l.name}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
