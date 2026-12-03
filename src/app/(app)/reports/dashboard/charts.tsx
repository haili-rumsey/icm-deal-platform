import type { ReactNode } from "react";

/**
 * Small hand-drawn SVG charts for the Dashboard (no chart library in the app).
 * Current year = Stream Navy, last year = recessive gray; every bar carries its
 * value, so identity never rests on color alone. Hover shows a native tooltip.
 */
export const NOW = "#002F6C";
export const PRIOR = "#9AA0A6";
export const IOS = "#6B9AD1";
const GRID = "#E1E1DE";
const INK = "#1a1a1a";
const MUTED = "#53565A";

export type Series = { name: string; color: string; values: number[] };

export function compactMoney(v: number) {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `$${(v / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 2).replace(/\.?0+$/, "")}M`;
  if (a >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${Math.round(v)}`;
}
const full = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

function niceMax(max: number) {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= max) return m * pow;
  return 10 * pow;
}

/** A bar with 4px rounded data end, anchored on the baseline. */
function Bar({ x, y, w, h, color, tip }: { x: number; y: number; w: number; h: number; color: string; tip: string }) {
  const r = Math.min(4, w / 2, h);
  const d = h <= 0 ? "" : `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  return (
    <g>
      <title>{tip}</title>
      {h > 0 && <path d={d} fill={color} />}
      {/* wider invisible hit target */}
      <rect x={x - 3} y={y - 4} width={w + 6} height={Math.max(h, 0) + 4} fill="transparent" />
    </g>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <span key={i.name} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

/** Vertical grouped bars: categories along the bottom (quarters). */
export function VBars({ cats, series, money, label }: { cats: string[]; series: Series[]; money: boolean; label: string }) {
  const W = 640, H = 270, L = 56, R = 12, T = 22, B = 30;
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 0));
  const fmt = (v: number) => (money ? compactMoney(v) : String(v));
  const tipFmt = (v: number) => (money ? full(v) : `${v} deals`);
  const plotW = W - L - R, plotH = H - T - B;
  const groupW = plotW / cats.length;
  const barW = Math.min(30, (groupW - 16) / series.length);
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      {ticks.map((t) => {
        const y = T + plotH - (t / max) * plotH;
        return (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
            <text x={L - 8} y={y + 4} textAnchor="end" fontSize={11} fill={MUTED}>
              {fmt(t)}
            </text>
          </g>
        );
      })}
      {cats.map((c, ci) => {
        const gx = L + ci * groupW + (groupW - barW * series.length - (series.length - 1) * 2) / 2;
        return (
          <g key={c}>
            {series.map((s, si) => {
              const v = s.values[ci];
              const h = (v / max) * plotH;
              const x = gx + si * (barW + 2);
              return (
                <g key={s.name}>
                  <Bar x={x} y={T + plotH - h} w={barW} h={h} color={s.color} tip={`${c} · ${s.name}: ${tipFmt(v)}`} />
                  <text x={x + barW / 2} y={T + plotH - h - 5} textAnchor="middle" fontSize={10.5} fill={INK}>
                    {v ? fmt(v) : ""}
                  </text>
                </g>
              );
            })}
            <text x={L + ci * groupW + groupW / 2} y={H - 10} textAnchor="middle" fontSize={12} fill={INK}>
              {c}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Bar list (Haili 2026-12-02, option 1): stage name, a thick bar on a light track,
 * then deal count and deal value in aligned columns. A divider separates groups
 * (active deals above, the year's outcomes below).
 */
export function StageBars({ bars, label }: { bars: { name: string; value: number; dollars: number; color: string; group: string }[]; label: string }) {
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <div role="img" aria-label={label} className="text-sm">
      <div className="mb-1 grid grid-cols-[7rem_minmax(0,1fr)_2.5rem_4.5rem] gap-3 text-xs text-muted">
        <span>Stage</span>
        <span />
        <span className="text-right">Deals</span>
        <span className="text-right">Value</span>
      </div>
      {bars.map((b, i) => (
        <div key={b.name}>
          {i > 0 && bars[i - 1].group !== b.group && <div className="my-2 border-t border-border" />}
          <div className="grid grid-cols-[7rem_minmax(0,1fr)_2.5rem_4.5rem] items-center gap-3 py-[3px]" title={`${b.name}: ${b.value} deal${b.value === 1 ? "" : "s"} · ${full(b.dollars)} total deal value`}>
            <span className="truncate">{b.name}</span>
            <div className="h-4 overflow-hidden rounded" style={{ background: "#EEEEEC" }}>
              {b.value > 0 && <div className="h-4 rounded" style={{ width: `${(b.value / max) * 100}%`, background: b.color }} />}
            </div>
            <span className="text-right font-bold tabular-nums">{b.value}</span>
            <span className="text-right tabular-nums text-muted">{compactMoney(b.dollars)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Top buyers / top sellers (Haili 2026-12-02): one row per company — name (links to its
 * activity on the Company report), a bar sized by closed volume, the volume and deal count.
 */
export function TopList({
  items,
  color,
  empty,
  year,
}: {
  items: { companyId: string; company: string; deals: number; volume: number }[];
  color: string;
  empty: string;
  /** The Dashboard's year — the company link opens its activity for that year only. */
  year: number;
}) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(...items.map((i) => i.volume), 1);
  return (
    <div className="text-sm">
      <div className="mb-1 grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_4.5rem_3rem] gap-3 text-xs text-muted">
        <span>Company</span>
        <span />
        <span className="text-right">Volume</span>
        <span className="text-right">Deals</span>
      </div>
      {items.map((i) => (
        <div
          key={i.companyId}
          className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_4.5rem_3rem] items-center gap-3 py-[3px]"
          title={`${i.company}: ${full(i.volume)} across ${i.deals} deal${i.deals === 1 ? "" : "s"}`}
        >
          <a href={`/reports/companies/activity?company=${i.companyId}&year=${year}`} className="truncate text-link hover:underline">
            {i.company}
          </a>
          <div className="h-4 overflow-hidden rounded" style={{ background: "#EEEEEC" }}>
            {i.volume > 0 && <div className="h-4 rounded" style={{ width: `${(i.volume / max) * 100}%`, background: color }} />}
          </div>
          <span className="text-right font-bold tabular-nums">{i.volume ? compactMoney(i.volume) : "—"}</span>
          <span className="text-right tabular-nums text-muted">{i.deals}</span>
        </div>
      ))}
    </div>
  );
}

/** Light → dark Stream blues, one per pipeline stage (earliest stage lightest). */
const FEE_COLORS = ["#C9D7EA", "#8FAED3", "#4F7FBA", "#004EA8", "#002F6C"];

/**
 * Expected fees donut (Haili 2026-12-02): total in the middle; each slice has a leader
 * line out to its stage name and $ (no legend). Stages with no fee are left off the ring.
 * Hover a slice for the exact fee and how many of the stage's deals have a fee entered.
 */
export function FeeDonut({ bars, label }: { bars: { name: string; fee: number; deals: number; total: number }[]; label: string }) {
  const W = 640, H = 300, cx = W / 2, cy = H / 2, R = 100, r = 62;
  const colored = bars.map((b, i) => ({ ...b, color: FEE_COLORS[Math.min(i, FEE_COLORS.length - 1)] }));
  const items = colored.filter((b) => b.fee > 0);
  const total = items.reduce((t, b) => t + b.fee, 0);
  const pt = (a: number, rad: number) => [cx + Math.sin(a) * rad, cy - Math.cos(a) * rad] as const;

  const starts = items.map((_, i) => items.slice(0, i).reduce((t, x) => t + x.fee, 0));
  const slices = items.map((b, i) => {
    const a0 = (starts[i] / total) * Math.PI * 2, a1 = ((starts[i] + b.fee) / total) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1 - 1e-6, R), [x2, y2] = pt(a1 - 1e-6, r), [x3, y3] = pt(a0, r);
    const d = `M${x0},${y0} A${R},${R} 0 ${big} 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 ${big} 0 ${x3},${y3} Z`;
    const [ax, ay] = pt(mid, R + 4); // where the leader line starts
    const [ex, ey] = pt(mid, R + 22); // elbow
    return { b, d, mid, ax, ay, ex, ey, right: Math.sin(mid) >= 0, share: b.fee / total };
  });

  // Keep labels on each side at least 32px apart so they never overlap.
  for (const side of [true, false]) {
    const s = slices.filter((x) => x.right === side).sort((p, q) => p.ey - q.ey);
    for (let i = 1; i < s.length; i++) if (s[i].ey - s[i - 1].ey < 32) s[i].ey = s[i - 1].ey + 32;
    const overflow = s.length ? s[s.length - 1].ey - (H - 20) : 0;
    if (overflow > 0) s.forEach((x) => (x.ey -= overflow));
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      {total === 0 ? (
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize={13} fill={MUTED}>
          No fees entered on active deals yet
        </text>
      ) : (
        <>
          {slices.map((s) => {
            const lx = s.right ? cx + R + 60 : cx - R - 60;
            return (
              <g key={s.b.name}>
                <title>{`${s.b.name}: ${full(s.b.fee)} expected fee (${Math.round(s.share * 100)}%) · ${s.b.deals} of ${s.b.total} deal${s.b.total === 1 ? "" : "s"} have a fee`}</title>
                {items.length === 1 ? (
                  <path d={`M${cx},${cy - R} A${R},${R} 0 1 1 ${cx - 0.01},${cy - R} L${cx - 0.01},${cy - r} A${r},${r} 0 1 0 ${cx},${cy - r} Z`} fill={s.b.color} />
                ) : (
                  <path d={s.d} fill={s.b.color} stroke="#fff" strokeWidth={2} />
                )}
                <polyline points={`${s.ax},${s.ay} ${s.ex},${s.ey} ${lx},${s.ey}`} fill="none" stroke={MUTED} strokeWidth={1} />
                <circle cx={s.ax} cy={s.ay} r={2} fill={MUTED} />
                <text x={s.right ? lx + 6 : lx - 6} y={s.ey - 3} textAnchor={s.right ? "start" : "end"} fontSize={12.5} fill={INK}>
                  {s.b.name}
                </text>
                <text x={s.right ? lx + 6 : lx - 6} y={s.ey + 13} textAnchor={s.right ? "start" : "end"} fontSize={12.5} fontWeight={700} fill={INK}>
                  {compactMoney(s.b.fee)}
                  <tspan fontWeight={400} fill={MUTED}>{`  ${Math.round(s.share * 100)}%`}</tspan>
                </text>
              </g>
            );
          })}
          <text x={cx} y={cy + 2} textAnchor="middle" fontSize={22} fontWeight={700} fill={NOW}>
            {compactMoney(total)}
          </text>
          <text x={cx} y={cy + 20} textAnchor="middle" fontSize={11.5} fill={MUTED}>
            expected fees
          </text>
        </>
      )}
    </svg>
  );
}

/** Horizontal grouped bars: one row per category (metros). */
export function HBars({ cats, series, money, label }: { cats: string[]; series: Series[]; money: boolean; label: string }) {
  const W = 640, L = 150, R = 64, rowH = 20 * series.length + 18;
  const H = cats.length * rowH + 8;
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 0));
  const fmt = (v: number) => (money ? compactMoney(v) : String(v));
  const tipFmt = (v: number) => (money ? full(v) : `${v} deals`);
  const plotW = W - L - R;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      <line x1={L} x2={L} y1={0} y2={H - 4} stroke={GRID} />
      {cats.map((c, ci) => {
        const y0 = ci * rowH + 6;
        return (
          <g key={c}>
            <text x={L - 10} y={y0 + (20 * series.length) / 2 + 4} textAnchor="end" fontSize={12} fill={INK}>
              {c.length > 22 ? `${c.slice(0, 21)}…` : c}
            </text>
            {series.map((s, si) => {
              const v = s.values[ci];
              const w = (v / max) * plotW;
              const y = y0 + si * 20;
              const r = Math.min(4, w);
              return (
                <g key={s.name}>
                  <title>{`${c} · ${s.name}: ${tipFmt(v)}`}</title>
                  {w > 0 && <path d={`M${L},${y} H${L + w - r} Q${L + w},${y} ${L + w},${y + r} V${y + 14 - r} Q${L + w},${y + 14} ${L + w - r},${y + 14} H${L} Z`} fill={s.color} />}
                  <text x={L + w + 6} y={y + 11} fontSize={10.5} fill={INK}>
                    {v ? fmt(v) : "–"}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/** One pie per year: that year's fees split ICM vs IOS Deals, % and $ shown under each. */
export function SharePies({ rows, label }: { rows: { year: string; icm: number; ios: number }[]; label: string }) {
  const R = 84;
  const W = 300 * rows.length, H = 250;
  const polar = (a: number) => [Math.sin(a) * R, -Math.cos(a) * R];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      {rows.map((r, i) => {
        const total = r.icm + r.ios;
        const cx = 150 + i * 300, cy = 100;
        const icmPct = total ? r.icm / total : 0;
        const a = icmPct * Math.PI * 2;
        const [x, y] = polar(a);
        const slices =
          total === 0
            ? null
            : r.ios === 0 || r.icm === 0 ? (
                <circle cx={cx} cy={cy} r={R} fill={r.ios === 0 ? NOW : IOS} stroke="#fff" strokeWidth={2} />
              ) : (
                <>
                  <path d={`M${cx},${cy} L${cx},${cy - R} A${R},${R} 0 ${a > Math.PI ? 1 : 0} 1 ${cx + x},${cy + y} Z`} fill={NOW} stroke="#fff" strokeWidth={2} />
                  <path d={`M${cx},${cy} L${cx + x},${cy + y} A${R},${R} 0 ${a > Math.PI ? 0 : 1} 1 ${cx},${cy - R} Z`} fill={IOS} stroke="#fff" strokeWidth={2} />
                </>
              );
        const mid = (from: number, to: number) => {
          const m = (from + to) / 2;
          return [cx + Math.sin(m) * R * 0.6, cy - Math.cos(m) * R * 0.6];
        };
        const [lx1, ly1] = mid(0, a);
        const [lx2, ly2] = mid(a, Math.PI * 2);
        return (
          <g key={r.year}>
            <title>{`${r.year} · ICM ${full(r.icm)} · IOS Deals ${full(r.ios)}`}</title>
            {slices ?? (
              <text x={cx} y={cy + 4} textAnchor="middle" fontSize={12} fill={MUTED}>
                No fees
              </text>
            )}
            {total > 0 && icmPct >= 0.06 && (
              <text x={r.ios === 0 ? cx : lx1} y={(r.ios === 0 ? cy : ly1) + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">
                {Math.round(icmPct * 100)}%
              </text>
            )}
            {total > 0 && 1 - icmPct >= 0.06 && (
              <text x={r.icm === 0 ? cx : lx2} y={(r.icm === 0 ? cy : ly2) + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill={INK}>
                {Math.round((1 - icmPct) * 100)}%
              </text>
            )}
            <text x={cx} y={cy + R + 22} textAnchor="middle" fontSize={13} fontWeight={700} fill={INK}>
              {r.year}
            </text>
            <text x={cx} y={cy + R + 40} textAnchor="middle" fontSize={11.5} fill={INK}>
              ICM {compactMoney(r.icm)}{total ? ` · ${Math.round(icmPct * 100)}%` : ""}
            </text>
            <text x={cx} y={cy + R + 56} textAnchor="middle" fontSize={11.5} fill={INK}>
              IOS Deals {compactMoney(r.ios)}{total ? ` · ${Math.round((1 - icmPct) * 100)}%` : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const METRO_COLORS = [NOW, IOS, "#E87722", PRIOR, "#2E8B7A", "#B5517A", "#C9A227"];
export const metroColor = (i: number) => METRO_COLORS[Math.min(i, METRO_COLORS.length - 1)];

/**
 * One pie per year, slices = metros (same color for the same metro in every pie).
 * Slices share the metros' own total, so a deal counted in two metros adds to both.
 */
export function MetroPies({
  pies,
  money,
  label,
}: {
  pies: { year: string; items: { name: string; value: number; color: string }[] }[];
  money: boolean;
  label: string;
}) {
  const R = 84, rows = Math.max(...pies.map((p) => p.items.filter((i) => i.value > 0).length), 1);
  const W = 300 * pies.length, H = 230 + rows * 16;
  const fmt = (v: number) => (money ? compactMoney(v) : `${v} deal${v === 1 ? "" : "s"}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      {pies.map((pie, pi) => {
        const items = pie.items.filter((i) => i.value > 0);
        const total = items.reduce((t, i) => t + i.value, 0);
        const cx = 150 + pi * 300, cy = 100;
        let angle = 0;
        const slices = items.map((it) => {
          const a0 = angle, a1 = angle + (it.value / total) * Math.PI * 2;
          angle = a1;
          const pt = (a: number, r = R) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
          const [x0, y0] = pt(a0), [x1, y1] = pt(a1 - 1e-6), [lx, ly] = pt((a0 + a1) / 2, R * 0.62);
          return { it, d: `M${cx},${cy} L${x0},${y0} A${R},${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1} Z`, lx, ly, share: it.value / total };
        });
        return (
          <g key={pie.year}>
            {total === 0 ? (
              <text x={cx} y={cy + 4} textAnchor="middle" fontSize={12} fill={MUTED}>
                None closed
              </text>
            ) : items.length === 1 ? (
              <g>
                <title>{`${pie.year} · ${items[0].name}: ${money ? full(items[0].value) : fmt(items[0].value)}`}</title>
                <circle cx={cx} cy={cy} r={R} fill={items[0].color} stroke="#fff" strokeWidth={2} />
                <text x={cx} y={cy + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">
                  100%
                </text>
              </g>
            ) : (
              slices.map((sl) => (
                <g key={sl.it.name}>
                  <title>{`${pie.year} · ${sl.it.name}: ${money ? full(sl.it.value) : fmt(sl.it.value)} (${Math.round(sl.share * 100)}%)`}</title>
                  <path d={sl.d} fill={sl.it.color} stroke="#fff" strokeWidth={2} />
                  {sl.share >= 0.07 && (
                    <text x={sl.lx} y={sl.ly + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill={sl.it.color === NOW || sl.it.color === "#2E8B7A" || sl.it.color === "#B5517A" || sl.it.color === "#E87722" ? "#fff" : INK}>
                      {Math.round(sl.share * 100)}%
                    </text>
                  )}
                </g>
              ))
            )}
            <text x={cx} y={cy + R + 22} textAnchor="middle" fontSize={13} fontWeight={700} fill={INK}>
              {pie.year}
            </text>
            {items.map((it, i) => (
              <g key={it.name}>
                <rect x={cx - 120} y={cy + R + 33 + i * 16} width={9} height={9} rx={2} fill={it.color} />
                <text x={cx - 106} y={cy + R + 42 + i * 16} fontSize={11.5} fill={INK}>
                  {it.name.length > 18 ? `${it.name.slice(0, 17)}…` : it.name} · {fmt(it.value)} · {Math.round((it.value / total) * 100)}%
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <h2 className="font-serif text-base">{title}</h2>
      {note && <p className="mb-2 text-sm text-muted">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function Tile({ label, value, sub, change }: { label: string; value: string; sub?: string; change: string | null }) {
  return (
    <div className="rounded-md border border-border bg-card p-4 shadow-sm">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 font-serif text-2xl text-navy tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
      <div className="mt-1 text-xs tabular-nums">{change ?? <span className="text-muted">no prior year to compare</span>}</div>
    </div>
  );
}
