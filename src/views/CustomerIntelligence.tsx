import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceDot,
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
  RetentionHeatmapGrid,
  SigKpiCard,
} from '../components/BiCharts.tsx';
import { downloadTextFile, rowsToCsv, type LiveOrderDoc } from '../lib/powerBiExport.ts';
import type { UploadedAnalyticsBundle } from '../lib/historicalUpload.ts';

interface CustomerIntelligenceProps {
  scope: DataScope;
  orders: LiveOrderDoc[];
  uploaded: UploadedAnalyticsBundle;
}

type CustTab = 'segments' | 'retention' | 'rfm';

export function CustomerIntelligence({ scope, orders, uploaded }: CustomerIntelligenceProps) {
  const [tab, setTab] = useState<CustTab>('segments');

  // Derive live RFM rows from live Firestore orders
  const liveCustomerRows = useMemo(() => {
    const map = new Map<string, { customerId: string; orders: number; monetary: number; latestMonth: string }>();
    for (const o of orders) {
      const cur = map.get(o.customerName) || {
        customerId: o.customerName,
        orders: 0,
        monetary: 0,
        latestMonth: o.orderMonth,
      };
      cur.orders += 1;
      cur.monetary += o.itemValue + o.freightValue;
      if (o.orderMonth > cur.latestMonth) cur.latestMonth = o.orderMonth;
      map.set(o.customerName, cur);
    }
    const now = new Date();
    return Array.from(map.values()).map((c) => {
      const [y, m] = c.latestMonth.split('-').map(Number);
      const monthsAgo = y && m ? Math.max(0, (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m)) : 0;
      return {
        customerId: c.customerId,
        recency: monthsAgo * 30,
        frequency: c.orders,
        monetary: Number(c.monetary.toFixed(2)),
      };
    });
  }, [orders]);

  const segments = useMemo(() => {
    const map = new Map<string, { cluster: string; customer_count: number; total_customer_spending: number }>();
    if (scope !== 'live' && uploaded.segments) {
      for (const s of uploaded.segments) {
        const key = String(s.segment ?? 'Cluster');
        const cur = map.get(key) || { cluster: key, customer_count: 0, total_customer_spending: 0 };
        cur.customer_count += s.customers;
        cur.total_customer_spending += s.totalSpending || s.customers * s.avgSpend;
        map.set(key, cur);
      }
    }
    if (scope !== 'historical' && liveCustomerRows.length > 0) {
      for (const c of liveCustomerRows) {
        const label =
          c.frequency >= 2
            ? 'Live Repeat'
            : c.monetary >= 600
              ? 'Live High Value'
              : 'Live Standard';
        const cur = map.get(label) || { cluster: label, customer_count: 0, total_customer_spending: 0 };
        cur.customer_count += 1;
        cur.total_customer_spending += c.monetary;
        map.set(label, cur);
      }
    }
    return Array.from(map.values()).map((row) => ({
      ...row,
      total_customer_spending: Number(row.total_customer_spending.toFixed(2)),
    }));
  }, [scope, uploaded.segments, liveCustomerRows]);

  const retentionRows = useMemo(() => {
    const out: Array<{ cluster: string; recencyGroup: string; count: number }> = [];
    if (scope !== 'live' && uploaded.retentionRows) {
      for (const r of uploaded.retentionRows) {
        out.push({
          cluster: r.cluster,
          recencyGroup: r.recencyGroup,
          count: r.customerCount,
        });
      }
    }
    if (scope !== 'historical' && liveCustomerRows.length > 0) {
      const map = new Map<string, number>();
      for (const c of liveCustomerRows) {
        const cl = c.frequency >= 2 ? 'Live Repeat' : 'Live One-Time';
        const rg = c.recency <= 30 ? '0-30d' : c.recency <= 90 ? '31-90d' : c.recency <= 180 ? '91-180d' : '180d+';
        const key = `${cl}__${rg}`;
        map.set(key, (map.get(key) || 0) + 1);
      }
      for (const [key, count] of map.entries()) {
        const [cluster, recencyGroup] = key.split('__');
        out.push({ cluster, recencyGroup, count });
      }
    }
    return out;
  }, [scope, uploaded.retentionRows, liveCustomerRows]);

  const rfmRows = useMemo(() => {
    const out = [] as Array<{ customerId: string; recency: number; frequency: number; monetary: number }>;
    if (scope !== 'live' && uploaded.rfmSample) out.push(...uploaded.rfmSample);
    if (scope !== 'historical') out.push(...liveCustomerRows);
    return out.slice(0, 500);
  }, [scope, uploaded.rfmSample, liveCustomerRows]);

  const tuning = useMemo(() => (scope === 'live' ? [] : uploaded.kmeansTuning ?? []), [scope, uploaded.kmeansTuning]);
  const bestTune = useMemo(() => {
    if (!tuning.length) return null;
    return [...tuning].sort((a, b) => b.silhouette - a.silhouette)[0];
  }, [tuning]);

  const totalCustomers = segments.reduce((s, x) => s + x.customer_count, 0);
  const totalSpend = segments.reduce((s, x) => s + x.total_customer_spending, 0);
  const maxSegCount = segments.length ? Math.max(...segments.map((s) => s.customer_count)) : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Customer Intelligence"
        subtitle="RFM segmentation, cluster value matrix, interactive retention heatmap, and K-means silhouette evaluation."
        badge={scope === 'combined' ? 'Combined View' : scope === 'historical' ? 'Historical View' : 'Live View'}
      />

      {/* ALL 3 KPIs ALWAYS SHOWN */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <SigKpiCard
          label="RFM Segments"
          value={segments.length > 0 ? fmtNumber(segments.length) : '—'}
          sub="K-means clusters"
          tone="navy"
        />
        <SigKpiCard
          label="Customers"
          value={segments.length > 0 ? fmtNumber(totalCustomers) : '—'}
          sub="Unique buyers represented"
          tone="cobalt"
        />
        <SigKpiCard
          label="Total Spend"
          value={segments.length > 0 ? fmtCompact(totalSpend) : '—'}
          sub={segments.length > 0 ? fmtMoney(totalSpend) : 'Load CSV or live orders'}
          tone="teal"
        />
      </div>

      {/* Sub-tabs matching Streamlit */}
      <div className="flex gap-5 border-b border-slate-200">
        {(
          [
            ['segments', 'Segments & Value Matrix'],
            ['retention', 'Retention Heatmap'],
            ['rfm', 'RFM & Clustering'],
          ] as Array<[CustTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`pb-2.5 text-[13px] transition-colors border-b-2 -mb-px cursor-pointer whitespace-nowrap ${
              tab === key
                ? 'border-[#0A1329] text-[#0A1329] font-bold'
                : 'border-transparent text-[#64748B] font-medium hover:text-[#0A1329]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'segments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <CardShell
              title="Customers per Segment"
              subtitle="Largest cohort highlighted in midnight navy"
              tag="Count"
            >
              {segments.length === 0 ? (
                <div className="min-h-[280px] flex items-center justify-center text-xs text-[#64748B]">
                  Segment data unavailable for the {scope} view.
                </div>
              ) : (
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height={290} minWidth={0}>
                    <BarChart data={segments} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                      <XAxis dataKey="cluster" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(val) => [fmtNumber(Number(val)), 'Customers']} contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }} />
                      <Bar dataKey="customer_count" radius={[4, 4, 0, 0]}>
                        {segments.map((s, idx) => (
                          <Cell key={`${s.cluster}-${idx}`} fill={s.customer_count >= maxSegCount ? '#0A1329' : '#60A5FA'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardShell>

            <CardShell
              title="Spending Share by Segment"
              subtitle="Center total across selected clusters"
              tag="Spend"
            >
              <DonutWithTotal
                data={segments.map((s) => ({ name: s.cluster, value: s.total_customer_spending }))}
                height={290}
              />
            </CardShell>
          </div>

          <CardShell
            title="Segment Value Matrix"
            subtitle="Customer volume vs. total spending (bubble size = total spend)"
            tag="Bubble"
          >
            {segments.length === 0 ? (
              <div className="min-h-[260px] flex items-center justify-center text-xs text-[#64748B]">
                Add live orders or upload customer_segment_analysis.csv in System &amp; Data.
              </div>
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height={280} minWidth={0}>
                  <ScatterChart margin={{ top: 12, right: 16, left: -4, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" />
                    <XAxis type="number" dataKey="customer_count" name="Customers" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis type="number" dataKey="total_customer_spending" name="Spending" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <ZAxis type="number" dataKey="total_customer_spending" range={[160, 1100]} />
                    <Tooltip
                      formatter={(val, name) => [name === 'Spending' ? fmtMoney(Number(val)) : fmtNumber(Number(val)), String(name)]}
                      contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                    />
                    <Scatter data={segments}>
                      {segments.map((s, idx) => (
                        <Cell key={`${s.cluster}-${idx}`} fill={PALETTE[idx % PALETTE.length]} fillOpacity={0.9} />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            )}
            {segments.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <div className="flex justify-end mb-2">
                  <button
                    type="button"
                    onClick={() => downloadTextFile('commerceiq_customer_segments.csv', rowsToCsv(segments), 'text/csv;charset=utf-8;')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download CSV
                  </button>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-[#64748B]">
                      <th className="py-2 px-3">cluster</th>
                      <th className="py-2 px-3 text-right">customer_count</th>
                      <th className="py-2 px-3 text-right">total_customer_spending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {segments.map((s, idx) => (
                      <tr key={`${s.cluster}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-sans font-semibold text-[#0A1329]">{s.cluster}</td>
                        <td className="py-2 px-3 text-right">{fmtNumber(s.customer_count)}</td>
                        <td className="py-2 px-3 text-right">{fmtMoney(s.total_customer_spending)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardShell>
        </div>
      )}

      {tab === 'retention' && (
        <CardShell
          title="Retention Cohort Heatmap"
          subtitle="Customer concentration across cluster and recency bucket"
          tag="Heatmap"
        >
          <RetentionHeatmapGrid rows={retentionRows} />
          {retentionRows.length > 0 && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => downloadTextFile('commerceiq_customer_retention.csv', rowsToCsv(retentionRows), 'text/csv;charset=utf-8;')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download CSV
              </button>
            </div>
          )}
        </CardShell>
      )}

      {tab === 'rfm' && (
        <div className="space-y-4">
          <CardShell
            title="K-Means Silhouette Selection Curve"
            subtitle={
              bestTune
                ? `Best separation observed at k = ${bestTune.k} (score ${bestTune.silhouette.toFixed(4)})`
                : 'Upload kmeans_tuning.csv in System & Data to plot cluster separation'
            }
            tag="Evaluation"
          >
            {tuning.length === 0 ? (
              <div className="min-h-[250px] flex items-center justify-center text-xs text-[#64748B]">
                K-means tuning data unavailable for the {scope} view.
              </div>
            ) : (
              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height={270} minWidth={0}>
                  <LineChart data={tuning} margin={{ top: 14, right: 16, left: -6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" />
                    <XAxis dataKey="k" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} domain={['auto', 'auto']} />
                    <Tooltip formatter={(val) => [Number(val).toFixed(4), 'Silhouette']} contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }} />
                    <Line type="monotone" dataKey="silhouette" stroke="#1E5BF0" strokeWidth={2.5} dot={{ r: 4, fill: '#FFFFFF', stroke: '#1E5BF0', strokeWidth: 2 }} />
                    {bestTune && (
                      <ReferenceDot x={bestTune.k} y={bestTune.silhouette} r={7} fill="#0D9488" stroke="#FFFFFF" strokeWidth={2} />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardShell>

          <CardShell
            title="Customer RFM Records"
            subtitle="RFM = Recency (days), Frequency (orders), Monetary value"
            tag="Table"
          >
            {rfmRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#64748B]">
                No RFM records loaded yet. Add live orders or upload <code className="font-mono">customer_rfm.csv</code>.
              </div>
            ) : (
              <div>
                <div className="flex justify-between items-center mb-2 text-xs text-[#64748B]">
                  <span>Showing {rfmRows.length} records</span>
                  <button
                    type="button"
                    onClick={() => downloadTextFile('commerceiq_customer_rfm.csv', rowsToCsv(rfmRows), 'text/csv;charset=utf-8;')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download CSV
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200 text-left text-[#64748B]">
                        <th className="py-2 px-3">customer_id</th>
                        <th className="py-2 px-3 text-right">recency</th>
                        <th className="py-2 px-3 text-right">frequency</th>
                        <th className="py-2 px-3 text-right">monetary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {rfmRows.map((r, idx) => (
                        <tr key={`${r.customerId}-${idx}`} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-sans font-medium text-[#0A1329]">{r.customerId}</td>
                          <td className="py-2 px-3 text-right">{fmtNumber(r.recency)}</td>
                          <td className="py-2 px-3 text-right">{fmtNumber(r.frequency)}</td>
                          <td className="py-2 px-3 text-right">{fmtMoney(r.monetary)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardShell>
        </div>
      )}
    </div>
  );
}
