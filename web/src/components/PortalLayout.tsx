import type { ReactNode } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { ArrowLeft, LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { Logo } from "./Logo";
import { Avatar } from "./ui";
import "../styles/portal.css";

export interface PortalNavItem {
  to: string;
  label: string;
  icon: ReactNode;
  /** Small count shown next to the label, e.g. pending offers. */
  badge?: number;
  /** Match the path exactly (for index routes). */
  end?: boolean;
}

/**
 * Shell for the host portal and the admin panel: a Teams-style dark rail on the left,
 * a light canvas on the right. Pages render through <Outlet />.
 */
export function PortalLayout({ name, nav, footer }: { name: string; nav: PortalNavItem[]; footer?: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="portal">
      <aside className="portal-rail">
        <div className="portal-brand">
          <Logo inverted to="/" />
          <span className="portal-name">{name}</span>
        </div>
        <nav className="portal-nav" aria-label={name}>
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="portal-link">
              {item.icon}
              <span>{item.label}</span>
              {!!item.badge && <span className="portal-count">{item.badge}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="portal-rail-foot">
          {footer}
          <NavLink to="/" className="portal-link">
            <ArrowLeft />
            <span>Back to bookadeal</span>
          </NavLink>
          {user && (
            <div className="portal-user">
              <Avatar name={user.fullName} />
              <div className="portal-user-text">
                <b>{user.fullName}</b>
                <span>{user.email}</span>
              </div>
              <button
                className="portal-signout"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => {
                  logout();
                  navigate("/");
                }}
              >
                <LogOut />
              </button>
            </div>
          )}
        </div>
      </aside>
      <main className="portal-main">
        <Outlet />
      </main>
    </div>
  );
}

/** Title row at the top of every portal page. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="spacer">
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}
