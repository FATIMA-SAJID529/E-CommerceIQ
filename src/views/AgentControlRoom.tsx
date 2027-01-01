import React from 'react';
import {
  CardShell,
  fmtNumber,
  PageHeader,
  SigKpiCard,
  statusTone,
} from '../components/BiCharts.tsx';
import type { AssistantLastResult } from './AiAssistant.tsx';

export interface AgentLogDoc {
  id: string;
  question: string;
  status: string;
  specialists: string[];
  pipeline: string[];
  durationMs: number;
  summary: string;
  createdAtMs: number;
}

const AGENT_DEFS = [
  { id: 'router', label: 'Router Agent', desc: 'Routes English questions to specialists.' },
  { id: 'sql_analyst', label: 'SQL Analyst Agent', desc: 'Runs read-only allowlisted Spark SQL.' },
  { id: 'insight', label: 'Insight Agent', desc: 'Interprets structured quantitative evidence.' },
  { id: 'review_rag', label: 'Review RAG Agent', desc: 'Retrieves grounded customer reviews.' },
  { id: 'validator', label: 'Validator Agent', desc: 'Checks evidence coverage & limitations.' },
  { id: 'report', label: 'Report Agent', desc: 'Compiles the executive markdown report.' },
];

interface AgentControlRoomProps {
  logs: AgentLogDoc[];
  lastResult: AssistantLastResult | null;
  onNavigate: (tab: string) => void;
}

export function AgentControlRoom({ logs, lastResult, onNavigate }: AgentControlRoomProps) {
  const statuses = AGENT_DEFS.map((a) => {
    const found = lastResult?.stages.find((s) => s.agent === a.id);
    return {
      ...a,
      status: found?.status ?? (lastResult ? 'skipped' : 'idle'),
      detail: found?.detail ?? a.desc,
    };
  });

  const executed = lastResult
    ? statuses.filter((s) => statusTone(s.status) !== 'mute').length
    : 0;
  const errorCount = lastResult
    ? statuses.filter((s) => statusTone(s.status) === 'bad').length
    : logs.filter((l) => l.status === 'error').length;
  const trail = lastResult
    ? lastResult.stages.filter((s) => s.status !== 'skipped').map((s) => s.agent)
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI Intelligence"
        title="Agent Control Room"
        subtitle="Inspect the latest six-agent workflow execution, routing path, specialist verdicts, and error envelope."
        badge="Execution Trace"
      />

      {/* ALL 3 KPIs ALWAYS SHOWN */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <SigKpiCard
          label="Agents Executed"
          value={`${executed} / 6`}
          sub="Selected by router"
          tone="cobalt"
          bar={executed / 6}
        />
        <SigKpiCard
          label="Execution Time"
          value={lastResult ? `${(lastResult.durationMs / 1000).toFixed(1)}s` : '—'}
          sub="End to end"
          tone="navy"
        />
        <SigKpiCard
          label="Errors Reported"
          value={fmtNumber(errorCount)}
          sub="Workflow errors"
          tone={errorCount > 0 ? 'rose' : 'teal'}
        />
      </div>

      {!lastResult && (
        <div className="bi-card p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
          <span>
            No workflow executed in this session yet. Run a question in the AI Business Assistant to inspect live agent traces.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0A1329] rounded-md hover:bg-[#1E5BF0] cursor-pointer whitespace-nowrap"
          >
            Open AI Business Assistant
          </button>
        </div>
      )}

      {/* Midnight route bar */}
      {trail.length > 0 && (
        <div className="bg-[#0A1329] text-slate-50 rounded-[10px] px-4 py-3 font-mono text-[12.5px] font-medium flex flex-wrap items-center gap-2">
          {trail.map((node, idx) => (
            <React.Fragment key={`${node}-${idx}`}>
              <span>{node}</span>
              {idx < trail.length - 1 && <span className="text-[#60A5FA]">→</span>}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* 6-Agent Node Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {statuses.map((node, idx) => {
          const tone = statusTone(node.status);
          const borderCls =
            tone === 'good'
              ? 'border-[#A7F3D0] bg-white'
              : tone === 'warn'
                ? 'border-[#FDE68A] bg-white'
                : tone === 'bad'
                  ? 'border-[#FECACA] bg-white'
                  : 'border-slate-200 bg-[#F8FAFD] opacity-80';
          const textCls =
            tone === 'good'
              ? 'text-[#059669]'
              : tone === 'warn'
                ? 'text-[#B45309]'
                : tone === 'bad'
                  ? 'text-[#B91C1C]'
                  : 'text-[#64748B]';
          return (
            <div key={node.id} className={`rounded-[12px] border p-4 min-h-[126px] flex flex-col justify-between ${borderCls}`}>
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-semibold">
                  <span className="text-[#64748B]">0{idx + 1}</span>
                  <span className={textCls}>{node.status}</span>
                </div>
                <div className="font-display text-[14.5px] font-bold text-[#0A1329] mt-2">{node.label}</div>
                <p className="text-[12px] text-[#64748B] mt-1 leading-relaxed">{node.detail}</p>
              </div>
            </div>
          );
        })}
      </div>

      {lastResult && (
        <details className="bi-card px-5 py-3.5 text-xs">
          <summary className="font-display font-bold text-[13px] text-[#0A1329] cursor-pointer">
            Router decision
          </summary>
          <pre className="mt-3 bg-[#0A1329] text-slate-100 p-4 rounded-lg font-mono text-[11px] overflow-x-auto">
            {JSON.stringify(
              {
                question: lastResult.question,
                specialists: lastResult.specialists,
                referencedDatasets: lastResult.referencedDatasets,
                provenanceNotes: lastResult.provenanceNotes,
              },
              null,
              2,
            )}
          </pre>
        </details>
      )}

      {/* Compact Execution Log History from Firestore */}
      {logs.length > 0 && (
        <CardShell title="Persisted Execution History" subtitle="Live Firestore /agentLogs" tag={`${logs.length} runs`}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-[#64748B]">
                  <th className="py-2 px-3">Question</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Specialists</th>
                  <th className="py-2 px-3 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-[#0A1329] max-w-xs truncate">{log.question}</td>
                    <td
                      className={`py-2 px-3 font-mono font-semibold capitalize ${
                        log.status === 'error'
                          ? 'text-[#B91C1C]'
                          : log.status === 'completed'
                            ? 'text-[#059669]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {log.status}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#64748B]">{log.specialists.join(', ')}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[#64748B]">{log.durationMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardShell>
      )}
    </div>
  );
}
