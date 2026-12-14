/**
 * The three deal lists, switched from the list's title dropdown. One sidebar item
 * (Records → Deals) covers all of them (Haili, 2026-12-14; replaced the Pipeline group).
 */
export const DEAL_VIEWS = [
  { key: "active", label: "Active deals", href: "/deals" },
  { key: "closed", label: "Closed deals", href: "/deals/closed" },
  { key: "inactive", label: "Archive (Track, Dead and Lost)", href: "/deals/archive" },
] as const;
