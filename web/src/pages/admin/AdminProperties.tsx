import { useMemo, useState } from "react";
import { Ban, Building2, Check, ExternalLink, RotateCcw } from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { PropertyStatusBadge } from "../../components/StatusBadge";
import { Empty, ErrorNote, Loading, Stars, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { money, propertyTypeLabel } from "../../lib/format";
import { sized } from "../../lib/images";
import type { AdminProperty, PropertyStatus } from "../../lib/types";
import { useAsync } from "../../lib/useAsync";
import { ConfirmDialog, FilterTabs, SearchBox, matches, notifyReviewChanged } from "./adminShared";

type Tab = PropertyStatus | "All";

export default function AdminProperties() {
  const list = useAsync(() => api.get<AdminProperty[]>("/api/admin/properties"), []);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("PendingReview");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<AdminProperty | null>(null);

  const all = list.data ?? [];
  const count = (s: Tab) => (s === "All" ? all.length : all.filter((p) => p.status === s).length);
  const rows = useMemo(
    () =>
      all.filter(
        (p) => (tab === "All" || p.status === tab) && matches(q, p.name, p.city, p.area, p.ownerName, p.ownerEmail),
      ),
    [all, tab, q],
  );

  const setStatus = async (p: AdminProperty, status: PropertyStatus, message: string) => {
    await api.post(`/api/admin/properties/${p.id}/status`, { status });
    toast(message);
    list.setData((xs) => xs?.map((x) => (x.id === p.id ? { ...x, status } : x)));
    notifyReviewChanged();
  };

  const run = async (p: AdminProperty, status: PropertyStatus, message: string) => {
    setBusy(p.id);
    try {
      await setStatus(p, status, message);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't update the listing.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="Properties" subtitle="Approve new listings and keep the catalogue in good shape." />
      <section className="card">
        <FilterTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "PendingReview", label: "In review", count: count("PendingReview") },
            { value: "Active", label: "Live", count: count("Active") },
            { value: "Paused", label: "Paused", count: count("Paused") },
            { value: "Suspended", label: "Suspended", count: count("Suspended") },
            { value: "All", label: "All", count: count("All") },
          ]}
        />
        <div className="admin-toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Search by name, city or owner" />
        </div>

        {list.error ? (
          <div className="card-body">
            <ErrorNote message={list.error} onRetry={list.reload} />
          </div>
        ) : !list.data ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty icon={<Building2 />} title={tab === "PendingReview" && !q ? "Nothing waiting for review" : "No properties match"}>
            {tab === "PendingReview" && !q ? "New listings from owners appear here before they go live." : "Try another tab or search term."}
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table admin-table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th>Owner</th>
                    <th>Location</th>
                    <th>Stars</th>
                    <th className="num">Rating</th>
                    <th className="num">Base price</th>
                    <th>Deal tiers</th>
                    <th className="num">Bookings</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="cell-main">
                          {p.photo ? <img className="thumb" src={sized(p.photo, 120)} alt="" /> : <div className="thumb" />}
                          <div className="cell-text">
                            <b>{p.name}</b>
                            <span>{propertyTypeLabel[p.type]}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-text">
                          <b>{p.ownerName}</b>
                          <span>{p.ownerEmail}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-text">
                          <b>{p.city}</b>
                          <span>{p.area || "–"}</span>
                        </div>
                      </td>
                      <td>{p.stars ? <Stars count={p.stars} /> : <span className="subtle">–</span>}</td>
                      <td className="num">{p.rating ? p.rating.toFixed(1) : "–"}</td>
                      <td className="num">{money(p.basePricePerNight)}</td>
                      <td>
                        <span className="tier-text">
                          −{p.autoAcceptDiscountPercent}% instant<span>·</span>−{p.manualApprovalDiscountPercent}% approval
                        </span>
                      </td>
                      <td className="num">{p.bookings}</td>
                      <td>
                        <PropertyStatusBadge status={p.status} />
                      </td>
                      <td>
                        <div className="cell-actions">
                          <a className="btn btn-subtle btn-sm btn-icon" href={`/property/${p.id}`} target="_blank" rel="noreferrer" title="View listing" aria-label={`View ${p.name}`}>
                            <ExternalLink />
                          </a>
                          {p.status === "PendingReview" && (
                            <button className="btn btn-primary btn-sm" disabled={busy === p.id} onClick={() => run(p, "Active", `${p.name} is now live.`)}>
                              <Check />
                              Approve
                            </button>
                          )}
                          {p.status === "Suspended" && (
                            <button className="btn btn-sm" disabled={busy === p.id} onClick={() => run(p, "Active", `${p.name} is live again.`)}>
                              <RotateCcw />
                              Reactivate
                            </button>
                          )}
                          {p.status !== "Suspended" && (
                            <button className="btn btn-danger btn-sm" disabled={busy === p.id} onClick={() => setConfirm(p)}>
                              <Ban />
                              {p.status === "PendingReview" ? "Reject" : "Suspend"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              Showing {rows.length} of {all.length} properties
            </div>
          </>
        )}
      </section>

      {confirm && (
        <ConfirmDialog
          title={confirm.status === "PendingReview" ? `Reject ${confirm.name}?` : `Suspend ${confirm.name}?`}
          confirmLabel={confirm.status === "PendingReview" ? "Reject listing" : "Suspend listing"}
          danger
          onClose={() => setConfirm(null)}
          onConfirm={() => setStatus(confirm, "Suspended", `${confirm.name} is suspended.`)}
        >
          The listing disappears from search and can't take new bookings or offers. Existing bookings stay as they are.
          You can reactivate it later from the Suspended tab.
        </ConfirmDialog>
      )}
    </>
  );
}
