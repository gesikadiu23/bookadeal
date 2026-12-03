import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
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
  Users,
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
import { AvailabilityCalendar } from "./AvailabilityCalendar";
import { NumberField } from "./NumberField";
import { PriceLadder } from "./PriceLadder";
import { floorPrice } from "./pricing";

/** Used until /api/meta answers with the admin's cap. The API enforces the real limit either way. */
const DEFAULT_MAX_DISCOUNT = 50;

const EMPTY: PropertyInput = {
  name: "",
  type: "Hotel",
  description: "",
  city: "",
  area: "",
  address: "",
  distanceFromCenterKm: 1,
  stars: 0,
  units: 1,
  maxGuestsPerUnit: 2,
  bedrooms: 1,
  basePricePerNight: 100,
  autoAcceptDiscountPercent: 10,
  manualApprovalDiscountPercent: 20,
  photos: [],
  facilities: [],
  tags: [],
};

const TYPES = Object.keys(propertyTypeLabel) as PropertyType[];

function toInput(p: OwnerProperty): PropertyInput {
  return {
    name: p.name,
    type: p.type,
    description: p.description,
    city: p.city,
    area: p.area,
    address: p.address,
    distanceFromCenterKm: p.distanceFromCenterKm,
    stars: p.stars,
    units: p.units,
    maxGuestsPerUnit: p.maxGuestsPerUnit,
    bedrooms: p.bedrooms,
    basePricePerNight: p.basePricePerNight,
    autoAcceptDiscountPercent: p.autoAcceptDiscountPercent,
    manualApprovalDiscountPercent: p.manualApprovalDiscountPercent,
    photos: [...p.photos],
    facilities: [...p.facilities],
    tags: [...p.tags],
  };
}

function validate(f: PropertyInput): string | undefined {
  if (!f.name.trim()) return "Give your listing a name.";
  if (!f.city.trim()) return "Choose the city your property is in.";
  if (!(f.basePricePerNight > 0)) return "Set a nightly price above zero.";
  if (f.units < 1) return "A listing needs at least one room or unit.";
  if (f.maxGuestsPerUnit < 1) return "Allow at least one guest per unit.";
  if (f.autoAcceptDiscountPercent < 0 || f.manualApprovalDiscountPercent < 0) return "Discounts can't be negative.";
  if (f.manualApprovalDiscountPercent < f.autoAcceptDiscountPercent)
    return "The 'your approval' discount must be at least the instant discount.";
  return undefined;
}

const SECTIONS = [
  { id: "basics", label: "Basics", icon: <Info /> },
  { id: "location", label: "Location", icon: <MapPin /> },
  { id: "rooms", label: "Rooms & guests", icon: <BedDouble /> },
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

  const [form, setForm] = useState<PropertyInput>(EMPTY);
  const [saved, setSaved] = useState<PropertyInput>(EMPTY);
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

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  const problem = validate(form);

  // Warn before leaving the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const set = <K extends keyof PropertyInput>(key: K, value: PropertyInput[K]) => setForm((f) => ({ ...f, [key]: value }));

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
    const payload: PropertyInput = { ...form, name: form.name.trim(), city: form.city.trim() };
    if (isNew) {
      const created = await run(() => api.post<OwnerProperty>("/api/owner/properties", payload));
      if (created) {
        setSaved(payload);
        toast("Listing created. It goes live after a quick review.");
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
            "Fill in the basics, add photos and set your deal tiers. New listings go live after a quick review."
          ) : property ? (
            <span className="row" style={{ ["--gap" as string]: "8px" }}>
              <PropertyStatusBadge status={property.status} />
              {property.status === "PendingReview" && <span>Our team is reviewing this listing. It goes live once approved.</span>}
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
                <select id="type" className="select" value={form.type} onChange={(e) => set("type", e.target.value as PropertyType)}>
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
          <Section id="location" title="Location" icon={<MapPin />} subtitle="Guests search by city or area.">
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
                <span className="hint">Shared with guests once they've booked.</span>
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
          </Section>

          {/* ---------- Rooms ---------- */}
          <Section id="rooms" title="Rooms & guests" icon={<Users />} subtitle="How many identical units you rent out, and who fits in each.">
            <div className="grid grid-3">
              <div className="field">
                <label htmlFor="units">Units available</label>
                <NumberField id="units" value={form.units} onChange={(v) => set("units", Math.max(1, Math.round(v)))} min={1} />
                <span className="hint">Identical rooms or apartments.</span>
              </div>
              <div className="field">
                <label htmlFor="guests">Guests per unit</label>
                <NumberField id="guests" value={form.maxGuestsPerUnit} onChange={(v) => set("maxGuestsPerUnit", Math.max(1, Math.round(v)))} min={1} />
              </div>
              <div className="field">
                <label htmlFor="bedrooms">Bedrooms per unit</label>
                <NumberField id="bedrooms" value={form.bedrooms} onChange={(v) => set("bedrooms", Math.max(0, Math.round(v)))} min={0} />
              </div>
            </div>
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
                <div className="field">
                  <label htmlFor="price">List price per night</label>
                  <div style={{ maxWidth: 200 }}>
                    <NumberField
                      id="price"
                      value={form.basePricePerNight}
                      onChange={(v) => set("basePricePerNight", Math.max(0, v))}
                      min={1}
                      prefix="€"
                    />
                  </div>
                  <span className="hint">Per unit. Weekend and seasonal prices can be set in the calendar.</span>
                </div>

                <TierControl
                  tone="instant"
                  title="Instant approval"
                  description="Budgets down to this discount book immediately, with no action from you."
                  value={form.autoAcceptDiscountPercent}
                  onChange={setAuto}
                  floor={floorPrice(form.basePricePerNight, form.autoAcceptDiscountPercent)}
                  max={maxDiscount}
                />
                <TierControl
                  tone="manual"
                  title="Your approval"
                  description="Budgets down to this discount reach you as offers. Must be at least the instant discount."
                  value={form.manualApprovalDiscountPercent}
                  min={form.autoAcceptDiscountPercent}
                  onChange={setManual}
                  floor={floorPrice(form.basePricePerNight, form.manualApprovalDiscountPercent)}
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
                price={form.basePricePerNight}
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
              {dirty && saved.basePricePerNight !== form.basePricePerNight && (
                <div className="alert alert-warning">
                  <Info />
                  <span>Save your new list price to see it in the calendar.</span>
                </div>
              )}
              <AvailabilityCalendar propertyId={property.id} basePrice={saved.basePricePerNight} />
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
                <b>{money(form.basePricePerNight)}</b> <span className="small muted">/ night</span>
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
              "New listings go live after a quick review."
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
  min = 0,
  max,
}: {
  tone: "instant" | "manual";
  title: string;
  description: string;
  value: number;
  onChange: (v: number) => void;
  floor: number;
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
