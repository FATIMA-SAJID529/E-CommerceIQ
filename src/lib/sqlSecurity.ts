import { REGISTERED_DATASETS } from '../data/commerceiqData.ts';

const FORBIDDEN_KEYWORDS = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'DROP',
  'ALTER',
  'MERGE',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
  'EXEC',
  'EXECUTE',
  'COMMIT',
  'ROLLBACK',
];

export interface SqlValidationResult {
  valid: boolean;
  sanitizedQuery: string | null;
  referencedTables: string[];
  provenanceList: Array<{ dataset: string; provenance: string; description: string }>;
  error: string | null;
}

const ALLOWED_TABLES_MAP = new Map<string, (typeof REGISTERED_DATASETS)[number]>(
  REGISTERED_DATASETS.map((d) => [d.name.toLowerCase(), d]),
);

/**
 * TypeScript port of src/agents/sql_security.py enforcing:
 * - Single read-only SELECT / WITH query
 * - No DDL/DML keywords
 * - No schema-qualified table references
 * - Allowlist matching the 31 registered datasets in dataset_registry.json
 */
export function validateReadOnlyQuery(query: string): SqlValidationResult {
  if (typeof query !== 'string' || !query.trim()) {
    return {
      valid: false,
      sanitizedQuery: null,
      referencedTables: [],
      provenanceList: [],
      error: 'SQL query cannot be empty.',
    };
  }

  const trimmed = query.trim();
  if (trimmed.length > 20000) {
    return {
      valid: false,
      sanitizedQuery: null,
      referencedTables: [],
      provenanceList: [],
      error: 'SQL query exceeds the maximum allowed length.',
    };
  }

  // Strip trailing single semicolon, reject multi-statement queries
  const withoutTrailing = trimmed.endsWith(';') ? trimmed.slice(0, -1).trim() : trimmed;
  if (withoutTrailing.includes(';')) {
    return {
      valid: false,
      sanitizedQuery: null,
      referencedTables: [],
      provenanceList: [],
      error: 'Exactly one SQL statement is permitted.',
    };
  }

  // Strip string literals before keyword scanning
  const strippedLiterals = withoutTrailing.replace(/'[^']*'/g, "''");
  const upper = strippedLiterals.toUpperCase();

  if (!upper.startsWith('SELECT ') && !upper.startsWith('WITH ')) {
    return {
      valid: false,
      sanitizedQuery: null,
      referencedTables: [],
      provenanceList: [],
      error: 'Only SELECT queries are permitted.',
    };
  }

  if (/\bINTO\b/.test(upper)) {
    return {
      valid: false,
      sanitizedQuery: null,
      referencedTables: [],
      provenanceList: [],
      error: 'SELECT INTO operations are not permitted.',
    };
  }

  for (const kw of FORBIDDEN_KEYWORDS) {
    const regex = new RegExp(`\\b${kw}\\b`);
    if (regex.test(upper)) {
      return {
        valid: false,
        sanitizedQuery: null,
        referencedTables: [],
        provenanceList: [],
        error: `Query contains a prohibited SQL operation: ${kw}.`,
      };
    }
  }

  // Collect CTE names
  const cteNames = new Set<string>();
  const cteMatches = strippedLiterals.matchAll(/\bWITH\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s*\(/gi);
  for (const m of cteMatches) {
    if (m[1]) cteNames.add(m[1].toLowerCase());
  }
  const extraCtes = strippedLiterals.matchAll(/,\s*([a-zA-Z_][a-zA-Z0-9_]*)\s+AS\s*\(/gi);
  for (const m of extraCtes) {
    if (m[1]) cteNames.add(m[1].toLowerCase());
  }

  // Extract FROM and JOIN table references
  const tableMatches = strippedLiterals.matchAll(/\b(?:FROM|JOIN)\s+([a-zA-Z0-9_.]+)/gi);
  const referenced: string[] = [];

  for (const match of tableMatches) {
    const rawTable = match[1];
    if (!rawTable) continue;
    if (rawTable.includes('.')) {
      return {
        valid: false,
        sanitizedQuery: null,
        referencedTables: [],
        provenanceList: [],
        error: 'Schema-qualified table references are not permitted.',
      };
    }

    const lower = rawTable.toLowerCase();
    if (cteNames.has(lower)) continue;

    const entry = ALLOWED_TABLES_MAP.get(lower);
    if (!entry) {
      return {
        valid: false,
        sanitizedQuery: null,
        referencedTables: [],
        provenanceList: [],
        error: `Table is not registered or permitted: ${rawTable}`,
      };
    }

    if (!referenced.includes(entry.name)) {
      referenced.push(entry.name);
    }
  }

  return {
    valid: true,
    sanitizedQuery: withoutTrailing,
    referencedTables: referenced,
    provenanceList: referenced.map((name) => {
      const entry = ALLOWED_TABLES_MAP.get(name.toLowerCase())!;
      return {
        dataset: entry.name,
        provenance: entry.provenance,
        description: entry.description,
      };
    }),
    error: null,
  };
}

/**
 * TypeScript port of src/agents/router.py keyword routing logic
 */
export function routeQuestion(question: string): {
  question: string;
  specialists: string[];
  status: 'routed' | 'needs_clarification';
  reason: string;
  pipeline: string[];
} {
  const clean = question.trim();
  const text = clean.toLowerCase();
  const specialists: string[] = [];

  const reviewKeywords = [
    'review', 'customer feedback', 'complaint', 'sentiment',
    'positive feedback', 'negative feedback', 'unhappy', 'satisfied',
    'dissatisfied', 'product quality', 'delivery service',
    'what do customers say', 'customer opinions',
  ];

  const insightKeywords = [
    'trend', 'trends', 'why', 'explain', 'compare', 'comparison',
    'insight', 'recommend', 'recommendation', 'pattern', 'performance',
    'live', 'today', 'change', 'increase', 'drop', 'forecast',
  ];

  const sqlKeywords = [
    'revenue', 'sales', 'orders', 'order count', 'average order value',
    'aov', 'freight', 'kpi', 'kpis', 'customers', 'customer count',
    'category', 'region', 'state', 'monthly', 'status', 'segment',
    'segmentation', 'rfm', 'retention', 'churn', 'repeat purchase',
    'market basket', 'association rules', 'product recommendation',
  ];

  if (reviewKeywords.some((kw) => text.includes(kw))) specialists.push('review_rag');
  if (insightKeywords.some((kw) => text.includes(kw))) specialists.push('insight');
  if (sqlKeywords.some((kw) => text.includes(kw))) specialists.push('sql_analyst');

  if (specialists.length === 0) {
    return {
      question: clean,
      specialists: [],
      status: 'needs_clarification',
      reason: 'The question does not match a supported business topic.',
      pipeline: [],
    };
  }

  return {
    question: clean,
    specialists,
    status: 'routed',
    reason: 'Matched the question against specialist routing rules.',
    pipeline: ['router', ...specialists, 'validator', 'report'],
  };
}

/**
 * Classify review text sentiment in-browser (lightweight proxy helper for live ingestion
 * matching CommerceIQ's Portuguese + English review vocabulary).
 */
export function predictReviewSentiment(score: number, text: string): 'positive' | 'neutral' | 'negative' {
  const lower = text.toLowerCase();
  const negativeWords = ['não', 'nao', 'nunca', 'atraso', 'cancel', 'ruim', 'péssim', 'defeito', 'errado', 'horrível', 'bad', 'worst', 'late', 'broken', 'missing', 'complaint'];
  const positiveWords = ['excelente', 'ótimo', 'otimo', 'rápid', 'rapid', 'perfeito', 'adorei', 'recomendo', 'maravilh', 'great', 'fast', 'love', 'good', 'perfect', 'amazing'];

  const negHits = negativeWords.filter((w) => lower.includes(w)).length;
  const posHits = positiveWords.filter((w) => lower.includes(w)).length;

  if (score <= 2 || negHits >= posHits + 2) return 'negative';
  if (score >= 4 && negHits === 0) return 'positive';
  if (posHits > negHits && score >= 4) return 'positive';
  if (score === 3 && negHits === posHits) return 'neutral';
  if (negHits > posHits) return 'negative';
  return score >= 4 ? 'positive' : score <= 2 ? 'negative' : 'neutral';
}
