import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { CalendarCheck, Handshake, Home, LayoutDashboard, Plus } from "lucide-react";
import { PortalLayout } from "../../components/PortalLayout";
import { useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import type { OwnerOffer } from "../../lib/types";
import { usePolling } from "../../lib/useNow";
import "./owner.css";

/**
 * Host portal shell: Teams-style rail with the live count of offers waiting on "Offers".
 * Owners have only minutes to answer, so it checks every few seconds and announces new offers.
 */
export default function OwnerLayout() {
  const { pathname } = useLocation();
  const toast = useToast();
  const [pending, setPending] = useState<number>();
  const known = useRef<Set<number> | null>(null);

  const check = useCallback(async () => {
    try {
      const list = await api.get<OwnerOffer[]>("/api/owner/offers", { status: "Pending" });
      setPending(list.length);
      if (known.current) {
        const fresh = list.filter((o) => !known.current!.has(o.id));
        if (fresh.length === 1)
          toast(`New offer: ${fresh[0].guestName} offers ${money(fresh[0].amount)} for ${fresh[0].property.name}. Answer within minutes.`, "info");
        else if (fresh.length > 1) toast(`${fresh.length} new offers are waiting. Answer within minutes.`, "info");
      }
      known.current = new Set(list.map((o) => o.id));
    } catch {
      setPending(undefined);
    }
  }, [toast]);

  // Right away, whenever the host moves between pages, and every 8 seconds while the tab is visible.
  useEffect(() => {
    check();
  }, [pathname, check]);
  usePolling(check, 8000, true);

  useEffect(() => {
    const base = "Host portal · bookadeal.com";
    document.title = pending ? `(${pending}) ${base}` : base;
    return () => {
      document.title = "bookadeal.com · Name your price for your next stay";
    };
  }, [pending]);

  return (
    <PortalLayout
      name="Host portal"
      nav={[
        { to: "/host", label: "Dashboard", icon: <LayoutDashboard />, end: true },
        { to: "/host/listings", label: "Listings", icon: <Home /> },
        { to: "/host/offers", label: "Offers", icon: <Handshake />, badge: pending },
        { to: "/host/bookings", label: "Bookings", icon: <CalendarCheck /> },
      ]}
      footer={
        <NavLink to="/host/listings/new" className="portal-link own-add-link" end>
          <Plus />
          <span>Add listing</span>
        </NavLink>
      }
    />
  );
}
