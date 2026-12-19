import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import { api, fmtPct } from '../api';
import { CollapsibleMath, ErrorState, LoadingState, SectionTitle, StatusTag } from './ui';

const AXIS_TICKS = [0.25, 0.5, 1, 2, 4, 8, 16];

function plainEnglishOddsNote(label, stats) {
  if (!stats) return null;
  const orVal = stats.odds_ratio;
  if (stats.supported && orVal >= 1.1) {
    return (
      <>
        Units linked to <strong className="font-semibold">{label}</strong> have approximately{' '}
        <strong className="font-semibold text-signal dark:text-signal-dark">
          {orVal.toFixed(1)}× higher odds
        </strong>{' '}
        of failing inspection, even after accounting for supplier, furnace, line, shift, and
        operator differences.
      </>
    );
  }
  if (stats.support_label === 'protective') {
    return (
      <>
        Units linked to <strong className="font-semibold">{label}</strong> have lower defect odds
        than average after accounting for the other production factors.
      </>
    );
  }
  return (
    <>
      After accounting for supplier, furnace, line, shift, and operator differences, there is{' '}
      <strong className="font-semibold">not enough evidence</strong> to link{' '}
      <strong className="font-semibold">{label}</strong> directly to higher defect odds.
    </>
  );
}

export default function EvidenceTab({
  corrected,
  overview,
  selectedFactor,
  onSelectFactor,
  embedded = false,
}) {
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

  const beforeRate = counterfactual?.current_overall_rate ?? 0;
  const afterRate = counterfactual?.model_counterfactual_rate ?? 0;
  const absDiffPp = (beforeRate - afterRate) * 100;
  const absDiffSign = absDiffPp > 0.005 ? '−' : absDiffPp < -0.005 ? '+' : '';
  const roundedPrevented = counterfactual
    ? Math.round(counterfactual.estimated_defects_prevented)
    : 0;
  const showPopulationNote =
    overview?.kpis &&
    counterfactual &&
    overview.kpis.total_units !== counterfactual.total_units;

  return (
    <div className={embedded ? 'space-y-6' : 'space-y-6 animate-view-enter'}>
      {/* Section Header + Factor Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <SectionTitle
          eyebrow={embedded ? 'Counterfactual evidence' : undefined}
          title={embedded ? 'What could have been avoided?' : 'Evidence & Counterfactual'}
          description="Explore the estimated impact if a suspect factor had not entered production, plus the underlying evidence logs."
        />

        <div className="w-full sm:w-auto shrink-0">
          <label
            htmlFor="evidence-factor-select"
            className="text-[13px] font-medium text-ink-secondary dark:text-ink-dark-secondary block mb-1.5"
          >
            Inspect factor
          </label>
          <select
            id="evidence-factor-select"
            value={selectedFactor || ''}
            onChange={(e) => onSelectFactor(e.target.value)}
            className="rt-control w-full sm:w-[340px]"
          >
            {supportedOptions.length > 0 && (
              <optgroup label="Top plausible causes">
                {supportedOptions.map((opt) => (
                  <option key={opt.factor} value={opt.factor}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            )}
            {otherOptions.length > 0 && (
              <optgroup label="Other factors">
                {otherOptions.map((opt) => (
                  <option key={opt.factor} value={opt.factor}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Calculating counterfactual estimate & loading source logs..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : counterfactual && evidence ? (
        <>
          {/* HERO OUTCOME + SIMPLE BEFORE / AFTER */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Hero Counterfactual Outcome */}
            <div className="pane p-6 sm:p-7 lg:col-span-5 flex flex-col justify-between gap-5 border-l-[4px] border-l-pass dark:border-l-pass-dark">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-pass dark:text-pass-dark">
                    Estimated impact
                  </span>
                  {stats && <StatusTag status={stats.support_label} />}
                </div>
                <div className="text-[34px] sm:text-[40px] leading-[1.08] font-bold tracking-[-0.03em] text-ink-primary dark:text-ink-dark-primary mt-3 tabular">
                  ~{roundedPrevented}{' '}
                  <span className="text-[22px] sm:text-[26px] font-semibold text-ink-secondary dark:text-ink-dark-secondary">
                    {roundedPrevented === 1 ? 'defect' : 'defects'} potentially avoided
                  </span>
                </div>
                <p className="text-[15px] text-ink-secondary dark:text-ink-dark-secondary mt-3 leading-relaxed">
                  Estimated defects avoided if{' '}
                  <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                    {counterfactual.label}
                  </strong>{' '}
                  {counterfactual.kind === 'continuous'
                    ? 'had been kept at or below the plant median.'
                    : 'had not entered production (holding other factors fixed).'}
                </p>
              </div>

              {stats && (
                <div className="pt-4 border-t border-line-light dark:border-line-dark text-[14.5px] leading-relaxed text-ink-primary dark:text-ink-dark-primary">
                  {plainEnglishOddsNote(evidence.label, stats)}
                </div>
              )}
            </div>

            {/* Clean Before → After Comparison */}
            <div className="pane p-6 sm:p-7 lg:col-span-7 flex flex-col justify-between gap-5">
              <div>
                <div className="text-[13.5px] font-semibold text-ink-muted dark:text-ink-dark-secondary mb-4">
                  Traceable defect rate: before vs. after removing {counterfactual.label}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-4 items-center">
                  {/* BEFORE */}
                  <div className="rounded-[6px] bg-signal-soft/70 dark:bg-signal-dark-soft/40 border border-[#F3C6C6] dark:border-[#632629] p-5">
                    <div className="text-[13px] font-semibold text-signal dark:text-signal-dark">
                      Before (observed)
                    </div>
                    <div className="text-[36px] sm:text-[42px] font-bold tracking-[-0.03em] leading-none text-ink-primary dark:text-ink-dark-primary mt-2 tabular">
                      {fmtPct(beforeRate, 2)}
                    </div>
                    <div className="text-[14px] text-ink-secondary dark:text-ink-dark-secondary mt-2.5 tabular">
                      {counterfactual.total_defects.toLocaleString()} /{' '}
                      {counterfactual.total_units.toLocaleString()} traceable units
                    </div>
                  </div>

                  {/* ARROW */}
                  <div className="flex flex-col items-center justify-center px-1">
                    <div className="h-10 w-10 rounded-full bg-surface-subtle dark:bg-surface-dark-subtle border border-line-light dark:border-line-dark flex items-center justify-center text-accent dark:text-accent-dark rotate-90 sm:rotate-0">
                      <ArrowRight className="h-5 w-5" />
                    </div>
                    <span className="mt-2 text-[13.5px] font-bold tabular text-pass dark:text-pass-dark whitespace-nowrap">
                      {absDiffSign}
                      {Math.abs(absDiffPp).toFixed(2)} pp
                    </span>
                    <span className="text-[12.5px] text-ink-muted tabular whitespace-nowrap">
                      ({counterfactual.estimated_reduction_pct >= 0 ? '−' : '+'}
                      {Math.abs(counterfactual.estimated_reduction_pct).toFixed(1)}% rel.)
                    </span>
                  </div>

                  {/* AFTER */}
                  <div className="rounded-[6px] bg-pass-soft/70 dark:bg-pass-dark-soft/40 border border-[#B7DFC7] dark:border-[#1E5236] p-5">
                    <div className="text-[13px] font-semibold text-pass dark:text-pass-dark">
                      After (counterfactual)
                    </div>
                    <div className="text-[36px] sm:text-[42px] font-bold tracking-[-0.03em] leading-none text-ink-primary dark:text-ink-dark-primary mt-2 tabular">
                      {fmtPct(afterRate, 2)}
                    </div>
                    <div className="text-[14px] text-ink-secondary dark:text-ink-dark-secondary mt-2.5 tabular">
                      Model estimate without {counterfactual.label}
                    </div>
                  </div>
                </div>

                {counterfactual.mechanism_note && (
                  <p className="text-[14px] text-ink-secondary dark:text-ink-dark-secondary mt-4 leading-relaxed">
                    {counterfactual.mechanism_note}
                  </p>
                )}
              </div>

              {/* Population Consistency Note (resolves Overview vs Evidence rate difference) */}
              {showPopulationNote && (
                <div className="flex items-start gap-2.5 rounded-[6px] bg-surface-subtle dark:bg-surface-dark-subtle border border-line-light dark:border-line-dark px-4 py-3 text-[13.5px] text-ink-secondary dark:text-ink-dark-secondary leading-relaxed">
                  <Info className="h-4 w-4 text-accent dark:text-accent-dark shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                      Why two rates?
                    </strong>{' '}
                    Overall defect rate is{' '}
                    <strong className="tabular text-ink-primary dark:text-ink-dark-primary">
                      {fmtPct(overview.kpis.overall_defect_rate, 2)}
                    </strong>{' '}
                    ({overview.kpis.total_defects.toLocaleString()} /{' '}
                    {overview.kpis.total_units.toLocaleString()} all inspected units). Evidence
                    analysis uses traceable units only:{' '}
                    <strong className="tabular text-ink-primary dark:text-ink-dark-primary">
                      {fmtPct(beforeRate, 2)}
                    </strong>{' '}
                    ({counterfactual.total_defects.toLocaleString()} /{' '}
                    {counterfactual.total_units.toLocaleString()} units with valid lot lineage).
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Plain-English Evidence Snapshot */}
          {evidence?.summary && (
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 py-3 border-y border-line-light dark:border-line-dark text-[14.5px] tabular">
              <div>
                <span className="text-ink-muted mr-2">Units in scope:</span>
                <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                  {evidence.summary.matching_units.toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-ink-muted mr-2">Defects in scope:</span>
                <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                  {evidence.summary.defect_count.toLocaleString()} (
                  {fmtPct(evidence.summary.defect_rate, 1)})
                </strong>
              </div>
              <div>
                <span className="text-ink-muted mr-2">Crack share:</span>
                <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                  {fmtPct(evidence.summary.crack_share, 1)}
                </strong>
              </div>
              <div>
                <span className="text-ink-muted mr-2">Avg. moisture:</span>
                <strong className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                  {evidence.summary.avg_moisture_pct ?? '—'}%
                </strong>
                {evidence.summary.plant_median_moisture_pct !== null &&
                  evidence.summary.plant_median_moisture_pct !== undefined && (
                    <span className="text-ink-muted ml-1.5 text-[13.5px]">
                      (plant median {evidence.summary.plant_median_moisture_pct}%)
                    </span>
                  )}
              </div>
            </div>
          )}

          {/* Collapsible Technical Section: "Show the math" */}
          <CollapsibleMath
            title="Show the math"
            subtitle="Odds ratio confidence interval, empirical excluded rate, and raw source log rows"
          >
            {/* Forest Plot + Full Counterfactual Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {stats && (
                <div className="pane p-5 sm:p-6 lg:col-span-7">
                  <div className="text-[14px] font-semibold text-ink-primary dark:text-ink-dark-primary">
                    Adjusted odds ratio &amp; 95% bootstrap confidence interval
                  </div>
                  <div className="flex flex-wrap items-baseline gap-3 mt-2 tabular">
                    <span className="text-[28px] font-bold tracking-[-0.02em]">
                      {stats.odds_ratio.toFixed(2)}×
                    </span>
                    <span className="text-[14px] text-ink-secondary dark:text-ink-dark-secondary">
                      95% CI [{stats.odds_ratio_ci_low.toFixed(2)} –{' '}
                      {stats.odds_ratio_ci_high.toFixed(2)}] · β = {stats.coef >= 0 ? '+' : ''}
                      {stats.coef.toFixed(3)}
                    </span>
                  </div>

                  {/* Log-scale Forest Axis */}
                  <div className="mt-6 mb-2 relative h-11">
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
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-surface-light dark:border-surface-dark shadow-sm"
                      style={{
                        left: `${toPct(stats.odds_ratio)}%`,
                        backgroundColor: stats.supported ? '#C82829' : '#64748B',
                      }}
                    />
                  </div>
                  <div className="relative h-5 text-[12px] text-ink-muted tabular">
                    {AXIS_TICKS.map((t) => (
                      <span
                        key={t}
                        className={`absolute -translate-x-1/2 ${
                          t === 1 ? 'font-bold text-ink-primary dark:text-ink-dark-primary' : ''
                        }`}
                        style={{ left: `${toPct(t)}%` }}
                      >
                        {t}×
                      </span>
                    ))}
                  </div>
                  <p className="text-[13.5px] text-ink-secondary dark:text-ink-dark-secondary mt-3">
                    Contrast unit: <span className="font-mono">{stats.effect_unit}</span> —{' '}
                    {stats.support_reason}.
                  </p>
                </div>
              )}

              <div className="pane p-5 sm:p-6 lg:col-span-5 space-y-3">
                <div className="text-[14px] font-semibold text-ink-primary dark:text-ink-dark-primary">
                  Additional counterfactual metrics
                </div>
                <dl className="divide-y divide-line-light dark:divide-line-dark text-[14px] tabular">
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-secondary dark:text-ink-dark-secondary">
                      Model baseline rate
                    </dt>
                    <dd className="font-semibold">{fmtPct(counterfactual.model_baseline_rate, 2)}</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-secondary dark:text-ink-dark-secondary">
                      Indicator-only reset
                    </dt>
                    <dd className="font-semibold">
                      {fmtPct(counterfactual.model_counterfactual_indicator_only_rate, 2)}
                    </dd>
                  </div>
                  {counterfactual.model_counterfactual_with_mechanism_rate !== null &&
                    counterfactual.model_counterfactual_with_mechanism_rate !== undefined && (
                      <div className="flex justify-between gap-3 py-2">
                        <dt className="text-ink-secondary dark:text-ink-dark-secondary">
                          With moisture reset
                        </dt>
                        <dd className="font-semibold">
                          {fmtPct(counterfactual.model_counterfactual_with_mechanism_rate, 2)}
                        </dd>
                      </div>
                    )}
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-secondary dark:text-ink-dark-secondary">
                      Empirical rate (excluded)
                    </dt>
                    <dd className="font-semibold">
                      {fmtPct(counterfactual.empirical_excluded_rate, 2)}{' '}
                      <span className="text-[12.5px] font-normal text-ink-muted">
                        ({counterfactual.remaining_defects_after_exclusion}/
                        {counterfactual.remaining_units_after_exclusion})
                      </span>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-secondary dark:text-ink-dark-secondary">
                      Raw defects prevented
                    </dt>
                    <dd className="font-semibold">{counterfactual.estimated_defects_prevented}</dd>
                  </div>
                </dl>
                <p className="text-[13px] text-ink-muted leading-relaxed pt-2">
                  {counterfactual.caveat}
                </p>
              </div>
            </div>

            {/* Source Log Excerpts */}
            <div className="pane-flush">
              <div className="px-5 border-b border-line-light dark:border-line-dark flex flex-wrap items-center justify-between gap-3">
                <div className="py-3 text-[14px] font-semibold text-ink-primary dark:text-ink-dark-primary">
                  Source log excerpts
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
                      className={`py-3 font-mono text-[12.5px] border-b-2 whitespace-nowrap transition-colors ${
                        logTab === t.id
                          ? 'border-accent dark:border-accent-dark text-accent dark:text-accent-dark font-semibold'
                          : 'border-transparent text-ink-muted hover:text-ink-primary dark:hover:text-ink-dark-primary'
                      }`}
                    >
                      {t.label}{' '}
                      <span className="font-normal">({t.count})</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                {logTab === 'raw_material' && (
                  <table className="w-full font-mono text-[12.5px] tabular">
                    <thead className="rt-table-head">
                      <tr>
                        <th className="px-5 py-2.5 text-left">lot_id</th>
                        <th className="px-4 py-2.5 text-left">supplier</th>
                        <th className="px-4 py-2.5 text-left">received_at</th>
                        <th className="px-4 py-2.5 text-right">moisture_pct</th>
                        <th className="px-5 py-2.5 text-right">carbon_pct</th>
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
                            <td className="px-5 py-2.5 font-semibold">{r.lot_id}</td>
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
                            <td className="px-5 py-2.5 text-right">
                              {r.carbon_pct?.toFixed(3)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {logTab === 'furnace' && (
                  <table className="w-full font-mono text-[12.5px] tabular">
                    <thead className="rt-table-head">
                      <tr>
                        <th className="px-5 py-2.5 text-left">heat_id</th>
                        <th className="px-4 py-2.5 text-left">furnace</th>
                        <th className="px-4 py-2.5 text-left">lot_ids</th>
                        <th className="px-4 py-2.5 text-left">start_time (raw)</th>
                        <th className="px-4 py-2.5 text-right">peak_temp</th>
                        <th className="px-4 py-2.5 text-right">cooling</th>
                        <th className="px-5 py-2.5 text-right">defect_rate</th>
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
                          <td className="px-5 py-2.5 font-semibold">{r.heat_id}</td>
                          <td className="px-4 py-2.5">{r.furnace_id}</td>
                          <td className="px-4 py-2.5">{r.lot_ids}</td>
                          <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary">
                            {r.start_time_raw}
                          </td>
                          <td className="px-4 py-2.5 text-right">{r.peak_temp} °C</td>
                          <td className="px-4 py-2.5 text-right">{r.cooling_rate}</td>
                          <td
                            className={`px-5 py-2.5 text-right ${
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
                  <table className="w-full font-mono text-[12.5px] tabular">
                    <thead className="rt-table-head">
                      <tr>
                        <th className="px-5 py-2.5 text-left">unit_id</th>
                        <th className="px-4 py-2.5 text-left">heat_id</th>
                        <th className="px-4 py-2.5 text-left">line / shift / op</th>
                        <th className="px-4 py-2.5 text-left">ts (unix)</th>
                        <th className="px-4 py-2.5 text-right">torque</th>
                        <th className="px-5 py-2.5 text-left">inspection</th>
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
                          <td className="px-5 py-2.5 font-semibold">{r.unit_id}</td>
                          <td className="px-4 py-2.5">{r.heat_id}</td>
                          <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary">
                            {r.line} · {r.shift} · {r.operator}
                          </td>
                          <td className="px-4 py-2.5 text-ink-muted">{r.ts_epoch}</td>
                          <td className="px-4 py-2.5 text-right">{r.torque}</td>
                          <td className="px-5 py-2.5">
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
          </CollapsibleMath>
        </>
      ) : null}
    </div>
  );
}
