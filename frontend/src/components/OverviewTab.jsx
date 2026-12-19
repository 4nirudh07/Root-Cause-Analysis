import React, { useMemo } from 'react';
import { ArrowRight, GitBranch, Link2, ShieldAlert } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtPct } from '../api';
import { DEFECT_TYPE_COLORS, getChartTheme } from '../theme';
import { CollapsibleMath, PageHeader, SectionTitle } from './ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtShortDate(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (Number.isNaN(m) || Number.isNaN(d) || !MONTHS[m]) return isoDate;
  return `${MONTHS[m]} ${d}`;
}

export default function OverviewTab({
  overview,
  scenario,
  isDark,
  onRunInvestigation,
  onOpenLineage,
}) {
  const { kpis, coverage, defect_trend = [], defect_breakdown = [], confounder_preview = [] } = overview;
  const theme = getChartTheme(isDark);

  const trendData = useMemo(
    () =>
      defect_trend.map((d) => ({
        date: d.date,
        label: fmtShortDate(d.date),
        ratePct: Number((d.defect_rate * 100).toFixed(2)),
        cracks: d.cracks,
        defects: d.defects,
        units: d.units,
      })),
    [defect_trend]
  );

  // Pick one tick approximately every 7 days (always includes first date, avoids overlapping)
  const weeklyTicks = useMemo(() => {
    if (trendData.length === 0) return [];
    const step = trendData.length >= 14 ? 7 : Math.max(1, Math.round(trendData.length / 4));
    const chosen = [];
    for (let i = 0; i < trendData.length; i += step) {
      chosen.push(trendData[i].date);
    }
    const last = trendData[trendData.length - 1].date;
    const lastIdx = trendData.findIndex((d) => d.date === chosen[chosen.length - 1]);
    if (chosen.length > 0 && trendData.length - 1 - lastIdx >= 5) {
      chosen.push(last);
    }
    return chosen;
  }, [trendData]);

  // Identify the real peak defect spike from the actual dataset timeline
  const peakPoint = useMemo(() => {
    if (trendData.length === 0) return null;
    let best = trendData[0];
    for (const pt of trendData) {
      if (pt.ratePct > best.ratePct) best = pt;
    }
    return best;
  }, [trendData]);

  const baselinePct = Number((kpis.overall_defect_rate * 100).toFixed(2));
  const totalBreakdown = defect_breakdown.reduce((acc, r) => acc + r.count, 0) || 1;
  const crackSharePct = ((kpis.crack_defects / Math.max(1, kpis.total_defects)) * 100).toFixed(1);

  const shortCauseName = kpis.top_corrected_cause
    ? kpis.top_corrected_cause.replace(/ \(Supplier [A-Z]\)/, '')
    : null;

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Manufacturing Defect Overview"
        description="A unified view of inspected units across raw-material, furnace, and assembly quality logs."
        actions={
          <>
            <button type="button" onClick={onOpenLineage} className="rt-btn-secondary">
              <GitBranch className="h-4 w-4" />
              Open lineage
            </button>
            <button type="button" onClick={onRunInvestigation} className="rt-btn-primary">
              See investigation
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        }
      />

      {/* HIERARCHICAL KPI SECTION (1 Primary Hero + Secondary Row + Combined Status Strip) */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Primary Hero KPI: Defect Rate */}
          <div className="pane p-6 sm:p-7 lg:col-span-5 flex flex-col justify-between border-l-[4px] border-l-signal dark:border-l-signal-dark">
            <div className="text-[14px] font-semibold text-ink-secondary dark:text-ink-dark-secondary">
              Overall defect rate
            </div>
            <div className="text-[44px] sm:text-[50px] font-bold tracking-[-0.035em] leading-none text-signal dark:text-signal-dark mt-2 tabular">
              {fmtPct(kpis.overall_defect_rate, 2)}
            </div>
            <div className="text-[14.5px] text-ink-secondary dark:text-ink-dark-secondary mt-3 tabular">
              <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                {kpis.total_defects.toLocaleString()}
              </strong>{' '}
              defective out of{' '}
              <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                {kpis.total_units.toLocaleString()}
              </strong>{' '}
              inspected units
            </div>
          </div>

          {/* Secondary KPIs (quieter visual hierarchy) */}
          <div className="pane lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line-light dark:divide-line-dark">
            <div className="p-5 flex flex-col justify-center">
              <div className="text-[13px] font-medium text-ink-muted">Inspected units</div>
              <div className="text-[28px] font-bold tracking-[-0.025em] mt-1 tabular">
                {kpis.total_units.toLocaleString()}
              </div>
              <div className="text-[13.5px] text-ink-muted mt-1 tabular">
                {kpis.total_lots} lots · {kpis.total_heats} heats
              </div>
            </div>
            <div className="p-5 flex flex-col justify-center">
              <div className="text-[13px] font-medium text-ink-muted">Defective units</div>
              <div className="text-[28px] font-bold tracking-[-0.025em] mt-1 tabular">
                {kpis.total_defects.toLocaleString()}
              </div>
              <div className="text-[13.5px] text-ink-muted mt-1 tabular">
                {kpis.crack_defects.toLocaleString()} crack defects
              </div>
            </div>
            <div className="p-5 col-span-2 sm:col-span-1 flex flex-col justify-center">
              <div className="text-[13px] font-medium text-ink-muted">Crack share</div>
              <div className="text-[28px] font-bold tracking-[-0.025em] mt-1 tabular">
                {crackSharePct}%
              </div>
              <div className="text-[13.5px] text-ink-muted mt-1">
                Primary failure mode
              </div>
            </div>
          </div>
        </div>

        {/* Combined Compact Status Strip (Lineage coverage + Confounders flagged) */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 rounded-[6px] bg-surface-light/80 dark:bg-surface-dark/80 border border-line-light dark:border-line-dark text-[14px] text-ink-secondary dark:text-ink-dark-secondary">
          <span className="inline-flex items-center gap-2 tabular">
            <Link2 className="h-4 w-4 text-pass dark:text-pass-dark shrink-0" />
            <strong className="font-semibold text-pass dark:text-pass-dark">
              {kpis.pct_units_traced.toFixed(1)}%
            </strong>{' '}
            lineage coverage ({coverage.missing_heat_id_count} units missing heat_id)
          </span>
          <span className="hidden sm:inline text-line-strong dark:text-line-dark-strong">|</span>
          <span className="inline-flex items-center gap-2 tabular">
            <ShieldAlert className="h-4 w-4 text-ochre dark:text-ochre-dark shrink-0" />
            <strong className="font-semibold text-ochre dark:text-ochre-dark">
              {kpis.confounders_flagged}
            </strong>{' '}
            {kpis.confounders_flagged === 1 ? 'confounder flagged' : 'confounders flagged'}
          </span>
          {scenario?.scenario_id && (
            <>
              <span className="hidden sm:inline text-line-strong dark:text-line-dark-strong">|</span>
              <span className="text-[13.5px] text-ink-muted">
                Scenario <code className="font-mono">{scenario.scenario_id}</code> (seed{' '}
                <span className="tabular">{scenario.seed}</span>)
              </span>
            </>
          )}
        </div>
      </div>

      {/* Main Analytical Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Production Timeline */}
        <div className="pane p-5 sm:p-6 lg:col-span-8 flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-line-light dark:border-line-dark flex flex-wrap items-end justify-between gap-3">
              <SectionTitle
                title="Daily defect rate and crack volume"
                right={
                  peakPoint && (
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-signal-soft dark:bg-signal-dark-soft border border-[#F3C6C6] dark:border-[#632629] text-[13px] font-semibold text-signal-hover dark:text-signal-dark">
                      Peak {peakPoint.label}: {peakPoint.ratePct}%
                      {shortCauseName ? ` · ${shortCauseName}` : ''}
                    </span>
                  )
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 text-[13px] text-ink-secondary dark:text-ink-dark-secondary mt-3">
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-[2.5px] bg-signal dark:bg-signal-dark rounded-full inline-block" />
                Defect rate (%)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-[2px] bg-accent/25 dark:bg-accent-dark/30 border border-accent/45 inline-block" />
                Crack count
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 border-t-[1.5px] border-dashed border-ink-muted inline-block" />
                Average ({baselinePct}%)
              </span>
            </div>
          </div>

          <div className="h-[252px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 14, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid stroke={theme.grid} strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  ticks={weeklyTicks}
                  tickFormatter={fmtShortDate}
                  tick={{ fill: theme.tick, fontSize: 13 }}
                  axisLine={{ stroke: theme.axis }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  yAxisId="rate"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: theme.tick, fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis yAxisId="count" orientation="right" hide />
                <Tooltip
                  cursor={{ stroke: theme.tick, strokeOpacity: 0.28, strokeDasharray: '3 3' }}
                  contentStyle={theme.tooltipStyle}
                  labelStyle={theme.tooltipLabelStyle}
                  labelFormatter={fmtShortDate}
                  formatter={(v, name) =>
                    name === 'ratePct' ? [`${v}%`, 'Defect rate'] : [v, 'Crack defects']
                  }
                />
                <ReferenceLine
                  yAxisId="rate"
                  y={baselinePct}
                  stroke={theme.muted}
                  strokeDasharray="3 3"
                  strokeWidth={1.2}
                />
                {peakPoint && (
                  <ReferenceLine
                    yAxisId="rate"
                    x={peakPoint.date}
                    stroke={theme.signal}
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                  />
                )}
                <Bar
                  yAxisId="count"
                  dataKey="cracks"
                  fill={theme.accent}
                  fillOpacity={isDark ? 0.34 : 0.18}
                  radius={[2, 2, 0, 0]}
                  maxBarSize={18}
                />
                <Line
                  yAxisId="rate"
                  type="monotone"
                  dataKey="ratePct"
                  stroke={theme.signal}
                  strokeWidth={2.4}
                  dot={{ r: 2.8, fill: theme.signal, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: theme.signal, stroke: theme.surface, strokeWidth: 2 }}
                />
                {peakPoint && (
                  <ReferenceDot
                    yAxisId="rate"
                    x={peakPoint.date}
                    y={peakPoint.ratePct}
                    r={6}
                    fill={theme.signal}
                    stroke={theme.surface}
                    strokeWidth={2}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column: Failure Modes + Investigation Brief */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          <div className="pane p-5 sm:p-6">
            <div className="pb-3.5 border-b border-line-light dark:border-line-dark">
              <SectionTitle title="Defect breakdown" />
            </div>
            <div className="mt-4 space-y-4">
              {defect_breakdown.map((row) => {
                const share = (row.count / totalBreakdown) * 100;
                const color = DEFECT_TYPE_COLORS[row.type] || '#64748B';
                return (
                  <div key={row.type}>
                    <div className="flex items-baseline justify-between text-[14.5px] mb-1.5">
                      <span className="font-semibold text-ink-primary dark:text-ink-dark-primary capitalize">
                        {row.type.replace('_', ' ')}
                      </span>
                      <span className="text-[13.5px] tabular text-ink-secondary dark:text-ink-dark-secondary">
                        {row.count}{' '}
                        <span className="text-ink-muted">({share.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-[7px] w-full rounded-full bg-surface-subtle dark:bg-surface-dark-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${share}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pane p-5 sm:p-6 border-l-[4px] border-l-ochre dark:border-l-ochre-dark flex-1 flex flex-col justify-between gap-4">
            <div>
              <div className="text-[13px] font-semibold text-ochre dark:text-ochre-dark">
                Why naive rankings mislead
              </div>
              {confounder_preview.length > 0 ? (
                <p className="text-[14.5px] leading-relaxed text-ink-primary dark:text-ink-dark-primary mt-2">
                  {confounder_preview[0].message}
                </p>
              ) : (
                <p className="text-[14.5px] leading-relaxed text-ink-secondary dark:text-ink-dark-secondary mt-2">
                  Open the Investigation page to compare initial defect rankings against
                  confounder-adjusted results.
                </p>
              )}
            </div>
            <button type="button" onClick={onRunInvestigation} className="rt-btn-dark w-full">
              Explore the rank shift
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Data Ingestion Ledger */}
      <CollapsibleMath
        title="Show source data & join summary"
        subtitle={`${coverage.chronology_valid_pct}% chronology valid across 3 heterogeneous CSV logs`}
      >
        <div className="pane-flush">
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead className="rt-table-head">
                <tr>
                  <th className="text-left px-5 py-2.5">Source log</th>
                  <th className="text-left px-4 py-2.5">Records</th>
                  <th className="text-left px-4 py-2.5">Incoming timestamp</th>
                  <th className="text-left px-4 py-2.5">Join key handling</th>
                  <th className="text-right px-5 py-2.5">Normalizations</th>
                </tr>
              </thead>
              <tbody className="tabular">
                <tr className="rt-table-row">
                  <td className="px-5 py-3 font-mono font-semibold">raw_material.csv</td>
                  <td className="px-4 py-3">{coverage.total_lots} lots</td>
                  <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                    ISO 8601 UTC
                  </td>
                  <td className="px-4 py-3 text-ink-muted">—</td>
                  <td className="px-5 py-3 text-right">
                    {coverage.format_normalizations.raw_material_lot_ids}
                  </td>
                </tr>
                <tr className="rt-table-row">
                  <td className="px-5 py-3 font-mono font-semibold">furnace.csv</td>
                  <td className="px-4 py-3">{coverage.total_heats} heats</td>
                  <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                    DD/MM/YYYY HH:mm → UTC
                  </td>
                  <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                    1–2 lot_ids delimited by ;
                  </td>
                  <td className="px-5 py-3 text-right">
                    {coverage.format_normalizations.furnace_lot_ids}
                  </td>
                </tr>
                <tr className="rt-table-row">
                  <td className="px-5 py-3 font-mono font-semibold">assembly_qc.csv</td>
                  <td className="px-4 py-3">
                    {coverage.total_units.toLocaleString()} units{' '}
                    <span className="text-ink-muted">
                      ({coverage.units_traced_to_lot.toLocaleString()} traced)
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                    Unix epoch (s) → UTC
                  </td>
                  <td className="px-4 py-3 text-ochre dark:text-ochre-dark">
                    {coverage.missing_heat_id_count} missing heat_id ({coverage.missing_heat_id_pct}%)
                  </td>
                  <td className="px-5 py-3 text-right">
                    {coverage.format_normalizations.assembly_heat_ids}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </CollapsibleMath>
    </div>
  );
}
