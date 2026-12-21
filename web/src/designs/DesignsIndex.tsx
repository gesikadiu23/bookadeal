import { Link } from "react-router";
import { designs } from "./catalog";
import "./showcase.css";

/** /designs: the five design concepts, for showing people. */
export default function DesignsIndex() {
  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 56 }}>
      <h1>Design concepts</h1>
      <p className="muted" style={{ marginTop: 6, maxWidth: 640 }}>
        Five takes on how bookadeal could look, all built on live stays and prices. Open one on your phone for the full effect,
        and use the switcher at the top to move between them.
      </p>
      <div className="sc-index">
        {designs.map((d) => (
          <Link key={d.n} to={`/design-${d.n}`}>
            <b>
              {d.n}. {d.name}
            </b>
            <span>{d.blurb}</span>
            <em>Open design {d.n}</em>
          </Link>
        ))}
      </div>
    </div>
  );
}
