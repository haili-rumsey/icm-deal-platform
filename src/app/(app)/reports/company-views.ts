/** The Company report's two views, switched from the list's title dropdown (Haili, 2026-12-02). */
export const COMPANY_REPORT_VIEWS = (activeHref: string) =>
  [
    // Renamed from "Company summary" (Haili, 2026-12-03).
    { label: "Bid activity", href: "/reports/companies" },
    { label: "Company activity", href: "/reports/companies/activity" },
  ].map((v) => ({ ...v, active: v.href === activeHref }));

export const shortDate = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}/${y}`;
};
