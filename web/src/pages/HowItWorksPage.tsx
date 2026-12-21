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
            <Card n={2} title="Your budget goes out on its own" text="Book any stay close to your budget, or any instant deal, straight away. Signed in, your search also sends your budget to the owners of hidden special deals. They have 5 minutes to answer." />
            <Card n={3} title="A yes unlocks the stay" text="When an owner accepts, the stay appears with its name, photos and your price, held for an hour for you to book. If an owner suggests a higher price, you choose." />
          </div>
        </section>

        <section className="section">
          <div className="grid grid-3">
            <Kind icon={<BadgeCheck />} tone="neutral" title="Close to your budget" text="The list price is within 5% of your budget: €95 to €105 for €100. You pay the list price. Cheaper stays aren't shown: you're searching for what your budget can get." />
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
            <summary>Do I need to send offers myself?</summary>
            <p>No. When you're signed in and search with a budget, it goes to every hidden stay that might accept it. You'll see each card change live: offer sent, counter-offer, or unlocked. Nothing is booked until you choose a stay and confirm.</p>
          </details>
          <details>
            <summary>What if an owner counters?</summary>
            <p>You'll see their price and message in My offers. Accept to book straight away, or decline. Counters expire if you don't answer in time.</p>
          </details>
          <details>
            <summary>How long do owners have to reply, and how long do I have to book?</summary>
            <p>5 minutes. No answer in time counts as a no. When an owner accepts, the price is held for you for an hour. Book once and the rest of that search's offers close.</p>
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
