import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, LayoutGrid, X } from "lucide-react";
import { designs, type DesignNumber } from "./catalog";
import "./showcase.css";

/**
 * Wraps a showcase design: sets the tab title, keeps the page out of search engines, and adds the small
 * switcher pill at the top centre for moving between designs during a demo. Designs keep that spot clear.
 */
export function ShowcaseFrame({ n, children }: { n: DesignNumber; children: ReactNode }) {
  const design = designs.find((d) => d.n === n)!;

  useEffect(() => {
    const title = document.title;
    document.title = `${design.name} · bookadeal design ${n}`;
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    window.scrollTo(0, 0);
    return () => {
      document.title = title;
      robots.remove();
    };
  }, [n, design.name]);

  return (
    <>
      {children}
      <Switcher n={n} />
    </>
  );
}

function Switcher({ n }: { n: DesignNumber }) {
  const [open, setOpen] = useState(false);
  const prev = n === 1 ? designs.length : n - 1;
  const next = n === designs.length ? 1 : n + 1;
  const current = designs.find((d) => d.n === n)!;

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);

  return (
    <nav className="sc-switch" aria-label="Design concepts">
      <Link className="sc-switch-arrow" to={`/design-${prev}`} aria-label={`Design ${prev}`}>
        <ChevronLeft />
      </Link>
      <button type="button" className="sc-switch-name" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Design {n} of {designs.length}: {current.name}
      </button>
      <Link className="sc-switch-arrow" to={`/design-${next}`} aria-label={`Design ${next}`}>
        <ChevronRight />
      </Link>
      {open && (
        <div className="sc-switch-menu">
          {designs.map((d) => (
            <Link key={d.n} to={`/design-${d.n}`} aria-current={d.n === n ? "page" : undefined} onClick={() => setOpen(false)}>
              <b>{d.n}</b> {d.name}
            </Link>
          ))}
          <hr />
          <Link to="/designs" onClick={() => setOpen(false)}>
            <LayoutGrid /> All designs
          </Link>
          <Link to="/" onClick={() => setOpen(false)}>
            <X /> Back to bookadeal
          </Link>
        </div>
      )}
    </nav>
  );
}
