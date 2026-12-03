import { Building2, CalendarCheck, Gauge, HandCoins, Settings, Users } from "lucide-react";
import { PortalLayout, type PortalNavItem } from "../../components/PortalLayout";
import "./admin.css";

export default function AdminLayout() {
  const nav: PortalNavItem[] = [
    { to: "/admin", label: "Overview", icon: <Gauge />, end: true },
    { to: "/admin/properties", label: "Properties", icon: <Building2 /> },
    { to: "/admin/users", label: "Users", icon: <Users /> },
    { to: "/admin/bookings", label: "Bookings", icon: <CalendarCheck /> },
    { to: "/admin/offers", label: "Offers", icon: <HandCoins /> },
    { to: "/admin/settings", label: "Settings", icon: <Settings /> },
  ];

  return <PortalLayout name="Admin" nav={nav} />;
}
