import React from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  subtext: string;
  tone?: 'default' | 'positive' | 'negative' | 'accent';
}

export function KpiCard({ label, value, subtext, tone = 'default' }: KpiCardProps) {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'negative'
        ? 'text-rose-700'
        : tone === 'accent'
          ? 'text-amber-700'
          : 'text-slate-900';

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col justify-between min-w-0">
      <div className="text-xs font-medium text-slate-500 truncate">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums font-mono ${toneClass}`}>
        {value}
      </div>
      <div className="mt-1.5 text-xs text-slate-500 truncate">{subtext}</div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-6 py-10 text-center">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
