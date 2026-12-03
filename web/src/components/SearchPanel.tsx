import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { CalendarDays, MapPin, Minus, Plus, Search, Users, Wallet } from "lucide-react";
import { api, toQuery } from "../lib/api";
import { addDays, money, nightsBetween, plural, today } from "../lib/format";
import { rememberSearch, searchQuery, type SearchState } from "../lib/search";
import type { Destination } from "../lib/types";

let destinationsCache: Promise<Destination[]> | null = null;
function loadDestinations() {
  destinationsCache ??= api.get<Destination[]>("/api/destinations").catch(() => {
    destinationsCache = null;
    return [];
  });
  return destinationsCache;
}

/**
 * The main search: where, when, budget, who. On the home page it leads to the optional refine step;
 * on the results page (compact) it searches again straight away and keeps the filters.
 */
export function SearchPanel({
  initial,
  compact = false,
  onCityChange,
}: {
  initial: SearchState;
  compact?: boolean;
  /** Called with whatever is in the Where field as it changes (the home page uses it for the hero photos). */
  onCityChange?: (city: string) => void;
}) {
  const navigate = useNavigate();
  const [s, setS] = useState<SearchState>(initial);
  const [budgetText, setBudgetText] = useState(initial.budget ? String(initial.budget) : "");
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [showCities, setShowCities] = useState(false);
  const [showGuests, setShowGuests] = useState(false);
  const [error, setError] = useState<string>();
  const guestsRef = useRef<HTMLDivElement>(null);
  const cityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setS(initial);
    setBudgetText(initial.budget ? String(initial.budget) : "");
  }, [initial]);

  useEffect(() => {
    loadDestinations().then(setDestinations);
  }, []);

  useEffect(() => {
    onCityChange?.(s.city);
  }, [s.city, onCityChange]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!guestsRef.current?.contains(e.target as Node)) setShowGuests(false);
      if (!cityRef.current?.contains(e.target as Node)) setShowCities(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const nights = nightsBetween(s.checkIn, s.checkOut);
  const budget = budgetText ? Number(budgetText) : null;

  const matches = useMemo(() => {
    const q = s.city.trim().toLowerCase();
    return destinations.filter((d) => !q || d.city.toLowerCase().includes(q)).slice(0, 6);
  }, [destinations, s.city]);

  const set = (patch: Partial<SearchState>) => setS((prev) => ({ ...prev, ...patch }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (nights < 1) return setError("Check-out must be after check-in.");
    if (s.checkIn < today()) return setError("Check-in can't be in the past.");
    if (budget !== null && (Number.isNaN(budget) || budget <= 0)) return setError("Enter a budget above zero, or leave it empty.");
    setError(undefined);
    const next = { ...s, budget };
    rememberSearch(next);
    navigate((compact ? "/search" : "/search/refine") + toQuery(searchQuery(next)));
  };

  return (
    <form onSubmit={submit}>
      <div className={`search-panel${compact ? " compact" : ""}`}>
        <div className="search-field" ref={cityRef} onClick={() => setShowCities(true)}>
          <label className="search-label" htmlFor="sp-city">
            <MapPin /> Where
          </label>
          <input
            id="sp-city"
            autoComplete="off"
            placeholder="Anywhere in Albania"
            value={s.city}
            onChange={(e) => {
              set({ city: e.target.value });
              setShowCities(true);
            }}
            onFocus={() => setShowCities(true)}
            onKeyDown={(e) => e.key === "Escape" && setShowCities(false)}
          />
          {showCities && matches.length > 0 && (
            <div className="suggestions" role="listbox">
              {matches.map((d) => (
                <button
                  type="button"
                  key={d.city}
                  role="option"
                  aria-selected={d.city === s.city}
                  onClick={(e) => {
                    e.stopPropagation();
                    set({ city: d.city });
                    setShowCities(false);
                  }}
                >
                  <span className="sug-icon">
                    <MapPin />
                  </span>
                  <span>
                    <b>{d.city}</b>
                    <small>
                      {plural(d.propertyCount, "stay")} · from {money(d.fromPrice)} a night
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="search-field">
          <span className="search-label">
            <CalendarDays /> Dates
          </span>
          <div className="search-dates">
            <input
              type="date"
              aria-label="Check-in"
              value={s.checkIn}
              min={today()}
              onChange={(e) => {
                const checkIn = e.target.value;
                if (!checkIn) return;
                set({ checkIn, checkOut: s.checkOut <= checkIn ? addDays(checkIn, 1) : s.checkOut });
              }}
            />
            <span>→</span>
            <input
              type="date"
              aria-label="Check-out"
              value={s.checkOut}
              min={addDays(s.checkIn, 1)}
              onChange={(e) => e.target.value && set({ checkOut: e.target.value })}
            />
          </div>
        </div>

        <div className="search-field">
          <label className="search-label" htmlFor="sp-budget">
            <Wallet /> Budget for the stay
          </label>
          <input
            id="sp-budget"
            inputMode="numeric"
            placeholder="€ any"
            value={budgetText ? `€ ${budgetText}` : ""}
            onChange={(e) => setBudgetText(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
          />
          {!compact && (
            <span className="search-hint">
              {budget && nights > 0 ? `≈ ${money(Math.floor(budget / nights))} a night` : "Unlocks deals below list price"}
            </span>
          )}
        </div>

        <div className="search-field" ref={guestsRef} onClick={() => setShowGuests(true)} style={{ cursor: "pointer" }}>
          <span className="search-label">
            <Users /> Who
          </span>
          <input readOnly value={`${plural(s.guests, "guest")} · ${plural(s.rooms, "room")}`} aria-label="Guests and rooms" style={{ cursor: "pointer" }} />
          {showGuests && (
            <div className="popover" onClick={(e) => e.stopPropagation()}>
              <Counter label="Guests" hint="Adults and children" value={s.guests} min={1} max={20} onChange={(guests) => set({ guests, rooms: Math.min(s.rooms, guests) })} />
              <Counter label="Rooms" value={s.rooms} min={1} max={Math.min(10, s.guests)} onChange={(rooms) => set({ rooms })} />
              <button type="button" className="btn btn-tint btn-block btn-sm" style={{ marginTop: 8 }} onClick={() => setShowGuests(false)}>
                Done
              </button>
            </div>
          )}
        </div>

        <button className="btn btn-primary btn-glow search-submit" type="submit">
          <Search /> {compact ? "Update" : "Search"}
        </button>
      </div>
      {error && (
        <div className="alert alert-danger" style={{ marginTop: 10 }}>
          {error}
        </div>
      )}
    </form>
  );
}

function Counter({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="counter-row">
      <div>
        <b>{label}</b>
        {hint && <div className="small muted">{hint}</div>}
      </div>
      <div className="counter">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Minus />
        </button>
        <output>{value}</output>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus />
        </button>
      </div>
    </div>
  );
}
