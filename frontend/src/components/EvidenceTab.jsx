import React, { useEffect, useMemo, useState } from 'react';
import { api, fmtPct } from '../api';
import { ErrorState, LoadingState, PageHeader, SectionTitle, StatusTag } from './ui';

const AXIS_TICKS = [0.25, 0.5, 1, 2, 4, 8, 16];

export default function EvidenceTab({ corrected, selectedFactor, onSelectFactor }) {
  const [counterfactual, setCounterfactual] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [logTab, setLogTab] = useState('raw_material');

  const { supportedOptions, otherOptions } = useMemo(() => {
    const supported = corrected?.supported_causes || [];
    const supportedKeys = new Set(supported.map((s) => s.factor));
    const restSource =
      corrected?.insufficient_evidence && corrected.insufficient_evidence.length > 0
        ? corrected.insufficient_evidence
        : (corrected?.all_factors || []).filter((f) => !supportedKeys.has(f.factor));
    const seen = new Set(supportedKeys);
    const other = [];
    for (const item of restSource) {
      if (!seen.has(item.factor)) {
        seen.add(item.factor);
        other.push(item);
      }
    }
    return { supportedOptions: supported, otherOptions: other };
  }, [corrected]);

  useEffect(() => {
    if (!selectedFactor) {
      const first = supportedOptions[0] || otherOptions[0];
      if (first) onSelectFactor(first.factor);
    }
  }, [selectedFactor, supportedOptions, otherOptions, onSelectFactor]);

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
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        eyebrow="04 · Statistical Proof & Logs"
        title="Evidence & Counterfactual"
        description="Inspect adjusted odds ratios, bootstrap confidence intervals, counterfactual defect-rate estimates, and source log excerpts."
      />

      {/* Factor Selector + Quick Summary */}
      <div className="pane px-5 py-4 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 w-full sm:w-auto">
          <label htmlFor="evidence-factor-select" className="section-label block mb-1.5">
            Candidate factor
          </label>
          <select
            id="evidence-factor-select"
            value={selectedFactor || ''}
            onChange={(e) => onSelectFactor(e.target.value)}
            className="rt-control w-full sm:w-[360px] font-mono text-[11.5px]"
          >
            {supportedOptions.length > 0 && (
              <optgroup label="Supported plausible causes">
                {supportedOptions.map((opt) => (
                  <option key={opt.factor} value={opt.factor}>
                    [*] {opt.label} (OR {opt.odds_ratio.toFixed(2)}×)
                  </option>
                ))}
              </optgroup>
            )}
            {otherOptions.length > 0 && (
              <optgroup label="Other / Insufficient evidence">
                {otherOptions.map((opt) => (
                  <option key={opt.factor} value={opt.factor}>
                    {opt.label} (OR {opt.odds_ratio.toFixed(2)}×)
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {evidence?.summary && (
          <div className="flex flex-wrap items-center gap-6 tabular">
            <div>
              <div className="section-label">Units</div>
              <div className="font-mono text-[15px] font-semibold mt-0.5">
                {evidence.summary.matching_units}
              </div>
            </div>
            <div>
              <div className="section-label">Defects</div>
              <div className="font-mono text-[15px] font-semibold mt-0.5">
                {evidence.summary.defect_count}{' '}
                <span className="text-[12px] text-ink-muted font-medium">
                  ({fmtPct(evidence.summary.defect_rate, 1)})
                </span>
              </div>
            </div>
            <div>
              <div className="section-label">Crack share</div>
              <div className="font-mono text-[15px] font-semibold mt-0.5">
                {fmtPct(evidence.summary.crack_share, 1)}
              </div>
            </div>
            <div>
              <div className="section-label">Avg moisture</div>
              <div className="font-mono text-[15px] font-semibold mt-0.5">
                {evidence.summary.avg_moisture_pct ?? '—'}%
                {evidence.summary.plant_median_moisture_pct !== null &&
                  evidence.summary.plant_median_moisture_pct !== undefined && (
                    <span className="text-[11px] text-ink-muted font-normal ml-1.5">
                      med {evidence.summary.plant_median_moisture_pct}%
                    </span>
                  )}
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
          {/* Two-column Statistical & Counterfactual Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Forest Plot */}
            <div className="pane p-5 sm:p-6 lg:col-span-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-line-light dark:border-line-dark">
                  <SectionTitle
                    eyebrow="Adjusted odds ratio (95% bootstrap CI)"
                    title={evidence.label}
                  />
                  {stats && <StatusTag status={stats.support_label} />}
                </div>

                {stats && (
                  <div className="mt-5">
                    <div className="flex flex-wrap items-baseline gap-3 tabular">
                      <span className="text-[32px] leading-none font-bold tracking-[-0.03em] text-ink-primary dark:text-ink-dark-primary">
                        {stats.odds_ratio.toFixed(2)}×
                      </span>
                      <span className="font-mono text-[12px] text-ink-secondary dark:text-ink-dark-secondary">
                        CI [{stats.odds_ratio_ci_low.toFixed(2)} – {stats.odds_ratio_ci_high.toFixed(2)}]
                        {' · '}β = {stats.coef >= 0 ? '+' : ''}
                        {stats.coef.toFixed(3)}
                      </span>
                    </div>

                    {/* Log-scale Forest Axis */}
                    <div className="mt-7 mb-2 relative h-11">
                      <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-line-strong dark:bg-line-dark-strong" />
                      {AXIS_TICKS.map((t) => (
                        <div
                          key={t}
                          className="absolute top-0 bottom-0"
                          style={{ left: `${toPct(t)}%` }}
                        >
                          <div
                            className={`h-full ${
                              t === 1
                                ? 'border-l-[1.5px] border-dashed border-ink-secondary dark:border-ink-dark-secondary'
                                : 'border-l border-line-light dark:border-line-dark'
                            }`}
                          />
                        </div>
                      ))}

                      {/* CI Range Line */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 h-[3px] rounded-full"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_low)}%`,
                          width: `${Math.max(
                            1.5,
                            toPct(stats.odds_ratio_ci_high) - toPct(stats.odds_ratio_ci_low)
                          )}%`,
                          backgroundColor: stats.supported ? '#C82829' : '#64748B',
                        }}
                      />
                      {/* End Caps */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 w-[2px] h-4 rounded-full"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_low)}%`,
                          backgroundColor: stats.supported ? '#C82829' : '#64748B',
                        }}
                      />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 w-[2px] h-4 rounded-full"
                        style={{
                          left: `${toPct(stats.odds_ratio_ci_high)}%`,
                          backgroundColor: stats.supported ? '#C82829' : '#64748B',
                        }}
                      />
                      {/* Point Estimate */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-surface-light dark:border-surface-dark shadow-sm"
                        style={{
                          left: `${toPct(stats.odds_ratio)}%`,
                          backgroundColor: stats.supported ? '#C82829' : '#64748B',
                        }}
                      />
                    </div>

                    <div className="relative h-4 font-mono text-[10px] text-ink-muted">
                      {AXIS_TICKS.map((t) => (
                        <span
                          key={t}
                          className={`absolute -translate-x-1/2 ${
                            t === 1 ? 'font-semibold text-ink-secondary dark:text-ink-dark-secondary' : ''
                          }`}
                          style={{ left: `${toPct(t)}%` }}
                        >
                          {t}×
                        </span>
                      ))}
                    </div>

                    <p className="text-[12px] text-ink-secondary dark:text-ink-dark-secondary mt-4 leading-relaxed">
                      Contrast unit:{' '}
                      <span className="font-mono text-[11.5px] text-ink-primary dark:text-ink-dark-primary">
                        {stats.effect_unit}
                      </span>{' '}
                      — {stats.support_reason}.
                    </p>
                  </div>
                )}
              </div>

              {counterfactual.mechanism_note && (
                <div className="border-l-[3px] border-l-accent dark:border-l-accent-dark bg-accent-soft/50 dark:bg-accent-dark-soft/40 rounded-r-[4px] px-3.5 py-2.5 text-[12px] text-ink-primary dark:text-ink-dark-primary leading-relaxed">
                  {counterfactual.mechanism_note}
                </div>
              )}
            </div>

            {/* Counterfactual Before / After */}
            <div className="pane p-5 sm:p-6 lg:col-span-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-line-light dark:border-line-dark">
                  <SectionTitle
                    eyebrow="Counterfactual estimate"
                    title="Before vs. after intervention"
                  />
                  <div className="text-right tabular shrink-0">
                    <div className="text-[22px] leading-none font-bold tracking-[-0.02em] text-pass dark:text-pass-dark">
                      −{counterfactual.estimated_reduction_pct.toFixed(1)}%
                    </div>
                    <div className="font-mono text-[10.5px] text-ink-muted mt-1">
                      ~{counterfactual.estimated_defects_prevented} defects avoided
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  {[
                    {
                      label: 'Current overall defect rate',
                      sub: `${counterfactual.total_defects}/${counterfactual.total_units} observed units`,
                      val: counterfactual.current_overall_rate,
                      color: '#C82829',
                    },
                    {
                      label: 'Model counterfactual',
                      sub:
                        counterfactual.model_counterfactual_with_mechanism_rate !== null &&
                        counterfactual.model_counterfactual_with_mechanism_rate !== undefined
                          ? `Factor + moisture reset (indicator-only: ${fmtPct(
                              counterfactual.model_counterfactual_indicator_only_rate,
                              2
                            )})`
                          : 'Target factor reset to reference',
                      val: counterfactual.model_counterfactual_rate,
                      color: '#0F5C6E',
                    },
                    {
                      label: 'Empirical rate (excluded)',
                      sub: `${counterfactual.remaining_defects_after_exclusion}/${counterfactual.remaining_units_after_exclusion} remaining units`,
                      val: counterfactual.empirical_excluded_rate,
                      color: '#157347',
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
                        <div className="flex items-baseline justify-between gap-2 mb-1.5">
                          <div className="min-w-0">
                            <span className="text-[12.5px] font-semibold text-ink-primary dark:text-ink-dark-primary">
                              {item.label}
                            </span>
                            <span className="block sm:inline text-[11px] font-mono text-ink-muted sm:ml-2">
                              {item.sub}
                            </span>
                          </div>
                          <span className="font-mono text-[14px] font-semibold tabular shrink-0">
                            {fmtPct(item.val, 2)}
                          </span>
                        </div>
                        <div className="h-[10px] w-full rounded-[3px] bg-surface-subtle dark:bg-surface-dark-subtle overflow-hidden">
                          <div
                            className="h-full rounded-[3px] transition-all duration-500"
                            style={{ width: `${pctW}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11.5px] text-ink-muted dark:text-ink-dark-secondary pt-3.5 border-t border-line-light dark:border-line-dark leading-relaxed">
                {counterfactual.caveat}
              </p>
            </div>
          </div>

          {/* Source Log Excerpts */}
          <div className="pane-flush">
            <div className="px-5 sm:px-6 border-b border-line-light dark:border-line-dark flex flex-wrap items-center justify-between gap-3">
              <div className="py-3.5">
                <div className="section-label">Source log excerpts</div>
              </div>
              <div className="flex gap-5 -mb-px overflow-x-auto">
                {[
                  {
                    id: 'raw_material',
                    label: 'raw_material.csv',
                    count: evidence.raw_material_rows.length,
                  },
                  {
                    id: 'furnace',
                    label: 'furnace.csv',
                    count: evidence.furnace_rows.length,
                  },
                  {
                    id: 'assembly_qc',
                    label: 'assembly_qc.csv',
                    count: evidence.assembly_qc_rows.length,
                  },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setLogTab(t.id)}
                    className={`py-3.5 font-mono text-[12px] border-b-2 whitespace-nowrap transition-colors ${
                      logTab === t.id
                        ? 'border-accent dark:border-accent-dark text-accent dark:text-accent-dark font-semibold'
                        : 'border-transparent text-ink-muted hover:text-ink-primary dark:hover:text-ink-dark-primary'
                    }`}
                  >
                    {t.label}{' '}
                    <span className="text-ink-muted font-normal">({t.count})</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              {logTab === 'raw_material' && (
                <table className="w-full font-mono text-[12px] tabular">
                  <thead className="rt-table-head">
                    <tr>
                      <th className="px-5 sm:px-6 py-2.5 text-left">lot_id</th>
                      <th className="px-4 py-2.5 text-left">supplier</th>
                      <th className="px-4 py-2.5 text-left">received_at</th>
                      <th className="px-4 py-2.5 text-right">moisture_pct</th>
                      <th className="px-5 sm:px-6 py-2.5 text-right">carbon_pct</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evidence.raw_material_rows.map((r) => {
                      const high = r.moisture_pct > 3.5;
                      return (
                        <tr
                          key={r.lot_id}
                          className={`rt-table-row ${
                            high
                              ? 'border-l-[3px] border-l-signal dark:border-l-signal-dark bg-signal-soft/50 dark:bg-signal-dark-soft/30'
                              : ''
                          }`}
                        >
                          <td className="px-5 sm:px-6 py-2.5 font-semibold">{r.lot_id}</td>
                          <td className="px-4 py-2.5">{r.supplier}</td>
                          <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary">
                            {r.received_at}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right ${
                              high ? 'font-semibold text-signal dark:text-signal-dark' : ''
                            }`}
                          >
                            {r.moisture_pct?.toFixed(2)}%
                          </td>
                          <td className="px-5 sm:px-6 py-2.5 text-right">
                            {r.carbon_pct?.toFixed(3)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {logTab === 'furnace' && (
                <table className="w-full font-mono text-[12px] tabular">
                  <thead className="rt-table-head">
                    <tr>
                      <th className="px-5 sm:px-6 py-2.5 text-left">heat_id</th>
                      <th className="px-4 py-2.5 text-left">furnace</th>
                      <th className="px-4 py-2.5 text-left">lot_ids</th>
                      <th className="px-4 py-2.5 text-left">start_time (raw)</th>
                      <th className="px-4 py-2.5 text-right">peak_temp</th>
                      <th className="px-4 py-2.5 text-right">cooling</th>
                      <th className="px-5 sm:px-6 py-2.5 text-right">defect_rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evidence.furnace_rows.map((r) => (
                      <tr
                        key={r.heat_id}
                        className={`rt-table-row ${
                          r.defect_rate > 0.2
                            ? 'border-l-[3px] border-l-signal dark:border-l-signal-dark bg-signal-soft/30 dark:bg-signal-dark-soft/20'
                            : ''
                        }`}
                      >
                        <td className="px-5 sm:px-6 py-2.5 font-semibold">{r.heat_id}</td>
                        <td className="px-4 py-2.5">{r.furnace_id}</td>
                        <td className="px-4 py-2.5">{r.lot_ids}</td>
                        <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary">
                          {r.start_time_raw}
                        </td>
                        <td className="px-4 py-2.5 text-right">{r.peak_temp} °C</td>
                        <td className="px-4 py-2.5 text-right">{r.cooling_rate}</td>
                        <td
                          className={`px-5 sm:px-6 py-2.5 text-right ${
                            r.defect_rate > 0.2
                              ? 'font-semibold text-signal dark:text-signal-dark'
                              : ''
                          }`}
                        >
                          {fmtPct(r.defect_rate, 1)} ({r.defects_in_scope}/{r.units_in_scope})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {logTab === 'assembly_qc' && (
                <table className="w-full font-mono text-[12px] tabular">
                  <thead className="rt-table-head">
                    <tr>
                      <th className="px-5 sm:px-6 py-2.5 text-left">unit_id</th>
                      <th className="px-4 py-2.5 text-left">heat_id</th>
                      <th className="px-4 py-2.5 text-left">line / shift / op</th>
                      <th className="px-4 py-2.5 text-left">ts (unix)</th>
                      <th className="px-4 py-2.5 text-right">torque</th>
                      <th className="px-5 sm:px-6 py-2.5 text-left">inspection</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evidence.assembly_qc_rows.map((r) => (
                      <tr
                        key={r.unit_id}
                        className={`rt-table-row ${
                          r.inspection === 'defect'
                            ? 'border-l-[3px] border-l-signal dark:border-l-signal-dark'
                            : ''
                        }`}
                      >
                        <td className="px-5 sm:px-6 py-2.5 font-semibold">{r.unit_id}</td>
                        <td className="px-4 py-2.5">{r.heat_id}</td>
                        <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary">
                          {r.line} · {r.shift} · {r.operator}
                        </td>
                        <td className="px-4 py-2.5 text-ink-muted">{r.ts_epoch}</td>
                        <td className="px-4 py-2.5 text-right">{r.torque}</td>
                        <td className="px-5 sm:px-6 py-2.5">
                          {r.inspection === 'defect' ? (
                            <span className="text-signal dark:text-signal-dark font-semibold">
                              defect · {r.defect_type}
                            </span>
                          ) : (
                            <span className="text-pass dark:text-pass-dark font-medium">pass</span>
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
