import { Link } from "react-router";

/** Wordmark: a price tag in Teams purple, "book" + "a deal". */
export function Logo({ inverted = false, to = "/" }: { inverted?: boolean; to?: string }) {
  return (
    <Link to={to} className={`logo${inverted ? " logo-inverted" : ""}`} aria-label="bookadeal.com home">
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden>
        <rect width="32" height="32" rx="9" fill="var(--brand)" />
        <path d="M8.5 9.5h8.4c3.3 0 5.3 1.7 5.3 4.2 0 1.6-.9 2.8-2.3 3.4 1.9.5 3 1.9 3 3.8 0 2.9-2.3 4.6-5.9 4.6H8.5z" fill="#fff" />
        <circle cx="22.5" cy="9.5" r="3.6" fill="var(--brand-140)" />
      </svg>
      <span className="logo-word">
        book<b>a</b>deal<span className="logo-tld">.com</span>
      </span>
    </Link>
  );
}
