import Link from "next/link";
import type { ReactNode } from "react";

// Square corners everywhere. Main buttons at least 64 px tall.
const tones = {
  kumkum: "bg-kumkum text-white",
  ink: "bg-ink text-white",
  white: "bg-white text-ink",
  turmeric: "bg-turmeric text-ink",
} as const;
type Tone = keyof typeof tones;

const base =
  "flex min-h-[64px] w-full items-center justify-between gap-4 px-[22px] text-[19px] font-semibold disabled:opacity-60";

export function Arrow() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth={2.5} />
    </svg>
  );
}

export function Button({
  tone = "kumkum", children, icon = <Arrow />, ...props
}: { tone?: Tone; icon?: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} className={`${base} ${tones[tone]} ${props.className ?? ""}`}>
      <span>{children}</span>
      {icon}
    </button>
  );
}

export function ButtonLink({
  tone = "kumkum", href, children, icon = <Arrow />, external = false, replace = false, onClick,
}: {
  tone?: Tone; href: string; children: ReactNode; icon?: ReactNode; external?: boolean; replace?: boolean;
  onClick?: () => void;
}) {
  const className = `${base} ${tones[tone]}`;
  if (external) {
    return (
      <a href={href} className={className} target="_blank" rel="noopener noreferrer">
        <span>{children}</span>
        {icon}
      </a>
    );
  }
  return (
    <Link href={href} replace={replace} onClick={onClick} className={className}>
      <span>{children}</span>
      {icon}
    </Link>
  );
}

export function TextLink({ href, children, onClick, replace = false, onNavigate }: {
  href?: string; children: ReactNode; onClick?: () => void; replace?: boolean;
  onNavigate?: () => void; // a link (with href) that should also run something as it is followed
}) {
  const className = "inline-flex min-h-[44px] items-center text-[17px] font-semibold underline underline-offset-4";
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {children}
      </button>
    );
  }
  return (
    <Link href={href ?? "/"} replace={replace} onClick={onNavigate} className={className}>
      {children}
    </Link>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-[6px] block text-[17px] font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-[6px] block text-[15px] leading-[1.4]">{hint}</span>}
    </label>
  );
}

export const inputClass = "block h-[56px] w-full rounded-none border-2 border-ink bg-white px-4 text-[19px] font-medium text-ink";

/** Shown when the free server takes a while to answer. */
export function Waking({ show, dark = false }: { show: boolean; dark?: boolean }) {
  if (!show) return null;
  return (
    <p role="status" className={`text-base ${dark ? "text-white" : "text-ink"}`}>
      Waking up the radio. The first visit of the day can take up to a minute.
    </p>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="border-l-4 border-kumkum bg-white px-4 py-3 text-ink">
      {message}
    </p>
  );
}

/** A telephone handset: red buttons that call. */
export function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinejoin="round">
      <path d="M5 3h4l2 5-2.5 1.8a12 12 0 0 0 5.7 5.7L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" />
    </svg>
  );
}
