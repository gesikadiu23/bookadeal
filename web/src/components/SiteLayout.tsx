import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { BedDouble, Building2, ChevronDown, HandCoins, LogOut, Luggage, Menu, ShieldCheck, Sparkles, X } from "lucide-react";
import { hasRole, useAuth } from "../auth/AuthContext";
import { Logo } from "./Logo";
import { Avatar } from "./ui";

export function SiteLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="site">
      <Header />
      <main className="site-main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const isHost = hasRole(user, "Owner");
  const isAdmin = user?.role === "Admin";

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Logo />
        <nav className={`site-nav${mobileOpen ? " open" : ""}`} aria-label="Main">
          <NavLink to="/" end>
            <BedDouble /> Stays
          </NavLink>
          <NavLink to="/how-it-works">
            <Sparkles /> How bidding works
          </NavLink>
          {user && (
            <NavLink to="/offers">
              <HandCoins /> My offers
            </NavLink>
          )}
        </nav>

        <div className="site-actions">
          {isAdmin && (
            <Link to="/admin" className="btn btn-subtle btn-sm hide-sm">
              <ShieldCheck /> Admin
            </Link>
          )}
          <Link to={isHost ? "/host" : "/list-your-property"} className="btn btn-subtle btn-sm hide-sm">
            <Building2 /> {isHost ? "Host portal" : "List your property"}
          </Link>
          {user ? (
            <div className="user-menu" ref={menuRef}>
              <button className="user-button" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen}>
                <Avatar name={user.fullName} size={30} />
                <span className="hide-sm">{user.fullName.split(" ")[0]}</span>
                <ChevronDown className="hide-sm" />
              </button>
              {menuOpen && (
                <div className="menu" role="menu">
                  <div className="menu-head">
                    <b>{user.fullName}</b>
                    <span>{user.email}</span>
                  </div>
                  <Link to="/trips" role="menuitem">
                    <Luggage /> My trips
                  </Link>
                  <Link to="/offers" role="menuitem">
                    <HandCoins /> My offers
                  </Link>
                  {isHost && (
                    <Link to="/host" role="menuitem">
                      <Building2 /> Host portal
                    </Link>
                  )}
                  {isAdmin && (
                    <Link to="/admin" role="menuitem">
                      <ShieldCheck /> Admin
                    </Link>
                  )}
                  <button
                    role="menuitem"
                    onClick={() => {
                      logout();
                      navigate("/");
                    }}
                  >
                    <LogOut /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link
                to={["/login", "/register"].includes(location.pathname) ? "/login" : `/login?next=${encodeURIComponent(location.pathname + location.search)}`}
                className="btn btn-sm"
              >
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm hide-sm">
                Create account
              </Link>
            </>
          )}
          <button className="btn btn-subtle btn-icon btn-sm show-sm" onClick={() => setMobileOpen((o) => !o)} aria-label="Menu">
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="stack" style={{ gap: 14 }}>
            <Logo inverted />
            <p className="footer-blurb">
              Name your budget. We show you every stay that fits it, including the ones whose owners are willing to meet you
              there.
            </p>
          </div>
          <div>
            <h4>Travel</h4>
            <Link to="/">Search stays</Link>
            <Link to="/how-it-works">How bidding works</Link>
            <Link to="/trips">My trips</Link>
            <Link to="/offers">My offers</Link>
          </div>
          <div>
            <h4>Hosts</h4>
            <Link to="/list-your-property">List your property</Link>
            <Link to="/host">Host portal</Link>
            <Link to="/how-it-works#hosts">Setting your deal tiers</Link>
          </div>
          <div>
            <h4>Destinations</h4>
            {["Tirana", "Sarandë", "Ksamil", "Vlorë", "Theth"].map((c) => (
              <Link key={c} to={`/search?city=${encodeURIComponent(c)}`}>
                {c}
              </Link>
            ))}
          </div>
        </div>
        <div className="footer-base">
          <span>© {new Date().getFullYear()} bookadeal.com</span>
          <span>Prices in EUR · Taxes included</span>
        </div>
      </div>
    </footer>
  );
}
