import type { OwnerProperty } from "../../lib/types";

/** Same rounding as the API's PricingEngine: price minus the tier percentage, to the cent. */
export const floorPrice = (price: number, pct: number) => Math.round(price * (1 - pct / 100) * 100) / 100;

type Tiers = Pick<OwnerProperty, "basePricePerNight" | "autoAcceptDiscountPercent" | "manualApprovalDiscountPercent">;

/** Per-night floors, or null where the tier is switched off. */
export function tierSummary(p: Tiers): { instant: number | null; manual: number | null } {
  const instant = p.autoAcceptDiscountPercent > 0 ? floorPrice(p.basePricePerNight, p.autoAcceptDiscountPercent) : null;
  const manual =
    p.manualApprovalDiscountPercent > p.autoAcceptDiscountPercent
      ? floorPrice(p.basePricePerNight, p.manualApprovalDiscountPercent)
      : null;
  return { instant, manual };
}
