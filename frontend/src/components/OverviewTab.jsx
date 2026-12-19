import React from 'react';
import { ArrowRight, GitBranch } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtPct } from '../api';
import { DEFECT_TYPE_COLORS, getChartTheme } from '../theme';
import { KpiTile, PageHeader, SectionTitle } from './ui';

export default function OverviewTab({
  overview,
  scenario,
  isDark,
  onRunInvestigation,
  onOpenLineage,
}) {
  const { kpis, coverage, defect_trend = [], defect_breakdown = [], confounder_preview = [] } = overview;
  const theme = getChartTheme(isDark);

  const trendData = defect_trend.map((d) => ({
    date: d.date.slice(5),
    fullDate: d.date,
    ratePct: Number((d.defect_rate * 100).toFixed(2)),
    cracks: d.cracks,
    defects: d.defects,
    units: d.units,
  }));

  const baselinePct = Number((kpis.overall_defect_rate * 100).toFixed(2));
  const totalBreakdown = defect_breakdown.reduce((acc, r) => acc + r.count, 0) || 1;
  const crackSharePct = ((kpis.crack_defects / Math.max(1, kpis.total_defects)) * 100).toFixed(1);

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        eyebrow="01 · System Overview"
        title="Production Quality & Lineage Health"
        description="Unified telemetry reconciled across raw-material, furnace, and assembly QC logs."
        actions={
          <>
            <button onClick={onOpenLineage} className="rt-btn-secondary">
              <GitBranch className="h-3.5 w-3.5" />
              Trace lineage
            </button>
            <button onClick={onRunInvestigation} className="rt-btn-primary">
              Run investigation
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      />

      {/* Unified KPI Strip */}
      <div className="pane-flush grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-line-light dark:divide-line-dark">
        <KpiTile
          label="Inspected units"
          value={kpis.total_units.toLocaleString()}
          sub={`${kpis.total_lots} lots · ${kpis.total_heats} heats`}
        />
        <KpiTile
          label="Lineage coverage"
          value={`${kpis.pct_units_traced.toFixed(1)}%`}
          tone="pass"
          sub={`${coverage.missing_heat_id_count} missing heat_id (${coverage.missing_heat_id_pct}%)`}
        />
        <KpiTile
          label="Defect rate"
          value={fmtPct(kpis.overall_defect_rate, 2)}
          tone="signal"
          sub={`${kpis.total_defects.toLocaleString()} failed units`}
        />
        <KpiTile
          label="Crack share"
          value={`${crackSharePct}%`}
          sub={`${kpis.crack_defects.toLocaleString()} crack records`}
        />
        <KpiTile
          label="Confounders flagged"
          value={kpis.confounders_flagged}
          tone="amber"
          sub={`${scenario?.scenario_id || '—'} · seed ${scenario?.seed ?? '—'}`}
          className="col-span-2 md:col-span-1"
        />
      </div>

      {/* Main Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Production Timeline */}
        <div className="pane p-5 sm:p-6 lg:col-span-8 flex flex-col">
          <div className="pb-4 border-b border-line-light dark:border-line-dark flex flex-wrap items-end justify-between gap-3">
            <SectionTitle
              eyebrow="Production timeline"
              title="Daily defect rate (%) and crack count"
            />
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-ink-secondary dark:text-ink-dark-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-[2px] bg-signal dark:bg-signal-dark rounded-full inline-block" />
                Defect rate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-accent/25 dark:bg-accent-dark/30 border border-accent/40 dark:border-accent-dark/50 inline-block" />
                Cracks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 border-t border-dashed border-ink-muted inline-block" />
                Mean {baselinePct}%
              </span>
            </div>
          </div>

          <div className="h-[280px] mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 8, right: 6, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={theme.grid} strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: theme.tick, fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: theme.axis }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="rate"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: theme.tick, fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis yAxisId="count" orientation="right" hide />
                <Tooltip
                  cursor={{ stroke: theme.tick, strokeOpacity: 0.25, strokeDasharray: '3 3' }}
                  contentStyle={theme.tooltipStyle}
                  labelStyle={theme.tooltipLabelStyle}
                  formatter={(v, name) =>
                    name === 'ratePct' ? [`${v}%`, 'Defect rate'] : [v, 'Crack defects']
                  }
                />
                <ReferenceLine
                  yAxisId="rate"
                  y={baselinePct}
                  stroke={theme.muted}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <Bar
                  yAxisId="count"
                  dataKey="cracks"
                  fill={theme.accent}
                  fillOpacity={isDark ? 0.34 : 0.18}
                  radius={[2, 2, 0, 0]}
                  maxBarSize={16}
                />
                <Line
                  yAxisId="rate"
                  type="monotone"
                  dataKey="ratePct"
                  stroke={theme.signal}
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: theme.signal, strokeWidth: 0 }}
                  activeDot={{ r: 4.5, fill: theme.signal, stroke: theme.surface, strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column: Failure Modes + Diagnostic Brief */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          <div className="pane p-5 sm:p-6">
            <div className="pb-3.5 border-b border-line-light dark:border-line-dark">
              <SectionTitle eyebrow="Failure modes" title="Defect distribution" />
            </div>
            <div className="mt-4 space-y-4">
              {defect_breakdown.map((row) => {
                const share = (row.count / totalBreakdown) * 100;
                const color = DEFECT_TYPE_COLORS[row.type] || '#64748B';
                return (
                  <div key={row.type}>
                    <div className="flex items-baseline justify-between text-[12.5px] mb-1.5">
                      <span className="font-mono font-medium text-ink-primary dark:text-ink-dark-primary">
                        {row.type}
                      </span>
                      <span className="font-mono text-[11.5px] tabular text-ink-secondary dark:text-ink-dark-secondary">
                        {row.count}{' '}
                        <span className="text-ink-muted">({share.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-[6px] w-full rounded-full bg-surface-subtle dark:bg-surface-dark-subtle overflow-hidden">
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

          <div className="pane p-5 sm:p-6 border-l-[3px] border-l-ochre dark:border-l-ochre-dark flex-1 flex flex-col justify-between gap-5">
            <div>
              <div className="section-label text-ochre dark:text-ochre-dark">
                Preliminary diagnostic
              </div>
              {confounder_preview.length > 0 ? (
                <p className="text-[13px] leading-relaxed text-ink-primary dark:text-ink-dark-primary mt-2.5">
                  {confounder_preview[0].message}
                </p>
              ) : (
                <p className="text-[13px] leading-relaxed text-ink-secondary dark:text-ink-dark-secondary mt-2.5">
                  Compare unadjusted univariate defect rates against joint L2-regularized
                  logistic regression to check for routing confounders and decoys.
                </p>
              )}

              {(kpis.top_naive_suspect || kpis.top_corrected_cause) && (
                <dl className="mt-4 pt-3.5 border-t border-line-light dark:border-line-dark space-y-1.5 text-[12px]">
                  {kpis.top_naive_suspect && (
                    <div className="flex items-baseline justify-between gap-2">
                      <dt className="text-ink-muted dark:text-ink-dark-secondary shrink-0">
                        Top naive suspect
                      </dt>
                      <dd className="font-mono text-[11px] text-ochre dark:text-ochre-dark font-medium truncate text-right">
                        {kpis.top_naive_suspect}
                      </dd>
                    </div>
                  )}
                  {kpis.top_corrected_cause && (
                    <div className="flex items-baseline justify-between gap-2">
                      <dt className="text-ink-muted dark:text-ink-dark-secondary shrink-0">
                        Top corrected cause
                      </dt>
                      <dd className="font-mono text-[11px] text-signal dark:text-signal-dark font-medium truncate text-right">
                        {kpis.top_corrected_cause}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-line-light dark:border-line-dark">
              <button onClick={onRunInvestigation} className="rt-btn-dark">
                Inspect ranking
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={onOpenLineage}
                className="text-[12px] font-medium text-accent dark:text-accent-dark hover:underline"
              >
                Trace unit lineage →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Data Ingestion & Normalization Ledger */}
      <div className="pane-flush">
        <div className="px-5 sm:px-6 py-4 border-b border-line-light dark:border-line-dark flex flex-wrap items-center justify-between gap-3">
          <SectionTitle
            eyebrow="Cross-system join ledger"
            title="Source schemas reconciled to UTC unit-level table"
          />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-pass-soft dark:bg-pass-dark-soft text-pass dark:text-pass-dark font-mono text-[11px] font-medium tabular">
            {coverage.chronology_valid_pct}% chronology valid (received ≤ heat ≤ assembly)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="rt-table-head">
              <tr>
                <th className="text-left px-5 sm:px-6 py-2.5">Source log</th>
                <th className="text-left px-4 py-2.5">Records</th>
                <th className="text-left px-4 py-2.5">Incoming timestamp</th>
                <th className="text-left px-4 py-2.5">Join key handling</th>
                <th className="text-right px-5 sm:px-6 py-2.5">Normalizations</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[12px] tabular">
              <tr className="rt-table-row">
                <td className="px-5 sm:px-6 py-3 font-semibold text-ink-primary dark:text-ink-dark-primary">
                  raw_material.csv
                </td>
                <td className="px-4 py-3">{coverage.total_lots} lots</td>
                <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                  ISO 8601 UTC
                </td>
                <td className="px-4 py-3 text-ink-muted">—</td>
                <td className="px-5 sm:px-6 py-3 text-right">
                  {coverage.format_normalizations.raw_material_lot_ids}
                </td>
              </tr>
              <tr className="rt-table-row">
                <td className="px-5 sm:px-6 py-3 font-semibold text-ink-primary dark:text-ink-dark-primary">
                  furnace.csv
                </td>
                <td className="px-4 py-3">{coverage.total_heats} heats</td>
                <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                  DD/MM/YYYY HH:mm → UTC
                </td>
                <td className="px-4 py-3 text-ink-secondary dark:text-ink-dark-secondary">
                  1–2 lot_ids delimited by ;
                </td>
                <td className="px-5 sm:px-6 py-3 text-right">
                  {coverage.format_normalizations.furnace_lot_ids}
                  {coverage.format_normalizations.furnace_heat_ids > 0 && (
                    <span className="text-ink-muted ml-1">
                      (+{coverage.format_normalizations.furnace_heat_ids} heat)
                    </span>
                  )}
                </td>
              </tr>
              <tr className="rt-table-row">
                <td className="px-5 sm:px-6 py-3 font-semibold text-ink-primary dark:text-ink-dark-primary">
                  assembly_qc.csv
                </td>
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
                  {coverage.unmatched_heat_id_count > 0 && (
                    <span className="ml-1.5">· {coverage.unmatched_heat_id_count} unmatched</span>
                  )}
                </td>
                <td className="px-5 sm:px-6 py-3 text-right">
                  {coverage.format_normalizations.assembly_heat_ids}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
