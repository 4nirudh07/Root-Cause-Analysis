import React from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

export function SimulatedStamp() {
  return (
    <span
      className="inline-flex items-center gap-1.5 border border-[#E5C07B] dark:border-[#785116] bg-ochre-soft dark:bg-ochre-dark-soft px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ochre dark:text-ochre-dark rounded-[3px] whitespace-nowrap"
      title="All manufacturing records in RootTrace are synthetically generated."
    >
      <span className="h-1.5 w-1.5 bg-ochre dark:bg-ochre-dark rounded-full" />
      Simulated Data
    </span>
  );
}

export function StatusTag({ status }) {
  const map = {
    'plausible cause': {
      text: 'Plausible cause',
      dot: 'bg-signal dark:bg-signal-dark',
      cls: 'border-[#F3C6C6] bg-signal-soft text-signal-hover dark:border-[#632629] dark:bg-signal-dark-soft dark:text-signal-dark',
    },
    confounded: {
      text: 'Confounded',
      dot: 'bg-ochre dark:bg-ochre-dark',
      cls: 'border-[#EBD09B] bg-ochre-soft text-ochre dark:border-[#6E4912] dark:bg-ochre-dark-soft dark:text-ochre-dark',
    },
    'insufficient evidence': {
      text: 'Insufficient ev.',
      dot: 'bg-ink-muted',
      cls: 'border-line-light bg-surface-subtle text-ink-secondary dark:border-line-dark-strong dark:bg-surface-dark-subtle dark:text-ink-dark-secondary',
    },
    protective: {
      text: 'Below avg',
      dot: 'bg-pass dark:bg-pass-dark',
      cls: 'border-[#B7DFC7] bg-pass-soft text-pass dark:border-[#1E5236] dark:bg-pass-dark-soft dark:text-pass-dark',
    },
  };
  const cfg = map[status] || map['insufficient evidence'];
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-[2px] text-[10px] font-semibold uppercase tracking-[0.05em] rounded-[3px] whitespace-nowrap ${cfg.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      {cfg.text}
    </span>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
      <div className="min-w-0">
        {eyebrow && <div className="section-label text-accent dark:text-accent-dark">{eyebrow}</div>}
        <h1 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-ink-primary dark:text-ink-dark-primary mt-0.5 leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-[13px] text-ink-secondary dark:text-ink-dark-secondary mt-1 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, right }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="section-label">{eyebrow}</div>}
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink-primary dark:text-ink-dark-primary mt-0.5">
          {title}
        </h2>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function KpiTile({ label, value, sub, tone = 'default', className = '' }) {
  const toneCls = {
    default: 'text-ink-primary dark:text-ink-dark-primary',
    accent: 'text-accent dark:text-accent-dark',
    signal: 'text-signal dark:text-signal-dark',
    amber: 'text-ochre dark:text-ochre-dark',
    pass: 'text-pass dark:text-pass-dark',
  }[tone];

  return (
    <div className={`px-4 py-4 sm:px-5 ${className}`}>
      <div className="section-label">{label}</div>
      <div
        className={`text-[26px] leading-none font-bold tracking-[-0.03em] tabular mt-2.5 ${toneCls}`}
      >
        {value}
      </div>
      {sub && (
        <div className="text-[11.5px] text-ink-muted dark:text-ink-dark-secondary mt-2 tabular truncate">
          {sub}
        </div>
      )}
    </div>
  );
}

/**
 * Compact SVG log-scale forest plot for odds ratio + 95% bootstrap CI.
 * Null line is drawn at OR = 1.0.
 */
export function MiniForestPlot({ or, ciLow, ciHigh, supported, width = 112, height = 22 }) {
  const minVal = 0.25;
  const maxVal = 12;
  const pad = 6;
  const span = width - pad * 2;
  const toX = (v) => {
    const c = Math.max(minVal, Math.min(maxVal, v || 1));
    return pad + ((Math.log(c) - Math.log(minVal)) / (Math.log(maxVal) - Math.log(minVal))) * span;
  };
  const nullX = toX(1.0);
  const loX = toX(ciLow);
  const hiX = toX(ciHigh);
  const ptX = toX(or);
  const cy = height / 2;
  const stroke = supported ? '#C82829' : '#64748B';

  return (
    <svg
      width={width}
      height={height}
      className="overflow-visible shrink-0"
      aria-label={`OR ${or} CI ${ciLow} to ${ciHigh}`}
    >
      <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
      <line
        x1={nullX}
        y1={2}
        x2={nullX}
        y2={height - 2}
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1"
        strokeDasharray="2,2"
      />
      <line x1={loX} y1={cy} x2={hiX} y2={cy} stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      <line x1={loX} y1={cy - 4} x2={loX} y2={cy + 4} stroke={stroke} strokeWidth="1.4" />
      <line x1={hiX} y1={cy - 4} x2={hiX} y2={cy + 4} stroke={stroke} strokeWidth="1.4" />
      <circle cx={ptX} cy={cy} r="3" fill={stroke} />
    </svg>
  );
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="pane py-20 px-6 flex flex-col items-center justify-center gap-3 text-ink-secondary dark:text-ink-dark-secondary">
      <Loader2 className="h-5 w-5 animate-spin text-accent dark:text-accent-dark" />
      <span className="text-[12.5px] font-medium">{message}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry, retryLabel = 'Retry' }) {
  return (
    <div className="pane p-6 border-l-[3px] border-l-signal dark:border-l-signal-dark">
      <div className="flex items-start gap-3">
        <AlertCircle className="h-4 w-4 text-signal dark:text-signal-dark mt-0.5 shrink-0" />
        <div className="space-y-2 min-w-0">
          <div className="text-[14px] font-semibold text-ink-primary dark:text-ink-dark-primary">
            Unable to complete request
          </div>
          <p className="font-mono text-[12px] text-ink-secondary dark:text-ink-dark-secondary break-words">
            {message}
          </p>
          {onRetry && (
            <button onClick={onRetry} className="rt-btn-secondary mt-1">
              {retryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="pane p-12 text-center">
      <div className="text-[14px] font-semibold text-ink-primary dark:text-ink-dark-primary">
        {title}
      </div>
      <p className="text-[12.5px] text-ink-secondary dark:text-ink-dark-secondary mt-1.5 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
