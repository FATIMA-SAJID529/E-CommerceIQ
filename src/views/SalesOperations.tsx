import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import {
  CardShell,
  type DataScope,
  DonutWithTotal,
  fmtCompact,
  fmtMoney,
  fmtNumber,
  PageHeader,
  PALETTE,
  STATUS_COLORS,
  SigKpiCard,
  TreemapView,
} from '../components/BiCharts.tsx';
import { ORDER_STATUSES } from '../data/commerceiqData.ts';
import { downloadTextFile, rowsToCsv, type LiveOrderDoc } from '../lib/powerBiExport.ts';
import type { UploadedAnalyticsBundle } from '../lib/historicalUpload.ts';

interface SalesOperationsProps {
  scope: DataScope;
  orders: LiveOrderDoc[];
  uploaded: UploadedAnalyticsBundle;
}

type SubTab = 'trend' | 'category' | 'region';

export function SalesOperations({ scope, orders, uploaded }: SalesOperationsProps) {
  const [subTab, setSubTab] = useState<SubTab>('trend');
  const [topN, setTopN] = useState(15);
  const [fromMonth, setFromMonth] = useState('');
  const [toMonth, setToMonth] = useState('');

  const monthly = useMemo(() => {
    const map = new Map<string, { order_month: string; monthly_revenue: number; monthly_orders: number }>();
    if (scope !== 'live' && uploaded.monthlyRevenue) {
      for (const m of uploaded.monthlyRevenue) {
        const cur = map.get(m.month) || { order_month: m.month, monthly_revenue: 0, monthly_orders: 0 };
        cur.monthly_revenue += m.revenue;
        cur.monthly_orders += m.orders;
        map.set(m.month, cur);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        const cur = map.get(o.orderMonth) || { order_month: o.orderMonth, monthly_revenue: 0, monthly_orders: 0 };
        cur.monthly_revenue += o.itemValue + o.freightValue;
        cur.monthly_orders += 1;
        map.set(o.orderMonth, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.order_month.localeCompare(b.order_month));
  }, [scope, uploaded.monthlyRevenue, orders]);

  const monthOptions = useMemo(() => monthly.map((m) => m.order_month), [monthly]);
  const effFrom = fromMonth && monthOptions.includes(fromMonth) ? fromMonth : monthOptions[0] ?? '';
  const effTo = toMonth && monthOptions.includes(toMonth) ? toMonth : monthOptions[monthOptions.length - 1] ?? '';

  const filteredMonthly = useMemo(() => {
    if (!effFrom || !effTo) return monthly;
    return monthly.filter((m) => m.order_month >= effFrom && m.order_month <= effTo);
  }, [monthly, effFrom, effTo]);

  const categories = useMemo(() => {
    const map = new Map<string, { category: string; revenue: number; orders: number; items: number }>();
    if (scope !== 'live' && uploaded.categorySales) {
      for (const c of uploaded.categorySales) {
        const cur = map.get(c.category) || { category: c.category, revenue: 0, orders: 0, items: 0 };
        cur.revenue += c.revenue;
        cur.orders += c.orders;
        cur.items += c.items || c.orders;
        map.set(c.category, cur);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        const cur = map.get(o.category) || { category: o.category, revenue: 0, orders: 0, items: 0 };
        cur.revenue += o.itemValue + o.freightValue;
        cur.orders += 1;
        cur.items += 1;
        map.set(o.category, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [scope, uploaded.categorySales, orders]);

  const regional = useMemo(() => {
    const map = new Map<string, { state: string; revenue: number; orders: number }>();
    if (scope !== 'live' && uploaded.regionalSales) {
      for (const r of uploaded.regionalSales) {
        const cur = map.get(r.state) || { state: r.state, revenue: 0, orders: 0 };
        cur.revenue += r.revenue;
        cur.orders += r.orders;
        map.set(r.state, cur);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        const cur = map.get(o.customerState) || { state: o.customerState, revenue: 0, orders: 0 };
        cur.revenue += o.itemValue + o.freightValue;
        cur.orders += 1;
        map.set(o.customerState, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [scope, uploaded.regionalSales, orders]);

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    if (scope !== 'live') {
      if (uploaded.statusAnalysis && uploaded.statusAnalysis.length > 0) {
        for (const s of uploaded.statusAnalysis) map.set(s.status, (map.get(s.status) || 0) + s.orders);
      } else if (uploaded.kpis) {
        if (uploaded.kpis.deliveredOrders) map.set('delivered', uploaded.kpis.deliveredOrders);
        if (uploaded.kpis.canceledOrders) map.set('canceled', uploaded.kpis.canceledOrders);
        if (uploaded.kpis.unavailableOrders) map.set('unavailable', uploaded.kpis.unavailableOrders);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) map.set(o.status, (map.get(o.status) || 0) + 1);
    }
    return ORDER_STATUSES.map((st) => ({ name: st, value: map.get(st) || 0 })).filter((d) => d.value > 0);
  }, [scope, uploaded.statusAnalysis, uploaded.kpis, orders]);

  const totalRev = filteredMonthly.reduce((s, m) => s + m.monthly_revenue, 0);
  const totalOrders = filteredMonthly.reduce((s, m) => s + m.monthly_orders, 0);
  const blendedAov = totalOrders > 0 ? totalRev / totalOrders : null;
  const latestMonth = filteredMonthly.length ? filteredMonthly[filteredMonthly.length - 1] : null;
  const prevMonth = filteredMonthly.length >= 2 ? filteredMonthly[filteredMonthly.length - 2] : null;
  const momDelta =
    latestMonth && prevMonth && prevMonth.monthly_revenue > 0
      ? (() => {
          const p = ((latestMonth.monthly_revenue - prevMonth.monthly_revenue) / prevMonth.monthly_revenue) * 100;
          return { text: `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`, dir: p >= 0 ? 'up' as const : 'down' as const };
        })()
      : null;

  const topCats = categories.slice(0, topN);
  const maxRegVal = regional.length ? regional[0].revenue : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Sales & Operations"
        subtitle="Revenue momentum, category bubble matrix, proportional state treemap, and fulfillment operations."
        badge={scope === 'combined' ? 'Combined View' : scope === 'historical' ? 'Historical View' : 'Live View'}
      />

      {/* ALL 4 PERIOD KPIs ALWAYS SHOWN */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SigKpiCard
          label="Revenue in Period"
          value={filteredMonthly.length ? fmtMoney(totalRev) : '—'}
          sub={filteredMonthly.length ? `${filteredMonthly.length} months` : 'Load CSV or live orders'}
          tone="cobalt"
          spark={filteredMonthly.map((m) => m.monthly_revenue)}
        />
        <SigKpiCard
          label="Orders in Period"
          value={filteredMonthly.length ? fmtNumber(totalOrders) : '—'}
          sub="Recorded volume"
          tone="navy"
          spark={filteredMonthly.map((m) => m.monthly_orders)}
        />
        <SigKpiCard
          label="Blended AOV"
          value={blendedAov !== null ? fmtMoney(blendedAov) : '—'}
          sub="Revenue / orders"
          tone="teal"
        />
        <SigKpiCard
          label="Latest Month"
          value={latestMonth ? fmtMoney(latestMonth.monthly_revenue) : '—'}
          sub={latestMonth ? latestMonth.order_month : '—'}
          tone="sky"
          delta={momDelta}
        />
      </div>

      {/* Sub-tabs matching Streamlit */}
      <div className="flex gap-5 border-b border-slate-200">
        {(
          [
            ['trend', 'Revenue & Volume'],
            ['category', 'Category Performance'],
            ['region', 'Regional & Status'],
          ] as Array<[SubTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`pb-2.5 text-[13px] transition-colors border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
              subTab === key
                ? 'border-[#0A1329] text-[#0A1329] font-bold'
                : 'border-transparent text-[#64748B] font-medium hover:text-[#0A1329]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'trend' && (
        <div className="space-y-4">
          {monthOptions.length > 1 && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
              <span className="font-semibold text-[#0A1329]">Reporting period</span>
              <select
                value={effFrom}
                onChange={(e) => setFromMonth(e.target.value)}
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-mono text-[#0A1329]"
              >
                {monthOptions.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <span>to</span>
              <select
                value={effTo}
                onChange={(e) => setToMonth(e.target.value)}
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-mono text-[#0A1329]"
              >
                {monthOptions.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          )}

          <CardShell
            title="Monthly Revenue vs. Order Volume"
            subtitle="Hover any month to inspect exact recorded revenue and orders"
            tag="Combo"
          >
            {filteredMonthly.length === 0 ? (
              <div className="min-h-[320px] flex items-center justify-center text-xs text-[#64748B]">
                Monthly revenue data is unavailable for the {scope} view.
              </div>
            ) : (
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height={340} minWidth={0}>
                  <ComposedChart data={filteredMonthly} margin={{ top: 10, right: 12, left: -6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                    <XAxis dataKey="order_month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                    <YAxis yAxisId="orders" orientation="left" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="rev" orientation="right" tick={{ fontSize: 11, fill: '#0A1329' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val, name) => [name === 'Revenue' ? fmtMoney(Number(val)) : fmtNumber(Number(val)), String(name)]}
                      contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                    />
                    <Bar yAxisId="orders" dataKey="monthly_orders" name="Orders" fill="#DBEAFE" radius={[3, 3, 0, 0]} />
                    <Line yAxisId="rev" type="monotone" dataKey="monthly_revenue" name="Revenue" stroke="#0A1329" strokeWidth={2.5} dot={{ r: 3.5, fill: '#1E5BF0', stroke: '#FFFFFF', strokeWidth: 1.5 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardShell>

          {filteredMonthly.length > 0 && (
            <CardShell title="Monthly Data Table" tag="Export">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => downloadTextFile('commerceiq_monthly_revenue.csv', rowsToCsv(filteredMonthly), 'text/csv;charset=utf-8;')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-[#64748B]">
                      <th className="py-2 px-3">order_month</th>
                      <th className="py-2 px-3 text-right">monthly_revenue</th>
                      <th className="py-2 px-3 text-right">monthly_orders</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {filteredMonthly.map((m) => (
                      <tr key={m.order_month} className="hover:bg-slate-50">
                        <td className="py-2 px-3">{m.order_month}</td>
                        <td className="py-2 px-3 text-right">{fmtMoney(m.monthly_revenue)}</td>
                        <td className="py-2 px-3 text-right">{fmtNumber(m.monthly_orders)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardShell>
          )}
        </div>
      )}

      {subTab === 'category' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4 text-xs text-[#475569]">
            <label className="flex items-center gap-3">
              <span className="font-semibold text-[#0A1329]">Show top {topN}</span>
              <input
                type="range"
                min={5}
                max={30}
                value={topN}
                onChange={(e) => setTopN(Number(e.target.value))}
                className="accent-[#1E5BF0]"
              />
            </label>
            {categories.length > 0 && (
              <button
                type="button"
                onClick={() => downloadTextFile('commerceiq_category_sales.csv', rowsToCsv(categories), 'text/csv;charset=utf-8;')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download CSV
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <CardShell
              title={`Top ${topN} Categories by Revenue`}
              subtitle="Monochromatic cobalt-to-midnight ranking"
              tag="Ranked"
              className="lg:col-span-7"
            >
              {topCats.length === 0 ? (
                <div className="min-h-[320px] flex items-center justify-center text-xs text-[#64748B]">
                  Category sales data is unavailable for the {scope} view.
                </div>
              ) : (
                <div className="w-full" style={{ height: Math.max(320, topCats.length * 26) }}>
                  <ResponsiveContainer width="100%" height={Math.max(320, topCats.length * 26)} minWidth={0}>
                    <BarChart data={topCats} layout="vertical" margin={{ top: 4, right: 18, left: 28, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="category" width={130} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(val) => [fmtMoney(Number(val)), 'Revenue']} contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }} />
                      <Bar dataKey="revenue" name="Revenue" radius={[0, 4, 4, 0]}>
                        {topCats.map((c, idx) => (
                          <Cell key={`${c.category}-${idx}`} fill={idx === 0 ? '#0A193A' : idx < 3 ? '#1E5BF0' : '#60A5FA'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardShell>

            <CardShell
              title="Revenue vs. Volume Matrix"
              subtitle="Bubble scatter across categories (size = revenue)"
              tag="Interactive"
              className="lg:col-span-5"
            >
              {topCats.length === 0 ? (
                <div className="min-h-[320px] flex items-center justify-center text-xs text-[#64748B]">
                  Add orders or upload category_sales.csv to inspect category density.
                </div>
              ) : (
                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height={320} minWidth={0}>
                    <ScatterChart margin={{ top: 12, right: 16, left: -6, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" />
                      <XAxis type="number" dataKey="orders" name="Orders" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis type="number" dataKey="revenue" name="Revenue" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <ZAxis type="number" dataKey="revenue" range={[80, 620]} />
                      <Tooltip
                        formatter={(val, name) => [name === 'Revenue' ? fmtMoney(Number(val)) : fmtNumber(Number(val)), String(name)]}
                        contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                      />
                      <Scatter data={topCats}>
                        {topCats.map((c, idx) => (
                          <Cell key={`${c.category}-${idx}`} fill={PALETTE[idx % PALETTE.length]} fillOpacity={0.85} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardShell>
          </div>
        </div>
      )}

      {subTab === 'region' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <CardShell
              title="Regional Revenue Treemap"
              subtitle="Top 16 customer states sized by recorded revenue"
              tag="Treemap"
              className="lg:col-span-7"
            >
              <TreemapView data={regional.map((r) => ({ label: r.state, value: r.revenue }))} maxItems={16} height={305} />
            </CardShell>

            <CardShell
              title="Order Status Mix"
              subtitle="Center total across all recorded orders"
              tag="Share"
              className="lg:col-span-5"
            >
              <DonutWithTotal data={statusData} colors={STATUS_COLORS} height={305} />
            </CardShell>
          </div>

          <CardShell
            title="Top 15 Customer States"
            subtitle="Peak state highlighted in midnight navy"
            tag="Ranking"
          >
            {regional.length === 0 ? (
              <div className="min-h-[270px] flex items-center justify-center text-xs text-[#64748B]">
                Regional data is unavailable for the {scope} view.
              </div>
            ) : (
              <div>
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height={290} minWidth={0}>
                    <BarChart data={regional.slice(0, 15)} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                      <XAxis dataKey="state" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                      <YAxis tickFormatter={(v) => fmtCompact(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(val) => [fmtMoney(Number(val)), 'Revenue']} contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }} />
                      <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                        {regional.slice(0, 15).map((r, idx) => (
                          <Cell key={`${r.state}-${idx}`} fill={r.revenue >= maxRegVal ? '#0A1329' : '#60A5FA'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => downloadTextFile('commerceiq_regional_sales.csv', rowsToCsv(regional), 'text/csv;charset=utf-8;')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download CSV
                  </button>
                </div>
              </div>
            )}
          </CardShell>
        </div>
      )}
    </div>
  );
}
