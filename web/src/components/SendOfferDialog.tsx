import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Clock, HandCoins, ShieldCheck, Trophy } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import { dateRange, money, plural, relativeTime } from "../lib/format";
import type { SendOffersResponse, SpecialDeal } from "../lib/types";
import { useAction } from "../lib/useAsync";
import { ErrorNote, Modal } from "./ui";

/** Confirm and send the guest's budget as an offer to one or more hidden special deals. */
export function SendOfferDialog({
  deals,
  checkIn,
  checkOut,
  guests,
  rooms,
  onClose,
}: {
  deals: SpecialDeal[];
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<SendOffersResponse>();
  const action = useAction();
  const amount = deals[0]?.offerTotal ?? 0;

  const send = async () => {
    const result = await action.run(() =>
      api.post<SendOffersResponse>("/api/offers", { tokens: deals.map((d) => d.token), message: message.trim() || null }),
    );
    if (result) setSent(result);
  };

  if (sent) {
    return (
      <Modal
        title="Your offer is on its way"
        onClose={onClose}
        footer={
          <>
            <button className="btn" onClick={onClose}>
              Keep browsing
            </button>
            <button className="btn btn-primary" onClick={() => navigate("/offers")}>
              Track my offers
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 14 }}>
          <div className="alert alert-success">
            <HandCoins />
            <div>
              Sent {money(amount)} to {plural(sent.sent, "owner")}.
              {sent.skipped > 0 && ` ${plural(sent.skipped, "stay")} had just been taken or changed price, so we skipped them.`}
            </div>
          </div>
          <p className="muted">
            Owners reply {relativeTime(sent.expiresAt).replace("in ", "within ")}. The first to accept gets your booking and the other
            offers are withdrawn automatically. If an owner counters, you decide.
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={deals.length > 1 ? `Send one offer to ${deals.length} owners` : "Send your offer"}
      subtitle={`${dateRange(checkIn, checkOut)} · ${plural(guests, "guest")} · ${plural(rooms, "room")}`}
      onClose={onClose}
      footer={
        user ? (
          <>
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary btn-glow" disabled={action.busy} onClick={send}>
              <HandCoins /> {action.busy ? "Sending…" : `Send ${money(amount)} offer`}
            </button>
          </>
        ) : (
          <>
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={() => navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)}>
              Sign in to send
            </button>
          </>
        )
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        <div className="card" style={{ padding: 16, background: "var(--brand-wash)", borderColor: "var(--brand-150)" }}>
          <div className="row">
            <div className="spacer">
              <div className="small muted">Your offer for the whole stay</div>
              <div className="price-now">{money(amount)}</div>
            </div>
            <span className="badge badge-brand badge-lg">{plural(deals.length, "hidden stay")}</span>
          </div>
        </div>

        <ul className="stack" style={{ gap: 10, padding: 0, margin: 0, listStyle: "none" }}>
          <li className="row" style={{ alignItems: "flex-start" }}>
            <Trophy size={18} color="var(--brand)" style={{ flex: "none", marginTop: 2 }} />
            <span>
              <b>First to accept wins.</b> <span className="muted">The first owner to say yes gets the booking; your other offers are withdrawn.</span>
            </span>
          </li>
          <li className="row" style={{ alignItems: "flex-start" }}>
            <Clock size={18} color="var(--brand)" style={{ flex: "none", marginTop: 2 }} />
            <span>
              <b>Owners have a limited time to reply.</b> <span className="muted">They can accept, decline or counter with a price you can take or leave.</span>
            </span>
          </li>
          <li className="row" style={{ alignItems: "flex-start" }}>
            <ShieldCheck size={18} color="var(--brand)" style={{ flex: "none", marginTop: 2 }} />
            <span>
              <b>Nothing to pay now.</b> <span className="muted">If an owner accepts, your stay is booked at {money(amount)} and paid at the property.</span>
            </span>
          </li>
        </ul>

        {user && (
          <div className="field">
            <label htmlFor="offer-message">Message to the owners (optional)</label>
            <textarea
              id="offer-message"
              className="textarea"
              maxLength={500}
              placeholder="e.g. We're celebrating an anniversary, and we're flexible on check-in time."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        )}
        <ErrorNote message={action.error} />
      </div>
    </Modal>
  );
}
