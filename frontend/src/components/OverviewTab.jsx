import React from 'react';
import { ArrowRight } from 'lucide-react';
import {
  CartesianGrid,
  ComposedChart,
  Bar,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtPct } from '../api';

const TYPE_COLOR = {
  crack: '#C2362B',
  warp: '#9E5E0E',
  surface_pit: '#0E6B6B',
  tolerance: '#7A818B',
};

export default function OverviewTab({
  overview,
  scenario,
  isDark,
  onRunInvestigation,
  onOpenLineage,
}) {
  const { kpis, coverage, defect_trend, defect_breakdown, confounder_preview } = overview;
  const grid = isDark ? '#22262C' : '#ECECE7';
  const tick = isDark ? '#7E8590' : '#6B7078';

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

  return (
    <div className="space-y-5 animate-view-enter">
      {/* Compact Telemetry KPI Strip (single divided rule, no card soup) */}
      <div className="pane grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#DFDFD9] dark:divide-[#25292F]">
        <div className="p-4">
          <div className="section-label">Inspected units</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 tracking-tight">
            {kpis.total_units.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#6B7078] dark:text-[#8A919C] mt-1 tabular">
            {kpis.total_lots} lots · {kpis.total_heats} heats
          </div>
        </div>
        <div className="p-4">
          <div className="section-label">Lineage coverage</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 tracking-tight text-[#1D6B44] dark:text-[#6CC094]">
            {kpis.pct_units_traced.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#6B7078] dark:text-[#8A919C] mt-1 tabular">
            {coverage.missing_heat_id_count} missing heat_id ({coverage.missing_heat_id_pct}%)
          </div>
        </div>
        <div className="p-4">
          <div className="section-label">Defect rate</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 tracking-tight text-[#C2362B] dark:text-[#EF8C84]">
            {fmtPct(kpis.overall_defect_rate, 2)}
          </div>
          <div className="text-[11px] text-[#6B7078] dark:text-[#8A919C] mt-1 tabular">
            {kpis.total_defects.toLocaleString()} failed units
          </div>
        </div>
        <div className="p-4">
          <div className="section-label">Crack share</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 tracking-tight">
            {((kpis.crack_defects / Math.max(1, kpis.total_defects)) * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#6B7078] dark:text-[#8A919C] mt-1 tabular">
            {kpis.crack_defects.toLocaleString()} crack records
          </div>
        </div>
        <div className="p-4 col-span-2 md:col-span-1">
          <div className="section-label">Confounders flagged</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 tracking-tight text-[#9E5E0E] dark:text-[#E0A95B]">
            {kpis.confounders_flagged}
          </div>
          <div className="text-[11px] text-[#6B7078] dark:text-[#8A919C] mt-1 truncate">
            {scenario?.scenario_id} · seed {scenario?.seed}
          </div>
        </div>
      </div>

      {/* Main Analytical Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Defect Rate & Crack Volume */}
        <div className="pane p-5 lg:col-span-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#ECECE7] dark:border-[#20242A]">
            <div>
              <div className="section-label">Production timeline</div>
              <h2 className="text-[15px] font-semibold mt-0.5">
                Daily defect rate (%) and crack count
              </h2>
            </div>
            <div className="flex items-center gap-4 font-mono text-[10px] text-[#6B7078] dark:text-[#8A919C]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-[2px] bg-[#C2362B] inline-block" /> Rate %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#0E6B6B]/25 border border-[#0E6B6B]/40 inline-block" /> Cracks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t border-dashed border-[#7A818B] inline-block" /> Mean {baselinePct}%
              </span>
            </div>
          </div>

          <div className="h-[268px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={grid} strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: tick, fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: grid }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="rate"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: tick, fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="count"
                  orientation="right"
                  hide
                />
                <Tooltip
                  cursor={{ stroke: tick, strokeOpacity: 0.25, strokeDasharray: '3 3' }}
                  contentStyle={{
                    backgroundColor: isDark ? '#131619' : '#FFFFFF',
                    border: `1px solid ${isDark ? '#2C3138' : '#D4D4CE'}`,
                    borderRadius: '3px',
                    boxShadow: 'none',
                    fontFamily: 'IBM Plex Mono',
                    fontSize: '11px',
                  }}
                  formatter={(v, name) =>
                    name === 'ratePct' ? [`${v}%`, 'Defect rate'] : [v, 'Cracks']
                  }
                />
                <ReferenceLine
                  yAxisId="rate"
                  y={baselinePct}
                  stroke={isDark ? '#646A73' : '#8A9099'}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <Bar
                  yAxisId="count"
                  dataKey="cracks"
                  fill="#0E6B6B"
                  fillOpacity={isDark ? 0.35 : 0.2}
                  maxBarSize={14}
                />
                <Line
                  yAxisId="rate"
                  type="monotone"
                  dataKey="ratePct"
                  stroke="#C2362B"
                  strokeWidth={1.75}
                  dot={{ r: 2.2, fill: '#C2362B', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#C2362B' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column: Defect Mix + Finding Brief */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          <div className="pane p-5">
            <div className="pb-3 border-b border-[#ECECE7] dark:border-[#20242A]">
              <div className="section-label">Failure modes</div>
              <h2 className="text-[15px] font-semibold mt-0.5">Defect distribution</h2>
            </div>
            <div className="mt-4 space-y-3.5">
              {defect_breakdown.map((row) => {
                const share = (row.count / totalBreakdown) * 100;
                const color = TYPE_COLOR[row.type] || '#6B7078';
                return (
                  <div key={row.type}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-mono font-medium">{row.type}</span>
                      <span className="font-mono tabular text-[#5C626B] dark:text-[#98A0AB]">
                        {row.count} <span className="text-[#8A9099]">({share.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-[5px] w-full bg-[#F0F0EC] dark:bg-[#1E2228]">
                      <div
                        className="h-full transition-all duration-500"
                        style={{ width: `${share}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Editorial Confounder Brief */}
          <div className="pane p-5 border-l-2 border-l-[#9E5E0E] flex-1 flex flex-col justify-between">
            <div>
              <div className="section-label text-[#9E5E0E] dark:text-[#E0A95B]">
                Preliminary diagnostic
              </div>
              {confounder_preview && confounder_preview.length > 0 ? (
                <p className="text-[13px] leading-relaxed text-[#262A30] dark:text-[#D5D9DF] mt-2">
                  {confounder_preview[0].message}
                </p>
              ) : (
                <p className="text-[13px] leading-relaxed text-[#5C626B] dark:text-[#98A0AB] mt-2">
                  Compare unadjusted univariate defect rates against joint L2-regularized
                  logistic regression to check for routing confounders and decoys.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-5 pt-3 border-t border-[#ECECE7] dark:border-[#20242A]">
              <button
                onClick={onRunInvestigation}
                className="inline-flex items-center gap-1.5 bg-[#14171A] dark:bg-[#EAECEF] text-white dark:text-[#0D0F11] px-3.5 py-2 text-xs font-medium rounded-[3px] hover:opacity-90 transition"
              >
                Run investigation
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={onOpenLineage}
                className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#0E6B6B] dark:text-[#66B8B8] hover:underline"
              >
                Trace unit lineage →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Data Ingestion & Normalization Ledger */}
      <div className="pane overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#ECECE7] dark:border-[#20242A] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="section-label">Cross-system join ledger</div>
            <h2 className="text-[15px] font-semibold mt-0.5">
              Source schemas reconciled to UTC unit-level table
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#1D6B44] dark:text-[#6CC094] tabular">
            {coverage.chronology_valid_pct}% chronology valid (received ≤ heat ≤ assembly)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#ECECE7] dark:border-[#20242A] bg-[#FAF9F7] dark:bg-[#171A1E] font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B7078] dark:text-[#8A919C]">
                <th className="text-left px-5 py-2.5 font-medium">Source log</th>
                <th className="text-left px-4 py-2.5 font-medium">Records</th>
                <th className="text-left px-4 py-2.5 font-medium">Incoming timestamp</th>
                <th className="text-left px-4 py-2.5 font-medium">Join key quirks</th>
                <th className="text-right px-5 py-2.5 font-medium">Normalizations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228] font-mono tabular">
              <tr>
                <td className="px-5 py-2.5 font-medium">raw_material.csv</td>
                <td className="px-4 py-2.5">{coverage.total_lots} lots</td>
                <td className="px-4 py-2.5 text-[#5C626B] dark:text-[#98A0AB]">ISO 8601 UTC</td>
                <td className="px-4 py-2.5 text-[#5C626B] dark:text-[#98A0AB]">—</td>
                <td className="px-5 py-2.5 text-right">{coverage.format_normalizations.raw_material_lot_ids}</td>
              </tr>
              <tr>
                <td className="px-5 py-2.5 font-medium">furnace.csv</td>
                <td className="px-4 py-2.5">{coverage.total_heats} heats</td>
                <td className="px-4 py-2.5 text-[#5C626B] dark:text-[#98A0AB]">DD/MM/YYYY HH:mm → UTC</td>
                <td className="px-4 py-2.5 text-[#5C626B] dark:text-[#98A0AB]">1–2 lot_ids delimited by ;</td>
                <td className="px-5 py-2.5 text-right">{coverage.format_normalizations.furnace_lot_ids}</td>
              </tr>
              <tr>
                <td className="px-5 py-2.5 font-medium">assembly_qc.csv</td>
                <td className="px-4 py-2.5">
                  {coverage.total_units.toLocaleString()} units ({coverage.units_traced_to_lot.toLocaleString()} traced)
                </td>
                <td className="px-4 py-2.5 text-[#5C626B] dark:text-[#98A0AB]">Unix epoch (s) → UTC</td>
                <td className="px-4 py-2.5 text-[#9E5E0E] dark:text-[#E0A95B]">
                  {coverage.missing_heat_id_count} missing heat_id ({coverage.missing_heat_id_pct}%)
                </td>
                <td className="px-5 py-2.5 text-right">{coverage.format_normalizations.assembly_heat_ids}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
