import { useMemo, useState } from "react";
import { Ban, RotateCcw, Users } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { PageHeader } from "../../components/PortalLayout";
import { Avatar, Badge, Empty, ErrorNote, Loading, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import type { AdminUser, UserRole } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { ConfirmDialog, SearchBox, dayOf, matches } from "./adminShared";

const roles: UserRole[] = ["Guest", "Owner", "Admin"];

export default function AdminUsers() {
  const { user: me } = useAuth();
  const list = useAsync(() => api.get<AdminUser[]>("/api/admin/users"), []);
  const toast = useToast();
  const [q, setQ] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const [busy, setBusy] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<AdminUser | null>(null);

  const all = list.data ?? [];
  const rows = useMemo(
    () => all.filter((u) => (!role || u.role === role) && matches(q, u.fullName, u.email)),
    [all, role, q],
  );

  const update = async (u: AdminUser, change: { role?: UserRole; isSuspended?: boolean }) => {
    const updated = await api.put<AdminUser>(`/api/admin/users/${u.id}`, change);
    list.setData((xs) => xs?.map((x) => (x.id === u.id ? updated : x)));
    return updated;
  };

  const changeRole = async (u: AdminUser, next: UserRole) => {
    if (next === u.role) return;
    setBusy(u.id);
    try {
      await update(u, { role: next });
      toast(`${u.fullName}'s role is now ${next}.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't change the role.", "error");
    } finally {
      setBusy(null);
    }
  };

  const count = (r: UserRole) => all.filter((u) => u.role === r).length;

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={list.data ? `${all.length} accounts · ${count("Guest")} guests · ${count("Owner")} owners · ${count("Admin")} admins` : "Guests, owners and admins."}
      />
      <section className="card">
        <div className="admin-toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search by name or email" />
          <select className="select" value={role} onChange={(e) => setRole(e.target.value as UserRole | "")} aria-label="Filter by role">
            <option value="">All roles</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}s
              </option>
            ))}
          </select>
        </div>

        {list.error ? (
          <div className="card-body">
            <ErrorNote message={list.error} onRetry={list.reload} />
          </div>
        ) : !list.data ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty icon={<Users />} title="No users match">
            Try another name, email or role.
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th className="num">Listings</th>
                    <th className="num">Bookings</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => {
                    const isMe = me?.id === u.id;
                    return (
                      <tr key={u.id}>
                        <td>
                          <div className="cell-main">
                            <Avatar name={u.fullName} />
                            <b className="strong">{u.fullName}</b>
                            {isMe && <span className="you">You</span>}
                          </div>
                        </td>
                        <td className="muted">{u.email}</td>
                        <td>
                          <select
                            className="select role-select"
                            value={u.role}
                            disabled={busy === u.id}
                            aria-label={`Role for ${u.fullName}`}
                            onChange={(e) => changeRole(u, e.target.value as UserRole)}
                          >
                            {roles.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="num">{u.properties}</td>
                        <td className="num">{u.bookings}</td>
                        <td>{dayOf(u.createdAt)}</td>
                        <td>{u.isSuspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">Active</Badge>}</td>
                        <td>
                          <div className="cell-actions">
                            {u.isSuspended ? (
                              <button className="btn btn-sm" disabled={busy === u.id} onClick={() => setConfirm(u)}>
                                <RotateCcw />
                                Reinstate
                              </button>
                            ) : (
                              <button className="btn btn-danger btn-sm" disabled={busy === u.id} onClick={() => setConfirm(u)}>
                                <Ban />
                                Suspend
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              Showing {rows.length} of {all.length} users
            </div>
          </>
        )}
      </section>

      {confirm && (
        <ConfirmDialog
          title={confirm.isSuspended ? `Reinstate ${confirm.fullName}?` : `Suspend ${confirm.fullName}?`}
          confirmLabel={confirm.isSuspended ? "Reinstate account" : "Suspend account"}
          danger={!confirm.isSuspended}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            const updated = await update(confirm, { isSuspended: !confirm.isSuspended });
            toast(updated.isSuspended ? `${updated.fullName} is suspended.` : `${updated.fullName} can sign in again.`);
          }}
        >
          {confirm.isSuspended
            ? "They can sign in again straight away. Their listings keep the status they had."
            : "They are signed out straight away and can't sign in. Their listings no longer appear in search. Existing bookings are not cancelled."}
        </ConfirmDialog>
      )}
    </>
  );
}
