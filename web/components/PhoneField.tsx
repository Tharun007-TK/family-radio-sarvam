"use client";

import { inputClass } from "./ui";

/**
 * A phone number with its own country code box, which starts on +91 and can be changed.
 * phoneFrom() joins the two into one international number. The API checks it and saves it in full
 * international form (+919876543210). A number typed with its own + keeps that code.
 */
export function PhoneField({ label, hint, defaultNumber = "" }: { label: string; hint?: string; defaultNumber?: string }) {
  // A saved number in full form already carries its code, so the box starts empty rather than show it twice.
  const defaultCountry = defaultNumber.trim().startsWith("+") ? "" : "+91";
  return (
    <div>
      <label htmlFor="phone" className="mb-[6px] block text-[17px] font-semibold">{label}</label>
      <div className="flex gap-2">
        {/* inputClass is full width, so each box takes its width from a wrapper. */}
        <div className="w-[88px] shrink-0">
          <input name="country" aria-label="Country code" defaultValue={defaultCountry} inputMode="tel" maxLength={5}
            autoComplete="tel-country-code" className={`${inputClass} px-2 text-center`} />
        </div>
        <div className="min-w-0 flex-1">
          <input id="phone" name="phone" type="tel" inputMode="tel" maxLength={20} defaultValue={defaultNumber}
            autoComplete="tel-national" className={inputClass} />
        </div>
      </div>
      {hint && <span className="mt-[6px] block text-[15px] leading-[1.4]">{hint}</span>}
    </div>
  );
}

/** The number from a form with a PhoneField, or null when the number box is empty. */
export function phoneFrom(form: FormData): string | null {
  const number = String(form.get("phone") || "").trim();
  if (!number) return null;
  if (number.startsWith("+")) return number;
  let country = String(form.get("country") || "").trim().replace(/\s/g, "");
  if (country && !country.startsWith("+")) country = `+${country}`;
  return `${country} ${number}`.trim();
}
