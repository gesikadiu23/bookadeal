import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, BadgeCheck, EyeOff, Zap } from "lucide-react";

export default function HowItWorksPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">How bidding works</span>
          <h1 style={{ marginTop: 10 }}>Every stay has a list price. Many owners will take less.</h1>
          <p>
            bookadeal shows you three kinds of results for your budget: stays that already fit it, stays that drop to it
            instantly, and hidden stays whose owners decide.
          </p>
        </div>
      </section>

      <div className="container">
        <section>
          <div className="section-head">
            <h2>For guests</h2>
          </div>
          <div className="how-grid">
            <Card n={1} title="Search with a budget" text="Where, when, who, and what you want to spend on the whole stay. That's it. Filters are optional." />
            <Card n={2} title="Book or make an offer" text="Book anything within budget or any instant deal straight away. For hidden special deals, send your budget to as many owners as you like." />
            <Card n={3} title="First yes wins" text="The first owner to accept gets your booking and your other offers are withdrawn. If someone counters, you choose." />
          </div>
        </section>

        <section className="section">
          <div className="grid grid-3">
            <Kind icon={<BadgeCheck />} tone="neutral" title="Within your budget" text="The list price fits. You pay the list price, even if your budget was higher." />
            <Kind
              icon={<Zap />}
              tone="success"
              title="Instant deals"
              text="Listed above your budget, but the owner pre-approved prices down to yours. You pay your budget and get an instant confirmation. For example, a €120 room that auto-approves €100 shows up as “€20 off”."
            />
            <Kind
              icon={<EyeOff />}
              tone="brand"
              title="Special deals"
              text="Owners who'd consider your price, but want to decide. You see the type of place, area, stars and rating, but the name and photos stay hidden until an owner accepts."
            />
          </div>
        </section>

        <section className="section" id="hosts">
          <div className="section-head">
            <div>
              <h2>For hosts</h2>
              <p>Two numbers per listing, set as a percentage below your nightly price.</p>
            </div>
          </div>
          <div className="how-grid">
            <Card n={1} title="Instant approval" text="Offers down to this discount are confirmed automatically. Great for filling gaps without lifting a finger." />
            <Card n={2} title="Your approval" text="Offers between the two discounts come to your inbox. Accept, decline, or counter with your own price." />
            <Card n={3} title="Per night, per date" text="Discounts apply to each night's price, so your weekend and high-season rates carry through to the deals." />
          </div>
          <div className="row" style={{ marginTop: 24 }}>
            <Link to="/list-your-property" className="btn btn-primary btn-lg">
              List your property <ArrowRight />
            </Link>
          </div>
        </section>

        <section className="section faq" style={{ maxWidth: 760 }}>
          <h2 style={{ marginBottom: 8 }}>Questions</h2>
          <details>
            <summary>Do I pay my budget or the owner's lowest price?</summary>
            <p>Your budget. Owners' floors are private. If a stay's list price is below your budget, you pay the list price.</p>
          </details>
          <details>
            <summary>Can I send offers to several places at once?</summary>
            <p>Yes. One offer goes to every special deal you select. The first owner to accept gets the booking, and the rest are withdrawn automatically.</p>
          </details>
          <details>
            <summary>What if an owner counters?</summary>
            <p>You'll see their price and message in My offers. Accept to book straight away, or decline. Counters expire if you don't answer in time.</p>
          </details>
          <details>
            <summary>How long do owners have to reply?</summary>
            <p>Usually 24 hours, and never past your check-in date. Offers nobody answers expire on their own.</p>
          </details>
          <details>
            <summary>When do I pay?</summary>
            <p>At the property. Booking is free, and you can cancel for free until the day before check-in.</p>
          </details>
        </section>
      </div>
    </>
  );
}

function Card({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <div className="card how-card">
      <div className="num">{n}</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

function Kind({ icon, tone, title, text }: { icon: ReactNode; tone: string; title: string; text: string }) {
  return (
    <div className="tier" style={{ flexDirection: "column" }}>
      <span className={`tier-icon tone-${tone}`}>{icon}</span>
      <div>
        <h4>{title}</h4>
        <p>{text}</p>
      </div>
    </div>
  );
}
