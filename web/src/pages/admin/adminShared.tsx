import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Modal } from "../../components/ui";

/** Compact money for KPI tiles: €9,189 in full under ten thousand, €36.7K above. */
export function compactMoney(value: number): string {
  if (Math.abs(value) < 10_000) return `€${Math.round(value).toLocaleString("en-IE")}`;
  if (Math.abs(value) < 1_000_000) return `€${(value / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `€${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/** Counts in full under ten thousand, compact above. */
export function compactCount(value: number): string {
  if (value < 10_000) return value.toLocaleString("en-IE");
  return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}K`;
}

/** "20 Nov 2026" from an ISO date-time. */
export function dayOf(isoDateTime: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(isoDateTime));
}

/** Case-insensitive match of a search term against any of the given fields. */
export function matches(term: string, ...fields: (string | null | undefined)[]): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return fields.some((f) => f?.toLowerCase().includes(t));
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="admin-search">
      <Search aria-hidden />
      <span className="sr-only">{placeholder}</span>
      <input className="input" type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A tab row with counts, used to filter tables by status. */
export function FilterTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="tabs admin-tabs" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <span className="count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Ask before a consequential action. `onConfirm` returns false (or throws) to keep the dialog open. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<boolean | void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const confirm = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const ok = await onConfirm();
      if (ok !== false) onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Keep as is
          </button>
          <button className={`btn ${danger ? "btn-danger-solid" : "btn-primary"}`} onClick={confirm} disabled={busy}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="muted">{children}</div>
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Tell the admin shell that listing statuses changed, so the "in review" badge refreshes. */
export const REVIEW_CHANGED = "bookadeal:admin-review-changed";
export function notifyReviewChanged() {
  window.dispatchEvent(new Event(REVIEW_CHANGED));
}

/** Debounce a fast-changing value (search boxes). */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
