import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";

export interface HeroSlide {
  src: string;
  /** Shown in the chip on the image, e.g. "Tirana". */
  place: string;
  /** Second part of the chip, e.g. "8 stays from €25 a night". */
  detail?: string;
}

const INTERVAL_MS = 5500;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The home page hero: the current slide large in the middle, the previous and next ones faded at the sides.
 * Advances on its own (paused on hover, off for reduced motion); the side images and arrows move it by hand.
 * A new set of slides (another city) starts again from the first one.
 */
export function HeroCarousel({ slides, children }: { slides: HeroSlide[]; children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const setKey = slides.map((s) => s.src).join("|");

  useEffect(() => {
    setIndex(0);
  }, [setKey]);

  const go = useCallback((step: number) => setIndex((i) => (count ? (i + step + count) % count : 0)), [count]);

  useEffect(() => {
    if (paused || count < 2 || reducedMotion()) return;
    const timer = setInterval(() => go(1), INTERVAL_MS);
    return () => clearInterval(timer);
  }, [paused, count, go, setKey]);

  if (count === 0) return null;
  const current = slides[Math.min(index, count - 1)];
  const prev = slides[(index - 1 + count) % count];
  const next = slides[(index + 1) % count];

  return (
    <div
      className="hero-frame"
      aria-roledescription="carousel"
      aria-label={`Photos of ${current.place}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <button className="hero-side" onClick={() => go(-1)} aria-label="Previous photo" tabIndex={-1}>
        <img key={prev.src} src={prev.src} alt="" />
      </button>

      <div className="hero-main">
        {slides.map((s, i) => (
          <img
            key={s.src}
            className={`hero-slide${i === index ? " active" : ""}`}
            src={s.src}
            alt={i === index ? `${s.place}` : ""}
            aria-hidden={i !== index}
            loading={i === 0 ? "eager" : "lazy"}
          />
        ))}

        <span className="hero-place" key={current.place + current.detail}>
          <MapPin size={14} /> <b>{current.place}</b>
          {current.detail && <span>{current.detail}</span>}
        </span>

        {count > 1 && (
          <div className="hero-controls">
            <button onClick={() => go(-1)} aria-label="Previous photo">
              <ChevronLeft size={16} />
            </button>
            <div className="hero-dots" role="tablist" aria-label="Choose photo">
              {slides.map((s, i) => (
                <button key={s.src} role="tab" aria-selected={i === index} aria-label={`Photo ${i + 1} of ${count}`} onClick={() => setIndex(i)} />
              ))}
            </div>
            <button onClick={() => go(1)} aria-label="Next photo">
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        {children}
      </div>

      <button className="hero-side" onClick={() => go(1)} aria-label="Next photo" tabIndex={-1}>
        <img key={next.src} src={next.src} alt="" />
      </button>
    </div>
  );
}
