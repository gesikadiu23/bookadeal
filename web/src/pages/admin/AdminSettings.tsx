import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Save } from "lucide-react";
import { PageHeader } from "../../components/PortalLayout";
import { ErrorNote, Loading, useToast } from "../../components/ui";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import type { PlatformSettings } from "../../lib/types";
import { useAction, useAsync } from "../../lib/useAsync";

type Form = { commissionPercent: string; offerResponseMinutes: string; dealHoldMinutes: string; maxDiscountPercent: string };

const toForm = (s: PlatformSettings): Form => ({
  commissionPercent: String(s.commissionPercent),
  offerResponseMinutes: String(s.offerResponseMinutes),
  dealHoldMinutes: String(s.dealHoldMinutes),
  maxDiscountPercent: String(s.maxDiscountPercent),
});

export default function AdminSettings() {
  const current = useAsync(() => api.get<PlatformSettings>("/api/admin/settings"), []);
  const save = useAction();
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);

  useEffect(() => {
    if (current.data) setForm(toForm(current.data));
  }, [current.data]);

  if (current.error) return <ErrorNote message={current.error} onRetry={current.reload} />;
  if (!form || !current.data) return <Loading />;

  const n = (v: string) => (v.trim() === "" ? NaN : Number(v));
  const commission = n(form.commissionPercent);
  const responseMinutes = n(form.offerResponseMinutes);
  const holdMinutes = n(form.dealHoldMinutes);
  const maxDiscount = n(form.maxDiscountPercent);
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(current.data));
  const valid = [commission, responseMinutes, holdMinutes, maxDiscount].every((x) => Number.isFinite(x));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const saved = await save.run(() =>
      api.put<PlatformSettings>("/api/admin/settings", {
        commissionPercent: commission,
        offerResponseMinutes: Math.round(responseMinutes),
        dealHoldMinutes: Math.round(holdMinutes),
        maxDiscountPercent: maxDiscount,
      }),
    );
    if (saved) {
      current.setData(saved);
      toast("Settings saved. They apply to new bookings and offers.");
    }
  };

  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  // Worked example for a €100 night.
  const example = 100;
  const exampleFloor = Number.isFinite(maxDiscount) ? example * (1 - maxDiscount / 100) : NaN;

  return (
    <>
      <PageHeader title="Settings" subtitle="Platform rules for commission, offers and how far owners can discount." />
      <div className="settings-grid">
        <form className="card" onSubmit={submit}>
          <div className="setting-row">
            <div>
              <h4>Commission</h4>
              <p>What bookadeal keeps from each booking, on the price the guest actually pays. Applies to bookings made after you save.</p>
              {Number.isFinite(commission) && (
                <div className="setting-example">
                  On a {money(300)} booking, bookadeal earns {money((300 * commission) / 100)} and the owner {money(300 - (300 * commission) / 100)}.
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="commission">Percent of booking</label>
              <div className="input-affix suffix">
                <input id="commission" className="input" type="number" min={0} max={50} step={0.5} value={form.commissionPercent} onChange={set("commissionPercent")} />
                <span>%</span>
              </div>
              <span className="hint">0 to 50</span>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <h4>Owner response window</h4>
              <p>
                A guest's search sends their budget to the owners of hidden special deals. This is how long each owner has to accept, counter
                or decline. No answer in time counts as a no.
              </p>
            </div>
            <div className="field">
              <label htmlFor="response">Minutes</label>
              <div className="input-affix suffix">
                <input id="response" className="input" type="number" min={1} max={60} step={1} value={form.offerResponseMinutes} onChange={set("offerResponseMinutes")} />
                <span>min</span>
              </div>
              <span className="hint">1 to 60</span>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <h4>Price hold</h4>
              <p>
                Once an owner accepts (or the guest takes a counter-offer), the stay unlocks for that guest at that price. This is how long they
                have to book it. The dates aren't blocked meanwhile, so someone else can still book them first.
              </p>
            </div>
            <div className="field">
              <label htmlFor="hold">Minutes</label>
              <div className="input-affix suffix">
                <input id="hold" className="input" type="number" min={10} max={1440} step={5} value={form.dealHoldMinutes} onChange={set("dealHoldMinutes")} />
                <span>min</span>
              </div>
              <span className="hint">10 to 1440 (24 hours)</span>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <h4>Maximum discount owners can set</h4>
              <p>
                The deepest discount an owner can choose for either tier, instant or manual approval. Listings already above it keep their
                tiers until the owner next saves them.
              </p>
              {Number.isFinite(exampleFloor) && (
                <div className="setting-example">
                  On a {money(example)} night, the lowest price an owner can agree to is {money(Math.max(0, exampleFloor))}.
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="maxDiscount">Percent off list price</label>
              <div className="input-affix suffix">
                <input id="maxDiscount" className="input" type="number" min={0} max={90} step={1} value={form.maxDiscountPercent} onChange={set("maxDiscountPercent")} />
                <span>%</span>
              </div>
              <span className="hint">0 to 90</span>
            </div>
          </div>

          <div className="modal-foot" style={{ alignItems: "center" }}>
            {save.error && (
              <div className="alert alert-danger spacer" role="alert" style={{ padding: "8px 12px" }}>
                {save.error}
              </div>
            )}
            <button type="button" className="btn" disabled={!dirty || save.busy} onClick={() => setForm(toForm(current.data!))}>
              Reset
            </button>
            <button type="submit" className="btn btn-primary" disabled={!dirty || !valid || save.busy}>
              <Save />
              {save.busy ? "Saving…" : "Save settings"}
            </button>
          </div>
        </form>

        <aside className="card card-pad">
          <h4 style={{ marginBottom: 4 }}>How deal tiers work</h4>
          <p className="muted small" style={{ marginBottom: 14 }}>
            Example: a {money(120)} night with −15% instant and −25% owner approval{Number.isFinite(maxDiscount) && maxDiscount < 25 ? ` (above your ${maxDiscount}% cap)` : ""}.
          </p>
          <div className="tier-preview">
            <div className="tier-band list">
              <span>Budget of {money(120)} or more</span>
              <b>List price</b>
            </div>
            <div className="tier-band instant">
              <span>{money(102)} to {money(119.99)}</span>
              <b>Booked instantly</b>
            </div>
            <div className="tier-band manual">
              <span>{money(90)} to {money(101.99)}</span>
              <b>Owner decides</b>
            </div>
            <div className="tier-band none">
              <span>Under {money(90)}</span>
              <b>Not shown</b>
            </div>
          </div>
          <p className="muted small" style={{ marginTop: 14 }}>
            Guests never see the floors. Manual-approval stays appear as anonymous special deals; a guest's search sends the owner their budget, and the stay is revealed only if the owner accepts.
          </p>
        </aside>
      </div>
    </>
  );
}
