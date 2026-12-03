import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { Building2, CalendarCheck, Gauge, HandCoins, Settings, Users } from "lucide-react";
import { PortalLayout, type PortalNavItem } from "../../components/PortalLayout";
import { api } from "../../lib/api";
import type { AdminStats } from "../../lib/types";
import { REVIEW_CHANGED } from "./adminShared";
import "./admin.css";

export default function AdminLayout() {
  const { pathname } = useLocation();
  const [inReview, setInReview] = useState(0);

  // Refresh the review count on every page change, and whenever a page approves or suspends a listing.
  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .get<AdminStats>("/api/admin/stats")
        .then((s) => live && setInReview(s.pendingReview))
        .catch(() => {});
    load();
    window.addEventListener(REVIEW_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(REVIEW_CHANGED, load);
    };
  }, [pathname]);

  const nav: PortalNavItem[] = [
    { to: "/admin", label: "Overview", icon: <Gauge />, end: true },
    { to: "/admin/properties", label: "Properties", icon: <Building2 />, badge: inReview },
    { to: "/admin/users", label: "Users", icon: <Users /> },
    { to: "/admin/bookings", label: "Bookings", icon: <CalendarCheck /> },
    { to: "/admin/offers", label: "Offers", icon: <HandCoins /> },
    { to: "/admin/settings", label: "Settings", icon: <Settings /> },
  ];

  return <PortalLayout name="Admin" nav={nav} />;
}
