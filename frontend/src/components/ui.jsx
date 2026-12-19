import React from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

export function SimulatedStamp() {
  return (
    <span
      className="inline-flex items-center gap-1.5 border border-[#C99B58] dark:border-[#7A5622] bg-[#FAF4EA] dark:bg-[#231B0E] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8C500A] dark:text-[#E0A95B] rounded-[2px] whitespace-nowrap"
      title="All manufacturing records in RootTrace are synthetically generated."
    >
      <span className="h-1.5 w-1.5 bg-[#9E5E0E] dark:bg-[#E0A95B] rounded-[1px]" />
      SIMULATED DATA
    </span>
  );
}

export function StatusTag({ status }) {
  const map = {
    'plausible cause': {
      text: 'Plausible cause',
      cls: 'border-[#E6B8B3] bg-[#FBF1F0] text-[#A82A20] dark:border-[#5E2420] dark:bg-[#261211] dark:text-[#EF8C84]',
    },
    confounded: {
      text: 'Confounded',
      cls: 'border-[#E2C9A2] bg-[#FAF4EA] text-[#8C500A] dark:border-[#5E421B] dark:bg-[#231B0E] dark:text-[#E0A95B]',
    },
    'insufficient evidence': {
      text: 'Insufficient ev.',
      cls: 'border-[#DCDCD6] bg-[#F4F4F0] text-[#5C626B] dark:border-[#30353D] dark:bg-[#1C2025] dark:text-[#98A0AB]',
    },
    protective: {
      text: 'Below avg',
      cls: 'border-[#B8D7C7] bg-[#EEF6F1] text-[#1D6B44] dark:border-[#214D36] dark:bg-[#0F2419] dark:text-[#6CC094]',
    },
  };
  const cfg = map[status] || map['insufficient evidence'];
  return (
    <span
      className={`inline-flex items-center border px-1.5 py-[1px] font-mono text-[10px] font-medium uppercase tracking-[0.04em] rounded-[2px] whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.text}
    </span>
  );
}

/**
 * Compact SVG log-scale forest plot for odds ratio + 95% bootstrap CI.
 * Null line is drawn at OR = 1.0.
 */
export function MiniForestPlot({ or, ciLow, ciHigh, supported, width = 104, height = 20 }) {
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
  const stroke = supported ? '#C2362B' : '#7A818B';

  return (
    <svg width={width} height={height} className="overflow-visible shrink-0" aria-label={`OR ${or} CI ${ciLow} to ${ciHigh}`}>
      <line x1={pad} y1={cy} x2={width - pad} y2={cy} stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
      <line x1={nullX} y1={2} x2={nullX} y2={height - 2} stroke="currentColor" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="2,2" />
      <line x1={loX} y1={cy} x2={hiX} y2={cy} stroke={stroke} strokeWidth="2" />
      <line x1={loX} y1={cy - 3.5} x2={loX} y2={cy + 3.5} stroke={stroke} strokeWidth="1.2" />
      <line x1={hiX} y1={cy - 3.5} x2={hiX} y2={cy + 3.5} stroke={stroke} strokeWidth="1.2" />
      <rect x={ptX - 2.5} y={cy - 2.5} width="5" height="5" fill={stroke} />
    </svg>
  );
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-24 text-[#6B7078] dark:text-[#8A919C]">
      <Loader2 className="h-4 w-4 animate-spin text-[#0E6B6B]" />
      <span className="font-mono text-xs">{message}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="pane p-6 border-l-2 border-l-[#C2362B]">
      <div className="flex items-start gap-3">
        <AlertCircle className="h-4 w-4 text-[#C2362B] mt-0.5 shrink-0" />
        <div className="space-y-2">
          <div className="text-sm font-semibold">Request failed</div>
          <p className="font-mono text-xs text-[#5C626B] dark:text-[#98A0AB]">{message}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="mt-1 border border-[#14171A] dark:border-[#EAECEF] px-3 py-1 font-mono text-xs font-medium hover:bg-[#14171A] hover:text-white dark:hover:bg-[#EAECEF] dark:hover:text-[#0D0F11] rounded-[2px] transition"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="pane p-10 text-center">
      <div className="text-sm font-semibold">{title}</div>
      <p className="text-xs text-[#6B7078] dark:text-[#8A919C] mt-1 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
