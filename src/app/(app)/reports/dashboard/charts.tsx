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

/** Two 100% bars (this year, last year): each year's fees split ICM vs IOS Deals. */
export function ShareBars({ rows, label }: { rows: { year: string; icm: number; ios: number }[]; label: string }) {
  const W = 640, L = 56, R = 12, bar = 34, gap = 22;
  const H = rows.length * (bar + gap) + 6;
  const plotW = W - L - R;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      {rows.map((r, i) => {
        const total = r.icm + r.ios;
        const y = i * (bar + gap) + 4;
        const icmW = total ? (r.icm / total) * plotW : 0;
        const iosW = plotW - icmW;
        return (
          <g key={r.year}>
            <text x={L - 10} y={y + bar / 2 + 4} textAnchor="end" fontSize={12} fill={INK}>
              {r.year}
            </text>
            {total === 0 ? (
              <text x={L} y={y + bar / 2 + 4} fontSize={12} fill={MUTED}>
                No fees
              </text>
            ) : (
              <>
                <title>{`${r.year} · ICM ${full(r.icm)} · IOS Deals ${full(r.ios)}`}</title>
                <rect x={L} y={y} width={Math.max(icmW - 1, 0)} height={bar} rx={4} fill={NOW} />
                <rect x={L + icmW + 1} y={y} width={Math.max(iosW - 1, 0)} height={bar} rx={4} fill={IOS} />
                {icmW > 90 && (
                  <text x={L + 10} y={y + bar / 2 + 4} fontSize={12} fill="#fff">
                    ICM {Math.round((r.icm / total) * 100)}% · {compactMoney(r.icm)}
                  </text>
                )}
                {iosW > 110 && (
                  <text x={L + icmW + 11} y={y + bar / 2 + 4} fontSize={12} fill={INK}>
                    IOS Deals {Math.round((r.ios / total) * 100)}% · {compactMoney(r.ios)}
                  </text>
                )}
              </>
            )}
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
