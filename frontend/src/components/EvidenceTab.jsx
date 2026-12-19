import React, { useEffect, useMemo, useState } from 'react';
import { api, fmtPct } from '../api';
import { ErrorState, LoadingState, StatusTag } from './ui';

const AXIS_TICKS = [0.25, 0.5, 1, 2, 4, 8, 16];

export default function EvidenceTab({ corrected, selectedFactor, onSelectFactor }) {
  const [counterfactual, setCounterfactual] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [logTab, setLogTab] = useState('raw_material');

  const factorOptions = useMemo(() => {
    const supported = corrected?.supported_causes || [];
    const rest = (corrected?.insufficient_evidence || []).slice(0, 14);
    return [...supported, ...rest];
  }, [corrected]);

  useEffect(() => {
    if (!selectedFactor && factorOptions.length > 0) {
      onSelectFactor(factorOptions[0].factor);
    }
  }, [selectedFactor, factorOptions, onSelectFactor]);

  useEffect(() => {
    if (!selectedFactor) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      api.getCounterfactual(selectedFactor),
      api.getEvidence(selectedFactor, 12),
    ])
      .then(([cf, ev]) => {
        if (!cancelled) {
          setCounterfactual(cf);
          setEvidence(ev);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFactor]);

  const stats = evidence?.factor_stats;

  const toPct = (v) => {
    const c = Math.max(0.25, Math.min(16, v || 1));
    return ((Math.log(c) - Math.log(0.25)) / (Math.log(16) - Math.log(0.25))) * 100;
  };

  return (
    <div className="space-y-5 animate-view-enter">
      {/* Selector + Summary Strip */}
      <div className="pane px-5 py-3.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <label className="section-label block mb-1">Candidate factor</label>
          <select
            value={selectedFactor || ''}
            onChange={(e) => onSelectFactor(e.target.value)}
            className="w-full sm:w-[340px] border border-[#CFCFC9] dark:border-[#2E333B] bg-white dark:bg-[#0D0F11] px-2.5 py-1.5 font-mono text-xs rounded-[2px]"
          >
            {factorOptions.map((opt) => (
              <option key={opt.factor} value={opt.factor}>
                {opt.supported ? '[*] ' : '[ ] '}
                {opt.label} (OR {opt.odds_ratio.toFixed(2)}×)
              </option>
            ))}
          </select>
        </div>

        {evidence?.summary && (
          <div className="flex flex-wrap items-center gap-6 font-mono tabular">
            <div>
              <div className="section-label">Units</div>
              <div className="text-sm font-semibold mt-0.5">{evidence.summary.matching_units}</div>
            </div>
            <div>
              <div className="section-label">Defects</div>
              <div className="text-sm font-semibold mt-0.5">
                {evidence.summary.defect_count} ({fmtPct(evidence.summary.defect_rate, 1)})
              </div>
            </div>
            <div>
              <div className="section-label">Crack share</div>
              <div className="text-sm font-semibold mt-0.5">{fmtPct(evidence.summary.crack_share, 1)}</div>
            </div>
            <div>
              <div className="section-label">Avg moisture</div>
              <div className="text-sm font-semibold mt-0.5">
                {evidence.summary.avg_moisture_pct ?? '—'}%
              </div>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingState message="Fetching counterfactual & source log excerpts..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : counterfactual && evidence ? (
        <>
          {/* Two-column statistical panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Calibrated Forest Plot */}
            <div className="pane p-5 lg:col-span-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECECE7] dark:border-[#20242A]">
                  <div>
                    <div className="section-label">Adjusted odds ratio (95% bootstrap CI)</div>
                    <h3 className="text-[15px] font-semibold mt-0.5">{evidence.label}</h3>
                  </div>
                  {stats && <StatusTag status={stats.support_label} />}
                </div>

                {stats && (
                  <div className="mt-4">
                    <div className="flex items-baseline gap-3 font-mono tabular">
                      <span className="text-3xl font-semibold tracking-tight">
                        {stats.odds_ratio.toFixed(2)}×
                      </span>
                      <span className="text-xs text-[#6B7078] dark:text-[#8A919C]">
                        CI [{stats.odds_ratio_ci_low.toFixed(2)} – {stats.odds_ratio_ci_high.toFixed(2)}] · β = {stats.coef >= 0 ? '+' : ''}{stats.coef.toFixed(3)}
                      </span>
                    </div>

                    {/* Log-scale Forest Axis */}
                    <div className="mt-6 mb-2 relative h-10">
                      <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-[#D6D6D0] dark:bg-[#2C3138]" />
                      {AXIS_TICKS.map((t) => (
                        <div
                          key={t}
                          className="absolute top-0 bottom-0"
                          style={{ left: `${toPct(t)}%` }}
                        >
                          <div
                            className={`h-full ${
                              t === 1
                                ? 'border-l border-dashed border-[#5C626B] dark:border-[#8A919C]'
                                : 'border-l border-[#ECECE7] dark:border-[#20242A]'
                            }`}
                          />
                        </div>
                      ))}
                      {/* CI bar */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 h-[3px]"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_low)}%`,
                          width: `${Math.max(1.5, toPct(stats.odds_ratio_ci_high) - toPct(stats.odds_ratio_ci_low))}%`,
                          backgroundColor: stats.supported ? '#C2362B' : '#7A818B',
                        }}
                      />
                      {/* End ticks */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 w-[2px] h-3.5"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_low)}%`,
                          backgroundColor: stats.supported ? '#C2362B' : '#7A818B',
                        }}
                      />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 w-[2px] h-3.5"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_high)}%`,
                          backgroundColor: stats.supported ? '#C2362B' : '#7A818B',
                        }}
                      />
                      {/* Point square */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 border-2 border-white dark:border-[#131619]"
                        style={{
                          left: `${toPct(stats.odds_ratio)}%`,
                          backgroundColor: stats.supported ? '#C2362B' : '#5C626B',
                        }}
                      />
                    </div>
                    <div className="relative h-4 font-mono text-[9px] text-[#7A818B]">
                      {AXIS_TICKS.map((t) => (
                        <span
                          key={t}
                          className="absolute -translate-x-1/2"
                          style={{ left: `${toPct(t)}%` }}
                        >
                          {t}×
                        </span>
                      ))}
                    </div>
                    <div className="text-[11px] text-[#5C626B] dark:text-[#98A0AB] mt-3">
                      Contrast unit: <span className="font-mono">{stats.effect_unit}</span> — {stats.support_reason}.
                    </div>
                  </div>
                )}
              </div>

              {counterfactual.mechanism_note && (
                <div className="border-l-2 border-l-[#0E6B6B] pl-3 py-0.5 text-xs text-[#3B4046] dark:text-[#C4C9D1]">
                  {counterfactual.mechanism_note}
                </div>
              )}
            </div>

            {/* Counterfactual Before / After */}
            <div className="pane p-5 lg:col-span-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#ECECE7] dark:border-[#20242A]">
                  <div>
                    <div className="section-label">Counterfactual estimate</div>
                    <h3 className="text-[15px] font-semibold mt-0.5">Before vs. after intervention</h3>
                  </div>
                  <div className="text-right font-mono tabular">
                    <div className="text-lg font-semibold text-[#1D6B44] dark:text-[#6CC094]">
                      −{counterfactual.estimated_reduction_pct.toFixed(1)}%
                    </div>
                    <div className="text-[10px] text-[#6B7078]">
                      ~{counterfactual.estimated_defects_prevented} defects avoided
                    </div>
                  </div>
                </div>

                {/* Clean horizontal bar comparison (more readable than chunky vertical bars) */}
                <div className="mt-5 space-y-4">
                  {[
                    {
                      label: 'Current overall defect rate',
                      sub: `${counterfactual.total_defects}/${counterfactual.total_units} observed units`,
                      val: counterfactual.current_overall_rate,
                      color: '#C2362B',
                    },
                    {
                      label: 'Model counterfactual',
                      sub: 'Target factor reset to reference',
                      val: counterfactual.model_counterfactual_rate,
                      color: '#0E6B6B',
                    },
                    {
                      label: 'Empirical rate (excluded)',
                      sub: `${counterfactual.remaining_defects_after_exclusion}/${counterfactual.remaining_units_after_exclusion} remaining units`,
                      val: counterfactual.empirical_excluded_rate,
                      color: '#1D6B44',
                    },
                  ].map((item) => {
                    const maxRate = Math.max(
                      counterfactual.current_overall_rate,
                      counterfactual.model_counterfactual_rate,
                      counterfactual.empirical_excluded_rate,
                      0.01
                    );
                    const pctW = (item.val / maxRate) * 100;
                    return (
                      <div key={item.label}>
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <div>
                            <span className="text-xs font-medium">{item.label}</span>
                            <span className="text-[10px] font-mono text-[#7A818B] ml-2">{item.sub}</span>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular">
                            {fmtPct(item.val, 2)}
                          </span>
                        </div>
                        <div className="h-[10px] w-full bg-[#F0F0EC] dark:bg-[#1E2228]">
                          <div
                            className="h-full transition-all duration-500"
                            style={{ width: `${pctW}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-[#6B7078] dark:text-[#8A919C] pt-3 border-t border-[#ECECE7] dark:border-[#20242A]">
                {counterfactual.caveat}
              </p>
            </div>
          </div>

          {/* Supporting Source Log Rows */}
          <div className="pane overflow-hidden">
            <div className="px-5 border-b border-[#ECECE7] dark:border-[#20242A] flex flex-wrap items-center justify-between gap-3">
              <div className="py-3">
                <div className="section-label">Source log excerpts</div>
              </div>
              <div className="flex gap-5 -mb-px">
                {[
                  { id: 'raw_material', label: 'raw_material.csv', count: evidence.raw_material_rows.length },
                  { id: 'furnace', label: 'furnace.csv', count: evidence.furnace_rows.length },
                  { id: 'assembly_qc', label: 'assembly_qc.csv', count: evidence.assembly_qc_rows.length },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setLogTab(t.id)}
                    className={`py-3 font-mono text-xs border-b-2 transition ${
                      logTab === t.id
                        ? 'border-[#0E6B6B] text-[#0E6B6B] dark:text-[#66B8B8] font-semibold'
                        : 'border-transparent text-[#6B7078] hover:text-[#14171A] dark:hover:text-[#EAECEF]'
                    }`}
                  >
                    {t.label} <span className="text-[#8A9099]">({t.count})</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              {logTab === 'raw_material' && (
                <table className="w-full font-mono text-xs tabular">
                  <thead className="bg-[#FAF9F7] dark:bg-[#171A1E] border-b border-[#ECECE7] dark:border-[#20242A] text-[10px] uppercase tracking-[0.07em] text-[#6B7078]">
                    <tr>
                      <th className="px-5 py-2.5 text-left font-medium">lot_id</th>
                      <th className="px-4 py-2.5 text-left font-medium">supplier</th>
                      <th className="px-4 py-2.5 text-left font-medium">received_at</th>
                      <th className="px-4 py-2.5 text-right font-medium">moisture_pct</th>
                      <th className="px-5 py-2.5 text-right font-medium">carbon_pct</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                    {evidence.raw_material_rows.map((r) => {
                      const high = r.moisture_pct > 3.5;
                      return (
                        <tr
                          key={r.lot_id}
                          className={high ? 'border-l-[3px] border-l-[#C2362B] bg-[#FBF1F0]/50 dark:bg-[#261211]/30' : ''}
                        >
                          <td className="px-5 py-2 font-medium">{r.lot_id}</td>
                          <td className="px-4 py-2">{r.supplier}</td>
                          <td className="px-4 py-2 text-[#6B7078]">{r.received_at}</td>
                          <td className={`px-4 py-2 text-right ${high ? 'font-semibold text-[#C2362B] dark:text-[#EF8C84]' : ''}`}>
                            {r.moisture_pct?.toFixed(2)}%
                          </td>
                          <td className="px-5 py-2 text-right">{r.carbon_pct?.toFixed(3)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {logTab === 'furnace' && (
                <table className="w-full font-mono text-xs tabular">
                  <thead className="bg-[#FAF9F7] dark:bg-[#171A1E] border-b border-[#ECECE7] dark:border-[#20242A] text-[10px] uppercase tracking-[0.07em] text-[#6B7078]">
                    <tr>
                      <th className="px-5 py-2.5 text-left font-medium">heat_id</th>
                      <th className="px-4 py-2.5 text-left font-medium">furnace</th>
                      <th className="px-4 py-2.5 text-left font-medium">lot_ids</th>
                      <th className="px-4 py-2.5 text-left font-medium">start_time (raw)</th>
                      <th className="px-4 py-2.5 text-right font-medium">peak_temp</th>
                      <th className="px-4 py-2.5 text-right font-medium">cooling</th>
                      <th className="px-5 py-2.5 text-right font-medium">defect_rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                    {evidence.furnace_rows.map((r) => (
                      <tr
                        key={r.heat_id}
                        className={r.defect_rate > 0.2 ? 'border-l-[3px] border-l-[#C2362B]' : ''}
                      >
                        <td className="px-5 py-2 font-medium">{r.heat_id}</td>
                        <td className="px-4 py-2">{r.furnace_id}</td>
                        <td className="px-4 py-2">{r.lot_ids}</td>
                        <td className="px-4 py-2 text-[#6B7078]">{r.start_time_raw}</td>
                        <td className="px-4 py-2 text-right">{r.peak_temp} °C</td>
                        <td className="px-4 py-2 text-right">{r.cooling_rate}</td>
                        <td className={`px-5 py-2 text-right ${r.defect_rate > 0.2 ? 'font-semibold text-[#C2362B] dark:text-[#EF8C84]' : ''}`}>
                          {fmtPct(r.defect_rate, 1)} ({r.defects_in_scope}/{r.units_in_scope})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {logTab === 'assembly_qc' && (
                <table className="w-full font-mono text-xs tabular">
                  <thead className="bg-[#FAF9F7] dark:bg-[#171A1E] border-b border-[#ECECE7] dark:border-[#20242A] text-[10px] uppercase tracking-[0.07em] text-[#6B7078]">
                    <tr>
                      <th className="px-5 py-2.5 text-left font-medium">unit_id</th>
                      <th className="px-4 py-2.5 text-left font-medium">heat_id</th>
                      <th className="px-4 py-2.5 text-left font-medium">line / shift / op</th>
                      <th className="px-4 py-2.5 text-left font-medium">ts (unix)</th>
                      <th className="px-4 py-2.5 text-right font-medium">torque</th>
                      <th className="px-5 py-2.5 text-left font-medium">inspection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                    {evidence.assembly_qc_rows.map((r) => (
                      <tr
                        key={r.unit_id}
                        className={r.inspection === 'defect' ? 'border-l-[3px] border-l-[#C2362B]' : ''}
                      >
                        <td className="px-5 py-2 font-medium">{r.unit_id}</td>
                        <td className="px-4 py-2">{r.heat_id}</td>
                        <td className="px-4 py-2 text-[#5C626B] dark:text-[#98A0AB]">
                          {r.line} · {r.shift} · {r.operator}
                        </td>
                        <td className="px-4 py-2 text-[#6B7078]">{r.ts_epoch}</td>
                        <td className="px-4 py-2 text-right">{r.torque}</td>
                        <td className="px-5 py-2">
                          {r.inspection === 'defect' ? (
                            <span className="text-[#C2362B] dark:text-[#EF8C84] font-semibold">
                              defect · {r.defect_type}
                            </span>
                          ) : (
                            <span className="text-[#1D6B44] dark:text-[#6CC094]">pass</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
