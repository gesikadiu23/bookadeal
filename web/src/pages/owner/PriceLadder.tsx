import { useState } from "react";
import { EyeOff, Handshake, Tag, Zap } from "lucide-react";
import { money } from "../../lib/format";
import { floorPrice } from "./pricing";

/**
 * Live picture of where guest budgets land for this listing:
 * full price → instant approval → your approval → hidden.
 */
export function PriceLadder({ price, autoPct, manualPct }: { price: number; autoPct: number; manualPct: number }) {
  const [nights, setNights] = useState(3);
  const base = Math.max(0, price);
  const instant = floorPrice(base, autoPct);
  const manual = floorPrice(base, manualPct);
  const hasInstant = autoPct > 0;
  const hasManual = manualPct > autoPct;

  // Scale the bar around the interesting part, not from zero.
  const lo = Math.min(manual, instant, base) * 0.82;
  const hi = base * 1.1 || 1;
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;

  const rows = [
    {
      key: "full",
      icon: <Tag />,
      title: "Full price",
      amount: base,
      text: "Budgets at or above your list price book normally.",
    },
    {
      key: "instant",
      icon: <Zap />,
      title: "Instant approval",
      amount: hasInstant ? instant : null,
      text: hasInstant
        ? `Budgets from ${money(instant)} to ${money(base - 0.01)} book straight away. Guests see "${money(base - instant)} off".`
        : "Switched off. Set a percentage above 0 to accept lower budgets automatically.",
    },
    {
      key: "manual",
      icon: <Handshake />,
      title: "Your approval",
      amount: hasManual ? manual : null,
      text: hasManual
        ? `Budgets from ${money(manual)} to ${money((hasInstant ? instant : base) - 0.01)} reach you as offers to accept, counter or decline.`
        : "Switched off. Set it higher than the instant tier to receive offers.",
    },
    {
      key: "hidden",
      icon: <EyeOff />,
      title: "Not shown",
      amount: null,
      text: `Below ${money(hasManual ? manual : hasInstant ? instant : base)}, guests don't see this listing at all.`,
    },
  ];

  return (
    <div className="own-ladder">
      <div className="own-ladder-bar" aria-hidden>
        <span className="zone zone-hidden" style={{ left: 0, width: pos(hasManual ? manual : hasInstant ? instant : base) }} />
        {hasManual && (
          <span className="zone zone-manual" style={{ left: pos(manual), width: `calc(${pos(hasInstant ? instant : base)} - ${pos(manual)})` }} />
        )}
        {hasInstant && <span className="zone zone-instant" style={{ left: pos(instant), width: `calc(${pos(base)} - ${pos(instant)})` }} />}
        <span className="zone zone-full" style={{ left: pos(base), right: 0 }} />
        {hasManual && <Tick at={pos(manual)} label={money(manual)} />}
        {hasInstant && <Tick at={pos(instant)} label={money(instant)} below />}
        <Tick at={pos(base)} label={money(base)} strong />
      </div>

      <ul className="own-ladder-rows">
        {rows.map((r) => (
          <li key={r.key} className={`own-ladder-row row-${r.key}${r.amount === null && r.key !== "hidden" ? " off" : ""}`}>
            <span className="own-ladder-icon">{r.icon}</span>
            <div className="spacer">
              <b>{r.title}</b>
              <p className="small muted">{r.text}</p>
            </div>
            <span className="own-ladder-amount">{r.amount === null ? "–" : money(r.amount)}</span>
          </li>
        ))}
      </ul>

      <div className="own-ladder-example">
        <div className="row" style={{ ["--gap" as string]: "8px" }}>
          <span className="strong small">Example stay</span>
          <span className="spacer" />
          <div className="segmented" role="group" aria-label="Nights in example">
            {[1, 3, 7].map((n) => (
              <button key={n} aria-pressed={nights === n} onClick={() => setNights(n)} type="button">
                {n} {n === 1 ? "night" : "nights"}
              </button>
            ))}
          </div>
        </div>
        <div className="own-example-grid">
          <div>
            <span className="small muted">List price</span>
            <b>{money(base * nights)}</b>
          </div>
          <div>
            <span className="small muted">Instant from</span>
            <b>{hasInstant ? money(instant * nights) : "–"}</b>
          </div>
          <div>
            <span className="small muted">Offers from</span>
            <b>{hasManual ? money(manual * nights) : "–"}</b>
          </div>
        </div>
      </div>
    </div>
  );
}

function Tick({ at, label, strong, below }: { at: string; label: string; strong?: boolean; below?: boolean }) {
  return (
    <span className={`own-ladder-tick${strong ? " strong" : ""}${below ? " below" : ""}`} style={{ left: at }}>
      <span>{label}</span>
    </span>
  );
}
