import { useEffect, useState, type CSSProperties } from "react";
import { money } from "../lib/format";

/**
 * Budget for the whole stay. Moves freely while dragging and reports the value when released,
 * so results don't reload on every pixel.
 */
export function BudgetSlider({
  value,
  max,
  nights,
  onCommit,
}: {
  value: number | null;
  max: number;
  nights: number;
  onCommit: (value: number | null) => void;
}) {
  const ceiling = Math.max(100, Math.ceil(max / 50) * 50);
  const [draft, setDraft] = useState(value ?? ceiling);
  useEffect(() => {
    setDraft(value ?? ceiling);
  }, [value, ceiling]);

  const step = ceiling > 2000 ? 25 : 10;
  const fill = `${Math.min(100, (draft / ceiling) * 100)}%`;
  const commit = () => onCommit(draft >= ceiling && value === null ? null : draft);

  return (
    <div>
      <div className="budget-value">
        <b>{value === null && draft >= ceiling ? "Any" : money(draft)}</b>
        <span className="muted small">{value === null && draft >= ceiling ? "no budget set" : `≈ ${money(Math.floor(draft / Math.max(1, nights)))} a night`}</span>
      </div>
      <input
        className="range"
        type="range"
        min={step}
        max={ceiling}
        step={step}
        value={draft}
        style={{ "--fill": fill } as CSSProperties}
        onChange={(e) => setDraft(Number(e.target.value))}
        onMouseUp={commit}
        onTouchEnd={commit}
        onKeyUp={commit}
        aria-label="Budget for the stay"
      />
      <div className="range-labels">
        <span>{money(step)}</span>
        <span>{money(ceiling)}</span>
      </div>
      {value !== null && (
        <button type="button" className="btn btn-subtle btn-sm" style={{ paddingLeft: 0, marginTop: 6 }} onClick={() => onCommit(null)}>
          Clear budget
        </button>
      )}
    </div>
  );
}
