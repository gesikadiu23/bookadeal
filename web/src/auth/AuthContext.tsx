import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { api, setUnauthorizedHandler, tokenStore } from "../lib/api";
import type { AuthResponse, User, UserRole } from "../lib/types";

interface AuthValue {
  user: User | null;
  /** True until the stored session has been checked. */
  checking: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, password: string, asOwner: boolean) => Promise<User>;
  becomeOwner: () => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(() => !!tokenStore.get());

  const accept = useCallback((r: AuthResponse) => {
    tokenStore.set(r.token);
    setUser(r.user);
    return r.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api
      .get<User>("/api/auth/me")
      .then(setUser)
      .catch(logout)
      .finally(() => setChecking(false));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      checking,
      logout,
      login: async (email, password) => accept(await api.post<AuthResponse>("/api/auth/login", { email, password })),
      register: async (fullName, email, password, asOwner) =>
        accept(await api.post<AuthResponse>("/api/auth/register", { fullName, email, password, asOwner })),
      becomeOwner: async () => accept(await api.post<AuthResponse>("/api/auth/become-owner")),
    }),
    [user, checking, logout, accept],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export function hasRole(user: User | null, ...roles: UserRole[]): boolean {
  if (!user) return false;
  // Admins can open owner tools too.
  return roles.includes(user.role) || (user.role === "Admin" && roles.includes("Owner"));
}

/** Sends signed-out visitors to sign in (and back afterwards); shows nothing while the session is checked. */
export function RequireAuth({ roles, children }: { roles?: UserRole[]; children: ReactNode }) {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return null;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !hasRole(user, ...roles)) {
    return <Navigate to={roles.includes("Owner") ? "/list-your-property" : "/"} replace />;
  }
  return <>{children}</>;
}
