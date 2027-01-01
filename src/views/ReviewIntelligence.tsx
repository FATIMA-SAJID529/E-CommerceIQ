import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import {
  CardShell,
  type DataScope,
  DonutWithTotal,
  fmtNumber,
  LollipopList,
  PageHeader,
  SENTIMENT_COLORS,
  SigKpiCard,
} from '../components/BiCharts.tsx';
import { REVIEW_ANALYTICS_SUMMARY } from '../data/commerceiqData.ts';
import { downloadTextFile, rowsToCsv, type LiveReviewDoc } from '../lib/powerBiExport.ts';
import type { UploadedAnalyticsBundle } from '../lib/historicalUpload.ts';

interface ReviewIntelligenceProps {
  scope: DataScope;
  reviews: LiveReviewDoc[];
  uploaded: UploadedAnalyticsBundle;
}

export function ReviewIntelligence({ scope, reviews, uploaded }: ReviewIntelligenceProps) {
  const [normMode, setNormMode] = useState<'counts' | 'share'>('counts');
  const [sentimentFilter, setSentimentFilter] = useState<string>('ALL');
  const [scoreFilter, setScoreFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const sentimentTotals = useMemo(() => {
    const includeHist = scope !== 'live';
    const includeLive = scope !== 'historical';

    const histPos = includeHist ? REVIEW_ANALYTICS_SUMMARY.overall_sentiment.positive.count : 0;
    const histNeu = includeHist ? REVIEW_ANALYTICS_SUMMARY.overall_sentiment.neutral.count : 0;
    const histNeg = includeHist ? REVIEW_ANALYTICS_SUMMARY.overall_sentiment.negative.count : 0;

    const livePos = includeLive ? reviews.filter((r) => r.predictedSentiment === 'positive').length : 0;
    const liveNeu = includeLive ? reviews.filter((r) => r.predictedSentiment === 'neutral').length : 0;
    const liveNeg = includeLive ? reviews.filter((r) => r.predictedSentiment === 'negative').length : 0;

    const positive = histPos + livePos;
    const neutral = histNeu + liveNeu;
    const negative = histNeg + liveNeg;
    const total = positive + neutral + negative;
    return { positive, neutral, negative, total };
  }, [scope, reviews]);

  const ratingData = useMemo(() => {
    return [1, 2, 3, 4, 5].map((score) => {
      const histRow = REVIEW_ANALYTICS_SUMMARY.sentiment_by_rating.find((r) => r.review_score === score);
      const negBase = scope === 'live' ? 0 : histRow?.negative ?? 0;
      const neuBase = scope === 'live' ? 0 : histRow?.neutral ?? 0;
      const posBase = scope === 'live' ? 0 : histRow?.positive ?? 0;

      const liveForScore = scope === 'historical' ? [] : reviews.filter((r) => r.reviewScore === score);
      const negative = negBase + liveForScore.filter((r) => r.predictedSentiment === 'negative').length;
      const neutral = neuBase + liveForScore.filter((r) => r.predictedSentiment === 'neutral').length;
      const positive = posBase + liveForScore.filter((r) => r.predictedSentiment === 'positive').length;
      const sum = negative + neutral + positive || 1;

      if (normMode === 'share') {
        return {
          score: `${score}★`,
          negative: Number(((negative / sum) * 100).toFixed(1)),
          neutral: Number(((neutral / sum) * 100).toFixed(1)),
          positive: Number(((positive / sum) * 100).toFixed(1)),
        };
      }
      return { score: `${score}★`, negative, neutral, positive };
    });
  }, [scope, reviews, normMode]);

  const monthlyData = useMemo(() => {
    const map = new Map<string, { month: string; positive: number; neutral: number; negative: number }>();
    if (scope !== 'live') {
      for (const m of REVIEW_ANALYTICS_SUMMARY.monthly_sentiment) {
        map.set(m.month, { month: m.month, positive: m.positive, neutral: m.neutral, negative: m.negative });
      }
    }
    if (scope !== 'historical') {
      for (const r of reviews) {
        const cur = map.get(r.reviewMonth) || { month: r.reviewMonth, positive: 0, neutral: 0, negative: 0 };
        if (r.predictedSentiment === 'positive') cur.positive += 1;
        else if (r.predictedSentiment === 'neutral') cur.neutral += 1;
        else cur.negative += 1;
        map.set(r.reviewMonth, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [scope, reviews]);

  const topNegativeTerms = useMemo(() => {
    if (scope === 'live') {
      const counts = new Map<string, number>();
      for (const r of reviews.filter((x) => x.predictedSentiment === 'negative')) {
        for (const word of r.reviewText.toLowerCase().split(/[^a-zà-ÿ0-9]+/)) {
          if (word.length < 4) continue;
          counts.set(word, (counts.get(word) || 0) + 1);
        }
      }
      return Array.from(counts.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 15);
    }
    return REVIEW_ANALYTICS_SUMMARY.top_negative_terms
      .slice(0, 15)
      .map((t) => ({ label: t.term, value: t.count }));
  }, [scope, reviews]);

  const searchableReviews = useMemo(() => {
    const combined: Array<{
      review_score: number;
      predicted_sentiment: string;
      review_date: string;
      review_text: string;
    }> = [];
    if (scope !== 'historical') {
      for (const r of reviews) {
        combined.push({
          review_score: r.reviewScore,
          predicted_sentiment: r.predictedSentiment,
          review_date: r.reviewMonth,
          review_text: r.reviewText,
        });
      }
    }
    if (scope !== 'live' && uploaded.reviewPredictionsSample) {
      for (const u of uploaded.reviewPredictionsSample) {
        combined.push({
          review_score: u.reviewScore,
          predicted_sentiment: u.predictedSentiment,
          review_date: u.reviewDate,
          review_text: u.reviewText,
        });
      }
    }
    const q = search.trim().toLowerCase();
    return combined.filter((row) => {
      if (sentimentFilter !== 'ALL' && row.predicted_sentiment !== sentimentFilter) return false;
      if (scoreFilter !== 'ALL' && String(row.review_score) !== scoreFilter) return false;
      if (q && !row.review_text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scope, reviews, uploaded.reviewPredictionsSample, sentimentFilter, scoreFilter, search]);

  const { total, positive, neutral, negative } = sentimentTotals;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Review Intelligence"
        subtitle="Predicted sentiment split, star-rating alignment, 23-month trends, top Portuguese negative terms, and searchable review feedback."
        badge="NLP Baseline V1"
      />

      <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-4 py-2.5 text-[12.5px] text-[#78350F] leading-relaxed">
        <strong className="text-[#92400E]">Model basis caveat:</strong> Sentiment labels are generated by a
        rating-supervised proxy model (TF-IDF + Logistic Regression Baseline V1), not independently labeled human
        annotations. Portuguese comments are preserved verbatim.
      </div>

      {/* ALL 4 KPIs ALWAYS SHOWN */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SigKpiCard
          label="Written Reviews"
          value={fmtNumber(total)}
          sub="Comments analyzed"
          tone="navy"
        />
        <SigKpiCard
          label="Positive (Proxy)"
          value={fmtNumber(positive)}
          sub={total > 0 ? `${((positive / total) * 100).toFixed(1)}% share` : '—'}
          tone="teal"
          bar={total > 0 ? positive / total : 0}
        />
        <SigKpiCard
          label="Neutral (Proxy)"
          value={fmtNumber(neutral)}
          sub={total > 0 ? `${((neutral / total) * 100).toFixed(1)}% share` : '—'}
          tone="amber"
          bar={total > 0 ? neutral / total : 0}
        />
        <SigKpiCard
          label="Negative (Proxy)"
          value={fmtNumber(negative)}
          sub={total > 0 ? `${((negative / total) * 100).toFixed(1)}% share` : '—'}
          tone="rose"
          bar={total > 0 ? negative / total : 0}
        />
      </div>

      {/* Row 1: Sentiment Donut + Star Rating Stacked Bar with Counts | 100% Share toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Sentiment Distribution"
          subtitle="Center total across all written reviews"
          tag="Proxy"
          className="lg:col-span-5"
        >
          <DonutWithTotal
            data={[
              { name: 'positive', value: positive },
              { name: 'neutral', value: neutral },
              { name: 'negative', value: negative },
            ]}
            colors={SENTIMENT_COLORS}
            height={295}
          />
        </CardShell>

        <CardShell className="lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 mb-3 border-b border-slate-100">
            <div>
              <h3 className="text-[14.5px] font-bold text-[#0A1329] tracking-[-0.015em]">
                Sentiment by Actual Star Rating
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                {normMode === 'share' ? '100% normalized proportion' : 'Stacked written review counts'}
              </p>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
              {(
                [
                  ['counts', 'Counts'],
                  ['share', '100% Share'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNormMode(key)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer whitespace-nowrap ${
                    normMode === key ? 'bg-white text-[#0A1329] shadow-xs' : 'text-[#64748B] hover:text-[#0A1329]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[275px] w-full">
            <ResponsiveContainer width="100%" height={275} minWidth={0}>
              <BarChart data={ratingData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                <XAxis dataKey="score" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                <YAxis tickFormatter={(v) => (normMode === 'share' ? `${v}%` : fmtNumber(Number(v)))} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val, name) => [normMode === 'share' ? `${val}%` : fmtNumber(Number(val)), String(name)]}
                  contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="negative" name="Negative" stackId="s" fill={SENTIMENT_COLORS.negative} />
                <Bar dataKey="neutral" name="Neutral" stackId="s" fill={SENTIMENT_COLORS.neutral} />
                <Bar dataKey="positive" name="Positive" stackId="s" fill={SENTIMENT_COLORS.positive} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardShell>
      </div>

      {/* Row 2: Monthly Sentiment Volume + Top Negative Terms (Portuguese) Lollipop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <CardShell
          title="Monthly Sentiment Volume"
          subtitle="23-month stacked area from review_analytics_summary.json plus live reviews"
          tag="2016–2018"
          className="lg:col-span-7"
        >
          {monthlyData.length === 0 ? (
            <div className="min-h-[300px] flex items-center justify-center text-xs text-[#64748B]">
              No monthly review records in the {scope} view.
            </div>
          ) : (
            <div className="h-[310px] w-full">
              <ResponsiveContainer width="100%" height={310} minWidth={0}>
                <AreaChart data={monthlyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF5" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '8px', fontSize: '12px' }} />
                  <Area type="monotone" dataKey="positive" name="Positive" stackId="1" stroke={SENTIMENT_COLORS.positive} fill={SENTIMENT_COLORS.positive} fillOpacity={0.78} />
                  <Area type="monotone" dataKey="neutral" name="Neutral" stackId="1" stroke={SENTIMENT_COLORS.neutral} fill={SENTIMENT_COLORS.neutral} fillOpacity={0.78} />
                  <Area type="monotone" dataKey="negative" name="Negative" stackId="1" stroke={SENTIMENT_COLORS.negative} fill={SENTIMENT_COLORS.negative} fillOpacity={0.78} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardShell>

        <CardShell
          title="Top Negative Terms (Portuguese)"
          subtitle="Descriptive token counts — not verified causes"
          tag="Tokens"
          className="lg:col-span-5"
        >
          <LollipopList data={topNegativeTerms} valueFormat="number" dotColor="#1E5BF0" />
        </CardShell>
      </div>

      {/* Searchable Review Feedback */}
      <CardShell
        title="Searchable Customer Reviews"
        subtitle={`${searchableReviews.length.toLocaleString()} matching reviews`}
        tag="Explore"
      >
        <div className="flex flex-wrap gap-2.5 mb-3">
          <select
            aria-label="Filter sentiment"
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-[#0A1329]"
          >
            <option value="ALL">All Sentiments</option>
            <option value="positive">Positive</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>
          <select
            aria-label="Filter star rating"
            value={scoreFilter}
            onChange={(e) => setScoreFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-[#0A1329]"
          >
            <option value="ALL">All Star Ratings</option>
            {[1, 2, 3, 4, 5].map((s) => (
              <option key={s} value={String(s)}>{s} Star</option>
            ))}
          </select>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="entrega, prazo, qualidade, delivery..."
            className="flex-1 min-w-[200px] h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-[#0A1329]"
          />
          {searchableReviews.length > 0 && (
            <button
              type="button"
              onClick={() => downloadTextFile('commerceiq_filtered_reviews.csv', rowsToCsv(searchableReviews), 'text/csv;charset=utf-8;')}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#0A1329] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download CSV
            </button>
          )}
        </div>

        {searchableReviews.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#64748B]">
            No matching review rows. Add live reviews via Live Ingestion or upload <code className="font-mono">review_sentiment_full_predictions.csv</code> in System &amp; Data.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50">
                <tr className="border-b border-slate-200 text-left text-[#64748B]">
                  <th className="py-2 px-3">review_score</th>
                  <th className="py-2 px-3">predicted_sentiment</th>
                  <th className="py-2 px-3">review_date</th>
                  <th className="py-2 px-3">review_text</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchableReviews.slice(0, 200).map((r, i) => (
                  <tr key={`${r.review_date}-${i}`} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono tabular-nums">{r.review_score}</td>
                    <td
                      className={`py-2 px-3 font-semibold capitalize ${
                        r.predicted_sentiment === 'positive'
                          ? 'text-[#0D9488]'
                          : r.predicted_sentiment === 'negative'
                            ? 'text-[#DC2626]'
                            : 'text-[#D97706]'
                      }`}
                    >
                      {r.predicted_sentiment}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#64748B] whitespace-nowrap">{r.review_date}</td>
                    <td className="py-2 px-3 text-[#334155]">{r.review_text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardShell>

      {/* Expandable Model Evaluation & Limitations JSON */}
      <details className="bi-card px-5 py-3.5 text-xs">
        <summary className="font-display font-bold text-[13px] text-[#0A1329] cursor-pointer">
          Model evaluation &amp; limitations JSON
        </summary>
        <pre className="mt-3 bg-[#0A1329] text-slate-100 p-4 rounded-lg font-mono text-[11px] overflow-x-auto leading-relaxed">
          {JSON.stringify(
            uploaded.reviewModelMetricsRaw ?? {
              note: 'Upload review_sentiment_metrics.json in System & Data to view test accuracy and Macro F1.',
              model: REVIEW_ANALYTICS_SUMMARY.model,
              limitations: REVIEW_ANALYTICS_SUMMARY.limitations,
            },
            null,
            2,
          )}
        </pre>
      </details>
    </div>
  );
}
