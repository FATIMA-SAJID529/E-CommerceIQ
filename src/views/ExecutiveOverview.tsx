import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CardShell,
  type DataScope,
  DonutWithTotal,
  fmtCompact,
  fmtMoney,
  fmtNumber,
  LollipopList,
  PageHeader,
  RATING_COLORS,
  STATUS_COLORS,
  SigKpiCard,
  TakeawayStrip,
  TreemapView,
} from '../components/BiCharts.tsx';
import { ORDER_STATUSES, REVIEW_ANALYTICS_SUMMARY } from '../data/commerceiqData.ts';
import type { LiveOrderDoc, LiveReviewDoc } from '../lib/powerBiExport.ts';
import type { UploadedAnalyticsBundle } from '../lib/historicalUpload.ts';

interface ExecutiveOverviewProps {
  scope: DataScope;
  orders: LiveOrderDoc[];
  reviews: LiveReviewDoc[];
  uploaded: UploadedAnalyticsBundle;
  onNavigate: (tab: string) => void;
}

export function ExecutiveOverview({
  scope,
  orders,
  reviews,
  uploaded,
  onNavigate,
}: ExecutiveOverviewProps) {
  const [fromMonth, setFromMonth] = useState<string>('');
  const [toMonth, setToMonth] = useState<string>('');

  const monthlyCombined = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number; orders: number }>();
    if (scope !== 'live' && uploaded.monthlyRevenue) {
      for (const m of uploaded.monthlyRevenue) {
        const cur = map.get(m.month) || { month: m.month, revenue: 0, orders: 0 };
        cur.revenue += m.revenue;
        cur.orders += m.orders;
        map.set(m.month, cur);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        const cur = map.get(o.orderMonth) || { month: o.orderMonth, revenue: 0, orders: 0 };
        cur.revenue += o.itemValue + o.freightValue;
        cur.orders += 1;
        map.set(o.orderMonth, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [scope, uploaded.monthlyRevenue, orders]);

  const monthOptions = useMemo(() => monthlyCombined.map((m) => m.month), [monthlyCombined]);
  const effectiveFrom = fromMonth && monthOptions.includes(fromMonth) ? fromMonth : monthOptions[0] ?? '';
  const effectiveTo = toMonth && monthOptions.includes(toMonth) ? toMonth : monthOptions[monthOptions.length - 1] ?? '';

  const filteredMonthly = useMemo(() => {
    if (!effectiveFrom || !effectiveTo) return monthlyCombined;
    return monthlyCombined.filter((m) => m.month >= effectiveFrom && m.month <= effectiveTo);
  }, [monthlyCombined, effectiveFrom, effectiveTo]);

  // ALL 6 KPIs computed consistently for Combined, Historical, AND Live
  const kpi = useMemo(() => {
    const includeHist = scope !== 'live';
    const includeLive = scope !== 'historical';

    const histKpis = includeHist ? uploaded.kpis : undefined;
    const liveItems = includeLive ? orders.reduce((s, o) => s + o.itemValue, 0) : 0;
    const liveFreight = includeLive ? orders.reduce((s, o) => s + o.freightValue, 0) : 0;
    const liveGross = liveItems + liveFreight;
    const liveOrders = includeLive ? orders.length : 0;
    const liveDelivered = includeLive ? orders.filter((o) => o.status === 'delivered').length : 0;
    const liveCanceled = includeLive ? orders.filter((o) => o.status === 'canceled').length : 0;

    const hasRevenue = Boolean(histKpis?.totalRevenue !== undefined) || liveOrders > 0;
    const hasOrders = Boolean(histKpis?.totalOrders !== undefined) || liveOrders > 0;
    const hasFreight = Boolean(histKpis?.totalFreight !== undefined) || liveOrders > 0;

    const totalRevenue = (histKpis?.totalRevenue ?? 0) + liveGross;
    const totalOrders = (histKpis?.totalOrders ?? 0) + liveOrders;
    const totalFreight = (histKpis?.totalFreight ?? 0) + liveFreight;
    const deliveredOrders = (histKpis?.deliveredOrders ?? 0) + liveDelivered;
    const canceledOrders = (histKpis?.canceledOrders ?? 0) + liveCanceled;

    const aov = totalOrders > 0 ? totalRevenue / totalOrders : (histKpis?.averageOrderValue ?? null);
    const hasDelivered = Boolean(histKpis?.deliveredOrders !== undefined) || liveOrders > 0;
    const fulfillmentRate = totalOrders > 0 && hasDelivered ? deliveredOrders / totalOrders : null;

    // Sentiment (proxy)
    const histReviewTotal = includeHist ? REVIEW_ANALYTICS_SUMMARY.written_reviews_analyzed : 0;
    const histReviewPos = includeHist ? REVIEW_ANALYTICS_SUMMARY.overall_sentiment.positive.count : 0;
    const liveReviewTotal = includeLive ? reviews.length : 0;
    const liveReviewPos = includeLive ? reviews.filter((r) => r.predictedSentiment === 'positive').length : 0;
    const reviewTotal = histReviewTotal + liveReviewTotal;
    const reviewPos = histReviewPos + liveReviewPos;
    const posPct = reviewTotal > 0 ? reviewPos / reviewTotal : null;

    // MoM revenue delta
    let deltaRev: { text: string; dir: 'up' | 'down' | 'flat' } | null = null;
    if (monthlyCombined.length >= 2) {
      const prev = monthlyCombined[monthlyCombined.length - 2].revenue;
      const cur = monthlyCombined[monthlyCombined.length - 1].revenue;
      if (prev > 0) {
        const pct = ((cur - prev) / prev) * 100;
        deltaRev = { text: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`, dir: pct >= 0 ? 'up' : 'down' };
      }
    }

    return {
      hasRevenue,
      hasOrders,
      hasFreight,
      hasDelivered,
      totalRevenue,
      totalOrders,
      totalFreight,
      deliveredOrders,
      canceledOrders,
      aov,
      fulfillmentRate,
      posPct,
      reviewTotal,
      deltaRev,
    };
  }, [scope, uploaded.kpis, orders, reviews, monthlyCombined]);

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    if (scope !== 'live') {
      if (uploaded.statusAnalysis && uploaded.statusAnalysis.length > 0) {
        for (const s of uploaded.statusAnalysis) {
          map.set(s.status, (map.get(s.status) || 0) + s.orders);
        }
      } else if (uploaded.kpis) {
        if (uploaded.kpis.deliveredOrders) map.set('delivered', uploaded.kpis.deliveredOrders);
        if (uploaded.kpis.canceledOrders) map.set('canceled', uploaded.kpis.canceledOrders);
        if (uploaded.kpis.unavailableOrders) map.set('unavailable', uploaded.kpis.unavailableOrders);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        map.set(o.status, (map.get(o.status) || 0) + 1);
      }
    }
    return ORDER_STATUSES.map((st) => ({ name: st, value: map.get(st) || 0 })).filter((d) => d.value > 0);
  }, [scope, uploaded.statusAnalysis, uploaded.kpis, orders]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    if (scope !== 'live' && uploaded.categorySales) {
      for (const c of uploaded.categorySales) {
        map.set(c.category, (map.get(c.category) || 0) + c.revenue);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        map.set(o.category, (map.get(o.category) || 0) + o.itemValue + o.freightValue);
      }
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label: label.replace(/_/g, ' '), value }))
      .sort((a, b) => b.value - a.value);
  }, [scope, uploaded.categorySales, orders]);

  const regionalData = useMemo(() => {
    const map = new Map<string, number>();
    if (scope !== 'live' && uploaded.regionalSales) {
      for (const r of uploaded.regionalSales) {
        map.set(r.state, (map.get(r.state) || 0) + r.revenue);
      }
    }
    if (scope !== 'historical') {
      for (const o of orders) {
        map.set(o.customerState, (map.get(o.customerState) || 0) + o.itemValue + o.freightValue);
      }
    }
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [scope, uploaded.regionalSales, orders]);

  const ratingData = useMemo(() => {
    return [1, 2, 3, 4, 5].map((score) => {
      const histRow = REVIEW_ANALYTICS_SUMMARY.sentiment_by_rating.find((r) => r.review_score === score);
      const histCount = scope === 'live' ? 0 : histRow ? histRow.negative + histRow.neutral + histRow.positive : 0;
      const liveCount = scope === 'historical' ? 0 : reviews.filter((r) => r.reviewScore === score).length;
      return {
        score: String(score),
        total: histCount + liveCount,
      };
    });
  }, [scope, reviews]);

  const meanOrders = useMemo(() => {
    if (!filteredMonthly.length) return 0;
    return filteredMonthly.reduce((s, m) => s + m.orders, 0) / filteredMonthly.length;
  }, [filteredMonthly]);

  const peakOrders = useMemo(
    () => (filteredMonthly.length ? Math.max(...filteredMonthly.map((m) => m.orders)) : 0),
    [filteredMonthly],
  );

  const takeaways = useMemo(() => {
    const items: Array<{ label: string; value: string; note: string }> = [];
    const totalCatRev = categoryData.reduce((s, c) => s + c.value, 0);
    if (categoryData.length > 0 && totalCatRev > 0) {
      items.push({
        label: 'Top Category',
        value: categoryData[0].label,
        note: `${((categoryData[0].value / totalCatRev) * 100).toFixed(1)}% of category revenue`,
      });
    }
    const totalRegRev = regionalData.reduce((s, r) => s + r.value, 0);
    if (regionalData.length > 0 && totalRegRev > 0) {
      items.push({
        label: 'Leading State',
        value: regionalData[0].label,
        note: `${((regionalData[0].value / totalRegRev) * 100).toFixed(1)}% of state revenue`,
      });
    }
    if (filteredMonthly.length > 0) {
      const best = [...filteredMonthly].sort((a, b) => b.revenue - a.revenue)[0];
      if (best.revenue > 0) {
        items.push({
          label: 'Peak Month',
          value: best.month,
          note: `${fmtMoney(best.revenue)} recorded revenue`,
        });
      }
    }
    items.push({
      label: 'Canceled Orders',
      value: kpi.hasOrders ? fmtNumber(kpi.canceledOrders) : '—',
      note: 'Isolated from delivered totals',
    });
    return items;
  }, [categoryData, regionalData, filteredMonthly, kpi]);

  const badgeLabel =
    scope === 'combined'
      ? 'Combined · Historical + Live'
      : scope === 'historical'
        ? 'Olist Historical Analytics'
        : 'Firestore Live Stream';

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Executive Overview"
        subtitle="Revenue trajectory, order fulfillment health, category performance, and regional demand across verified Olist-derived analytics and live database records."
        badge={badgeLabel}
      />

      {/* ALL 6 KPIs ALWAYS SHOWN FOR COMBINED, HISTORICAL, AND LIVE (3x2 grid avoids truncation) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <SigKpiCard
          label="Total Revenue"
          value={kpi.hasRevenue ? fmtCompact(kpi.totalRevenue) : '—'}
          sub={kpi.hasRevenue ? fmtMoney(kpi.totalRevenue) : 'Upload overall_business_kpis.csv or add live orders'}
          tone="cobalt"
          spark={monthlyCombined.map((m) => m.revenue)}
          delta={kpi.deltaRev}
        />
        <SigKpiCard
          label="Total Orders"
          value={kpi.hasOrders ? fmtCompact(kpi.totalOrders) : '—'}
          sub={kpi.hasOrders ? `${fmtNumber(kpi.totalOrders)} recorded` : 'Upload overall_business_kpis.csv or add live orders'}
          tone="navy"
          spark={monthlyCombined.map((m) => m.orders)}
        />
        <SigKpiCard
          label="Avg Order Value"
          value={kpi.aov !== null ? fmtMoney(kpi.aov) : '—'}
          sub="Per recorded order"
          tone="sky"
        />
        <SigKpiCard
          label="Total Freight"
          value={kpi.hasFreight ? fmtCompact(kpi.totalFreight) : '—'}
          sub={kpi.hasFreight ? 'Shipping recorded' : 'Upload overall_business_kpis.csv or add live orders'}
          tone="amber"
        />
        <SigKpiCard
          label="Fulfillment Rate"
          value={kpi.fulfillmentRate !== null ? `${(kpi.fulfillmentRate * 100).toFixed(1)}%` : '—'}
          sub={kpi.hasDelivered ? `${fmtNumber(kpi.deliveredOrders)} delivered` : 'Needs status_aware_kpis.csv or live orders'}
          tone="teal"
          bar={kpi.fulfillmentRate}
        />
        <SigKpiCard
          label="Positive Sentiment"
          value={kpi.posPct !== null ? `${(kpi.posPct * 100).toFixed(1)}%` : '—'}
          sub={kpi.reviewTotal > 0 ? `Baseline V1 (${fmtNumber(kpi.reviewTotal)} reviews)` : 'No reviews in view'}
          tone="indigo"
          bar={kpi.posPct}
        />
      </div>

      {scope !== 'live' && !uploaded.kpis && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#78350F]">
          <span>
            <strong className="text-[#92400E]">Historical revenue CSVs not loaded yet:</strong>{' '}
            Upload <code className="font-mono text-[11px]">overall_business_kpis.csv</code>,{' '}
            <code className="font-mono text-[11px]">monthly_revenue.csv</code>,{' '}
            <code className="font-mono text-[11px]">category_sales.csv</code>, and{' '}
            <code className="font-mono text-[11px]">regional_sales.csv</code> in System &amp; Data to populate historical revenue totals.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('system')}
            className="px-3 py-1 text-xs font-semibold text-[#0A1329] bg-white border border-amber-300 rounded-md hover:bg-amber-50 cursor-pointer whitespace-nowrap"
          >
            Open System &amp; Data
          </button>
        </div>
      )}

      {/* Reporting Period Picker */}
      {monthOptions.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
          <span className="font-semibold text-[#0A1329]">Reporting period</span>
          <select
            aria-label="From month"
            value={effectiveFrom}
            onChange={(e) => setFromMonth(e.target.value)}
            className="h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-mono text-[#0A1329]"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <span>to</span>
          <select
            aria-label="To month"
            value={effectiveTo}
            onChange={(e) => setToMonth(e.target.value)}
            className="h-8 px-2.5 bg-white border border-slate-300 rounded-md text-xs font-mono text-[#0A1329]"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      )}

      {/* Row 1: Dual-Axis Combo + Order Status Mix Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Revenue & Order Momentum"
          subtitle="Monthly recorded revenue (line) paired with order volume (bars)"
          tag="Dual Axis"
          className="lg:col-span-8"
        >
          {filteredMonthly.length === 0 ? (
            <div className="flex-1 flex items-center justify-center min-h-[295px] text-xs text-[#64748B]">
              Monthly revenue data is unavailable for the {scope} view.
            </div>
          ) : (
            <div className="h-[295px] w-full">
              <ResponsiveContainer width="100%" height={295} minWidth={0}>
                <ComposedChart data={filteredMonthly} margin={{ top: 10, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis yAxisId="orders" orientation="left" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="rev" orientation="right" tick={{ fontSize: 11, fill: '#0A1329' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val, name) => [name === 'Revenue' ? fmtMoney(Number(val)) : fmtNumber(Number(val)), String(name)]}
                    contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                  />
                  <Bar yAxisId="orders" dataKey="orders" name="Orders" fill="#DBEAFE" radius={[3, 3, 0, 0]} />
                  <Line yAxisId="rev" type="monotone" dataKey="revenue" name="Revenue" stroke="#0A1329" strokeWidth={2.5} dot={{ r: 3.5, fill: '#1E5BF0', stroke: '#FFFFFF', strokeWidth: 1.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardShell>

        <CardShell
          title="Order Status Mix"
          subtitle="Fulfillment breakdown with center total"
          tag="Share"
          className="lg:col-span-4"
        >
          <DonutWithTotal data={statusData} colors={STATUS_COLORS} height={295} />
        </CardShell>
      </div>

      {/* Row 2: Category Lollipop | State Treemap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Top 10 Product Categories"
          subtitle="Ranked by recorded revenue with direct value labels"
          tag="Lollipop"
          className="lg:col-span-5"
        >
          <LollipopList data={categoryData.slice(0, 10)} valueFormat="compact" dotColor="#1E5BF0" />
        </CardShell>

        <CardShell
          title="Revenue by Customer State"
          subtitle="Proportional treemap · hover any tile for exact share"
          tag="Treemap"
          className="lg:col-span-7"
        >
          <TreemapView data={regionalData} maxItems={16} height={295} />
        </CardShell>
      </div>

      {/* Row 3: Monthly Order Volume | Rating Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Monthly Order Volume"
          subtitle="Peak month in midnight navy · teal dashed rule marks mean"
          tag="Orders"
          className="lg:col-span-7"
        >
          {filteredMonthly.length === 0 ? (
            <div className="flex-1 flex items-center justify-center min-h-[270px] text-xs text-[#64748B]">
              No monthly order volume records for the {scope} view.
            </div>
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height={270} minWidth={0}>
                <BarChart data={filteredMonthly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => [fmtNumber(Number(val)), 'Orders']}
                    contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                  />
                  {meanOrders > 0 && filteredMonthly.length >= 2 && (
                    <ReferenceLine y={meanOrders} stroke="#0D9488" strokeDasharray="4 4" strokeWidth={1.5} />
                  )}
                  <Bar dataKey="orders" name="Orders" radius={[4, 4, 0, 0]}>
                    {filteredMonthly.map((m, idx) => (
                      <Cell key={`${m.month}-${idx}`} fill={m.orders >= peakOrders ? '#0A1329' : '#60A5FA'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardShell>

        <CardShell
          title="Written Review Score Distribution"
          subtitle="Reviews across 1–5 star ratings"
          tag="Ratings"
          className="lg:col-span-5"
        >
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height={270} minWidth={0}>
              <BarChart data={ratingData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                <XAxis dataKey="score" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val) => [fmtNumber(Number(val)), 'Reviews']}
                  contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="total" name="Reviews" radius={[4, 4, 0, 0]}>
                  {ratingData.map((r, idx) => (
                    <Cell key={`${r.score}-${idx}`} fill={RATING_COLORS[r.score] || '#1E5BF0'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardShell>
      </div>

      {/* Executive Takeaway Strip */}
      <TakeawayStrip items={takeaways} />

      <p className="text-[11px] text-[#64748B]">
        All financial figures appear in the dataset&apos;s recorded currency with no conversion applied.
      </p>
    </div>
  );
}
