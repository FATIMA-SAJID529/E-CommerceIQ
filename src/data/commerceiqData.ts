export interface DatasetEntry {
  name: string;
  path: string;
  category: string;
  provenance: string;
  description: string;
}

export interface MonthlySentiment {
  month: string;
  negative: number;
  neutral: number;
  positive: number;
}

export interface RatingSentiment {
  review_score: number;
  negative: number;
  neutral: number;
  positive: number;
}

export interface NegativeTerm {
  term: string;
  count: number;
}

export const BRAZIL_STATES = [
  'SP', 'RJ', 'MG', 'RS', 'PR', 'SC', 'BA', 'DF', 'ES', 'GO', 'PE', 'CE',
] as const;

export type BrazilState = (typeof BRAZIL_STATES)[number];

export const ORDER_STATUSES = [
  'processing',
  'invoiced',
  'shipped',
  'delivered',
  'canceled',
  'unavailable',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const SENTIMENT_VALUES = ['positive', 'neutral', 'negative'] as const;
export type SentimentValue = (typeof SENTIMENT_VALUES)[number];

export const OLIST_CATEGORIES = [
  'bed_bath_table',
  'health_beauty',
  'sports_leisure',
  'furniture_decor',
  'computers_accessories',
  'housewares',
  'watches_gifts',
  'telephony',
  'garden_tools',
  'auto',
  'toys',
  'cool_stuff',
] as const;

export const VALIDATION_LIMITS = {
  orderCodeMin: 3,
  orderCodeMax: 40,
  customerNameMin: 1,
  customerNameMax: 80,
  categoryMin: 2,
  categoryMax: 60,
  itemValueMin: 0,
  itemValueMax: 500000,
  freightValueMin: 0,
  freightValueMax: 50000,
  reviewTextMin: 1,
  reviewTextMax: 500,
  questionMax: 400,
  summaryMax: 500,
  powerBiUrlMax: 240,
  monthPattern: /^[0-9]{4}-[0-9]{2}$/,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
} as const;

/**
 * Exact historical review analytics from CommerceIQ's
 * reports/review_analytics_summary.json (in commerceiq_build_audit).
 */
export const REVIEW_ANALYTICS_SUMMARY = {
  project: 'CommerceIQ',
  analysis: 'Olist Customer Review Sentiment Analytics',
  model: 'TF-IDF + Logistic Regression - Baseline V1',
  prediction_basis: 'Model predictions on all written reviews; not independent evaluation',
  total_original_reviews: 99224,
  written_reviews_analyzed: 42687,
  missing_review_dates: 0,
  date_start: '2016-10-02',
  date_end: '2018-08-31',
  overall_sentiment: {
    positive: { count: 25018, percentage: 58.61 },
    neutral: { count: 6292, percentage: 14.74 },
    negative: { count: 11377, percentage: 26.65 },
  },
  sentiment_by_rating: [
    { review_score: 1, negative: 8244, neutral: 459, positive: 126 },
    { review_score: 2, negative: 1724, neutral: 349, positive: 92 },
    { review_score: 3, negative: 430, neutral: 2780, positive: 433 },
    { review_score: 4, negative: 533, neutral: 1490, positive: 4251 },
    { review_score: 5, negative: 446, neutral: 1214, positive: 20116 },
  ] as RatingSentiment[],
  monthly_sentiment: [
    { month: '2016-10', negative: 32, neutral: 16, positive: 76 },
    { month: '2016-11', negative: 33, neutral: 14, positive: 32 },
    { month: '2016-12', negative: 27, neutral: 1, positive: 7 },
    { month: '2017-01', negative: 17, neutral: 21, positive: 82 },
    { month: '2017-02', negative: 107, neutral: 100, positive: 385 },
    { month: '2017-03', negative: 296, neutral: 147, positive: 654 },
    { month: '2017-04', negative: 247, neutral: 131, positive: 516 },
    { month: '2017-05', negative: 372, neutral: 242, positive: 922 },
    { month: '2017-06', negative: 361, neutral: 218, positive: 849 },
    { month: '2017-07', negative: 305, neutral: 225, positive: 974 },
    { month: '2017-08', negative: 405, neutral: 269, positive: 1207 },
    { month: '2017-09', negative: 409, neutral: 239, positive: 1068 },
    { month: '2017-10', negative: 428, neutral: 256, positive: 1150 },
    { month: '2017-11', negative: 500, neutral: 291, positive: 1160 },
    { month: '2017-12', negative: 1119, neutral: 486, positive: 1651 },
    { month: '2018-01', negative: 730, neutral: 436, positive: 1397 },
    { month: '2018-02', negative: 774, neutral: 433, positive: 1356 },
    { month: '2018-03', negative: 1347, neutral: 548, positive: 1491 },
    { month: '2018-04', negative: 1043, neutral: 473, positive: 1615 },
    { month: '2018-05', negative: 745, neutral: 444, positive: 2208 },
    { month: '2018-06', negative: 663, neutral: 461, positive: 1943 },
    { month: '2018-07', negative: 502, neutral: 295, positive: 1717 },
    { month: '2018-08', negative: 915, neutral: 546, positive: 2558 },
  ] as MonthlySentiment[],
  top_negative_terms: [
    { term: 'não', count: 8541 },
    { term: 'recebi', count: 3753 },
    { term: 'comprei', count: 2085 },
    { term: 'veio', count: 1638 },
    { term: 'entrega', count: 1637 },
    { term: 'ainda', count: 1567 },
    { term: 'entregue', count: 1485 },
    { term: 'chegou', count: 1304 },
    { term: 'até', count: 1285 },
    { term: 'nao', count: 1128 },
    { term: 'estou', count: 1085 },
    { term: 'mas', count: 1004 },
    { term: 'pedido', count: 945 },
    { term: 'prazo', count: 892 },
    { term: 'dia', count: 845 },
    { term: 'agora', count: 748 },
    { term: 'como', count: 733 },
    { term: 'pois', count: 586 },
    { term: 'quero', count: 579 },
    { term: 'apenas', count: 569 },
  ] as NegativeTerm[],
  limitations: [
    'Predicted sentiment is based on a rating-supervised proxy model.',
    'Predictions on training examples are not independent evaluation.',
    'Frequent negative terms are descriptive, not verified causes of dissatisfaction.',
    'Portuguese comments are retained in their original language.',
  ],
};

/**
 * Exact 31 registered datasets from config/agents/dataset_registry.json
 */
export const REGISTERED_DATASETS: DatasetEntry[] = [
  { name: 'als', path: 'data/processed/analytics/als/als_recommendations_top10', category: 'recommendations', provenance: 'model_output_from_olist', description: 'Top 10 product recommendations per user.' },
  { name: 'category_sales', path: 'data/processed/analytics/category_sales', category: 'sales', provenance: 'olist_derived', description: 'Revenue, order counts and item counts by product category.' },
  { name: 'churn_snapshots', path: 'data/processed/analytics/churn_snapshots', category: 'customer_prediction', provenance: 'olist_derived', description: 'Customer historical features and future purchase outcome labels.' },
  { name: 'churn_snapshots_v2', path: 'data/processed/analytics/churn_snapshots_v2', category: 'customer_prediction', provenance: 'olist_derived', description: 'Extended customer historical and future purchase features.' },
  { name: 'customer_retention_analysis', path: 'data/processed/analytics/customer_retention_analysis', category: 'customer_analytics', provenance: 'olist_derived', description: 'Customer retention and spending summaries by cluster and recency group.' },
  { name: 'customer_rfm', path: 'data/processed/analytics/customer_rfm', category: 'customer_analytics', provenance: 'olist_derived', description: 'Customer recency, frequency and monetary metrics.' },
  { name: 'customer_segments', path: 'data/processed/analytics/customer_segments', category: 'customer_analytics', provenance: 'model_output_from_olist', description: 'Customer RFM features with assigned cluster labels.' },
  { name: 'customer_segment_analysis', path: 'data/processed/analytics/customer_segment_analysis', category: 'customer_analytics', provenance: 'olist_derived', description: 'Customer counts, spending and purchase behavior by segment.' },
  { name: 'kmeans_tuning', path: 'data/processed/analytics/kmeans_tuning', category: 'model_evaluation', provenance: 'model_evaluation_from_olist', description: 'K-means cluster counts and silhouette scores.' },
  { name: 'market_basket', path: 'data/processed/analytics/market_basket/product_association_rules', category: 'market_basket', provenance: 'olist_derived', description: 'Product association rules from genuine Olist transactions.' },
  { name: 'market_basket_synthetic', path: 'data/processed/analytics/market_basket_synthetic/augmented_model/association_rules', category: 'market_basket', provenance: 'synthetic_augmented', description: 'Association rules learned from synthetic-augmented baskets. Not independent real-world evidence.' },
  { name: 'monthly_revenue', path: 'data/processed/analytics/monthly_revenue', category: 'sales', provenance: 'olist_derived', description: 'Monthly revenue and order counts.' },
  { name: 'order_status_analysis', path: 'data/processed/analytics/order_status_analysis', category: 'operations', provenance: 'olist_derived', description: 'Order counts and recorded item value by order status.' },
  { name: 'overall_business_kpis', path: 'data/processed/analytics/overall_business_kpis', category: 'business_kpis', provenance: 'olist_derived', description: 'Overall revenue, orders, freight and average order value.' },
  { name: 'regional_sales', path: 'data/processed/analytics/regional_sales', category: 'sales', provenance: 'olist_derived', description: 'Revenue, orders and items by customer state.' },
  { name: 'repeat_purchase_v3', path: 'data/processed/analytics/repeat_purchase_v3/repeat_180d', category: 'customer_prediction', provenance: 'olist_derived', description: 'Order features and 180-day repeat-purchase labels.' },
  { name: 'status_aware_kpis', path: 'data/processed/analytics/status_aware_kpis', category: 'business_kpis', provenance: 'olist_derived', description: 'Overall order-status counts and delivered and canceled revenue metrics.' },
  { name: 'market_basket_synthetic_baskets', path: 'data/processed/analytics/market_basket_synthetic/synthetic_baskets', category: 'market_basket', provenance: 'synthetic', description: 'Generated synthetic shopping baskets. Not genuine customer transactions.' },
  { name: 'market_basket_combined_baskets', path: 'data/processed/analytics/market_basket_synthetic/combined_baskets', category: 'market_basket', provenance: 'mixed_real_and_synthetic', description: 'Combined genuine Olist and synthetic baskets. Use the source column to distinguish them.' },
  { name: 'market_basket_rule_comparison', path: 'data/processed/analytics/market_basket_synthetic/rule_comparison', category: 'market_basket', provenance: 'mixed_real_and_synthetic', description: 'Comparison of genuine Olist association rules against synthetic-augmented rules.' },
  { name: 'als_augmented_train', path: 'data/processed/analytics/als/augmented_train', category: 'recommendations', provenance: 'mixed_real_and_synthetic', description: 'ALS training interactions with real and synthetic records.' },
  { name: 'als_item_id_map', path: 'data/processed/analytics/als/item_id_map', category: 'recommendations', provenance: 'olist_derived', description: 'Product identifier to ALS item index mapping.' },
  { name: 'als_olist_interactions', path: 'data/processed/analytics/als/olist_interactions', category: 'recommendations', provenance: 'olist_derived', description: 'Genuine Olist customer-product interactions.' },
  { name: 'als_real_test', path: 'data/processed/analytics/als/real_test', category: 'model_evaluation', provenance: 'olist_derived', description: 'Held-out genuine Olist interactions for ALS evaluation.' },
  { name: 'als_real_train', path: 'data/processed/analytics/als/real_train', category: 'recommendations', provenance: 'olist_derived', description: 'Genuine Olist training interactions for ALS.' },
  { name: 'als_synthetic_interactions', path: 'data/processed/analytics/als/synthetic_interactions', category: 'recommendations', provenance: 'synthetic', description: 'Synthetic interactions, not genuine customer behavior.' },
  { name: 'als_user_id_map', path: 'data/processed/analytics/als/user_id_map', category: 'recommendations', provenance: 'olist_derived', description: 'Customer identifier to ALS user index mapping.' },
  { name: 'market_basket_final_rules', path: 'data/processed/analytics/market_basket/final_association_rules', category: 'market_basket', provenance: 'olist_derived', description: 'Final product association rules.' },
  { name: 'market_basket_category_rules', path: 'data/processed/analytics/market_basket/readable_association_rules', category: 'market_basket', provenance: 'olist_derived', description: 'Readable product-category association rules.' },
  { name: 'market_basket_frequent_itemsets', path: 'data/processed/analytics/market_basket/product_frequent_itemsets', category: 'market_basket', provenance: 'olist_derived', description: 'Frequent product itemsets and transaction frequencies.' },
  { name: 'repeat_purchase_90d', path: 'data/processed/analytics/repeat_purchase_v3/repeat_90d', category: 'customer_prediction', provenance: 'olist_derived', description: 'Order features and 90-day repeat-purchase labels.' },
];

export const COMMERCEIQ_AGENTS = [
  {
    id: 'router',
    name: 'Router Agent',
    module: 'src/agents/router.py',
    role: 'Classifies business questions across review, insight, and SQL specialist paths.',
  },
  {
    id: 'sql_analyst',
    name: 'SQL Analyst',
    module: 'src/agents/sql_analyst.py',
    role: 'Validates read-only SELECT queries against the 31-dataset allowlist and returns bounded rows.',
  },
  {
    id: 'review_rag',
    name: 'Review RAG',
    module: 'src/ml/review_analytics.py',
    role: 'Grounds responses in 42,687 historical written reviews plus live Firestore review feedback.',
  },
  {
    id: 'insight',
    name: 'Insight Agent',
    module: 'LangGraph Node',
    role: 'Synthesizes trends, regional anomalies, and executive recommendations from retrieved evidence.',
  },
  {
    id: 'validator',
    name: 'Validator Agent',
    module: 'src/agents/sql_security.py',
    role: 'Enforces provenance labels, read-only safety, and limitation disclaimers before output.',
  },
  {
    id: 'report',
    name: 'Report Agent',
    module: 'LangGraph Node',
    role: 'Compiles structured briefings with KPI evidence, referenced datasets, and Power BI takeaways.',
  },
] as const;

export const INFRA_STACK = [
  { component: 'Python Runtime', version: '3.11.18', role: 'Analytics & agent execution environment' },
  { component: 'Apache Spark / PySpark', version: '3.5.7', role: 'Distributed SQL & Parquet analytics engine' },
  { component: 'Apache Hadoop / HDFS', version: '3.3.6', role: 'Distributed storage (NameNode 9000 / DataNode 9864)' },
  { component: 'Apache Kafka & ZooKeeper', version: '3.9.2', role: 'Order event streaming (Broker 9092 / ZK 2181)' },
  { component: 'LangGraph & LangChain Core', version: '1.3.2 / 1.9.4', role: 'Six-agent orchestration graph' },
  { component: 'Firebase Firestore', version: 'Live Enterprise DB', role: 'Real-time database sync via onSnapshot' },
  { component: 'Power BI Integration', version: 'REST JSON / CSV / M / DAX', role: 'Direct Desktop & Service live feed pack' },
  { component: 'Automated Test Audit', version: '32 passed (45.44s)', role: 'SQL security, timeout, provenance, response tests' },
] as const;

export interface LiveOrderSample {
  orderCode: string;
  customerName: string;
  customerState: BrazilState;
  category: string;
  status: OrderStatus;
  itemValue: number;
  freightValue: number;
  orderMonth: string;
  source: 'seed';
}

export interface LiveReviewSample {
  orderCode: string;
  reviewScore: number;
  reviewText: string;
  predictedSentiment: SentimentValue;
  reviewMonth: string;
  source: 'seed';
}

/**
 * Compact seed batch (<= 10 docs total: 6 orders + 4 reviews)
 * Triggered strictly by an explicit user button click.
 */
export const SAMPLE_SEED_ORDERS: LiveOrderSample[] = [
  { orderCode: 'ORD-LIVE-101', customerName: 'Mariana Silva', customerState: 'SP', category: 'health_beauty', status: 'delivered', itemValue: 429.9, freightValue: 24.5, orderMonth: '2026-12', source: 'seed' },
  { orderCode: 'ORD-LIVE-102', customerName: 'Lucas Oliveira', customerState: 'RJ', category: 'computers_accessories', status: 'shipped', itemValue: 1289.0, freightValue: 48.0, orderMonth: '2026-12', source: 'seed' },
  { orderCode: 'ORD-LIVE-103', customerName: 'Fernanda Costa', customerState: 'MG', category: 'bed_bath_table', status: 'delivered', itemValue: 318.5, freightValue: 31.2, orderMonth: '2026-11', source: 'seed' },
  { orderCode: 'ORD-LIVE-104', customerName: 'Rafael Santos', customerState: 'RS', category: 'watches_gifts', status: 'processing', itemValue: 645.0, freightValue: 29.8, orderMonth: '2026-12', source: 'seed' },
  { orderCode: 'ORD-LIVE-105', customerName: 'Beatriz Almeida', customerState: 'PR', category: 'furniture_decor', status: 'invoiced', itemValue: 874.2, freightValue: 64.0, orderMonth: '2026-11', source: 'seed' },
  { orderCode: 'ORD-LIVE-106', customerName: 'Gabriel Rocha', customerState: 'SP', category: 'sports_leisure', status: 'canceled', itemValue: 215.0, freightValue: 18.9, orderMonth: '2026-12', source: 'seed' },
];

export const SAMPLE_SEED_REVIEWS: LiveReviewSample[] = [
  { orderCode: 'ORD-LIVE-101', reviewScore: 5, reviewText: 'Entrega super rápida e produto excelente, recomendo muito!', predictedSentiment: 'positive', reviewMonth: '2026-12', source: 'seed' },
  { orderCode: 'ORD-LIVE-103', reviewScore: 4, reviewText: 'Boa qualidade, chegou dentro do prazo previsto.', predictedSentiment: 'positive', reviewMonth: '2026-11', source: 'seed' },
  { orderCode: 'ORD-LIVE-102', reviewScore: 3, reviewText: 'Produto ok, embalagem simples mas sem avarias.', predictedSentiment: 'neutral', reviewMonth: '2026-12', source: 'seed' },
  { orderCode: 'ORD-LIVE-106', reviewScore: 1, reviewText: 'Não recebi o pedido no prazo, precisei cancelar.', predictedSentiment: 'negative', reviewMonth: '2026-12', source: 'seed' },
];
