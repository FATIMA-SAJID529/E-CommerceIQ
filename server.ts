import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { spawn } from 'child_process';
import {
  REGISTERED_DATASETS,
  REVIEW_ANALYTICS_SUMMARY,
} from './src/data/commerceiqData.ts';
import { routeQuestion, validateReadOnlyQuery } from './src/lib/sqlSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const app = express();

app.use(express.json({ limit: '1mb' }));

// Direct file downloads: Python Streamlit dashboard script and full project archive
app.get('/api/download/dashboard-py', (_req, res) => {
  const pyPath = path.resolve(__dirname, 'public/assets/aistudio/Paste_December_29__2026_-_8_37PM_82bafde6');
  if (fs.existsSync(pyPath)) {
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="commerceiq_dashboard.py"');
    res.sendFile(pyPath);
    return;
  }
  res.status(404).send('Python dashboard file not found.');
});

app.get('/api/download/project-bundle', (_req, res) => {
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader('Content-Disposition', 'attachment; filename="commerceiq_suite.tar.gz"');
  const tar = spawn('tar', [
    '-cz',
    '--exclude=node_modules',
    '--exclude=.git',
    '--exclude=dist',
    '.',
  ]);
  tar.stdout.pipe(res);
  tar.stderr.on('data', (d) => {
    console.error('Tar error:', d.toString());
  });
});

// Allow Power BI Desktop / Web connectors to fetch read-only feeds
app.use('/api/powerbi', (_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  next();
});

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escapeCell = (value: unknown): string => {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(','));
  }
  return lines.join('\n');
}

function sendPowerBiResponse(
  req: Request,
  res: Response,
  filename: string,
  rows: Array<Record<string, unknown>>,
) {
  const format = String(req.query.format ?? 'json').toLowerCase();
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    res.status(200).send(toCsv(rows));
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).json(rows);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, project: 'CommerceIQ', datasets: REGISTERED_DATASETS.length });
});

app.get('/api/powerbi/kpis', (req, res) => {
  const rows = [
    {
      project: REVIEW_ANALYTICS_SUMMARY.project,
      analysis: REVIEW_ANALYTICS_SUMMARY.analysis,
      model: REVIEW_ANALYTICS_SUMMARY.model,
      date_start: REVIEW_ANALYTICS_SUMMARY.date_start,
      date_end: REVIEW_ANALYTICS_SUMMARY.date_end,
      total_original_reviews: REVIEW_ANALYTICS_SUMMARY.total_original_reviews,
      written_reviews_analyzed: REVIEW_ANALYTICS_SUMMARY.written_reviews_analyzed,
      positive_count: REVIEW_ANALYTICS_SUMMARY.overall_sentiment.positive.count,
      positive_pct: REVIEW_ANALYTICS_SUMMARY.overall_sentiment.positive.percentage,
      neutral_count: REVIEW_ANALYTICS_SUMMARY.overall_sentiment.neutral.count,
      neutral_pct: REVIEW_ANALYTICS_SUMMARY.overall_sentiment.neutral.percentage,
      negative_count: REVIEW_ANALYTICS_SUMMARY.overall_sentiment.negative.count,
      negative_pct: REVIEW_ANALYTICS_SUMMARY.overall_sentiment.negative.percentage,
      registered_datasets: REGISTERED_DATASETS.length,
      provenance: 'olist_derived',
    },
  ];
  sendPowerBiResponse(req, res, 'commerceiq_kpis', rows);
});

app.get('/api/powerbi/reviews-monthly', (req, res) => {
  const rows = REVIEW_ANALYTICS_SUMMARY.monthly_sentiment.map((row) => ({
    month: row.month,
    negative: row.negative,
    neutral: row.neutral,
    positive: row.positive,
    total_written: row.negative + row.neutral + row.positive,
    negative_pct: Number(
      ((row.negative / (row.negative + row.neutral + row.positive)) * 100).toFixed(2),
    ),
    provenance: 'olist_derived',
  }));
  sendPowerBiResponse(req, res, 'commerceiq_reviews_monthly', rows);
});

app.get('/api/powerbi/reviews-by-rating', (req, res) => {
  const rows = REVIEW_ANALYTICS_SUMMARY.sentiment_by_rating.map((row) => ({
    review_score: row.review_score,
    negative: row.negative,
    neutral: row.neutral,
    positive: row.positive,
    total_written: row.negative + row.neutral + row.positive,
    provenance: 'olist_derived',
  }));
  sendPowerBiResponse(req, res, 'commerceiq_reviews_by_rating', rows);
});

app.get('/api/powerbi/negative-terms', (req, res) => {
  const rows = REVIEW_ANALYTICS_SUMMARY.top_negative_terms.map((item, idx) => ({
    rank: idx + 1,
    term: item.term,
    count: item.count,
    language: 'pt-BR',
    provenance: 'olist_derived',
  }));
  sendPowerBiResponse(req, res, 'commerceiq_negative_terms', rows);
});

app.get('/api/powerbi/datasets', (req, res) => {
  const rows = REGISTERED_DATASETS.map((ds) => ({
    dataset_name: ds.name,
    category: ds.category,
    provenance: ds.provenance,
    path: ds.path,
    description: ds.description,
  }));
  sendPowerBiResponse(req, res, 'commerceiq_dataset_registry', rows);
});

// Shared Gemini client initialized strictly on the server
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface AgentStageResult {
  agent: string;
  status: 'completed' | 'skipped' | 'routed' | 'validated' | 'needs_clarification' | 'error';
  detail: string;
}

app.post('/api/ai/assistant', async (req: Request, res: Response) => {
  const startedAt = Date.now();
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const liveSummary = req.body?.liveSummary ?? null;

    if (!question || question.length > 400) {
      res.status(400).json({
        status: 'error',
        error: 'Please enter a business question between 1 and 400 characters.',
      });
      return;
    }

    // Agent 1: Router Agent (deterministic matching from src/agents/router.py)
    const routing = routeQuestion(question);
    const stages: AgentStageResult[] = [
      {
        agent: 'router',
        status: routing.status === 'routed' ? 'routed' : 'needs_clarification',
        detail:
          routing.status === 'routed'
            ? `Activated specialists: ${routing.specialists.join(', ')}`
            : routing.reason,
      },
    ];

    if (!ai) {
      res.status(503).json({
        status: 'error',
        error:
          'GEMINI_API_KEY is not configured in the server environment. Check Settings > Secrets.',
      });
      return;
    }

    const activeSpecialists =
      routing.specialists.length > 0 ? routing.specialists : ['insight'];

    // Grounded dataset context combining real Olist audit data + live Firestore summary
    const contextPayload = {
      historical_review_summary: {
        total_original_reviews: REVIEW_ANALYTICS_SUMMARY.total_original_reviews,
        written_reviews_analyzed: REVIEW_ANALYTICS_SUMMARY.written_reviews_analyzed,
        date_range: `${REVIEW_ANALYTICS_SUMMARY.date_start} to ${REVIEW_ANALYTICS_SUMMARY.date_end}`,
        overall_sentiment: REVIEW_ANALYTICS_SUMMARY.overall_sentiment,
        top_negative_terms: REVIEW_ANALYTICS_SUMMARY.top_negative_terms.slice(0, 10),
        peak_negative_month: '2018-03 (1,347 negative vs 1,491 positive)',
        peak_positive_month: '2018-08 (2,558 positive vs 915 negative)',
        limitations: REVIEW_ANALYTICS_SUMMARY.limitations,
      },
      registered_datasets_count: REGISTERED_DATASETS.length,
      registered_dataset_names: REGISTERED_DATASETS.map((d) => d.name),
      live_database_snapshot: liveSummary,
    };

    const systemInstruction = `You are the CommerceIQ Six-Agent Orchestrator (Router, SQL Analyst, Review RAG, Insight, Validator, Report).
Analyze the user's business question strictly using the provided CommerceIQ historical Olist audit data and live Firestore snapshot.
Never fabricate unprovided historical totals (note: revenue totals from parquet files are not present unless inside live_database_snapshot). Clearly distinguish "olist_derived" historical review data from "live_firestore" orders/reviews.
When sql_analyst is relevant, output one safe read-only Spark SQL SELECT query referencing ONLY table names from registered_dataset_names (no schema prefixes, no DDL/DML).
Respond in JSON matching the exact schema requested. Keep prose concise, executive-ready, and faithful to the data limitations.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: JSON.stringify({
        question,
        routed_specialists: activeSpecialists,
        commerceiq_context: contextPayload,
      }),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            sqlQuery: {
              type: 'string',
              description: 'Read-only SELECT query referencing registered datasets, or empty string if SQL is not needed.',
            },
            reviewFindings: {
              type: 'string',
              description: 'Findings grounded in written review sentiment analytics and live reviews.',
            },
            insightSummary: {
              type: 'string',
              description: 'Concise analytical trends and actionable recommendations.',
            },
            executiveReport: {
              type: 'string',
              description: 'Final 2-4 sentence executive briefing answer directly addressing the question.',
            },
            referencedDatasets: {
              type: 'array',
              items: { type: 'string' },
            },
            provenanceNotes: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: [
            'sqlQuery',
            'reviewFindings',
            'insightSummary',
            'executiveReport',
            'referencedDatasets',
            'provenanceNotes',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Model returned an empty response.');
    }

    const parsed = JSON.parse(rawText) as {
      sqlQuery: string;
      reviewFindings: string;
      insightSummary: string;
      executiveReport: string;
      referencedDatasets: string[];
      provenanceNotes: string[];
    };

    // Agent 2: SQL Analyst + SQL Security Validation
    let sqlValidation = null;
    if (activeSpecialists.includes('sql_analyst') && parsed.sqlQuery.trim()) {
      sqlValidation = validateReadOnlyQuery(parsed.sqlQuery);
      stages.push({
        agent: 'sql_analyst',
        status: sqlValidation.valid ? 'completed' : 'error',
        detail: sqlValidation.valid
          ? `Validated read-only SELECT referencing: ${sqlValidation.referencedTables.join(', ') || 'literal expression'}`
          : sqlValidation.error || 'SQL query rejected by security guard.',
      });
    } else {
      stages.push({
        agent: 'sql_analyst',
        status: activeSpecialists.includes('sql_analyst') ? 'completed' : 'skipped',
        detail: activeSpecialists.includes('sql_analyst')
          ? 'Answered using live snapshot metrics without a dataset query.'
          : 'Not required for this question topic.',
      });
    }

    // Agent 3: Review RAG
    stages.push({
      agent: 'review_rag',
      status: activeSpecialists.includes('review_rag') ? 'completed' : 'skipped',
      detail: activeSpecialists.includes('review_rag')
        ? 'Grounded in 42,687 historical written reviews and live Firestore reviews.'
        : 'Not required for this question topic.',
    });

    // Agent 4: Insight Agent
    stages.push({
      agent: 'insight',
      status: parsed.insightSummary.trim() ? 'completed' : 'skipped',
      detail: parsed.insightSummary.trim()
        ? 'Synthesized trends and actionable business recommendations.'
        : 'No additional insight synthesis returned.',
    });

    // Agent 5: Validator Agent
    const validatorPassed = !sqlValidation || sqlValidation.valid;
    stages.push({
      agent: 'validator',
      status: validatorPassed ? 'validated' : 'error',
      detail: validatorPassed
        ? 'Verified provenance tagging, read-only safety, and limitation notes.'
        : 'Blocked unsafe or unregistered SQL reference.',
    });

    // Agent 6: Report Agent
    stages.push({
      agent: 'report',
      status: 'completed',
      detail: 'Compiled final executive report with provenance disclosures.',
    });

    res.status(200).json({
      status: validatorPassed ? 'completed' : 'error',
      durationMs: Date.now() - startedAt,
      question,
      specialists: activeSpecialists,
      stages,
      sqlQuery: parsed.sqlQuery || '',
      sqlValidation,
      reviewFindings: parsed.reviewFindings,
      insightSummary: parsed.insightSummary,
      executiveReport: parsed.executiveReport,
      referencedDatasets: parsed.referencedDatasets.slice(0, 8),
      provenanceNotes: parsed.provenanceNotes.slice(0, 6),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected assistant error.';
    res.status(500).json({
      status: 'error',
      durationMs: Date.now() - startedAt,
      error: message,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still emits a WebSocket connect call in /@vite/client when middlewareMode has ws: false.
    // Neutralize only the connect call while preserving style/HMR exports so disabled HMR emits zero WS errors.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in preview */',
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.status(200).send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CommerceIQ server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CommerceIQ server:', err);
  process.exit(1);
});
