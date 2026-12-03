import { useMemo, useState } from "react";
import { Handshake, History, Inbox, Reply } from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { Empty, ErrorNote, Loading } from "../../components/ui";
import { api } from "../../lib/api";
import type { OwnerOffer } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { usePolling } from "../../lib/useNow";
import { OfferCard, useOfferActions } from "./OfferActions";
import { TierExplainer } from "./OwnerDashboard";

type Tab = "pending" | "countered" | "history";

export default function OwnerOffers() {
  const offers = useAsync(() => api.get<OwnerOffer[]>("/api/owner/offers"), []);
  const actions = useOfferActions(offers.reload);
  // Guests' searches send offers at any moment and you have minutes to answer: keep the inbox live.
  usePolling(offers.reload, 5000, true);
  const [tab, setTab] = useState<Tab>("pending");
  const [propertyId, setPropertyId] = useState<number | "all">("all");

  const all = offers.data ?? [];
  const properties = useMemo(() => {
    const map = new Map<number, string>();
    for (const o of all) map.set(o.property.id, o.property.name);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const scoped = propertyId === "all" ? all : all.filter((o) => o.property.id === propertyId);
  const groups: Record<Tab, OwnerOffer[]> = {
    pending: scoped.filter((o) => o.status === "Pending").sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)),
    countered: scoped.filter((o) => ["Countered", "Accepted", "CounterAccepted"].includes(o.status)),
    history: scoped
      .filter((o) => !["Pending", "Countered", "Accepted", "CounterAccepted"].includes(o.status))
      .sort((a, b) => (b.respondedAt ?? b.createdAt).localeCompare(a.respondedAt ?? a.createdAt)),
  };
  const list = groups[tab];

  const tabs: { key: Tab; label: string }[] = [
    { key: "pending", label: "Waiting for you" },
    { key: "countered", label: "With guest" },
    { key: "history", label: "History" },
  ];

  return (
    <>
      <PageHeader
        title="Offers"
        subtitle="When a guest searches with a budget in your 'your approval' range, their offer lands here. You have a few minutes to accept, counter or decline."
      />

      {offers.loading && !offers.data && <Loading />}
      <ErrorNote message={offers.error} onRetry={offers.reload} />

      {offers.data && (
        <div className="own-offers-layout">
          <div className="card">
            <div className="own-offers-toolbar">
              <div className="tabs" role="tablist">
                {tabs.map((t) => (
                  <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                    {t.label}
                    <span className="count">{groups[t.key].length}</span>
                  </button>
                ))}
              </div>
              {properties.length > 1 && (
                <select
                  className="select own-offers-filter"
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value === "all" ? "all" : Number(e.target.value))}
                  aria-label="Filter by listing"
                >
                  <option value="all">All listings</option>
                  {properties.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="card-body stack">
              {list.length === 0 ? (
                tab === "pending" ? (
                  <Empty icon={<Inbox />} title="No offers waiting">
                    When a guest's budget falls between your two discount floors, their offer lands here. Widen the
                    "your approval" tier on a listing to receive more.
                  </Empty>
                ) : tab === "countered" ? (
                  <Empty icon={<Reply />} title="Nothing waiting on guests">
                    Offers you accepted or countered wait here until the guest books or the hold runs out.
                  </Empty>
                ) : (
                  <Empty icon={<History />} title="No history yet">
                    Offers you've answered, and ones that expired, show up here.
                  </Empty>
                )
              ) : (
                list.map((o) => <OfferCard key={o.id} offer={o} onAction={actions.start} />)
              )}
            </div>
          </div>
          <aside className="stack" style={{ ["--gap" as string]: "16px" }}>
            <div className="card card-pad own-offer-tips">
              <h3>
                <Handshake className="own-head-icon" /> Answering offers
              </h3>
              <ul className="small">
                <li>
                  <b>Accept</b> unlocks your place for that guest at their price. It becomes a booking when they confirm, usually within the hour.
                </li>
                <li>
                  <b>Counter</b> proposes a price between their offer and your list price. If the guest takes it, it unlocks at your price.
                </li>
                <li>
                  <b>Decline</b> lets them know. They never learn your minimum.
                </li>
                <li>A search sends the guest's budget to several places at once. They can book only one, so answer fast.</li>
                <li>No answer in time counts as a no. Nothing is booked on your behalf.</li>
              </ul>
            </div>
            <TierExplainer />
          </aside>
        </div>
      )}
      {actions.modal}
    </>
  );
}
