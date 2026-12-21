import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, Clock, EyeOff, Zap } from "lucide-react";
import { HeroCarousel, type HeroSlide } from "../components/HeroCarousel";
import { SearchPanel } from "../components/SearchPanel";
import { api, toQuery } from "../lib/api";
import { dateRange, money, plural } from "../lib/format";
import { destinationImage, heroImages, sized } from "../lib/images";
import { defaultSearch, recentSearches, searchQuery } from "../lib/search";
import type { Destination } from "../lib/types";
import { useAsync } from "../lib/useAsync";

/** "Sarande" matches "Sarandë", "TIRANA" matches "Tirana". */
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

const unique = (slides: HeroSlide[]) => slides.filter((s, i) => slides.findIndex((x) => x.src === s.src) === i);

/**
 * Hero photos: the city typed or picked in Where (its scenery, then its listings' cover photos),
 * or, before a city is chosen, a tour of every destination.
 */
function heroSlides(destinations: Destination[] | undefined, city: string): HeroSlide[] {
  const all = destinations ?? [];
  const picked = city ? all.find((d) => normalize(d.city) === normalize(city)) : undefined;

  if (picked) {
    const detail = `${plural(picked.propertyCount, "stay")} from ${money(picked.fromPrice)} a night`;
    return unique([
      { src: destinationImage(picked.city, picked.image) ?? heroImages.main, place: picked.city, detail },
      ...picked.gallery.map((url) => ({ src: sized(url, 1600)!, place: picked.city, detail })),
    ]);
  }

  return unique([
    { src: heroImages.main, place: "Albania", detail: all.length ? `${all.length} destinations` : undefined },
    ...all.map((d) => ({
      src: destinationImage(d.city, d.image) ?? heroImages.main,
      place: d.city,
      detail: `from ${money(d.fromPrice)} a night`,
    })),
  ]);
}

export default function HomePage() {
  const initial = useMemo(defaultSearch, []);
  const destinations = useAsync(() => api.get<Destination[]>("/api/destinations"), []);
  const recent = useMemo(recentSearches, []);
  const [city, setCity] = useState("");
  const slides = useMemo(() => heroSlides(destinations.data, city), [destinations.data, city]);
  const pickedCity = slides[0]?.place !== "Albania" ? slides[0]?.place : undefined;

  return (
    <>
      <section className="hero">
        <div className="container">
          <HeroCarousel slides={slides}>
            <div className="hero-copy">
              <span className="eyebrow">{pickedCity ? `Stays in ${pickedCity}` : "Stays across Albania"}</span>
              <h1>Name your price. We'll find the stay.</h1>
              <p>
                Tell us your budget. See every place that fits it, plus better places whose owners are ready to drop their
                price to meet yours.
              </p>
            </div>
          </HeroCarousel>
          <div className="hero-search">
            <SearchPanel initial={initial} onCityChange={setCity} />
          </div>

          <div className="tier-strip">
            <div className="tier">
              <span className="tier-icon tone-neutral">
                <BadgeCheck />
              </span>
              <div>
                <h4>Close to your budget</h4>
                <p>Stays priced within 5% of your budget, either way. Book them as usual.</p>
              </div>
            </div>
            <div className="tier">
              <span className="tier-icon tone-success">
                <Zap />
              </span>
              <div>
                <h4>Instant deals</h4>
                <p>Listed above your budget, but the owner pre-approved your price. Confirmed straight away.</p>
              </div>
            </div>
            <div className="tier">
              <span className="tier-icon tone-brand">
                <EyeOff />
              </span>
              <div>
                <h4>Special deals</h4>
                <p>Hidden stays whose owners may accept your price. Your search sends it to them; a yes unlocks the stay.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container">
        {recent.length > 0 && <RecentSearches items={recent} />}

        <section className="section">
          <div className="section-head">
            <div>
              <h2>Popular destinations</h2>
              <p>From the capital's cafés to the Riviera and the Accursed Mountains.</p>
            </div>
          </div>
          {destinations.loading ? (
            <div className="dest-grid">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="skeleton dest-card" style={i === 0 ? { gridColumn: "span 2", gridRow: "span 2", minHeight: 616 } : undefined} />
              ))}
            </div>
          ) : (
            <div className="dest-grid">
              {(destinations.data ?? []).slice(0, 9).map((d) => (
                <Link
                  key={d.city}
                  className="dest-card"
                  to={`/search/finding${toQuery(searchQuery({ ...initial, city: d.city }))}`}
                >
                  <img src={destinationImage(d.city, d.image)} alt="" loading="lazy" />
                  <div className="dest-tags">
                    {d.tags.slice(0, 2).map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                  <div className="dest-body">
                    <h3>{d.city}</h3>
                    <div className="dest-meta">
                      <span>{plural(d.propertyCount, "stay")}</span>
                      <span>from {money(d.fromPrice)} / night</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <div className="host-banner">
            <div>
              <span className="eyebrow" style={{ color: "var(--brand-140)" }}>
                For hosts
              </span>
              <h2 style={{ marginTop: 8 }}>Fill empty nights without racing to the bottom.</h2>
              <p>
                Keep your list price. Set how far you'll go automatically, and how far you'll consider. Guests never see your
                floors, only whether you'll meet their budget.
              </p>
              <Link to="/list-your-property" className="btn btn-lg" style={{ background: "#fff", color: "var(--brand-10)", border: 0 }}>
                List your property <ArrowRight />
              </Link>
            </div>
            <div className="ladder-demo" aria-hidden>
              <LadderRow price="€130" label="Your list price" color="rgba(255,255,255,.9)" width="100%" />
              <LadderRow price="€117" label="Instant approval down to −10%" color="#9fd89f" width="90%" />
              <LadderRow price="€98" label="You decide down to −25%" color="var(--brand-120)" width="75%" />
              <LadderRow price="< €98" label="Never shown to you" color="rgba(255,255,255,.18)" width="60%" />
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function LadderRow({ price, label, color, width }: { price: string; label: string; color: string; width: string }) {
  return (
    <div className="ladder-demo-row">
      <b>{price}</b>
      <div style={{ flex: 1 }}>
        <div className="bar" style={{ background: color, width }} />
        <div style={{ marginTop: 4, color: "rgba(255,255,255,.75)" }}>{label}</div>
      </div>
    </div>
  );
}

function RecentSearches({ items }: { items: ReturnType<typeof recentSearches> }) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="section" style={{ marginTop: 56 }}>
      <div className="section-head">
        <div>
          <h2>Pick up where you left off</h2>
          <p>Your recent searches on this device.</p>
        </div>
        {items.length > 4 && (
          <div className="carousel-nav">
            <button onClick={() => scroll(-1)} aria-label="Previous">
              <ChevronLeft />
            </button>
            <button onClick={() => scroll(1)} aria-label="Next">
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="carousel" ref={track}>
        {items.map((r) => (
          <Link key={`${r.city}-${r.checkIn}-${r.checkOut}`} className="recent-card" to={`/search/finding${toQuery(searchQuery({ ...defaultSearch(), ...r }))}`}>
            <img src={destinationImage(r.city)} alt="" />
            <div style={{ minWidth: 0 }}>
              <b>{r.city}</b>
              <small>
                {dateRange(r.checkIn, r.checkOut)} · {plural(r.guests, "guest")}
              </small>
              <small style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Clock size={12} /> {r.budget ? `Budget ${money(r.budget)}` : "No budget set"}
              </small>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
