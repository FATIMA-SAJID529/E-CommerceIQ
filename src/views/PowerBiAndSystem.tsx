import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Copy, Download, Trash2, Upload } from 'lucide-react';
import {
  CardShell,
  DonutWithTotal,
  fmtNumber,
  PageHeader,
  PROVENANCE_COLORS,
  SigKpiCard,
} from '../components/BiCharts.tsx';
import { REGISTERED_DATASETS } from '../data/commerceiqData.ts';
import {
  buildPowerQueryCsvOrdersScript,
  buildPowerQueryMScript,
  DAX_MEASURES_PACK,
  downloadTextFile,
  rowsToCsv,
  type LiveOrderDoc,
  type LiveReviewDoc,
} from '../lib/powerBiExport.ts';
import {
  countLoadedDatasets,
  mergeUploadedFile,
  type UploadedAnalyticsBundle,
} from '../lib/historicalUpload.ts';
import {
  clearFirestoreSnapshots,
  saveBundleToFirestore,
} from '../lib/historicalCloudSync.ts';
import { firebaseMeta } from '../lib/firebase.ts';

const EXPORT_PARQUET_SCRIPT = `# Run inside G:\\CommerceIQ to export your Parquet datasets as CSVs for upload:
import json
from pathlib import Path
import pyarrow.dataset as ds

ROOT = Path(".")
OUT = ROOT / "exports_for_web"
OUT.mkdir(exist_ok=True)
reg = json.loads((ROOT / "config/agents/dataset_registry.json").read_text(encoding="utf-8-sig"))["datasets"]

TARGETS = [
    "overall_business_kpis",
    "status_aware_kpis",
    "order_status_analysis",
    "monthly_revenue",
    "category_sales",
    "regional_sales",
    "customer_segment_analysis",
    "customer_retention_analysis",
    "customer_rfm",
    "kmeans_tuning",
]

for name in TARGETS:
    p = ROOT / reg[name]["path"]
    if p.exists():
        df = ds.dataset(str(p), format="parquet").to_table().to_pandas()
        if name == "customer_rfm":
            df = df.head(500)
        df.to_csv(OUT / f"{name}.csv", index=False)
        print("Exported", name, len(df), "rows")
    else:
        print("Missing", p)`;

interface PowerBiAndSystemProps {
  userId: string | null;
  isAdmin: boolean;
  cloudHasSnapshots: boolean;
  orders: LiveOrderDoc[];
  reviews: LiveReviewDoc[];
  uploaded: UploadedAnalyticsBundle;
  onUploadedChange: (next: UploadedAnalyticsBundle) => void;
  onSignIn: () => void;
}

export function PowerBiAndSystem({
  userId,
  isAdmin,
  cloudHasSnapshots,
  orders,
  reviews,
  uploaded,
  onUploadedChange,
  onSignIn,
}: PowerBiAndSystemProps) {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app-url.run.app';
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [uploadNotice, setUploadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { loadedCount, loadedNames } = useMemo(() => countLoadedDatasets(uploaded), [uploaded]);
  const loadedSet = useMemo(() => new Set(loadedNames), [loadedNames]);

  const categories = useMemo(
    () => Array.from(new Set(REGISTERED_DATASETS.map((d) => d.category))).sort(),
    [],
  );

  const provenanceData = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of REGISTERED_DATASETS) {
      map.set(d.provenance, (map.get(d.provenance) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, []);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of REGISTERED_DATASETS) {
      map.set(d.category, (map.get(d.category) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, datasets]) => ({ category: category.replace(/_/g, ' '), datasets }))
      .sort((a, b) => b.datasets - a.datasets);
  }, []);

  const visibleDatasets = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? REGISTERED_DATASETS
        : REGISTERED_DATASETS.filter((d) => d.category === categoryFilter),
    [categoryFilter],
  );

  const powerQueryM = useMemo(() => buildPowerQueryMScript(origin), [origin]);
  const powerQueryCsv = useMemo(() => buildPowerQueryCsvOrdersScript(), []);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let next = uploaded;
    const msgs: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const text = await file.text();
        const result = mergeUploadedFile(next, file.name, text);
        next = result.bundle;
        msgs.push(result.summary);
      }
      onUploadedChange(next);
      if (userId && isAdmin) {
        setSavingCloud(true);
        try {
          const { savedKeys, skippedKeys } = await saveBundleToFirestore(userId, next);
          const extra =
            skippedKeys.length > 0 ? ` (Skipped: ${skippedKeys.join(', ')})` : '';
          setUploadNotice({
            type: 'ok',
            text: `${msgs.join(' ')} Saved ${savedKeys.length} tables permanently to Cloud Firestore—no need to upload again.${extra}`,
          });
        } finally {
          setSavingCloud(false);
        }
      } else {
        setUploadNotice({
          type: 'ok',
          text: `${msgs.join(' ')} Loaded locally in this browser. Sign in with Google to save permanently to Cloud Firestore across all devices.`,
        });
      }
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to parse uploaded file.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed && typeof parsed.error === 'string') msg = parsed.error;
      } catch {
        // not a JSON-wrapped Firestore error
      }
      setUploadNotice({ type: 'err', text: msg });
    }
  };

  const handleSaveExistingToCloud = async () => {
    if (!userId || !isAdmin) {
      onSignIn();
      return;
    }
    setSavingCloud(true);
    setUploadNotice(null);
    try {
      const { savedKeys, skippedKeys } = await saveBundleToFirestore(userId, uploaded);
      const extra = skippedKeys.length > 0 ? ` (Skipped: ${skippedKeys.join(', ')})` : '';
      setUploadNotice({
        type: 'ok',
        text: `Saved ${savedKeys.length} tables permanently to Cloud Firestore—every browser and device will now load them automatically.${extra}`,
      });
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to save snapshots to Firestore.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed && typeof parsed.error === 'string') msg = parsed.error;
      } catch {
        // not a JSON-wrapped Firestore error
      }
      setUploadNotice({ type: 'err', text: msg });
    } finally {
      setSavingCloud(false);
    }
  };

  const handleClearAll = async () => {
    onUploadedChange({ uploadedFiles: [] });
    if (userId && isAdmin && cloudHasSnapshots) {
      setSavingCloud(true);
      try {
        await clearFirestoreSnapshots();
        setUploadNotice({ type: 'ok', text: 'Cleared local and Cloud Firestore historical exports.' });
      } catch (err) {
        setUploadNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Cleared locally, but failed to clear Firestore.',
        });
      } finally {
        setSavingCloud(false);
      }
    } else {
      setUploadNotice({ type: 'ok', text: 'Cleared uploaded historical exports.' });
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Infrastructure"
        title="System & Data"
        subtitle="Hadoop and Kafka service ports, dataset registry provenance audit, historical export upload, and Power BI feeds."
        badge="Infrastructure"
      />

      {/* 3 Service Port KPIs (exact Streamlit layout) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <SigKpiCard label="HDFS NameNode UI" value="Local Only" sub="127.0.0.1:9870 (TCP check)" tone="rose" />
        <SigKpiCard label="HDFS RPC" value="Local Only" sub="127.0.0.1:9000 (TCP check)" tone="rose" />
        <SigKpiCard label="Kafka Broker" value="Local Only" sub="127.0.0.1:9092 (TCP check)" tone="rose" />
      </div>
      <p className="text-[11px] text-[#64748B] -mt-2">
        Local Hadoop/Kafka ports run on your local machine and cannot be TCP-probed from a hosted web app. Live database sync uses Cloud Firestore ({firebaseMeta.databaseId}).
      </p>

      {/* 3 Registry KPIs (honest loaded vs registered count) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <SigKpiCard
          label="Data Tables Loaded"
          value={`${loadedCount} / ${REGISTERED_DATASETS.length}`}
          sub="Registry lists metadata only until CSVs uploaded"
          tone="cobalt"
          bar={loadedCount / REGISTERED_DATASETS.length}
        />
        <SigKpiCard label="Categories" value={fmtNumber(categories.length)} sub="Analytical layers" tone="navy" />
        <SigKpiCard label="Provenance Types" value={fmtNumber(provenanceData.length)} sub="Real vs synthetic tagged" tone="teal" />
      </div>

      {/* Provenance Donut + Datasets per Category */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Dataset Provenance Mix"
          subtitle="Explicit separation of real vs synthetic data"
          tag="Audit"
          className="lg:col-span-5"
        >
          <DonutWithTotal data={provenanceData} colors={PROVENANCE_COLORS} height={290} />
        </CardShell>

        <CardShell
          title="Datasets per Category"
          subtitle="Registered Parquet directories"
          tag="Registry"
          className="lg:col-span-7"
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height={290} minWidth={0}>
              <BarChart data={categoryCounts} layout="vertical" margin={{ top: 4, right: 16, left: 32, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" width={135} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }} />
                <Bar dataKey="datasets" radius={[0, 4, 4, 0]}>
                  {categoryCounts.map((c, idx) => (
                    <Cell key={`${c.category}-${idx}`} fill={idx === 0 ? '#0A193A' : idx < 3 ? '#1E5BF0' : '#60A5FA'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardShell>
      </div>

      {/* Historical Parquet-exported CSV/JSON Upload */}
      <CardShell
        title="Historical Export Upload (CSV / JSON)"
        subtitle="Load overall_business_kpis.csv, status_aware_kpis.csv, monthly_revenue.csv, category_sales.csv, regional_sales.csv, order_status_analysis.csv, customer_segment_analysis.csv, customer_retention_analysis.csv, customer_rfm.csv, kmeans_tuning.csv, review_sentiment_metrics.json, or review_sentiment_full_predictions.csv"
        tag="Upload"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0A1329] rounded-lg hover:bg-[#1E5BF0] cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              {savingCloud ? 'Saving to Cloud...' : 'Upload CSV or JSON exports'}
              <input
                type="file"
                accept=".csv,.json"
                multiple
                disabled={savingCloud}
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.currentTarget.value = '';
                }}
              />
            </label>

            {loadedCount > 0 && !cloudHasSnapshots && (
              <button
                type="button"
                disabled={savingCloud}
                onClick={() => void handleSaveExistingToCloud()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {userId && isAdmin ? 'Save Loaded Files Permanently' : 'Sign In to Save Permanently'}
              </button>
            )}

            {cloudHasSnapshots ? (
              <span className="font-mono text-[11px] font-semibold text-[#059669]">
                Saved permanently in Cloud Firestore
              </span>
            ) : loadedCount === 0 ? (
              <span className="text-[11.5px] text-[#64748B]">
                {userId && isAdmin
                  ? 'Signed in — upload once to save permanently to Cloud Firestore.'
                  : 'Sign in with Google first so uploads save permanently to Cloud Firestore.'}
              </span>
            ) : null}
          </div>

          {uploaded.uploadedFiles.length > 0 && (
            <button
              type="button"
              disabled={savingCloud}
              onClick={() => void handleClearAll()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#B91C1C] bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear ({uploaded.uploadedFiles.length} files)
            </button>
          )}
        </div>
        {uploadNotice && (
          <div
            className={`mt-3 px-3.5 py-2 rounded-md text-xs border ${
              uploadNotice.type === 'ok'
                ? 'bg-[#ECFDF5] border-emerald-200 text-[#059669]'
                : 'bg-[#FEF2F2] border-red-200 text-[#B91C1C]'
            }`}
          >
            {uploadNotice.text}
          </div>
        )}
        {uploaded.uploadedFiles.length > 0 && (
          <p className="mt-2.5 text-[11px] font-mono text-[#64748B]">
            Loaded: {uploaded.uploadedFiles.join(', ')}
          </p>
        )}

        <details className="mt-4 pt-3 border-t border-slate-100 text-xs">
          <summary className="font-semibold text-[#0A1329] cursor-pointer">
            Need CSV files from your local G:\CommerceIQ Parquet folder? (Copy Python export script)
          </summary>
          <div className="mt-2">
            <div className="flex justify-end mb-1">
              <button
                type="button"
                onClick={() => void copyText('export-py', EXPORT_PARQUET_SCRIPT)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5BF0] cursor-pointer"
              >
                {copiedKey === 'export-py' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'export-py' ? 'Copied' : 'Copy Script'}
              </button>
            </div>
            <pre className="bg-[#0A1329] text-slate-100 p-3 rounded-lg font-mono text-[11px] overflow-x-auto leading-relaxed">
              {EXPORT_PARQUET_SCRIPT}
            </pre>
            <p className="mt-1.5 text-[11px] text-[#64748B]">
              After running it, select all CSV files inside <code className="font-mono">G:\CommerceIQ\exports_for_web\</code> and upload them using the button above.
            </p>
          </div>
        </details>
      </CardShell>

      {/* Dataset Registry Table */}
      <CardShell title="Dataset Registry" subtitle={`${visibleDatasets.length} datasets shown`} tag="Audit">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
          <select
            aria-label="Filter dataset categories"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-[#0A1329]"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => downloadTextFile('commerceiq_dataset_registry.csv', rowsToCsv(visibleDatasets as unknown as Record<string, unknown>[]), 'text/csv;charset=utf-8;')}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download CSV
          </button>
        </div>
        <div className="overflow-x-auto max-h-[340px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50">
              <tr className="border-b border-slate-200 text-left text-[#64748B]">
                <th className="py-2 px-3">Dataset</th>
                <th className="py-2 px-3">Rows Loaded</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Provenance</th>
                <th className="py-2 px-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDatasets.map((d) => {
                const isLoaded = loadedSet.has(d.name);
                return (
                  <tr key={d.name} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono font-medium text-[#0A1329]">{d.name}</td>
                    <td className={`py-2 px-3 font-mono text-[11px] font-semibold ${isLoaded ? 'text-[#059669]' : 'text-[#94A3B8]'}`}>
                      {isLoaded ? 'Loaded' : 'Metadata only'}
                    </td>
                    <td className="py-2 px-3 text-[#475569]">{d.category}</td>
                    <td className="py-2 px-3 font-mono text-[11px]" style={{ color: PROVENANCE_COLORS[d.provenance] || '#475569' }}>
                      {d.provenance}
                    </td>
                    <td className="py-2 px-3 text-[#64748B]">{d.description}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardShell>

      {/* Expandable Power BI Connector Pack (clean, out of the way) */}
      <details className="bi-card px-5 py-3.5 text-xs">
        <summary className="font-display font-bold text-[13px] text-[#0A1329] cursor-pointer">
          Power BI Connector &amp; Live Export Pack
        </summary>
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile('commerceiq_live_orders.csv', rowsToCsv(orders as unknown as Record<string, unknown>[]), 'text/csv;charset=utf-8;')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Live Orders CSV ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('commerceiq_live_reviews.csv', rowsToCsv(reviews as unknown as Record<string, unknown>[]), 'text/csv;charset=utf-8;')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Live Reviews CSV ({reviews.length})
            </button>
          </div>

          {[
            ['pq-m', 'Power Query M (Historical REST Feed)', powerQueryM],
            ['pq-csv', 'Power Query M (Live Orders CSV)', powerQueryCsv],
            ['dax', 'DAX Measures Pack', DAX_MEASURES_PACK],
          ].map(([key, title, code]) => (
            <div key={key}>
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-[#0A1329]">{title}</span>
                <button
                  type="button"
                  onClick={() => void copyText(key, code)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5BF0] cursor-pointer"
                >
                  {copiedKey === key ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === key ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="bg-[#0A1329] text-slate-100 p-3 rounded-lg font-mono text-[11px] overflow-x-auto">
                {code}
              </pre>
            </div>
          ))}
        </div>
      </details>

      {/* Codebase & Dashboard Script Downloads */}
      <CardShell
        title="Dashboard & Codebase Downloads"
        subtitle="Download the Streamlit Python dashboard script or the full React + Express project code archive"
        tag="Export"
      >
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/api/download/dashboard-py"
            download="commerceiq_dashboard.py"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0A1329] hover:bg-[#1E5BF0] rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Python Dashboard (commerceiq_dashboard.py)
          </a>
          <a
            href="/api/download/project-bundle"
            download="commerceiq_suite.tar.gz"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Complete App Code (commerceiq_suite.tar.gz)
          </a>
        </div>
        <p className="mt-2.5 text-[11px] text-[#64748B]">
          <strong className="text-[#334155]">Python Dashboard:</strong> The 2,416-line Streamlit BI application with all 7 analytical views.{' '}
          <strong className="text-[#334155]">Complete App Code:</strong> Full source tree with React 19, TypeScript, Tailwind, Recharts, Express, and Firebase integration.
        </p>
      </CardShell>
    </div>
  );
}
