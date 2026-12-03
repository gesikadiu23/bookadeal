import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  BedDouble,
  CalendarRange,
  ExternalLink,
  ImagePlus,
  Info,
  Link2,
  ListChecks,
  MapPin,
  Percent,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { PropertyStatusBadge } from "../../components/StatusBadge";
import { ErrorNote, Loading, Stars, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { money, propertyTypeLabel } from "../../lib/format";
import { sized } from "../../lib/images";
import type { Meta, OwnerProperty, PropertyInput, PropertyType } from "../../lib/types";
import { useAction, useAsync } from "../../lib/useAsync";
import { LocationPicker } from "../../components/maps/LocationPicker";
import type { LatLngTuple } from "../../lib/map";
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { defaultRoomName, newRoom, RoomTypesEditor, toDraft, validateRooms, type RoomDraft } from "./RoomTypesEditor";
import { NumberField } from "./NumberField";
import { PriceLadder } from "./PriceLadder";
import { floorPrice } from "./pricing";

/** Used until /api/meta answers with the admin's cap. The API enforces the real limit either way. */
const DEFAULT_MAX_DISCOUNT = 50;

/** The form: the listing as the API takes it, with room types that can't have ids yet. */
type FormState = Omit<PropertyInput, "roomTypes"> & { roomTypes: RoomDraft[] };

const EMPTY: FormState = {
  name: "",
  type: "Hotel",
  description: "",
  city: "",
  area: "",
  address: "",
  distanceFromCenterKm: 1,
  stars: 0,
  autoAcceptDiscountPercent: 10,
  manualApprovalDiscountPercent: 20,
  photos: [],
  facilities: [],
  tags: [],
  latitude: null,
  longitude: null,
  roomTypes: [newRoom("Hotel")],
};

const TYPES = Object.keys(propertyTypeLabel) as PropertyType[];

function toInput(p: OwnerProperty): FormState {
  return {
    name: p.name,
    type: p.type,
    description: p.description,
    city: p.city,
    area: p.area,
    address: p.address,
    distanceFromCenterKm: p.distanceFromCenterKm,
    stars: p.stars,
    autoAcceptDiscountPercent: p.autoAcceptDiscountPercent,
    manualApprovalDiscountPercent: p.manualApprovalDiscountPercent,
    photos: [...p.photos],
    facilities: [...p.facilities],
    tags: [...p.tags],
    latitude: p.latitude,
    longitude: p.longitude,
    roomTypes: p.roomTypes.map(toDraft),
  };
}

function validate(f: FormState): string | undefined {
  if (!f.name.trim()) return "Give your listing a name.";
  if (!f.city.trim()) return "Choose the city your property is in.";
  if (f.latitude === null || f.longitude === null) return "Pin your property on the map, in the Location section.";
  const rooms = validateRooms(f.roomTypes);
  if (rooms) return rooms;
  if (f.autoAcceptDiscountPercent < 0 || f.manualApprovalDiscountPercent < 0) return "Discounts can't be negative.";
  if (f.manualApprovalDiscountPercent < f.autoAcceptDiscountPercent)
    return "The 'your approval' discount must be at least the instant discount.";
  return undefined;
}

const SECTIONS = [
  { id: "basics", label: "Basics", icon: <Info /> },
  { id: "location", label: "Location", icon: <MapPin /> },
  { id: "rooms", label: "Room types", icon: <BedDouble /> },
  { id: "photos", label: "Photos", icon: <ImagePlus /> },
  { id: "amenities", label: "Amenities", icon: <ListChecks /> },
  { id: "pricing", label: "Pricing & deals", icon: <Percent /> },
  { id: "calendar", label: "Calendar", icon: <CalendarRange /> },
];

export default function ListingEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();

  const meta = useAsync(() => api.get<Meta>("/api/meta"), []);
  const maxDiscount = meta.data?.maxDiscountPercent ?? DEFAULT_MAX_DISCOUNT;
  const existing = useAsync(
    () => (isNew ? Promise.resolve(undefined) : api.get<OwnerProperty>(`/api/owner/properties/${id}`)),
    [id],
  );

  const [form, setForm] = useState<FormState>(EMPTY);
  const [saved, setSaved] = useState<FormState>(EMPTY);
  const [calendarRoom, setCalendarRoom] = useState<number>();
  const [touched, setTouched] = useState(false);
  const { busy, error, setError, run } = useAction();

  useEffect(() => {
    if (isNew) {
      setForm(EMPTY);
      setSaved(EMPTY);
    } else if (existing.data) {
      const input = toInput(existing.data);
      setForm(input);
      setSaved(input);
    }
    setTouched(false);
  }, [isNew, existing.data]);

  // Links such as "Add a map pin" open a section: /host/listings/12#location.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash && (isNew || existing.data)) requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }));
  }, [hash, isNew, existing.data]);

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  const problem = validate(form);

  // Warn before leaving the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  // A new listing's untouched first room type follows the property type: "Double room" becomes "Whole villa".
  const setType = (type: PropertyType) =>
    setForm((f) => {
      const [only] = f.roomTypes;
      const rename = isNew && f.roomTypes.length === 1 && only.name === defaultRoomName(f.type);
      return { ...f, type, roomTypes: rename ? [{ ...only, name: defaultRoomName(type), maxGuests: type === "Hostel" ? 1 : only.maxGuests }] : f.roomTypes };
    });

  // Floors and the price ladder are shown for the cheapest room type; the same percentages apply to all of them.
  const cheapest = useMemo(
    () => form.roomTypes.reduce<RoomDraft | undefined>((min, r) => (!min || r.basePricePerNight < min.basePricePerNight ? r : min), undefined),
    [form.roomTypes],
  );
  const cheapestPrice = cheapest?.basePricePerNight ?? 0;
  const cheapestWeekend = cheapest?.weekendPricePerNight ?? null;

  const cityCenter = useMemo<LatLngTuple | null>(() => {
    const c = meta.data?.cityCenters.find((x) => x.city.toLowerCase() === form.city.trim().toLowerCase());
    return c ? [c.latitude, c.longitude] : null;
  }, [meta.data, form.city]);
  const pin = form.latitude !== null && form.longitude !== null ? { latitude: form.latitude, longitude: form.longitude } : null;

  const setAuto = (v: number) =>
    setForm((f) => {
      const auto = clampPct(v, maxDiscount);
      return { ...f, autoAcceptDiscountPercent: auto, manualApprovalDiscountPercent: Math.max(f.manualApprovalDiscountPercent, auto) };
    });
  const setManual = (v: number) =>
    setForm((f) => ({ ...f, manualApprovalDiscountPercent: Math.max(clampPct(v, maxDiscount), f.autoAcceptDiscountPercent) }));

  const save = async () => {
    setTouched(true);
    if (problem) {
      setError(problem);
      return;
    }
    const payload: PropertyInput = {
      ...form,
      name: form.name.trim(),
      city: form.city.trim(),
      roomTypes: form.roomTypes.map(({ key: _key, ...r }) => ({ ...r, name: r.name.trim() })),
    };
    if (isNew) {
      const created = await run(() => api.post<OwnerProperty>("/api/owner/properties", payload));
      if (created) {
        setSaved(form);
        toast("Your listing is live. Guests can find and book it now.");
        navigate(`/host/listings/${created.id}`, { replace: true });
      }
    } else {
      const updated = await run(() => api.put<OwnerProperty>(`/api/owner/properties/${id}`, payload));
      if (updated) {
        const input = toInput(updated);
        setForm(input);
        setSaved(input);
        existing.setData((p) => (p ? { ...p, ...updated, upcomingBookings: p.upcomingBookings, pendingOffers: p.pendingOffers } : p));
        toast("Changes saved.");
      }
    }
  };

  if (!isNew && existing.loading && !existing.data) return <Loading />;
  if (!isNew && existing.error)
    return (
      <>
        <BackLink />
        <ErrorNote message={existing.error} onRetry={existing.reload} />
      </>
    );

  const property = existing.data;
  const sections = isNew ? SECTIONS.filter((s) => s.id !== "calendar") : SECTIONS;

  return (
    <div className="own-editor-page">
      <BackLink />
      <PageHeader
        title={isNew ? "New listing" : form.name || "Untitled listing"}
        subtitle={
          isNew ? (
            "Fill in the basics, add your room types and photos, and set your deal tiers. Your listing goes live as soon as you create it."
          ) : property ? (
            <span className="row" style={{ ["--gap" as string]: "8px" }}>
              <PropertyStatusBadge status={property.status} />
              {property.status === "Paused" && <span>Hidden from search until you resume it.</span>}
              {property.status === "Suspended" && <span>Suspended by bookadeal. Contact support.</span>}
            </span>
          ) : undefined
        }
        actions={
          property && (
            <Link to={`/property/${property.id}`} className="btn" target="_blank" rel="noreferrer">
              <ExternalLink /> View on site
            </Link>
          )
        }
      />

      <div className="own-editor">
        <div className="own-editor-main">
          {/* ---------- Basics ---------- */}
          <Section id="basics" title="Basics" icon={<Info />} subtitle="What guests see first.">
            <div className="field">
              <label htmlFor="name">Listing name</label>
              <input
                id="name"
                className="input"
                value={form.name}
                maxLength={120}
                placeholder="e.g. Blloku Loft Apartments"
                onChange={(e) => set("name", e.target.value)}
                aria-invalid={touched && !form.name.trim()}
              />
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="type">Property type</label>
                <select id="type" className="select" value={form.type} onChange={(e) => setType(e.target.value as PropertyType)}>
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {propertyTypeLabel[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <span className="label">Star rating</span>
                <div className="segmented own-stars-picker" role="group" aria-label="Star rating">
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" aria-pressed={form.stars === n} onClick={() => set("stars", n)}>
                      {n === 0 ? "None" : (
                        <>
                          {n}
                          <Star className="own-star-ico" />
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="field">
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                className="textarea"
                rows={6}
                maxLength={4000}
                value={form.description}
                placeholder="What makes your place special? Mention the views, the neighbourhood and what's nearby."
                onChange={(e) => set("description", e.target.value)}
              />
              <span className="hint">{form.description.length} / 4000 · Leave a blank line between paragraphs.</span>
            </div>
          </Section>

          {/* ---------- Location ---------- */}
          <Section id="location" title="Location" icon={<MapPin />} subtitle="Guests search by city, by area, or on the map.">
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="city">City</label>
                <input
                  id="city"
                  className="input"
                  list="own-cities"
                  value={form.city}
                  placeholder="e.g. Tirana"
                  onChange={(e) => set("city", e.target.value)}
                  aria-invalid={touched && !form.city.trim()}
                />
                <datalist id="own-cities">
                  {meta.data?.cities.map((c) => <option key={c} value={c} />)}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="area">Area or neighbourhood</label>
                <input
                  id="area"
                  className="input"
                  value={form.area}
                  placeholder="e.g. Blloku"
                  onChange={(e) => set("area", e.target.value)}
                />
                <span className="hint">Shown on anonymous special-deal cards instead of your name.</span>
              </div>
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="address">Street address</label>
                <input id="address" className="input" value={form.address} onChange={(e) => set("address", e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="distance">Distance from the centre</label>
                <NumberField
                  id="distance"
                  value={form.distanceFromCenterKm}
                  onChange={(v) => set("distanceFromCenterKm", Math.max(0, v))}
                  min={0}
                  step={0.1}
                  suffix="km"
                />
              </div>
            </div>
            <div className="field">
              <span className="label">Pin on the map</span>
              <LocationPicker
                value={pin}
                onChange={(p) => setForm((f) => ({ ...f, latitude: p.latitude, longitude: p.longitude }))}
                cityCenter={cityCenter}
                cityName={form.city}
                invalid={touched && !pin}
              />
              <span className="hint">
                Guests see this pin on the map and on your listing page. Anonymous special deals only show the area around it.
              </span>
            </div>
          </Section>

          {/* ---------- Rooms ---------- */}
          <Section
            id="rooms"
            title="Room types"
            icon={<BedDouble />}
            subtitle="Each kind of room or unit you rent out, with how many you have, who fits and what it costs. Guests pick one when they book."
          >
            <RoomTypesEditor rooms={form.roomTypes} type={form.type} onChange={(rooms) => set("roomTypes", rooms)} touched={touched} />
          </Section>

          {/* ---------- Photos ---------- */}
          <Section id="photos" title="Photos" icon={<ImagePlus />} subtitle="The first photo is your cover. Bright, wide shots work best.">
            <PhotoManager photos={form.photos} onChange={(photos) => set("photos", photos)} />
          </Section>

          {/* ---------- Amenities ---------- */}
          <Section id="amenities" title="Amenities" icon={<ListChecks />} subtitle="Guests filter by these, so tick everything you offer.">
            {meta.loading && !meta.data && <Loading />}
            <ErrorNote message={meta.error} onRetry={meta.reload} />
            {meta.data && (
              <>
                <div className="own-facilities">
                  {meta.data.facilities.map((f) => (
                    <label key={f} className="check">
                      <input
                        type="checkbox"
                        checked={form.facilities.includes(f)}
                        onChange={(e) =>
                          set("facilities", e.target.checked ? [...form.facilities, f] : form.facilities.filter((x) => x !== f))
                        }
                      />
                      {f}
                    </label>
                  ))}
                </div>
                <div className="field" style={{ marginTop: 8 }}>
                  <span className="label">Good for</span>
                  <div className="row wrap" style={{ ["--gap" as string]: "8px" }}>
                    {meta.data.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="chip chip-toggle"
                        aria-pressed={form.tags.includes(t)}
                        onClick={() => set("tags", form.tags.includes(t) ? form.tags.filter((x) => x !== t) : [...form.tags, t])}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </Section>

          {/* ---------- Pricing ---------- */}
          <Section
            id="pricing"
            title="Pricing & deals"
            icon={<Percent />}
            subtitle="Your list price, plus two discount tiers that decide which guest budgets can book."
          >
            <div className="own-pricing">
              <div className="stack" style={{ ["--gap" as string]: "20px" }}>
                <p className="small muted" style={{ margin: 0 }}>
                  Prices are set per room type, above. These two discounts apply to every room type, night by night
                  {form.roomTypes.length > 1 && cheapest ? <>. Floors below are for your cheapest, the {cheapest.name || "first room type"}</> : null}.
                </p>

                <TierControl
                  tone="instant"
                  title="Instant approval"
                  description="Budgets down to this discount book immediately, with no action from you."
                  value={form.autoAcceptDiscountPercent}
                  onChange={setAuto}
                  floor={floorPrice(cheapestPrice, form.autoAcceptDiscountPercent)}
                  weekendFloor={cheapestWeekend !== null ? floorPrice(cheapestWeekend, form.autoAcceptDiscountPercent) : undefined}
                  max={maxDiscount}
                />
                <TierControl
                  tone="manual"
                  title="Your approval"
                  description="Budgets down to this discount reach you as offers. Must be at least the instant discount."
                  value={form.manualApprovalDiscountPercent}
                  min={form.autoAcceptDiscountPercent}
                  onChange={setManual}
                  floor={floorPrice(cheapestPrice, form.manualApprovalDiscountPercent)}
                  weekendFloor={cheapestWeekend !== null ? floorPrice(cheapestWeekend, form.manualApprovalDiscountPercent) : undefined}
                  max={maxDiscount}
                />
                <div className="alert alert-brand">
                  <ShieldCheck />
                  <span>
                    Guests never see these floors. They only see your list price and the price they offered.
                  </span>
                </div>
              </div>
              <PriceLadder
                price={cheapestPrice}
                autoPct={form.autoAcceptDiscountPercent}
                manualPct={form.manualApprovalDiscountPercent}
              />
            </div>
          </Section>

          {/* ---------- Calendar ---------- */}
          {!isNew && property && (
            <Section
              id="calendar"
              title="Calendar"
              icon={<CalendarRange />}
              subtitle="Set special prices for busy dates, or close nights you can't host."
            >
              {property.roomTypes.length > 1 && (
                <div className="segmented own-calendar-rooms" role="group" aria-label="Room type">
                  {property.roomTypes.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={(property.roomTypes.find((x) => x.id === calendarRoom) ?? property.roomTypes[0]).id === r.id}
                      onClick={() => setCalendarRoom(r.id)}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
              )}
              {dirty && JSON.stringify(saved.roomTypes) !== JSON.stringify(form.roomTypes) && (
                <div className="alert alert-warning">
                  <Info />
                  <span>Save your room type changes to see them in the calendar.</span>
                </div>
              )}
              {(() => {
                const room = property.roomTypes.find((r) => r.id === calendarRoom) ?? property.roomTypes[0];
                return room ? (
                  <AvailabilityCalendar
                    key={`${room.id}-${room.basePricePerNight}-${room.weekendPricePerNight}-${room.units}`}
                    propertyId={property.id}
                    roomTypeId={room.id}
                    basePrice={room.basePricePerNight}
                  />
                ) : null;
              })()}
            </Section>
          )}
        </div>

        <aside className="own-editor-aside">
          <div className="card own-preview">
            <div className="own-preview-img">
              {form.photos[0] ? <img src={sized(form.photos[0], 600)} alt="" /> : <ImagePlus />}
            </div>
            <div className="own-preview-body">
              <div className="row" style={{ ["--gap" as string]: "6px" }}>
                <span className="small muted">{propertyTypeLabel[form.type]}</span>
                <Stars count={form.stars} />
              </div>
              <b className="own-ellipsis">{form.name || "Your listing name"}</b>
              <span className="small muted own-ellipsis">
                {[form.area, form.city].filter(Boolean).join(", ") || "City"}
              </span>
              <span className="own-preview-price">
                {form.roomTypes.length > 1 && <span className="small muted">from </span>}
                <b>{money(cheapestPrice)}</b> <span className="small muted">/ night</span>
                {form.roomTypes.length > 1 && <span className="small muted"> · {form.roomTypes.length} room types</span>}
              </span>
            </div>
          </div>
          <nav className="card own-toc" aria-label="Sections">
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`} onClick={(e) => {
                e.preventDefault();
                document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}>
                {s.icon}
                {s.label}
              </a>
            ))}
          </nav>
        </aside>
      </div>

      <div className={`own-savebar${dirty || isNew ? " show" : ""}`}>
        <div className="own-savebar-inner">
          <span className="spacer small">
            {error ? (
              <span style={{ color: "var(--danger)" }}>{error}</span>
            ) : isNew ? (
              "Your listing goes live as soon as you create it."
            ) : (
              "You have unsaved changes."
            )}
          </span>
          {!isNew && (
            <button className="btn" onClick={() => setForm(saved)} disabled={busy || !dirty}>
              Discard
            </button>
          )}
          <button className="btn btn-primary" onClick={save} disabled={busy || (!isNew && !dirty)}>
            <Save /> {busy ? "Saving…" : isNew ? "Create listing" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function clampPct(v: number, max: number) {
  return Math.min(max, Math.max(0, Math.round(v * 10) / 10));
}

function BackLink() {
  return (
    <Link to="/host/listings" className="btn btn-sm btn-subtle own-back">
      <ArrowLeft /> All listings
    </Link>
  );
}

function Section({ id, title, subtitle, icon, children }: { id: string; title: string; subtitle?: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="card own-section">
      <header className="own-section-head">
        <span className="own-section-icon">{icon}</span>
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="small muted">{subtitle}</p>}
        </div>
      </header>
      <div className="own-section-body stack" style={{ ["--gap" as string]: "16px" }}>
        {children}
      </div>
    </section>
  );
}

function TierControl({
  tone,
  title,
  description,
  value,
  onChange,
  floor,
  weekendFloor,
  min = 0,
  max,
}: {
  tone: "instant" | "manual";
  title: string;
  description: string;
  value: number;
  onChange: (v: number) => void;
  floor: number;
  /** The floor on Friday and Saturday nights, when the listing has a weekend price. */
  weekendFloor?: number;
  min?: number;
  max: number;
}) {
  const fill = `${(value / Math.max(1, max)) * 100}%`;
  return (
    <div className={`own-tierbox own-tierbox-${tone}`}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <div className="spacer">
          <b>{title}</b>
          <p className="small muted">{description}</p>
        </div>
        <div style={{ width: 96, flex: "none" }}>
          <NumberField value={value} onChange={onChange} min={min} max={max} step={0.5} suffix="%" ariaLabel={`${title} discount`} />
        </div>
      </div>
      <input
        type="range"
        className="range"
        min={0}
        max={max}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ["--fill" as string]: fill }}
        aria-label={`${title} discount`}
      />
      <div className="row small">
        <span className="muted">{value === 0 ? "Off" : `${value}% off`}</span>
        <span className="spacer" />
        <span>
          {value > min ? (
            <>
              Floor <b>{money(floor)}</b> per night
              {weekendFloor !== undefined && (
                <>
                  {" "}
                  · <b>{money(weekendFloor)}</b> weekends
                </>
              )}
            </>
          ) : (
            <span className="muted">{tone === "instant" ? "No instant deals" : "Same as instant: no offers"}</span>
          )}
        </span>
      </div>
    </div>
  );
}

function PhotoManager({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string>();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(undefined);
    const list = Array.from(files).slice(0, 20 - photos.length);
    setUploading(list.length);
    const added: string[] = [];
    for (const file of list) {
      try {
        const res = await api.upload(file);
        added.push(res.url);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (added.length) onChange([...photos, ...added]);
    if (fileRef.current) fileRef.current.value = "";
  };

  const addUrl = () => {
    const value = url.trim();
    if (!/^(https?:\/\/|\/)/i.test(value)) {
      setError("Paste a full image link starting with https://");
      return;
    }
    if (photos.includes(value)) {
      setError("That photo is already added.");
      return;
    }
    setError(undefined);
    onChange([...photos, value]);
    setUrl("");
  };

  return (
    <div className="stack">
      {photos.length === 0 ? (
        <button type="button" className="own-dropzone" onClick={() => fileRef.current?.click()}>
          <Upload />
          <b>Upload photos</b>
          <span className="small muted">JPG, PNG or WebP, up to 8 MB each. Add at least 5 for the best results.</span>
        </button>
      ) : (
        <div className="own-photos">
          {photos.map((p, i) => (
            <figure key={p} className={`own-photo${i === 0 ? " cover" : ""}`}>
              <img src={sized(p, 400)} alt={`Photo ${i + 1}`} loading="lazy" />
              {i === 0 && <span className="badge badge-solid own-photo-cover">Cover</span>}
              <div className="own-photo-actions">
                {i > 0 && (
                  <button type="button" className="btn btn-sm" onClick={() => onChange([p, ...photos.filter((x) => x !== p)])}>
                    <Wand2 /> Make cover
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  aria-label="Remove photo"
                  onClick={() => onChange(photos.filter((x) => x !== p))}
                >
                  <Trash2 />
                </button>
              </div>
            </figure>
          ))}
          {photos.length < 20 && (
            <button type="button" className="own-photo own-photo-add" onClick={() => fileRef.current?.click()}>
              <ImagePlus />
              <span>Add photos</span>
            </button>
          )}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
      {uploading > 0 && (
        <div className="row small muted">
          <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Uploading {uploading} photo{uploading === 1 ? "" : "s"}…
        </div>
      )}
      <div className="row">
        <div className="input-affix spacer">
          <span>
            <Link2 size={14} />
          </span>
          <input
            className="input"
            placeholder="Or paste an image link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addUrl())}
          />
        </div>
        <button type="button" className="btn" onClick={addUrl} disabled={!url.trim()}>
          Add
        </button>
      </div>
      {error && <span className="hint" style={{ color: "var(--danger)" }}>{error}</span>}
    </div>
  );
}
