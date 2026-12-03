import { Fragment } from "react";
import { Check } from "lucide-react";

const labels = ["Search", "Refine", "Choose", "Confirm"];

/** Where the guest is in the booking flow. `current` is 1-based. */
export function Steps({ current }: { current: number }) {
  return (
    <ol className="steps" aria-label="Booking steps" style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "";
        return (
          <Fragment key={label}>
            {i > 0 && <span className="sep" aria-hidden />}
            <li className={`step ${state}`} aria-current={n === current ? "step" : undefined}>
              <i>{n < current ? <Check size={13} /> : n}</i>
              {label}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
