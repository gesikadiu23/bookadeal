import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Building2, LogIn, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { ErrorNote } from "../components/ui";
import { heroImages } from "../lib/images";
import { useAction } from "../lib/useAsync";

/** Only in development: one-click sign-in for the seeded demo accounts (see README). */
const DEMO_PASSWORD = "Bookadeal!2026";
const demoAccounts = [
  { label: "Guest", email: "guest@bookadeal.test" },
  { label: "Host", email: "owner@bookadeal.test" },
  { label: "Admin", email: "admin@bookadeal.test" },
];

function safeNext(next: string | null, fallback = "/") {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

function AuthShell({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <img src={heroImages.main} alt="" />
        <span className="eyebrow" style={{ color: "var(--brand-140)" }}>
          bookadeal.com
        </span>
        <h2 style={{ marginTop: 10 }}>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="auth-form">{children}</div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const action = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const user = await action.run(() => login(email, password));
    if (!user) return;
    const fallback = user.role === "Admin" ? "/admin" : user.role === "Owner" ? "/host" : "/";
    navigate(safeNext(params.get("next"), fallback), { replace: true });
  };

  return (
    <AuthShell title="Welcome back." text="Your trips, your offers, and every deal that fits your budget.">
      <form onSubmit={submit} className="stack" style={{ gap: 16 }}>
        <div>
          <h1>Sign in</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            New here? <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`}>Create an account</Link>
          </p>
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <ErrorNote message={action.error} />
        <button className="btn btn-primary btn-lg btn-block" disabled={action.busy}>
          <LogIn /> {action.busy ? "Signing in…" : "Sign in"}
        </button>

        {import.meta.env.DEV && (
          <div className="demo-accounts">
            <b>Demo accounts</b> <span className="muted">(development only)</span>
            <div className="row" style={{ gap: 14, marginTop: 6 }}>
              {demoAccounts.map((a) => (
                <button
                  key={a.email}
                  type="button"
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(DEMO_PASSWORD);
                  }}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [asOwner, setAsOwner] = useState(params.get("host") === "1");
  const action = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const user = await action.run(() => register(fullName, email, password, asOwner));
    if (!user) return;
    navigate(asOwner ? "/host/listings/new" : safeNext(params.get("next")), { replace: true });
  };

  return (
    <AuthShell
      title={asOwner ? "Fill your empty nights." : "Your budget, your rules."}
      text={
        asOwner
          ? "List your place, keep your price, and decide how far you'll go to win a booking."
          : "Tell us what you want to spend. We'll show you who's willing to meet you there."
      }
    >
      <form onSubmit={submit} className="stack" style={{ gap: 16 }}>
        <div>
          <h1>Create your account</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Already have one? <Link to="/login">Sign in</Link>
          </p>
        </div>
        <div className="segmented" role="group" aria-label="Account type">
          <button type="button" aria-pressed={!asOwner} onClick={() => setAsOwner(false)}>
            I'm travelling
          </button>
          <button type="button" aria-pressed={asOwner} onClick={() => setAsOwner(true)}>
            <Building2 size={14} style={{ verticalAlign: -2 }} /> I have a property
          </button>
        </div>
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input id="name" className="input" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" className="input" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="hint">At least 8 characters.</span>
        </div>
        <ErrorNote message={action.error} />
        <button className="btn btn-primary btn-lg btn-block" disabled={action.busy}>
          <UserPlus /> {action.busy ? "Creating…" : asOwner ? "Create host account" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
