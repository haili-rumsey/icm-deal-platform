/** The Property section's two reports, switched from the list's title dropdown (Haili, 2026-11-30). */
export const PROPERTY_REPORT_VIEWS = (activeHref: string) =>
  [
    { label: "All properties", href: "/reports/properties" },
    { label: "Sold by submarket", href: "/reports/submarket" },
  ].map((v) => ({ ...v, active: v.href === activeHref }));
