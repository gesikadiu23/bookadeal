import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { propertyTypeLabel } from "../lib/format";
import type { SearchState } from "../lib/search";
import type { Meta, PropertyType } from "../lib/types";
import { FacilityIcon, TagIcon } from "./icons";
import { Stars } from "./ui";

export type FilterPatch = Partial<Pick<SearchState, "tags" | "stars" | "types" | "facilities" | "maxDistanceKm">>;

const distances: { label: string; value: number | null }[] = [
  { label: "Any distance", value: null },
  { label: "Within 1 km", value: 1 },
  { label: "Within 5 km", value: 5 },
  { label: "Within 20 km", value: 20 },
];

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function activeFilterCount(s: SearchState): number {
  return s.tags.length + s.stars.length + s.types.length + s.facilities.length + (s.maxDistanceKm ? 1 : 0);
}

/** The second round of filters: used on the optional refine step and in the results sidebar. */
export function FiltersPanel({
  value,
  meta,
  onChange,
  columns = false,
  facilityLimit,
}: {
  value: SearchState;
  meta: Meta | undefined;
  onChange: (patch: FilterPatch) => void;
  columns?: boolean;
  facilityLimit?: number;
}) {
  const [allFacilities, setAllFacilities] = useState(!facilityLimit);
  const facilities = meta?.facilities ?? [];
  const shownFacilities = allFacilities ? facilities : facilities.slice(0, facilityLimit);
  const cols = columns ? "filter-cols" : "";

  return (
    <div>
      <Section title="Popular filters" count={value.tags.length}>
        <div className="chip-row">
          {(meta?.tags ?? []).map((t) => (
            <button
              key={t}
              type="button"
              className="chip chip-toggle"
              aria-pressed={value.tags.includes(t)}
              onClick={() => onChange({ tags: toggle(value.tags, t) })}
            >
              <TagIcon name={t} /> {t}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Star rating" count={value.stars.length}>
        <div className={cols}>
          {[5, 4, 3, 2, 1].map((n) => (
            <label key={n} className="check">
              <input type="checkbox" checked={value.stars.includes(n)} onChange={() => onChange({ stars: toggle(value.stars, n) })} />
              <Stars count={n} />
            </label>
          ))}
          <label className="check">
            <input type="checkbox" checked={value.stars.includes(0)} onChange={() => onChange({ stars: toggle(value.stars, 0) })} />
            Unrated (apartments, villas, guesthouses)
          </label>
        </div>
      </Section>

      <Section title="Distance from centre" count={value.maxDistanceKm ? 1 : 0}>
        <div className={cols}>
          {distances.map((d) => (
            <label key={d.label} className="check">
              <input
                type="radio"
                name="distance"
                checked={value.maxDistanceKm === d.value}
                onChange={() => onChange({ maxDistanceKm: d.value })}
              />
              {d.label}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Property type" count={value.types.length}>
        <div className="chip-row">
          {(meta?.types ?? []).map((t) => (
            <button
              key={t}
              type="button"
              className="chip chip-toggle"
              aria-pressed={value.types.includes(t)}
              onClick={() => onChange({ types: toggle(value.types, t) })}
            >
              {propertyTypeLabel[t as PropertyType] ?? t}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Facilities" count={value.facilities.length}>
        <div className={cols}>
          {shownFacilities.map((f) => (
            <label key={f} className="check">
              <input type="checkbox" checked={value.facilities.includes(f)} onChange={() => onChange({ facilities: toggle(value.facilities, f) })} />
              <FacilityIcon name={f} />
              {f}
            </label>
          ))}
        </div>
        {facilityLimit && facilities.length > facilityLimit && (
          <button type="button" className="btn btn-subtle btn-sm" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => setAllFacilities((a) => !a)}>
            {allFacilities ? "Show fewer" : `Show all ${facilities.length}`}
          </button>
        )}
      </Section>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="filter-section">
      <button type="button" className="filter-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {title}
        {count > 0 && <span className="badge badge-brand">{count}</span>}
        <ChevronDown />
      </button>
      {open && <div className="filter-body">{children}</div>}
    </div>
  );
}
