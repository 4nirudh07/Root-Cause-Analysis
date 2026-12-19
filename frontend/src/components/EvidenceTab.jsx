import React, { useEffect, useMemo, useState } from 'react';
import { api, fmtPct } from '../api';
import { ErrorState, LoadingState, SupportBadge } from './ui';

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
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Evidence &amp; counterfactual</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Inspect effect size, estimated impact if removed, and matching rows from each source log.
          </p>
        </div>
        <select
          value={selectedFactor || ''}
          onChange={(e) => onSelectFactor(e.target.value)}
          className="w-full sm:w-80 rounded-lg border border-[#E2E2E2] dark:border-[#2C313E] bg-white dark:bg-[#161920] px-3 py-2 text-sm"
        >
          {factorOptions.map((opt) => (
            <option key={opt.factor} value={opt.factor}>
              {opt.label} ({opt.odds_ratio.toFixed(2)}×)
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading evidence and counterfactual..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : counterfactual && evidence ? (
        <>
          {/* Quick summary row */}
          {evidence.summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-4 border-y border-[#EAEAEA] dark:border-[#242833]">
              <div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">Matching units</div>
                <div className="text-xl font-semibold tabular mt-0.5">{evidence.summary.matching_units}</div>
              </div>
              <div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">Observed defects</div>
                <div className="text-xl font-semibold tabular mt-0.5">
                  {evidence.summary.defect_count}{' '}
                  <span className="text-sm font-normal text-neutral-500">
                    ({fmtPct(evidence.summary.defect_rate, 1)})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">Crack share</div>
                <div className="text-xl font-semibold tabular mt-0.5">{fmtPct(evidence.summary.crack_share, 1)}</div>
              </div>
              <div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">Average moisture</div>
                <div className="text-xl font-semibold tabular mt-0.5">
                  {evidence.summary.avg_moisture_pct ?? '—'}%
                </div>
              </div>
            </div>
          )}

          {/* Effect size + counterfactual */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[15px] font-semibold">Adjusted effect size</h2>
                  {stats && <SupportBadge label={stats.support_label} />}
                </div>
                {stats && (
                  <div className="mt-4">
                    <div className="flex items-baseline gap-3">
                      <span className="text-3xl font-semibold font-mono tabular">
                        {stats.odds_ratio.toFixed(2)}×
                      </span>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular">
                        95% CI {stats.odds_ratio_ci_low.toFixed(2)} – {stats.odds_ratio_ci_high.toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-6 mb-2 relative h-9">
                      <div className="absolute left-0 right-0 top-1/2 h-px bg-neutral-200 dark:bg-neutral-700" />
                      <div
                        className="absolute top-0 bottom-0 border-l border-dashed border-neutral-400"
                        style={{ left: `${toPct(1)}%` }}
                      />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 h-1 rounded-full"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_low)}%`,
                          width: `${Math.max(1.5, toPct(stats.odds_ratio_ci_high) - toPct(stats.odds_ratio_ci_low))}%`,
                          backgroundColor: stats.supported ? '#DC2626' : '#9CA3AF',
                        }}
                      />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-[#161920] shadow-sm"
                        style={{
                          left: `${toPct(stats.odds_ratio)}%`,
                          backgroundColor: stats.supported ? '#DC2626' : '#6B7280',
                        }}
                      />
                    </div>
                    <div className="relative h-4 font-mono text-[10px] text-neutral-400">
                      {AXIS_TICKS.map((t) => (
                        <span key={t} className="absolute -translate-x-1/2" style={{ left: `${toPct(t)}%` }}>
                          {t}×
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-4">
                      {stats.support_reason}. Measured as {stats.effect_unit}.
                    </p>
                  </div>
                )}
              </div>
              {counterfactual.mechanism_note && (
                <p className="text-xs text-neutral-600 dark:text-neutral-300 bg-neutral-50 dark:bg-[#111318] rounded-lg px-3.5 py-2.5">
                  {counterfactual.mechanism_note}
                </p>
              )}
            </div>

            <div className="surface p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[15px] font-semibold">Counterfactual defect rate</h2>
                  <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular">
                    −{counterfactual.estimated_reduction_pct.toFixed(1)}% (~{counterfactual.estimated_defects_prevented} defects)
                  </span>
                </div>
                <div className="mt-6 space-y-5">
                  {[
                    {
                      label: 'Current overall',
                      sub: `${counterfactual.total_defects}/${counterfactual.total_units} units`,
                      val: counterfactual.current_overall_rate,
                      color: '#DC2626',
                    },
                    {
                      label: 'Model counterfactual',
                      sub: 'Reset to baseline',
                      val: counterfactual.model_counterfactual_rate,
                      color: '#171717',
                    },
                    {
                      label: 'Empirical (excluded)',
                      sub: `${counterfactual.remaining_defects_after_exclusion}/${counterfactual.remaining_units_after_exclusion} remaining`,
                      val: counterfactual.empirical_excluded_rate,
                      color: '#15803D',
                    },
                  ].map((item) => {
                    const maxVal = Math.max(
                      counterfactual.current_overall_rate,
                      counterfactual.model_counterfactual_rate,
                      counterfactual.empirical_excluded_rate,
                      0.01
                    );
                    return (
                      <div key={item.label}>
                        <div className="flex items-baseline justify-between text-sm mb-1.5">
                          <span>
                            <span className="font-medium">{item.label}</span>
                            <span className="text-xs text-neutral-400 ml-2">{item.sub}</span>
                          </span>
                          <span className="font-mono font-semibold tabular">{fmtPct(item.val, 2)}</span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${(item.val / maxVal) * 100}%`,
                              backgroundColor: item.color === '#171717' ? undefined : item.color,
                            }}
                          >
                            {item.color === '#171717' && (
                              <div className="h-full w-full bg-neutral-900 dark:bg-neutral-200" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {counterfactual.caveat}
              </p>
            </div>
          </div>

          {/* Source Log Rows */}
          <div className="surface overflow-hidden">
            <div className="px-6 border-b border-[#F0F0F0] dark:border-[#242833] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold py-3.5">Supporting records</h2>
              <div className="flex gap-5 -mb-px">
                {[
                  { id: 'raw_material', label: 'Raw material', count: evidence.raw_material_rows.length },
                  { id: 'furnace', label: 'Furnace', count: evidence.furnace_rows.length },
                  { id: 'assembly_qc', label: 'Assembly QC', count: evidence.assembly_qc_rows.length },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setLogTab(t.id)}
                    className={`py-3.5 text-sm border-b-2 transition ${
                      logTab === t.id
                        ? 'border-neutral-900 dark:border-white font-medium text-neutral-900 dark:text-white'
                        : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                  >
                    {t.label} <span className="text-xs text-neutral-400 ml-0.5">{t.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              {logTab === 'raw_material' && (
                <table className="w-full text-xs font-mono tabular">
                  <thead className="text-neutral-500 border-b border-[#F0F0F0] dark:border-[#242833] text-left">
                    <tr>
                      <th className="px-6 py-3 font-medium font-sans">Lot ID</th>
                      <th className="px-4 py-3 font-medium font-sans">Supplier</th>
                      <th className="px-4 py-3 font-medium font-sans">Received (ISO 8601)</th>
                      <th className="px-4 py-3 font-medium font-sans text-right">Moisture</th>
                      <th className="px-6 py-3 font-medium font-sans text-right">Carbon</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
                    {evidence.raw_material_rows.map((r) => (
                      <tr key={r.lot_id}>
                        <td className="px-6 py-2.5 font-medium">{r.lot_id}</td>
                        <td className="px-4 py-2.5">{r.supplier}</td>
                        <td className="px-4 py-2.5 text-neutral-500">{r.received_at}</td>
                        <td className={`px-4 py-2.5 text-right ${r.moisture_pct > 3.5 ? 'text-red-600 dark:text-red-400 font-semibold' : ''}`}>
                          {r.moisture_pct?.toFixed(2)}%
                        </td>
                        <td className="px-6 py-2.5 text-right">{r.carbon_pct?.toFixed(3)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {logTab === 'furnace' && (
                <table className="w-full text-xs font-mono tabular">
                  <thead className="text-neutral-500 border-b border-[#F0F0F0] dark:border-[#242833] text-left">
                    <tr>
                      <th className="px-6 py-3 font-medium font-sans">Heat ID</th>
                      <th className="px-4 py-3 font-medium font-sans">Furnace</th>
                      <th className="px-4 py-3 font-medium font-sans">Lots</th>
                      <th className="px-4 py-3 font-medium font-sans">Start time</th>
                      <th className="px-4 py-3 font-medium font-sans text-right">Peak temp</th>
                      <th className="px-4 py-3 font-medium font-sans text-right">Cooling</th>
                      <th className="px-6 py-3 font-medium font-sans text-right">Defect rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
                    {evidence.furnace_rows.map((r) => (
                      <tr key={r.heat_id}>
                        <td className="px-6 py-2.5 font-medium">{r.heat_id}</td>
                        <td className="px-4 py-2.5">{r.furnace_id}</td>
                        <td className="px-4 py-2.5">{r.lot_ids}</td>
                        <td className="px-4 py-2.5 text-neutral-500">{r.start_time_raw}</td>
                        <td className="px-4 py-2.5 text-right">{r.peak_temp} °C</td>
                        <td className="px-4 py-2.5 text-right">{r.cooling_rate}</td>
                        <td className={`px-6 py-2.5 text-right ${r.defect_rate > 0.2 ? 'text-red-600 dark:text-red-400 font-semibold' : ''}`}>
                          {fmtPct(r.defect_rate, 1)} ({r.defects_in_scope}/{r.units_in_scope})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {logTab === 'assembly_qc' && (
                <table className="w-full text-xs font-mono tabular">
                  <thead className="text-neutral-500 border-b border-[#F0F0F0] dark:border-[#242833] text-left">
                    <tr>
                      <th className="px-6 py-3 font-medium font-sans">Unit ID</th>
                      <th className="px-4 py-3 font-medium font-sans">Heat ID</th>
                      <th className="px-4 py-3 font-medium font-sans">Station</th>
                      <th className="px-4 py-3 font-medium font-sans">Unix ts</th>
                      <th className="px-4 py-3 font-medium font-sans text-right">Torque</th>
                      <th className="px-6 py-3 font-medium font-sans">Inspection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
                    {evidence.assembly_qc_rows.map((r) => (
                      <tr key={r.unit_id}>
                        <td className="px-6 py-2.5 font-medium">{r.unit_id}</td>
                        <td className="px-4 py-2.5">{r.heat_id}</td>
                        <td className="px-4 py-2.5 font-sans text-neutral-500">
                          {r.line} · {r.shift} · {r.operator}
                        </td>
                        <td className="px-4 py-2.5 text-neutral-500">{r.ts_epoch}</td>
                        <td className="px-4 py-2.5 text-right">{r.torque}</td>
                        <td className="px-6 py-2.5 font-sans">
                          {r.inspection === 'defect' ? (
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              Defect ({r.defect_type})
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">Pass</span>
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
