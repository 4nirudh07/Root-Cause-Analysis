import React from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

export function Badge({ tone = 'neutral', children }) {
  const styles = {
    cause: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    confounded: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    neutral: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300',
    good: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
        styles[tone] || styles.neutral
      }`}
    >
      {children}
    </span>
  );
}

export function SupportBadge({ label, confounded = false }) {
  if (confounded) return <Badge tone="confounded">Confounded</Badge>;
  if (label === 'plausible cause') return <Badge tone="cause">Plausible cause</Badge>;
  if (label === 'protective') return <Badge tone="good">Below average</Badge>;
  return <Badge tone="neutral">Insufficient evidence</Badge>;
}

/** Smooth log-scale confidence interval whisker plot vs OR = 1.0 */
export function CIPlot({ or, ciLow, ciHigh, supported, width = 96, height = 20 }) {
  const minVal = 0.25;
  const maxVal = 12;
  const pad = 6;
  const span = width - pad * 2;
  const toX = (v) => {
    const c = Math.max(minVal, Math.min(maxVal, v || 1));
    return pad + ((Math.log(c) - Math.log(minVal)) / (Math.log(maxVal) - Math.log(minVal))) * span;
  };
  const nullX = toX(1);
  const loX = toX(ciLow);
  const hiX = toX(ciHigh);
  const ptX = toX(or);
  const cy = height / 2;
  const color = supported ? '#DC2626' : '#9CA3AF';

  return (
    <svg width={width} height={height} className="overflow-visible shrink-0">
      <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
      <line x1={nullX} y1={3} x2={nullX} y2={height - 3} stroke="currentColor" strokeOpacity="0.32" strokeWidth="1" strokeDasharray="2 2" />
      <line x1={loX} y1={cy} x2={hiX} y2={cy} stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx={ptX} cy={cy} r="3" fill={color} />
    </svg>
  );
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-24 text-neutral-500 dark:text-neutral-400">
      <Loader2 className="h-4 w-4 animate-spin" />
      <span className="text-sm">{message}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="surface p-6 max-w-lg mx-auto my-8">
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold">Something went wrong</h3>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">{message}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="mt-3 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-3.5 py-1.5 text-xs font-medium hover:opacity-90 transition"
            >
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description }) {
  return (
    <div className="surface p-12 text-center">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1 max-w-sm mx-auto">
        {description}
      </p>
    </div>
  );
}
