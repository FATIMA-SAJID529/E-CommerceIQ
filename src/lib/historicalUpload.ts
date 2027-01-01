import type { LiveReviewDoc } from './powerBiExport.ts';
import { REVIEW_ANALYTICS_SUMMARY } from '../data/commerceiqData.ts';

/**
 * Optional user-uploaded historical metrics loaded from CommerceIQ's
 * Parquet-exported CSV or JSON report files matching the exact schemas
 * in the original Streamlit BI app.
 * Stored strictly in client memory / localStorage as read-only reference.
 */
export interface UploadedAnalyticsBundle {
  kpis?: {
    totalRevenue?: number;
    totalOrders?: number;
    averageOrderValue?: number;
    totalFreight?: number;
    deliveredOrders?: number;
    canceledOrders?: number;
    unavailableOrders?: number;
    inProgressOrders?: number;
  };
  statusAnalysis?: Array<{
    status: string;
    orders: number;
    itemValue?: number;
  }>;
  categorySales?: Array<{
    category: string;
    revenue: number;
    orders: number;
    items: number;
  }>;
  regionalSales?: Array<{
    state: string;
    revenue: number;
    orders: number;
    items: number;
  }>;
  monthlyRevenue?: Array<{
    month: string;
    revenue: number;
    orders: number;
  }>;
  segments?: Array<{
    segment: string;
    customers: number;
    totalSpending: number;
    avgSpend: number;
    avgFrequency: number;
    avgRecency: number;
  }>;
  retentionRows?: Array<{
    cluster: string;
    recencyGroup: string;
    customerCount: number;
  }>;
  rfmSample?: Array<{
    customerId: string;
    recency: number;
    frequency: number;
    monetary: number;
  }>;
  kmeansTuning?: Array<{
    k: number;
    silhouette: number;
  }>;
  reviewPredictionsSample?: Array<{
    reviewScore: number;
    predictedSentiment: string;
    reviewDate: string;
    reviewText: string;
  }>;
  reviewModelMetricsRaw?: Record<string, unknown>;
  reviewModelMetrics?: {
    modelName?: string;
    accuracy?: number;
    macroF1?: number;
    weightedF1?: number;
    testSamples?: number;
  };
  churnModelMetrics?: {
    modelName?: string;
    accuracy?: number;
    rocAuc?: number;
    f1?: number;
  };
  uploadedFiles: string[];
}

/**
 * Honestly counts how many historical datasets from the 31-entry registry
 * actually have data rows loaded in the web app (not just listed metadata).
 * review_analytics_summary.json is built-in (counted as 1 baseline report).
 */
export function countLoadedDatasets(uploaded: UploadedAnalyticsBundle): {
  loadedCount: number;
  loadedNames: string[];
} {
  const loadedNames: string[] = [];
  if (uploaded.kpis?.totalRevenue !== undefined || uploaded.kpis?.totalOrders !== undefined) {
    loadedNames.push('overall_business_kpis');
  }
  if (uploaded.kpis?.deliveredOrders !== undefined || uploaded.kpis?.canceledOrders !== undefined) {
    loadedNames.push('status_aware_kpis');
  }
  if (uploaded.statusAnalysis && uploaded.statusAnalysis.length > 0) {
    loadedNames.push('order_status_analysis');
  }
  if (uploaded.monthlyRevenue && uploaded.monthlyRevenue.length > 0) {
    loadedNames.push('monthly_revenue');
  }
  if (uploaded.categorySales && uploaded.categorySales.length > 0) {
    loadedNames.push('category_sales');
  }
  if (uploaded.regionalSales && uploaded.regionalSales.length > 0) {
    loadedNames.push('regional_sales');
  }
  if (uploaded.segments && uploaded.segments.length > 0) {
    loadedNames.push('customer_segment_analysis');
  }
  if (uploaded.retentionRows && uploaded.retentionRows.length > 0) {
    loadedNames.push('customer_retention_analysis');
  }
  if (uploaded.rfmSample && uploaded.rfmSample.length > 0) {
    loadedNames.push('customer_rfm');
  }
  if (uploaded.kmeansTuning && uploaded.kmeansTuning.length > 0) {
    loadedNames.push('kmeans_tuning');
  }
  return { loadedCount: loadedNames.length, loadedNames };
}

export interface ComplaintThemeSummary {
  theme: string;
  description: string;
  historicalTermHits: number;
  liveReviewHits: number;
  matchedKeywords: string[];
}

const COMPLAINT_THEME_DEFS: Array<{
  theme: string;
  description: string;
  keywords: string[];
}> = [
  {
    theme: 'Delivery delays',
    description: 'Late arrivals past promised shipping window (prazo / entrega / atraso).',
    keywords: ['entrega', 'entregue', 'prazo', 'dia', 'ainda', 'atraso', 'demor', 'late', 'delay'],
  },
  {
    theme: 'Non-delivery of products',
    description: 'Orders reported as not received or missing shipment (não recebi / chegou).',
    keywords: ['não', 'nao', 'recebi', 'chegou', 'nunca', 'missing', 'not received'],
  },
  {
    theme: 'Refund-related problems',
    description: 'Cancellation, chargeback, and reimbursement friction.',
    keywords: ['cancel', 'estorno', 'reembolso', 'dinheiro', 'devol', 'refund'],
  },
  {
    theme: 'Product quality issues',
    description: 'Defective, damaged, or below-expectation items.',
    keywords: ['defeito', 'quebr', 'qualidade', 'ruim', 'péssim', 'horrível', 'broken', 'quality', 'bad'],
  },
  {
    theme: 'Wrong or missing items',
    description: 'Incorrect SKU delivered or incomplete order box (veio / apenas).',
    keywords: ['veio', 'errado', 'apenas', 'falta', 'incompleto', 'wrong', 'incomplete'],
  },
  {
    theme: 'Customer service problems',
    description: 'Unresponsive support or unresolved purchase inquiries.',
    keywords: ['quero', 'estou', 'resposta', 'contato', 'atendimento', 'suporte', 'service', 'support'],
  },
];

export function computeComplaintThemes(liveReviews: LiveReviewDoc[]): ComplaintThemeSummary[] {
  const negTermsMap = new Map(
    REVIEW_ANALYTICS_SUMMARY.top_negative_terms.map((t) => [t.term.toLowerCase(), t.count]),
  );
  const liveNegative = liveReviews.filter((r) => r.predictedSentiment === 'negative');

  return COMPLAINT_THEME_DEFS.map((def) => {
    let historicalTermHits = 0;
    const matchedKeywords: string[] = [];
    for (const kw of def.keywords) {
      const count = negTermsMap.get(kw);
      if (count) {
        historicalTermHits += count;
        matchedKeywords.push(kw);
      }
    }
    let liveReviewHits = 0;
    for (const rev of liveNegative) {
      const text = rev.reviewText.toLowerCase();
      if (def.keywords.some((kw) => text.includes(kw))) {
        liveReviewHits += 1;
      }
    }
    return {
      theme: def.theme,
      description: def.description,
      historicalTermHits,
      liveReviewHits,
      matchedKeywords,
    };
  });
}

export function parseCsvRows(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.replace(/^\uFEFF/, '').trim());
  return lines.slice(1).map((line) => {
    const cols = parseLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

function num(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const cleaned = typeof val === 'string' ? val.replace(/[$,]/g, '').trim() : val;
  if (cleaned === '') return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export function mergeUploadedFile(
  existing: UploadedAnalyticsBundle,
  filename: string,
  content: string,
): { bundle: UploadedAnalyticsBundle; summary: string } {
  const lower = filename.toLowerCase();
  const next: UploadedAnalyticsBundle = {
    ...existing,
    uploadedFiles: existing.uploadedFiles.includes(filename)
      ? existing.uploadedFiles
      : [...existing.uploadedFiles, filename],
  };

  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    if (lower.includes('review_sentiment_metrics') || ('macro_f1' in parsed && 'accuracy' in parsed)) {
      next.reviewModelMetricsRaw = parsed;
      next.reviewModelMetrics = {
        modelName: String(parsed.model ?? parsed.model_name ?? 'TF-IDF + Logistic Regression'),
        accuracy: num(parsed.accuracy ?? parsed.test_accuracy),
        macroF1: num(parsed.macro_f1 ?? parsed.f1_macro),
        weightedF1: num(parsed.weighted_f1 ?? parsed.f1_weighted),
        testSamples: num(parsed.test_samples ?? parsed.support),
      };
      return { bundle: next, summary: `Loaded review model evaluation metrics from ${filename}.` };
    }
    if (lower.includes('churn') || 'roc_auc' in parsed) {
      next.churnModelMetrics = {
        modelName: String(parsed.model ?? parsed.model_name ?? 'Churn Model'),
        accuracy: num(parsed.accuracy),
        rocAuc: num(parsed.roc_auc ?? parsed.auc),
        f1: num(parsed.f1 ?? parsed.f1_score),
      };
      return { bundle: next, summary: `Loaded churn model metrics from ${filename}.` };
    }
    return { bundle: next, summary: `Parsed ${filename} (no recognized KPI schema matched).` };
  }

  const rows = parseCsvRows(content);
  if (!rows.length) {
    throw new Error(`No data rows found in ${filename}.`);
  }
  const cols = Object.keys(rows[0]).map((c) => c.toLowerCase());

  if (lower.includes('overall_business_kpi') || lower.includes('status_aware')) {
    const r = rows[0];
    next.kpis = {
      ...next.kpis,
      totalRevenue: num(r.total_revenue ?? r.gross_revenue ?? r.delivered_revenue) ?? next.kpis?.totalRevenue,
      totalOrders: num(r.total_orders ?? r.order_count) ?? next.kpis?.totalOrders,
      averageOrderValue: num(r.average_order_value ?? r.aov) ?? next.kpis?.averageOrderValue,
      totalFreight: num(r.total_freight ?? r.freight_revenue) ?? next.kpis?.totalFreight,
      deliveredOrders: num(r.delivered_orders) ?? next.kpis?.deliveredOrders,
      canceledOrders: num(r.canceled_orders) ?? next.kpis?.canceledOrders,
      unavailableOrders: num(r.unavailable_orders) ?? next.kpis?.unavailableOrders,
    };
    return { bundle: next, summary: `Loaded business KPIs from ${filename}.` };
  }

  if (lower.includes('order_status') || cols.includes('order_status')) {
    next.statusAnalysis = rows.map((r) => ({
      status: String(r.order_status ?? r.status ?? 'unknown'),
      orders: num(r.total_orders ?? r.orders ?? r.order_count) ?? 0,
      itemValue: num(r.total_revenue ?? r.item_value ?? r.revenue),
    }));
    return { bundle: next, summary: `Loaded ${next.statusAnalysis.length} order status rows from ${filename}.` };
  }

  if (lower.includes('monthly_revenue') || cols.includes('monthly_revenue') || cols.some((c) => c.includes('month') && c.includes('rev'))) {
    next.monthlyRevenue = rows
      .map((r) => ({
        month: String(r.order_month ?? r.month ?? ''),
        revenue: num(r.monthly_revenue ?? r.total_revenue ?? r.revenue) ?? 0,
        orders: num(r.monthly_orders ?? r.total_orders ?? r.orders ?? r.order_count) ?? 0,
      }))
      .sort((a, b) => a.month.localeCompare(b.month));
    return { bundle: next, summary: `Loaded ${next.monthlyRevenue.length} monthly revenue rows from ${filename}.` };
  }

  if (lower.includes('category') || cols.some((c) => c.includes('category'))) {
    next.categorySales = rows
      .map((r) => ({
        category: String(r.category ?? r.product_category_name_english ?? r.product_category_name ?? 'unknown'),
        revenue: num(r.revenue ?? r.total_revenue ?? r.item_value) ?? 0,
        orders: num(r.total_orders ?? r.order_count ?? r.orders) ?? 0,
        items: num(r.total_items ?? r.items ?? r.item_count) ?? 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
    return { bundle: next, summary: `Loaded ${next.categorySales.length} category sales rows from ${filename}.` };
  }

  if (lower.includes('regional') || cols.includes('customer_state') || cols.includes('state')) {
    next.regionalSales = rows
      .map((r) => ({
        state: String(r.customer_state ?? r.state ?? 'SP'),
        revenue: num(r.revenue ?? r.total_revenue ?? r.item_value) ?? 0,
        orders: num(r.total_orders ?? r.orders ?? r.order_count) ?? 0,
        items: num(r.total_items ?? r.items ?? r.item_count) ?? 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
    return { bundle: next, summary: `Loaded ${next.regionalSales.length} regional rows from ${filename}.` };
  }

  if (lower.includes('retention') || cols.includes('recency_group')) {
    next.retentionRows = rows.map((r) => ({
      cluster: String(r.cluster ?? r.segment ?? 'All'),
      recencyGroup: String(r.recency_group ?? r.recency ?? 'unknown'),
      customerCount: num(r.customer_count ?? r.customers ?? r.count) ?? 0,
    }));
    return { bundle: next, summary: `Loaded ${next.retentionRows.length} retention cohort rows from ${filename}.` };
  }

  if (lower.includes('kmeans')) {
    next.kmeansTuning = rows
      .map((r) => ({
        k: num(r.k ?? r.num_clusters ?? r.cluster_count) ?? 0,
        silhouette: num(r.silhouette_score ?? r.silhouette) ?? 0,
      }))
      .sort((a, b) => a.k - b.k);
    return { bundle: next, summary: `Loaded ${next.kmeansTuning.length} K-means tuning rows from ${filename}.` };
  }

  if (lower.includes('rfm') && !lower.includes('segment')) {
    next.rfmSample = rows.slice(0, 500).map((r, i) => ({
      customerId: String(r.customer_unique_id ?? r.customer_id ?? `CUST-${i + 1}`),
      recency: num(r.recency ?? r.recency_days) ?? 0,
      frequency: num(r.frequency ?? r.order_count) ?? 0,
      monetary: num(r.monetary ?? r.total_spending ?? r.revenue) ?? 0,
    }));
    return { bundle: next, summary: `Loaded ${next.rfmSample.length} RFM preview rows from ${filename}.` };
  }

  if (lower.includes('segment') || cols.includes('total_customer_spending')) {
    next.segments = rows.map((r) => {
      const customers = num(r.customer_count ?? r.customers ?? r.count) ?? 0;
      const totalSpending = num(r.total_customer_spending ?? r.total_spending ?? r.revenue) ?? 0;
      const avgSpend = num(r.avg_monetary ?? r.avg_spend ?? r.mean_monetary) ?? (customers > 0 ? totalSpending / customers : 0);
      return {
        segment: String(r.cluster ?? r.segment ?? r.cluster_label ?? 'Cluster'),
        customers,
        totalSpending,
        avgSpend,
        avgFrequency: num(r.avg_frequency ?? r.mean_frequency) ?? 0,
        avgRecency: num(r.avg_recency ?? r.mean_recency) ?? 0,
      };
    });
    return { bundle: next, summary: `Loaded ${next.segments.length} customer segments from ${filename}.` };
  }

  if (lower.includes('review_sentiment_full') || (cols.includes('predicted_sentiment') && cols.includes('review_text'))) {
    next.reviewPredictionsSample = rows.slice(0, 500).map((r) => ({
      reviewScore: num(r.review_score) ?? 0,
      predictedSentiment: String(r.predicted_sentiment ?? 'neutral').toLowerCase(),
      reviewDate: String(r.review_creation_date ?? ''),
      reviewText: String(r.review_text ?? ''),
    }));
    return { bundle: next, summary: `Loaded ${next.reviewPredictionsSample.length} review prediction rows from ${filename}.` };
  }

  return { bundle: next, summary: `Loaded ${rows.length} rows from ${filename}.` };
}
