import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Download } from 'lucide-react';
import {
  CardShell,
  type DataScope,
  fmtNumber,
  PageHeader,
  SigKpiCard,
  statusTone,
} from '../components/BiCharts.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { downloadTextFile, type LiveOrderDoc, type LiveReviewDoc } from '../lib/powerBiExport.ts';
import type { UploadedAnalyticsBundle } from '../lib/historicalUpload.ts';

export interface AssistantStageItem {
  agent: string;
  status: string;
  detail: string;
}

export interface AssistantLastResult {
  status: string;
  durationMs: number;
  question: string;
  specialists: string[];
  stages: AssistantStageItem[];
  sqlQuery: string;
  sqlValidation: { valid: boolean; referencedTables: string[]; error: string | null } | null;
  reviewFindings: string;
  insightSummary: string;
  executiveReport: string;
  referencedDatasets: string[];
  provenanceNotes: string[];
  error?: string;
}

const EXAMPLES = [
  'What are the overall business KPIs?',
  'Show monthly revenue trends.',
  'Which product categories have the highest sales?',
  'What do negative customer reviews say about delivery?',
  'Compare customer segments by spending.',
  'What are the total orders and revenue, and what do negative customer reviews say about delivery?',
];

const PIPELINE_STEPS = [
  ['01', 'Router', 'selects specialist agents.'],
  ['02', 'SQL Analyst', 'runs allowlisted Spark queries.'],
  ['03', 'Review RAG', 'retrieves grounded customer reviews.'],
  ['04', 'Insight', 'interprets combined evidence.'],
  ['05', 'Validator', 'verifies coverage & caveats.'],
  ['06', 'Report', 'composes the executive answer.'],
];

interface AiAssistantProps {
  scope: DataScope;
  userId: string | null;
  orders: LiveOrderDoc[];
  reviews: LiveReviewDoc[];
  uploaded: UploadedAnalyticsBundle;
  lastResult: AssistantLastResult | null;
  onResult: (next: AssistantLastResult | null) => void;
}

export function AiAssistant({
  scope,
  userId,
  orders,
  reviews,
  uploaded,
  lastResult,
  onResult,
}: AiAssistantProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async () => {
    const clean = question.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);

    const activeOrders = scope === 'historical' ? [] : orders;
    const activeReviews = scope === 'historical' ? [] : reviews;
    const liveGross = activeOrders.reduce((s, o) => s + o.itemValue + o.freightValue, 0);

    const liveSummary = {
      scope,
      live_orders_count: activeOrders.length,
      live_gross_revenue_brl: Number(liveGross.toFixed(2)),
      live_orders_by_status: activeOrders.reduce<Record<string, number>>((acc, o) => {
        acc[o.status] = (acc[o.status] || 0) + 1;
        return acc;
      }, {}),
      live_reviews_count: activeReviews.length,
      live_sentiment_counts: {
        positive: activeReviews.filter((r) => r.predictedSentiment === 'positive').length,
        neutral: activeReviews.filter((r) => r.predictedSentiment === 'neutral').length,
        negative: activeReviews.filter((r) => r.predictedSentiment === 'negative').length,
      },
      uploaded_historical_exports:
        scope !== 'live' && uploaded.uploadedFiles.length > 0
          ? {
              files: uploaded.uploadedFiles,
              kpis: uploaded.kpis ?? null,
              top_categories: uploaded.categorySales?.slice(0, 10) ?? [],
              top_regions: uploaded.regionalSales?.slice(0, 10) ?? [],
              segments: uploaded.segments ?? [],
              review_model_metrics: uploaded.reviewModelMetrics ?? null,
            }
          : null,
    };

    try {
      const resp = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: clean, liveSummary }),
      });
      const data = (await resp.json()) as AssistantLastResult;
      if (!resp.ok || data.status === 'error') {
        onResult(null);
        setError(data.error || 'Workflow failed.');
        return;
      }
      onResult(data);

      if (userId) {
        try {
          await addDoc(collection(db, 'agentLogs'), {
            ownerId: userId,
            question: clean.slice(0, 400),
            status: 'completed',
            specialists: data.specialists.slice(0, 6),
            pipeline: data.stages.filter((s) => s.status !== 'skipped').map((s) => s.agent).slice(0, 6),
            durationMs: Math.max(0, Math.min(300000, Math.round(data.durationMs || 0))),
            summary: (data.executiveReport || 'Completed six-agent briefing.').slice(0, 500),
            createdAt: serverTimestamp(),
          });
        } catch (logErr) {
          handleFirestoreError(logErr, OperationType.CREATE, 'agentLogs');
        }
      }
    } catch (err) {
      onResult(null);
      setError(err instanceof Error ? err.message : 'Network error calling assistant.');
    } finally {
      setLoading(false);
    }
  };

  const validatorStage = lastResult?.stages.find((s) => s.agent === 'validator');
  const pipelineStepsCount = lastResult?.stages.filter((s) => s.status !== 'skipped').length ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI Intelligence"
        title="AI Business Assistant"
        subtitle="Ask business questions in natural English. Your six-agent workflow retrieves evidence, validates findings, and compiles a grounded report."
        badge="Six-Agent Workflow"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Ask CommerceIQ"
          subtitle="Select a template or type your own business question"
          tag="Natural Language"
          className="lg:col-span-8"
        >
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Examples</label>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) setQuestion(e.target.value);
                }}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg text-[#0A1329]"
              >
                <option value="">Choose an example...</option>
                {EXAMPLES.map((ex) => (
                  <option key={ex} value={ex}>{ex}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Your business question</label>
              <textarea
                rows={4}
                maxLength={400}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. Which product categories generate the highest revenue?"
                className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg text-[#0A1329] focus:outline-none focus:ring-2 focus:ring-[#1E5BF0]/20 focus:border-[#1E5BF0]"
              />
            </div>
            <button
              type="button"
              onClick={() => void runAnalysis()}
              disabled={loading || !question.trim()}
              className="w-full h-10 text-xs font-semibold text-white bg-[#0A1329] hover:bg-[#1E5BF0] rounded-lg disabled:opacity-50 cursor-pointer transition-colors"
            >
              {loading ? 'Running the six-agent workflow...' : 'Run CommerceIQ analysis'}
            </button>
          </div>
        </CardShell>

        <CardShell title="Six-Agent Pipeline" className="lg:col-span-4">
          <div className="divide-y divide-slate-100">
            {PIPELINE_STEPS.map(([num, name, desc]) => (
              <div key={num} className="grid grid-cols-[28px_1fr] gap-2 py-2.5 text-xs leading-snug">
                <span className="font-mono text-[11px] font-semibold text-[#1E5BF0] pt-0.5">{num}</span>
                <span className="text-[#334155]">
                  <strong className="text-[#0A1329] font-semibold">{name}</strong> {desc}
                </span>
              </div>
            ))}
          </div>
        </CardShell>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] border border-red-200 rounded-lg px-4 py-3 text-xs text-[#B91C1C]">
          Workflow failed: {error}
        </div>
      )}

      {lastResult && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <SigKpiCard
              label="Execution Time"
              value={`${(lastResult.durationMs / 1000).toFixed(1)}s`}
              sub="End to end"
              tone="cobalt"
            />
            <SigKpiCard
              label="Pipeline Steps"
              value={String(pipelineStepsCount)}
              sub="Selected by router"
              tone="navy"
            />
            <SigKpiCard
              label="Evidence Rows"
              value={fmtNumber(lastResult.referencedDatasets.length)}
              sub="Referenced datasets"
              tone="sky"
            />
            <SigKpiCard
              label="Validation"
              value={validatorStage?.status ?? '—'}
              sub="Validator verdict"
              tone={statusTone(validatorStage?.status ?? '') === 'good' ? 'teal' : 'amber'}
            />
          </div>

          <CardShell title="Evidence-Based Report" subtitle={lastResult.question} tag="Report">
            <p className="text-sm text-[#0A1329] leading-relaxed whitespace-pre-line">
              {lastResult.executiveReport}
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#334155]">
              <div>
                <div className="font-semibold text-[#0A1329] mb-1">Insight Synthesis</div>
                <p className="leading-relaxed">{lastResult.insightSummary}</p>
              </div>
              <div>
                <div className="font-semibold text-[#0A1329] mb-1">Review RAG Findings</div>
                <p className="leading-relaxed">{lastResult.reviewFindings}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'commerceiq_business_report.md',
                    `# CommerceIQ Executive Report\n\n**Question:** ${lastResult.question}\n\n${lastResult.executiveReport}\n\n## Insight Synthesis\n${lastResult.insightSummary}\n\n## Review RAG Findings\n${lastResult.reviewFindings}\n`,
                    'text/markdown;charset=utf-8;',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download business report (.md)
              </button>
            </div>
          </CardShell>

          {lastResult.sqlQuery && (
            <details className="bi-card px-5 py-3.5 text-xs">
              <summary className="font-display font-bold text-[13px] text-[#0A1329] cursor-pointer">
                SQL evidence &amp; guard verdict
              </summary>
              <pre className="mt-3 bg-[#0A1329] text-slate-100 p-4 rounded-lg font-mono text-[11px] overflow-x-auto">
                {lastResult.sqlQuery}
              </pre>
            </details>
          )}

          <details className="bi-card px-5 py-3.5 text-xs">
            <summary className="font-display font-bold text-[13px] text-[#0A1329] cursor-pointer">
              Full workflow payload
            </summary>
            <pre className="mt-3 bg-[#0A1329] text-slate-100 p-4 rounded-lg font-mono text-[11px] overflow-x-auto">
              {JSON.stringify(lastResult, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
