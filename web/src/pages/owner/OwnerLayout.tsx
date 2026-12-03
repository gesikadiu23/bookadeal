import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { CalendarCheck, Handshake, Home, LayoutDashboard, Plus } from "lucide-react";
import { PortalLayout } from "../../components/PortalLayout";
import { api } from "../../lib/api";
import type { OwnerOffer } from "../../lib/types";
import "./owner.css";

/** Host portal shell: Teams-style rail with the pending-offer count on "Offers". */
export default function OwnerLayout() {
  const { pathname } = useLocation();
  const [pending, setPending] = useState<number>();

  // Refresh the count whenever the host moves between pages (e.g. after answering an offer).
  useEffect(() => {
    let alive = true;
    api
      .get<OwnerOffer[]>("/api/owner/offers", { status: "Pending" })
      .then((list) => alive && setPending(list.length))
      .catch(() => alive && setPending(undefined));
    return () => {
      alive = false;
    };
  }, [pathname]);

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
