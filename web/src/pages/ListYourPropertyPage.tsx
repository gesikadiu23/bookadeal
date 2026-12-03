import { useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, CalendarRange, EyeOff, HandCoins, ShieldCheck, Zap } from "lucide-react";
import { hasRole, useAuth } from "../auth/AuthContext";
import { useToast } from "../components/ui";
import { money } from "../lib/format";
import { useAction } from "../lib/useAsync";

/** Landing page for hosts, with a small calculator for the two deal tiers. */
export default function ListYourPropertyPage() {
  const { user, becomeOwner } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const action = useAction();
  const [price, setPrice] = useState(120);
  const [auto, setAuto] = useState(15);
  const [manual, setManual] = useState(25);

  const autoFloor = Math.round(price * (1 - auto / 100));
  const manualFloor = Math.round(price * (1 - manual / 100));

  const start = async () => {
    if (!user) return navigate("/register?host=1");
    if (hasRole(user, "Owner")) return navigate("/host/listings/new");
    const ok = await action.run(becomeOwner);
    if (ok) {
      toast("You're a host now. Let's add your first listing.");
      navigate("/host/listings/new");
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">For hosts</span>
          <h1 style={{ marginTop: 10 }}>Keep your price. Win the bookings you'd lose.</h1>
          <p>
            Guests on bookadeal search with a budget. You decide how far below your list price you'll go, automatically or
            case by case. Nobody ever sees your floors.
          </p>
          <div className="row" style={{ marginTop: 24 }}>
            <button className="btn btn-primary btn-lg btn-glow" onClick={start} disabled={action.busy}>
              {hasRole(user, "Owner") ? "Add a listing" : "Start hosting"} <ArrowRight />
            </button>
            {hasRole(user, "Owner") && (
              <Link to="/host" className="btn btn-lg">
                Go to host portal
              </Link>
            )}
          </div>
          {action.error && <p style={{ color: "var(--danger)", marginTop: 10 }}>{action.error}</p>}
        </div>
      </section>

      <div className="container">
        <section className="grid grid-2" style={{ gap: 32, alignItems: "center" }}>
          <div className="card card-pad stack" style={{ gap: 18 }}>
            <h3>Try your numbers</h3>
            <Slider label="List price per night" value={price} min={30} max={400} step={5} display={money(price)} onChange={setPrice} />
            <Slider label="Instant approval down to" value={auto} min={0} max={40} step={1} display={`−${auto}%`} onChange={(v) => { setAuto(v); if (manual < v) setManual(v); }} />
            <Slider label="You decide down to" value={manual} min={auto} max={50} step={1} display={`−${manual}%`} onChange={setManual} />
          </div>
          <div className="ladder">
            <Step price={money(price)} title="Full price" text="Guests whose budget covers it book as usual." style={{ background: "var(--surface)" }} />
            <Step price={money(autoFloor)} title="Instant deals" text={`Budgets from ${money(autoFloor)} book instantly. Guests see “${money(price - autoFloor)} off”.`} style={{ background: "var(--success-bg)" }} icon={<Zap color="var(--success)" />} />
            <Step price={money(manualFloor)} title="Your call" text={`Budgets from ${money(manualFloor)} arrive as offers. Accept, decline or counter.`} style={{ background: "var(--brand-160)" }} icon={<HandCoins color="var(--brand)" />} />
            <Step price={`< ${money(manualFloor)}`} title="Never shown" text="Lower budgets never see your place, so it doesn't look discounted." style={{ background: "var(--canvas)" }} icon={<EyeOff color="var(--ink-3)" />} />
          </div>
        </section>

        <section className="section how-grid">
          <Feature icon={<ShieldCheck />} title="Your floors stay private" text="Guests only learn whether you'll meet their budget, never how low you'd go. Hidden deals don't even show your name until you accept." />
          <Feature icon={<HandCoins />} title="Offers you can shape" text="Accept in one click, decline with a note, or counter with a price you're happy with. Offers arrive live from guests' searches, so you have a few minutes to reply." />
          <Feature icon={<CalendarRange />} title="Per-night pricing" text="Weekends, holidays, high season: set prices per date and the deal tiers follow automatically." />
        </section>
      </div>
    </>
  );
}

function Slider({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void }) {
  const fill = `${((value - min) / Math.max(1, max - min)) * 100}%`;
  return (
    <div>
      <div className="row">
        <span className="label spacer">{label}</span>
        <b>{display}</b>
      </div>
      <input className="range" type="range" min={min} max={max} step={step} value={value} style={{ "--fill": fill } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Step({ price, title, text, style, icon }: { price: string; title: string; text: string; style: CSSProperties; icon?: ReactNode }) {
  return (
    <div className="ladder-step" style={style}>
      <b>{price}</b>
      <div>
        <h4>{title}</h4>
        <small>{text}</small>
      </div>
      {icon}
    </div>
  );
}

function Feature({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="card how-card">
      <span className="tier-icon tone-brand" style={{ marginBottom: 14 }}>
        {icon}
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
