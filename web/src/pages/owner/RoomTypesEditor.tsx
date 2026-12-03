import { ArrowDown, ArrowUp, BedDouble, Plus, Trash2 } from "lucide-react";
import type { PropertyType, RoomType, RoomTypeInput } from "../../lib/types";
import { NumberField } from "./NumberField";

/** A room type being edited. `key` keeps React rows stable while new ones have no id yet. */
export type RoomDraft = RoomTypeInput & { key: string };

let nextKey = 1;
const newKey = () => `new-${nextKey++}`;

/** Same names the API gives a listing's first room type (Catalog.DefaultRoomName). */
export function defaultRoomName(type: PropertyType, maxGuests = 2, bedrooms = 1): string {
  switch (type) {
    case "Villa":
      return "Whole villa";
    case "Apartment":
      return bedrooms <= 0 ? "Studio" : bedrooms === 1 ? "One-bedroom apartment" : bedrooms === 2 ? "Two-bedroom apartment" : bedrooms === 3 ? "Three-bedroom apartment" : `${bedrooms}-bedroom apartment`;
    case "Hostel":
      return maxGuests <= 1 ? "Bed in a shared dorm" : "Private room";
    default:
      return maxGuests <= 1 ? "Single room" : maxGuests === 2 ? "Double room" : maxGuests === 3 ? "Triple room" : "Family room";
  }
}

/** Ideas for the next room type, so hosts aren't left staring at an empty name. */
const SUGGESTIONS: Record<PropertyType, string[]> = {
  Hotel: ["Double room", "Twin room", "Superior double", "Deluxe double with balcony", "Family room", "Junior suite", "Single room"],
  Resort: ["Double room", "Sea-view double", "Family room", "Bungalow", "Suite"],
  GuestHouse: ["Double room", "Twin room", "Family room", "Single room"],
  Apartment: ["Studio", "One-bedroom apartment", "Two-bedroom apartment", "Penthouse"],
  Villa: ["Whole villa", "Guest cottage"],
  Hostel: ["Bed in a 6-bed dorm", "Bed in a 4-bed dorm", "Private double", "Private twin"],
};

export function newRoom(type: PropertyType, existing: RoomDraft[] = []): RoomDraft {
  const taken = new Set(existing.map((r) => r.name.trim().toLowerCase()));
  const name = [defaultRoomName(type), ...SUGGESTIONS[type]].find((n) => !taken.has(n.toLowerCase())) ?? "";
  const last = existing[existing.length - 1];
  return {
    key: newKey(),
    id: null,
    name,
    description: "",
    units: 1,
    maxGuests: type === "Hostel" && name.startsWith("Bed") ? 1 : 2,
    bedrooms: 1,
    basePricePerNight: last ? Math.round((last.basePricePerNight * 1.3) / 5) * 5 : 100,
    weekendPricePerNight: null,
  };
}

export function toDraft(r: RoomType): RoomDraft {
  return {
    key: `id-${r.id}`,
    id: r.id,
    name: r.name,
    description: r.description,
    units: r.units,
    maxGuests: r.maxGuests,
    bedrooms: r.bedrooms,
    basePricePerNight: r.basePricePerNight,
    weekendPricePerNight: r.weekendPricePerNight,
  };
}

export function validateRooms(rooms: RoomDraft[]): string | undefined {
  if (rooms.length === 0) return "Add at least one room type.";
  for (const r of rooms) {
    const name = r.name.trim() || "A room type";
    if (!r.name.trim()) return "Give every room type a name, e.g. “Double room”.";
    if (r.units < 1) return `${name}: you need at least one.`;
    if (r.maxGuests < 1) return `${name}: allow at least one guest.`;
    if (!(r.basePricePerNight > 0)) return `${name}: set a nightly price above zero.`;
    if (r.weekendPricePerNight !== null && !(r.weekendPricePerNight > 0)) return `${name}: set a weekend price above zero, or turn it off.`;
  }
  const names = rooms.map((r) => r.name.trim().toLowerCase());
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) return `Two room types have the same name. Give each its own.`;
  return undefined;
}

function weekendNote(base: number, weekend: number) {
  if (!(base > 0) || !(weekend > 0)) return "";
  const pct = Math.round(((weekend - base) / base) * 100);
  if (pct === 0) return "Same as weekdays.";
  return pct > 0 ? `${pct}% more than weekdays.` : `${-pct}% less than weekdays.`;
}

/** The kinds of room a listing has. Each has its own count, size and prices; the deal tiers apply to all of them. */
export function RoomTypesEditor({
  rooms,
  type,
  onChange,
  touched,
}: {
  rooms: RoomDraft[];
  type: PropertyType;
  onChange: (rooms: RoomDraft[]) => void;
  touched: boolean;
}) {
  const update = (key: string, patch: Partial<RoomDraft>) => onChange(rooms.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, by: number) => {
    const next = [...rooms];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "12px" }}>
      {rooms.map((r, i) => {
        const hasWeekend = r.weekendPricePerNight !== null;
        return (
          <div key={r.key} className="own-room">
            <div className="own-room-head">
              <span className="own-room-index">
                <BedDouble />
              </span>
              <input
                className="input own-room-name"
                value={r.name}
                maxLength={80}
                placeholder="e.g. Double room with sea view"
                list="own-room-names"
                onChange={(e) => update(r.key, { name: e.target.value })}
                aria-label={`Name of room type ${i + 1}`}
                aria-invalid={touched && !r.name.trim()}
              />
              {rooms.length > 1 && (
                <>
                  <button type="button" className="btn btn-sm btn-icon btn-subtle" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    <ArrowUp />
                  </button>
                  <button type="button" className="btn btn-sm btn-icon btn-subtle" disabled={i === rooms.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    <ArrowDown />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon btn-subtle"
                    onClick={() => onChange(rooms.filter((x) => x.key !== r.key))}
                    aria-label={`Remove ${r.name || "this room type"}`}
                    title="Remove this room type"
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>

            <div className="own-room-grid">
              <div className="field">
                <label htmlFor={`${r.key}-units`}>How many</label>
                <NumberField id={`${r.key}-units`} value={r.units} onChange={(v) => update(r.key, { units: Math.min(500, Math.max(1, Math.round(v))) })} min={1} max={500} />
              </div>
              <div className="field">
                <label htmlFor={`${r.key}-guests`}>Guests each</label>
                <NumberField id={`${r.key}-guests`} value={r.maxGuests} onChange={(v) => update(r.key, { maxGuests: Math.min(40, Math.max(1, Math.round(v))) })} min={1} max={40} />
              </div>
              <div className="field">
                <label htmlFor={`${r.key}-bedrooms`}>Bedrooms</label>
                <NumberField id={`${r.key}-bedrooms`} value={r.bedrooms} onChange={(v) => update(r.key, { bedrooms: Math.min(20, Math.max(0, Math.round(v))) })} min={0} max={20} />
              </div>
              <div className="field">
                <label htmlFor={`${r.key}-price`}>Price per night</label>
                <NumberField
                  id={`${r.key}-price`}
                  value={r.basePricePerNight}
                  onChange={(v) => update(r.key, { basePricePerNight: Math.max(0, v) })}
                  min={1}
                  prefix="€"
                />
              </div>
            </div>

            <div className="own-room-weekend">
              <label className="check">
                <input
                  type="checkbox"
                  checked={hasWeekend}
                  onChange={(e) =>
                    update(r.key, {
                      weekendPricePerNight: e.target.checked ? Math.max(1, Math.round((r.basePricePerNight * 1.2) / 5) * 5) : null,
                    })
                  }
                />
                <span>
                  Different price on weekends <span className="muted">· Friday and Saturday nights</span>
                </span>
              </label>
              {hasWeekend && (
                <div className="row wrap" style={{ ["--gap" as string]: "10px" }}>
                  <div style={{ width: 150 }}>
                    <NumberField
                      id={`${r.key}-weekend`}
                      value={r.weekendPricePerNight ?? 0}
                      onChange={(v) => update(r.key, { weekendPricePerNight: Math.max(0, v) })}
                      min={1}
                      prefix="€"
                      ariaLabel={`Weekend price for ${r.name || "this room type"}`}
                    />
                  </div>
                  <span className="small muted">{weekendNote(r.basePricePerNight, r.weekendPricePerNight ?? 0)}</span>
                </div>
              )}
            </div>

            <input
              className="input own-room-desc"
              value={r.description}
              maxLength={200}
              placeholder="Short description (optional): king-size bed, sea view, 25 m²…"
              onChange={(e) => update(r.key, { description: e.target.value })}
              aria-label={`Description of ${r.name || "this room type"}`}
            />
          </div>
        );
      })}

      <datalist id="own-room-names">
        {SUGGESTIONS[type].map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      {rooms.length < 20 && (
        <button type="button" className="btn own-room-add" onClick={() => onChange([...rooms, newRoom(type, rooms)])}>
          <Plus /> Add another room type
        </button>
      )}
    </div>
  );
}
