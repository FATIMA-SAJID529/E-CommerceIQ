import React from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

export type DataScope = 'combined' | 'historical' | 'live';

export const TONES: Record<string, string> = {
  navy: '#0A1329',
  cobalt: '#1E5BF0',
  sky: '#0284C7',
  indigo: '#4338CA',
  teal: '#0D9488',
  green: '#059669',
  amber: '#D97706',
  rose: '#DC2626',
  slate: '#475569',
};

export const PALETTE = [
  '#1E5BF0',
  '#0A1329',
  '#0D9488',
  '#0284C7',
  '#4338CA',
  '#64748B',
  '#D97706',
  '#DC2626',
  '#3B82F6',
  '#334155',
];

export const TREEMAP_PALETTE = [
  '#0A193A',
  '#1E4ED8',
  '#1D6CE0',
  '#0D9488',
  '#2563EB',
  '#0369A1',
  '#3730A3',
  '#0F766E',
  '#3B82F6',
  '#1E293B',
  '#0284C7',
  '#4F46E5',
  '#14B8A6',
  '#475569',
  '#60A5FA',
  '#64748B',
];

export const SENTIMENT_COLORS: Record<string, string> = {
  positive: '#0D9488',
  neutral: '#D97706',
  negative: '#DC2626',
};

export const STATUS_COLORS: Record<string, string> = {
  delivered: '#0A193A',
  shipped: '#1E5BF0',
  processing: '#0284C7',
  invoiced: '#4338CA',
  approved: '#0D9488',
  created: '#94A3B8',
  canceled: '#DC2626',
  unavailable: '#D97706',
};

export const RATING_COLORS: Record<string, string> = {
  '1': '#DC2626',
  '2': '#EA580C',
  '3': '#D97706',
  '4': '#0284C7',
  '5': '#0D9488',
};

export const PROVENANCE_COLORS: Record<string, string> = {
  olist_derived: '#0D9488',
  model_output_from_olist: '#1E5BF0',
  model_evaluation_from_olist: '#4338CA',
  mixed_real_and_synthetic: '#D97706',
  synthetic_augmented: '#EA580C',
  synthetic: '#94A3B8',
};

export function fmtMoney(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Math.round(val).toLocaleString('en-US');
}

export function fmtCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${(val / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return Math.round(val).toLocaleString('en-US');
}

export function statusTone(status: string): 'good' | 'bad' | 'mute' | 'warn' {
  const s = status.trim().toLowerCase();
  if (['error', 'fail', 'reject', 'invalid', 'block'].some((k) => s.includes(k))) return 'bad';
  if (['skip', 'not returned', 'not_returned', 'unknown', 'none', 'idle'].some((k) => s.includes(k))) return 'mute';
  const good = new Set([
    'success', 'succeeded', 'successful', 'ok', 'pass', 'passed', 'complete',
    'completed', 'valid', 'validated', 'approved', 'ready', 'routed', 'generated',
  ]);
  return good.has(s) ? 'good' : 'warn';
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  badge,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  badge: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-4 mb-5 border-b border-slate-200">
      <div className="min-w-0">
        <div className="font-mono text-[11px] font-semibold tracking-[0.08em] uppercase text-[#1E5BF0] mb-1">
          {eyebrow}
        </div>
        <h1 className="text-[28px] font-extrabold tracking-[-0.035em] text-[#0A1329] leading-tight">
          {title}
        </h1>
        <p className="text-[13px] text-[#64748B] mt-1.5 max-w-3xl leading-relaxed">{subtitle}</p>
      </div>
      <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#334155] bg-white border border-slate-200 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" aria-hidden="true" />
        {badge}
      </div>
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  tag,
}: {
  title: string;
  subtitle?: string;
  tag?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 pb-2.5 mb-3 border-b border-slate-100">
      <div className="min-w-0">
        <h3 className="text-[14.5px] font-bold text-[#0A1329] tracking-[-0.015em] leading-snug">
          {title}
        </h3>
        {subtitle && <p className="text-[12px] text-[#64748B] mt-0.5 leading-snug">{subtitle}</p>}
      </div>
      {tag && (
        <span className="font-mono text-[10.5px] font-medium text-[#334155] bg-slate-100 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
          {tag}
        </span>
      )}
    </div>
  );
}

export function CardShell({
  title,
  subtitle,
  tag,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  tag?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bi-card p-4 sm:p-[18px] flex flex-col min-w-0 ${className}`}>
      {title && <CardHeader title={title} subtitle={subtitle} tag={tag} />}
      {children}
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const reactId = React.useId();
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) return null;
  const lo = Math.min(...clean);
  const hi = Math.max(...clean);
  const span = hi - lo || 1;
  const pts = clean
    .map((v, i) => `${((i / (clean.length - 1)) * 100).toFixed(2)},${(24 - ((v - lo) / span) * 19).toFixed(2)}`)
    .join(' ');
  const gradId = `sp-${reactId.replace(/:/g, '')}`;
  return (
    <svg className="block w-full h-7 mt-2.5" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.18" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,28 ${pts} 100,28`} fill={`url(#${gradId})`} />
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SigKpiCard({
  label,
  value,
  sub = '',
  tone = 'cobalt',
  spark,
  delta,
  bar,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: keyof typeof TONES;
  spark?: number[];
  delta?: { text: string; dir: 'up' | 'down' | 'flat' } | null;
  bar?: number | null;
}) {
  const color = TONES[tone] || TONES.cobalt;
  const deltaCls =
    delta?.dir === 'up'
      ? 'text-[#059669] bg-[#ECFDF5]'
      : delta?.dir === 'down'
        ? 'text-[#B91C1C] bg-[#FEF2F2]'
        : 'text-[#64748B] bg-slate-100';

  return (
    <div className="bi-kpi px-[18px] pt-4 pb-3.5 flex flex-col justify-between min-h-[118px] min-w-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#64748B] truncate">
          <span
            className="w-[7px] h-[7px] rounded-[2px] shrink-0"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <span className="truncate">{label}</span>
        </div>
        {delta && (
          <span className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap tabular-nums ${deltaCls}`}>
            {delta.text}
          </span>
        )}
      </div>
      <div className="font-display font-extrabold text-[26px] leading-[1.12] text-[#0A1329] mt-2.5 tracking-[-0.03em] tabular-nums truncate">
        {value}
      </div>
      {sub && <div className="text-[11.5px] text-[#64748B] mt-1 truncate">{sub}</div>}
      {spark && spark.length >= 2 && <Sparkline values={spark} color={color} />}
      {bar !== null && bar !== undefined && Number.isFinite(bar) && (
        <div className="h-1 rounded-full bg-slate-100 mt-2.5 overflow-hidden">
          <span
            className="block h-full rounded-full"
            style={{ width: `${Math.max(0, Math.min(1, bar)) * 100}%`, backgroundColor: color }}
          />
        </div>
      )}
    </div>
  );
}

export function TakeawayStrip({
  items,
}: {
  items: Array<{ label: string; value: string; note: string }>;
}) {
  if (items.length === 0) return null;
  return (
    <div className="bi-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 overflow-hidden">
      {items.map((item, idx) => (
        <div
          key={`${item.label}-${idx}`}
          className={`px-[18px] py-4 ${idx < items.length - 1 ? 'border-b sm:border-b-0 sm:border-r border-slate-100' : ''}`}
        >
          <div className="font-mono text-[10.5px] font-semibold tracking-[0.05em] uppercase text-[#64748B]">
            {item.label}
          </div>
          <div className="font-display text-[18px] font-bold text-[#0A1329] mt-1 tracking-[-0.02em] tabular-nums truncate">
            {item.value}
          </div>
          <div className="text-[12px] text-[#64748B] mt-0.5 leading-snug">{item.note}</div>
        </div>
      ))}
    </div>
  );
}

export function DonutWithTotal({
  data,
  colors,
  height = 290,
}: {
  data: Array<{ name: string; value: number }>;
  colors?: Record<string, string>;
  height?: number;
}) {
  const clean = data.filter((d) => d.value > 0);
  const total = clean.reduce((s, d) => s + d.value, 0);

  if (clean.length === 0) {
    return (
      <div className="flex items-center justify-center text-xs text-[#64748B]" style={{ height }}>
        No data available for this visualization.
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4" style={{ minHeight: height }}>
      <div className="relative flex-1 w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height={height} minWidth={0}>
          <PieChart>
            <Pie
              data={clean}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={height * 0.25}
              outerRadius={height * 0.39}
              paddingAngle={2}
              stroke="#FFFFFF"
              strokeWidth={2}
              cornerRadius={4}
            >
              {clean.map((entry, idx) => (
                <Cell
                  key={`${entry.name}-${idx}`}
                  fill={(colors && colors[entry.name]) || PALETTE[idx % PALETTE.length]}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(val) => {
                const n = Number(val);
                const share = total > 0 ? ((n / total) * 100).toFixed(1) : '0.0';
                return [`${fmtNumber(n)} (${share}%)`, 'Value'];
              }}
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                borderRadius: '8px',
                fontSize: '12px',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display font-extrabold text-[22px] text-[#0A1329] tabular-nums leading-none">
            {fmtCompact(total)}
          </span>
          <span className="font-mono text-[9.5px] font-semibold text-[#64748B] tracking-[0.06em] mt-1">
            TOTAL
          </span>
        </div>
      </div>

      <div className="w-full sm:w-40 shrink-0 space-y-1.5 text-xs">
        {clean.map((entry, idx) => {
          const share = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0.0';
          const fill = (colors && colors[entry.name]) || PALETTE[idx % PALETTE.length];
          return (
            <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: fill }} />
                <span className="text-[#334155] truncate capitalize">{entry.name.replace(/_/g, ' ')}</span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums shrink-0">{share}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LollipopList({
  data,
  valueFormat = 'compact',
  dotColor = '#1E5BF0',
}: {
  data: Array<{ label: string; value: number }>;
  valueFormat?: 'compact' | 'number' | 'decimal';
  dotColor?: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-xs text-[#64748B] min-h-[260px]">
        No data available for this visualization.
      </div>
    );
  }
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const fmt = (v: number) =>
    valueFormat === 'decimal' ? v.toFixed(1) : valueFormat === 'number' ? fmtNumber(v) : fmtCompact(v);

  return (
    <div className="space-y-2.5 py-1">
      {data.map((item, idx) => {
        const pct = Math.max(2, (item.value / maxVal) * 100);
        return (
          <div key={`${item.label}-${idx}`} className="grid grid-cols-[120px_1fr_54px] sm:grid-cols-[148px_1fr_60px] items-center gap-3 text-xs">
            <span className="text-[#334155] font-medium truncate text-right" title={item.label}>
              {item.label}
            </span>
            <div className="relative h-5 flex items-center">
              <div className="w-full h-[2px] bg-slate-100 rounded-full" />
              <div
                className="absolute left-0 h-[2px] rounded-full bg-[#CBD5E1]"
                style={{ width: `${pct}%` }}
              />
              <span
                className="absolute w-3 h-3 rounded-full border-2 border-white shadow-xs -translate-x-1/2"
                style={{ left: `${pct}%`, backgroundColor: dotColor }}
              />
            </div>
            <span className="font-mono text-[11px] font-medium text-[#334155] tabular-nums text-left">
              {fmt(item.value)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface TreemapRect {
  label: string;
  val: number;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function sliceTreemap(
  items: Array<{ label: string; val: number; color: string }>,
  x: number,
  y: number,
  w: number,
  h: number,
  out: TreemapRect[],
) {
  if (!items.length || w <= 0 || h <= 0) return;
  if (items.length === 1) {
    out.push({ ...items[0], x, y, w, h });
    return;
  }
  const total = items.reduce((s, it) => s + it.val, 0) || 1;
  let acc = 0;
  let splitIdx = 1;
  for (let i = 0; i < items.length - 1; i++) {
    acc += items[i].val;
    if (acc >= total * 0.5) {
      splitIdx = i + 1;
      break;
    }
  }
  const first = items.slice(0, splitIdx);
  const second = items.slice(splitIdx);
  const ratio = first.reduce((s, it) => s + it.val, 0) / total;
  if (w >= h) {
    const w1 = w * ratio;
    sliceTreemap(first, x, y, w1, h, out);
    sliceTreemap(second, x + w1, y, w - w1, h, out);
  } else {
    const h1 = h * ratio;
    sliceTreemap(first, x, y, w, h1, out);
    sliceTreemap(second, x, y + h1, w, h - h1, out);
  }
}

export function TreemapView({
  data,
  maxItems = 16,
  height = 290,
}: {
  data: Array<{ label: string; value: number }>;
  maxItems?: number;
  height?: number;
}) {
  const work = [...data]
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, maxItems);
  const total = work.reduce((s, d) => s + d.value, 0);

  if (!work.length || total <= 0) {
    return (
      <div className="flex items-center justify-center text-xs text-[#64748B]" style={{ height }}>
        Regional data unavailable for this view.
      </div>
    );
  }

  const items = work.map((d, idx) => ({
    label: d.label,
    val: d.value,
    color: TREEMAP_PALETTE[idx % TREEMAP_PALETTE.length],
  }));
  const rects: TreemapRect[] = [];
  sliceTreemap(items, 0, 0, 100, 100, rects);

  return (
    <div>
      <div className="relative w-full rounded-[9px] overflow-hidden bg-slate-100" style={{ height }}>
        {rects.map((r, idx) => {
          const share = (r.val / total) * 100;
          const showLbl = r.w >= 6.5 && r.h >= 12;
          const showVal = r.w >= 12.5 && r.h >= 20;
          return (
            <div
              key={`${r.label}-${idx}`}
              title={`${r.label} · ${fmtMoney(r.val)} (${share.toFixed(1)}% share)`}
              className="absolute box-border border-2 border-white px-2.5 py-2 flex flex-col justify-between text-white overflow-hidden transition-[filter] hover:brightness-110 hover:z-10"
              style={{
                left: `${r.x}%`,
                top: `${r.y}%`,
                width: `${r.w}%`,
                height: `${r.h}%`,
                backgroundColor: r.color,
              }}
            >
              {showLbl && (
                <div className="font-display text-[13px] font-bold leading-none truncate">
                  {r.label}
                </div>
              )}
              {showVal && (
                <div className="font-mono text-[10.5px] opacity-90 whitespace-nowrap tabular-nums">
                  {fmtCompact(r.val)} · {share.toFixed(1)}%
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 mt-2.5 text-[11px] text-[#334155]">
        {items.slice(0, 10).map((it, idx) => (
          <span key={`${it.label}-${idx}`} className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-[2px] inline-block" style={{ backgroundColor: it.color }} />
            {it.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function RetentionHeatmapGrid({
  rows,
}: {
  rows: Array<{ cluster: string; recencyGroup: string; count: number }>;
}) {
  if (rows.length === 0) {
    return (
      <div className="flex items-center justify-center text-xs text-[#64748B] min-h-[240px]">
        Retention cohort data unavailable for this view.
      </div>
    );
  }
  const clusters = Array.from(new Set(rows.map((r) => r.cluster))).sort();
  const buckets = Array.from(new Set(rows.map((r) => r.recencyGroup))).sort();
  const valMap = new Map(rows.map((r) => [`${r.cluster}__${r.recencyGroup}`, r.count]));
  const maxVal = Math.max(...rows.map((r) => r.count), 1);

  return (
    <div className="overflow-x-auto">
      <div
        className="grid gap-1.5 min-w-[420px]"
        style={{ gridTemplateColumns: `120px repeat(${buckets.length}, minmax(72px, 1fr))` }}
      >
        <div />
        {buckets.map((b) => (
          <div key={b} className="font-mono text-[10.5px] font-medium text-[#64748B] text-center pb-1 truncate">
            {b}
          </div>
        ))}
        {clusters.map((cl) => (
          <React.Fragment key={cl}>
            <div className="text-xs font-semibold text-[#0A1329] flex items-center pr-2 truncate">
              {cl}
            </div>
            {buckets.map((b) => {
              const v = valMap.get(`${cl}__${b}`) ?? 0;
              const ratio = v / maxVal;
              const bg =
                ratio > 0.65 ? '#0A1329' : ratio > 0.35 ? '#1E5BF0' : ratio > 0.12 ? '#60A5FA' : '#E0ECFF';
              const text = ratio > 0.35 ? '#FFFFFF' : '#0A1329';
              return (
                <div
                  key={`${cl}-${b}`}
                  title={`${cl} · ${b}: ${fmtNumber(v)} customers`}
                  className="h-12 rounded-[6px] flex items-center justify-center font-mono text-[11px] font-semibold tabular-nums"
                  style={{ backgroundColor: bg, color: text }}
                >
                  {fmtCompact(v)}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

export function ScopeToggle({
  scope,
  onChange,
}: {
  scope: DataScope;
  onChange: (next: DataScope) => void;
}) {
  const options: Array<[DataScope, string]> = [
    ['combined', 'Combined'],
    ['historical', 'Historical'],
    ['live', 'Live'],
  ];
  return (
    <div
      className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-lg shrink-0"
      role="group"
      aria-label="Data version"
    >
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            scope === key
              ? 'bg-[#0A1329] text-white shadow-xs'
              : 'text-[#475569] hover:text-[#0A1329]'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
