import React from 'react';
import { ArrowRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtPct } from '../api';

const TYPE_COLOR = {
  crack: '#DC2626',
  warp: '#D97706',
  surface_pit: '#2563EB',
  tolerance: '#737373',
};

export default function OverviewTab({
  overview,
  scenario,
  isDark,
  onRunInvestigation,
  onOpenLineage,
}) {
  const { kpis, coverage, defect_trend, defect_breakdown, confounder_preview } = overview;
  const grid = isDark ? '#242833' : '#F1F1F1';
  const tick = isDark ? '#8B92A0' : '#737373';

  const trendData = defect_trend.map((d) => ({
    date: d.date.slice(5),
    ratePct: Number((d.defect_rate * 100).toFixed(2)),
    defects: d.defects,
    units: d.units,
  }));
  const meanPct = Number((kpis.overall_defect_rate * 100).toFixed(2));
  const totalDefects = defect_breakdown.reduce((acc, r) => acc + r.count, 0) || 1;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Defect overview</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {kpis.total_units.toLocaleString()} units across {kpis.total_lots} material lots and{' '}
            {kpis.total_heats} furnace heats · {scenario?.scenario_id} (seed {scenario?.seed})
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onOpenLineage}
            className="rounded-lg border border-[#E2E2E2] dark:border-[#2C313E] bg-white dark:bg-[#161920] px-3.5 py-2 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-[#1D212A] transition"
          >
            Trace a unit
          </button>
          <button
            onClick={onRunInvestigation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#111] px-4 py-2 text-sm font-medium hover:opacity-90 transition"
          >
            Run investigation
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Clean Open Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-5 border-y border-[#EAEAEA] dark:border-[#242833]">
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Defect rate</div>
          <div className="text-3xl font-semibold tracking-tight tabular mt-1">
            {fmtPct(kpis.overall_defect_rate, 2)}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 tabular">
            {kpis.total_defects.toLocaleString()} defective units
          </div>
        </div>
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Lineage traced</div>
          <div className="text-3xl font-semibold tracking-tight tabular mt-1">
            {kpis.pct_units_traced.toFixed(1)}%
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 tabular">
            {coverage.missing_heat_id_count} missing heat IDs
          </div>
        </div>
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Crack defects</div>
          <div className="text-3xl font-semibold tracking-tight tabular mt-1">
            {kpis.crack_defects.toLocaleString()}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 tabular">
            {((kpis.crack_defects / Math.max(1, kpis.total_defects)) * 100).toFixed(0)}% of failures
          </div>
        </div>
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Confounders flagged</div>
          <div className="text-3xl font-semibold tracking-tight tabular mt-1">
            {kpis.confounders_flagged}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 truncate">
            {kpis.top_corrected_cause || 'None detected'}
          </div>
        </div>
      </div>

      {/* Inline Finding Callout */}
      {confounder_preview && confounder_preview.length > 0 && (
        <div className="surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-[3px] border-l-amber-500">
          <div className="text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
            <span className="font-semibold text-amber-700 dark:text-amber-400 mr-1.5">
              Heads up:
            </span>
            {confounder_preview[0].message}
          </div>
          <button
            onClick={onRunInvestigation}
            className="shrink-0 text-sm font-medium text-neutral-900 dark:text-white underline underline-offset-4 hover:opacity-70 transition"
          >
            See why
          </button>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="surface p-6 lg:col-span-8">
          <div className="flex items-baseline justify-between mb-5">
            <div>
              <h2 className="text-[15px] font-semibold">Daily defect rate</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Average {meanPct}% across {trendData.length} production days
              </p>
            </div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="rtFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#DC2626" stopOpacity={0.14} />
                    <stop offset="100%" stopColor="#DC2626" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={grid} vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#161920' : '#FFFFFF',
                    borderColor: isDark ? '#2A2F3A' : '#E5E5E5',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                  }}
                  formatter={(v) => [`${v}%`, 'Defect rate']}
                />
                <ReferenceLine y={meanPct} stroke={isDark ? '#4B5563' : '#A3A3A3'} strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="ratePct"
                  stroke="#DC2626"
                  strokeWidth={2}
                  fill="url(#rtFill)"
                  activeDot={{ r: 4, fill: '#DC2626' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface p-6 lg:col-span-4 flex flex-col justify-between">
          <div>
            <h2 className="text-[15px] font-semibold">By defect type</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Share of all failed inspections
            </p>
            <div className="mt-6 space-y-4">
              {defect_breakdown.map((row) => {
                const share = (row.count / totalDefects) * 100;
                return (
                  <div key={row.type}>
                    <div className="flex items-baseline justify-between text-sm mb-1.5">
                      <span className="capitalize font-medium">{row.type.replace('_', ' ')}</span>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular">
                        {row.count} · {share.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${share}%`,
                          backgroundColor: TYPE_COLOR[row.type] || '#525252',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-5 mt-6 border-t border-[#F0F0F0] dark:border-[#242833] text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
            <div className="flex justify-between">
              <span>Logs joined</span>
              <span className="text-neutral-900 dark:text-neutral-100 font-medium">3 systems</span>
            </div>
            <div className="flex justify-between">
              <span>Timestamps valid</span>
              <span className="text-neutral-900 dark:text-neutral-100 font-medium tabular">
                {coverage.chronology_valid_pct}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>IDs cleaned</span>
              <span className="text-neutral-900 dark:text-neutral-100 font-medium tabular">
                {coverage.format_normalizations.furnace_lot_ids +
                  coverage.format_normalizations.assembly_heat_ids}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Source Logs Summary */}
      <div className="surface overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F0F0F0] dark:border-[#242833]">
          <h2 className="text-[15px] font-semibold">Connected source logs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400 border-b border-[#F0F0F0] dark:border-[#242833]">
                <th className="px-6 py-3 font-medium">File</th>
                <th className="px-4 py-3 font-medium">Rows</th>
                <th className="px-4 py-3 font-medium">Original timestamp</th>
                <th className="px-6 py-3 font-medium text-right">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
              <tr>
                <td className="px-6 py-3 font-mono text-xs">raw_material.csv</td>
                <td className="px-4 py-3 tabular">{coverage.total_lots} lots</td>
                <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400">ISO 8601 UTC</td>
                <td className="px-6 py-3 text-right text-neutral-500 dark:text-neutral-400">
                  Supplier &amp; moisture properties
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3 font-mono text-xs">furnace.csv</td>
                <td className="px-4 py-3 tabular">{coverage.total_heats} heats</td>
                <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400">DD/MM/YYYY HH:mm</td>
                <td className="px-6 py-3 text-right text-neutral-500 dark:text-neutral-400">
                  {coverage.format_normalizations.furnace_lot_ids} lot lists cleaned
                </td>
              </tr>
              <tr>
                <td className="px-6 py-3 font-mono text-xs">assembly_qc.csv</td>
                <td className="px-4 py-3 tabular">{coverage.total_units.toLocaleString()} units</td>
                <td className="px-4 py-3 text-neutral-500 dark:text-neutral-400">Unix epoch</td>
                <td className="px-6 py-3 text-right text-neutral-500 dark:text-neutral-400">
                  {coverage.missing_heat_id_count} missing heat IDs ({coverage.missing_heat_id_pct}%)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
