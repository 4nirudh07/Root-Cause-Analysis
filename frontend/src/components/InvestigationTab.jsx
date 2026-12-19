import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtPct } from '../api';
import { getChartTheme, STRATA_PALETTE } from '../theme';
import { MiniForestPlot, PageHeader, SectionTitle, StatusTag } from './ui';

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export default function InvestigationTab({
  naive,
  corrected,
  isDark,
  checkedConfounders,
  onCheckConfounders,
  onInspectFactor,
}) {
  const [revealing, setRevealing] = useState(false);
  const [showRuledOut, setShowRuledOut] = useState(true);
  const [stratIndex, setStratIndex] = useState(null);

  const theme = getChartTheme(isDark);

  const topNaive = useMemo(() => (naive?.ranked_factors || []).slice(0, 10), [naive]);

  const correctedLookup = useMemo(() => {
    const m = {};
    for (const f of corrected?.all_factors || []) m[f.factor] = f;
    return m;
  }, [corrected]);

  const confounderSet = useMemo(
    () => new Set((corrected?.confounder_explanations || []).map((c) => c.confounder_factor)),
    [corrected]
  );

  const supportedDiscrete = corrected?.supported_discrete_causes || [];
  const continuousFactors = (corrected?.all_factors || []).filter((f) => f.kind === 'continuous');
  const ruledOut = (corrected?.insufficient_evidence || [])
    .filter((f) => f.kind === 'discrete')
    .slice(0, 8);

  const allStratChecks = useMemo(() => corrected?.stratified_checks || [], [corrected]);
  const defaultStratIdx = useMemo(() => {
    const idx = allStratChecks.findIndex((c) => c.stratifier_type?.includes('lot'));
    return idx >= 0 ? idx : 0;
  }, [allStratChecks]);

  const activeStratIdx =
    stratIndex !== null && stratIndex < allStratChecks.length ? stratIndex : defaultStratIdx;
  const stratifiedCheck = allStratChecks[activeStratIdx] || null;

  const stratifiedChartData = useMemo(() => {
    if (!stratifiedCheck) return [];
    return stratifiedCheck.strata.map((s) => {
      const row = { stratum: s.stratum };
      for (const lv of s.levels) {
        row[lv.value] = Number((lv.defect_rate * 100).toFixed(2));
      }
      return row;
    });
  }, [stratifiedCheck]);

  const stratifiedKeys = useMemo(() => {
    if (!stratifiedCheck) return [];
    const s = new Set();
    for (const st of stratifiedCheck.strata) {
      for (const lv of st.levels) s.add(lv.value);
    }
    return Array.from(s).sort();
  }, [stratifiedCheck]);

  const targetTypeLabel = capitalize(stratifiedCheck?.target_type || 'Level');

  const handleCheck = () => {
    setRevealing(true);
    setTimeout(() => {
      onCheckConfounders(true);
      setRevealing(false);
    }, 220);
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        eyebrow="03 · Confounding Adjustment"
        title="Root-Cause Investigation"
        description={`Joint L2-regularized logistic regression (${
          corrected?.model_info?.n_observations?.toLocaleString() ?? '—'
        } units, ${corrected?.model_info?.n_features ?? '—'} features, ${
          corrected?.model_info?.n_bootstrap ?? '—'
        } bootstrap resamples). Outputs indicate plausible causes with evidence — never proof.`}
        actions={
          !checkedConfounders ? (
            <button onClick={handleCheck} disabled={revealing} className="rt-btn-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              {revealing ? 'Adjusting...' : 'Check for confounders'}
            </button>
          ) : (
            <button onClick={() => onCheckConfounders(false)} className="rt-btn-secondary">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset view
            </button>
          )
        }
      />

      {/* Confounder Diagnostic Banners */}
      {checkedConfounders && (corrected?.confounder_explanations || []).length > 0 && (
        <div className="space-y-2.5 animate-view-enter">
          {corrected.confounder_explanations.map((exp) => (
            <div
              key={exp.confounder_factor}
              className="pane border-l-[3px] border-l-ochre dark:border-l-ochre-dark px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="section-label text-ochre dark:text-ochre-dark">
                  Confounder detected · {exp.confounder_label}
                </div>
                <p className="text-[13px] text-ink-primary dark:text-ink-dark-primary mt-1 leading-relaxed">
                  {exp.message}
                </p>
              </div>
              <button
                onClick={() => onInspectFactor(exp.explained_by_factor)}
                className="rt-btn-secondary shrink-0 text-accent dark:text-accent-dark border-accent/30 dark:border-accent-dark/30"
              >
                Inspect {exp.explained_by_factor.split('=')[1] || exp.explained_by_factor}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Side-by-Side Comparison: Naive vs Corrected */}
      <div className="pane-flush grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-line-light dark:divide-line-dark">
        {/* LEFT: Naive Univariate Ranking */}
        <div className="flex flex-col min-w-0">
          <div className="px-5 py-4 border-b border-line-light dark:border-line-dark flex items-end justify-between gap-3">
            <SectionTitle eyebrow="Before adjustment" title="Naive univariate ranking" />
            <span className="font-mono text-[11px] text-ink-muted dark:text-ink-dark-secondary tabular shrink-0">
              mean {fmtPct(naive?.overall_defect_rate, 2)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead className="rt-table-head">
                <tr>
                  <th className="px-4 py-2.5 text-left w-10">#</th>
                  <th className="px-2 py-2.5 text-left">Factor</th>
                  <th className="px-2 py-2.5 text-right">n</th>
                  <th className="px-2 py-2.5 text-right">Rate</th>
                  <th className="px-2 py-2.5 text-right">Lift</th>
                  {checkedConfounders && <th className="px-4 py-2.5 text-right">Delta</th>}
                </tr>
              </thead>
              <tbody>
                {topNaive.map((row, idx) => {
                  const adj = correctedLookup[row.factor];
                  const isConf = checkedConfounders && confounderSet.has(row.factor);
                  const isCause = checkedConfounders && adj?.supported;
                  const isDropped = checkedConfounders && adj && !adj.supported && !isConf;
                  const maxRate = Math.max(0.01, topNaive[0]?.defect_rate || 0.01);
                  const barW = Math.min(100, (row.defect_rate / maxRate) * 100);

                  return (
                    <tr
                      key={row.factor}
                      onClick={() => onInspectFactor(row.factor)}
                      style={checkedConfounders ? { animationDelay: `${idx * 28}ms` } : undefined}
                      className={`border-b border-line-light/70 dark:border-line-dark/80 last:border-b-0 cursor-pointer transition-colors hover:bg-surface-subtle dark:hover:bg-surface-dark-subtle ${
                        checkedConfounders ? 'animate-row-reveal' : ''
                      } ${isDropped ? 'opacity-50' : ''} ${
                        isConf
                          ? 'bg-ochre-soft/60 dark:bg-ochre-dark-soft/40'
                          : isCause
                          ? 'bg-signal-soft/60 dark:bg-signal-dark-soft/40'
                          : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono text-[11.5px] tabular text-ink-muted">
                        {String(row.rank).padStart(2, '0')}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className={`font-medium ${isDropped ? 'line-through' : ''}`}>
                          {row.label}
                        </div>
                        <div className="h-[4px] w-28 rounded-full bg-line-light dark:bg-line-dark mt-1.5 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${barW}%`,
                              backgroundColor: isConf
                                ? theme.amber
                                : isCause
                                ? theme.signal
                                : theme.muted,
                            }}
                          />
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-[11.5px] tabular text-ink-secondary dark:text-ink-dark-secondary">
                        {row.sample_count}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-[12px] tabular font-semibold">
                        {fmtPct(row.defect_rate, 1)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-[11.5px] tabular text-ink-secondary dark:text-ink-dark-secondary">
                        {row.lift.toFixed(2)}×
                      </td>
                      {checkedConfounders && (
                        <td className="px-4 py-2.5 text-right font-mono text-[10.5px] whitespace-nowrap">
                          {isCause ? (
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-signal-soft dark:bg-signal-dark-soft text-signal dark:text-signal-dark font-semibold">
                              → #{adj.corrected_discrete_rank}
                            </span>
                          ) : isConf ? (
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-ochre-soft dark:bg-ochre-dark-soft text-ochre dark:text-ochre-dark font-semibold">
                              CONF.
                            </span>
                          ) : (
                            <span className="text-ink-muted">NS</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT: Corrected Joint L2 Logistic Ranking */}
        <div className="flex flex-col min-w-0">
          <div className="px-5 py-4 border-b border-line-light dark:border-line-dark flex items-end justify-between gap-3">
            <SectionTitle
              eyebrow="After adjustment"
              title="Corrected ranking (joint L2 logistic)"
            />
            <span className="font-mono text-[10.5px] text-ink-muted dark:text-ink-dark-secondary shrink-0">
              95% CI vs OR = 1.0
            </span>
          </div>

          {!checkedConfounders ? (
            <div className="flex-1 flex flex-col justify-center p-8 sm:p-10">
              <div className="max-w-sm space-y-4">
                <div className="section-label text-accent dark:text-accent-dark">
                  Model specification ready
                </div>
                <p className="text-[14px] font-medium text-ink-primary dark:text-ink-dark-primary leading-snug">
                  Hold all production stages constant simultaneously to isolate true defect drivers.
                </p>
                <dl className="divide-y divide-line-light dark:divide-line-dark text-[12px] pt-1">
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-ink-muted">Discrete blocks</dt>
                    <dd className="font-mono text-[11px] text-right text-ink-secondary dark:text-ink-dark-secondary">
                      lot, supplier, furnace, line, shift, operator
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-ink-muted">Continuous</dt>
                    <dd className="font-mono text-[11px] text-right text-ink-secondary dark:text-ink-dark-secondary">
                      moisture_pct, peak_temp, cooling_rate
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-ink-muted">Support filter</dt>
                    <dd className="font-mono text-[11px] text-right text-ink-secondary dark:text-ink-dark-secondary">
                      n ≥ {corrected?.model_info?.min_samples ?? 30}, defects ≥{' '}
                      {corrected?.model_info?.min_defects ?? 5}, CI excludes 1.0
                    </dd>
                  </div>
                </dl>
                <button onClick={handleCheck} className="rt-btn-primary mt-2">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Check for confounders
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 divide-y divide-line-light dark:divide-line-dark animate-view-enter">
              {/* Supported Discrete Causes */}
              <div>
                <div className="px-4 py-2 bg-surface-subtle dark:bg-surface-dark-subtle text-[10px] font-semibold uppercase tracking-[0.09em] text-signal dark:text-signal-dark">
                  Supported plausible causes · Discrete ({supportedDiscrete.length})
                </div>
                {supportedDiscrete.length === 0 ? (
                  <p className="px-4 py-4 text-[12.5px] text-ink-muted">
                    No discrete factor passed sample-size and 95% CI criteria.
                  </p>
                ) : (
                  <table className="w-full text-[12.5px]">
                    <tbody>
                      {supportedDiscrete.map((f, i) => (
                        <tr
                          key={f.factor}
                          onClick={() => onInspectFactor(f.factor)}
                          style={{ animationDelay: `${i * 45}ms` }}
                          className="rt-table-row cursor-pointer animate-row-reveal hover:bg-signal-soft/70 dark:hover:bg-signal-dark-soft/50"
                        >
                          <td className="px-4 py-2.5 font-mono text-[12px] tabular text-signal dark:text-signal-dark font-semibold w-10">
                            {String(f.corrected_discrete_rank).padStart(2, '0')}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                              {f.label}
                            </div>
                            <div className="font-mono text-[10.5px] text-ink-muted mt-0.5">
                              naive #{f.naive_rank ?? '—'} · n={f.sample_count}
                            </div>
                          </td>
                          <td className="px-2 py-2.5">
                            <MiniForestPlot
                              or={f.odds_ratio}
                              ciLow={f.odds_ratio_ci_low}
                              ciHigh={f.odds_ratio_ci_high}
                              supported
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular whitespace-nowrap">
                            <div className="text-[12.5px] font-semibold text-signal dark:text-signal-dark">
                              {f.odds_ratio.toFixed(2)}×
                            </div>
                            <div className="text-[10px] text-ink-muted">
                              [{f.odds_ratio_ci_low.toFixed(2)}, {f.odds_ratio_ci_high.toFixed(2)}]
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Continuous Variables */}
              <div>
                <div className="px-4 py-2 bg-surface-subtle dark:bg-surface-dark-subtle text-[10px] font-semibold uppercase tracking-[0.09em] text-ink-muted dark:text-ink-dark-secondary">
                  Continuous variables · Per 1 SD
                </div>
                <table className="w-full text-[12.5px]">
                  <tbody>
                    {continuousFactors.map((cf) => (
                      <tr
                        key={cf.factor}
                        onClick={() => onInspectFactor(cf.factor)}
                        className="rt-table-row cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-medium">{cf.label}</td>
                        <td className="px-2 py-2.5">
                          <MiniForestPlot
                            or={cf.odds_ratio}
                            ciLow={cf.odds_ratio_ci_low}
                            ciHigh={cf.odds_ratio_ci_high}
                            supported={cf.supported}
                            width={92}
                          />
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-[11.5px] tabular whitespace-nowrap">
                          <span className="font-semibold">{cf.odds_ratio.toFixed(2)}×</span>{' '}
                          <span className="text-[10px] text-ink-muted">
                            [{cf.odds_ratio_ci_low.toFixed(2)}, {cf.odds_ratio_ci_high.toFixed(2)}]
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <StatusTag status={cf.support_label} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Insufficient Evidence (Collapsible) */}
              <div>
                <button
                  onClick={() => setShowRuledOut((v) => !v)}
                  className="w-full px-4 py-2.5 bg-surface-subtle dark:bg-surface-dark-subtle text-[10px] font-semibold uppercase tracking-[0.09em] text-ink-muted dark:text-ink-dark-secondary flex items-center justify-between hover:text-ink-primary dark:hover:text-ink-dark-primary transition-colors"
                >
                  <span>Not supported / Insufficient evidence ({ruledOut.length})</span>
                  {showRuledOut ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {showRuledOut && (
                  <table className="w-full text-[12px]">
                    <tbody>
                      {ruledOut.map((f) => (
                        <tr
                          key={f.factor}
                          onClick={() => onInspectFactor(f.factor)}
                          className="rt-table-row cursor-pointer"
                        >
                          <td className="px-4 py-2 text-ink-secondary dark:text-ink-dark-secondary">
                            {f.label}
                          </td>
                          <td className="px-2 py-2">
                            <MiniForestPlot
                              or={f.odds_ratio}
                              ciLow={f.odds_ratio_ci_low}
                              ciHigh={f.odds_ratio_ci_high}
                              supported={false}
                              width={84}
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular text-[11px] text-ink-muted whitespace-nowrap">
                            {f.odds_ratio.toFixed(2)}× [{f.odds_ratio_ci_low.toFixed(2)},{' '}
                            {f.odds_ratio_ci_high.toFixed(2)}]
                          </td>
                          <td className="px-4 py-2 text-right">
                            <StatusTag
                              status={confounderSet.has(f.factor) ? 'confounded' : f.support_label}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Stratified Verification */}
      {checkedConfounders && stratifiedCheck && (
        <div className="pane p-5 sm:p-6 animate-view-enter">
          <div className="pb-4 border-b border-line-light dark:border-line-dark flex flex-wrap items-end justify-between gap-3">
            <SectionTitle
              eyebrow="Stratified verification · Simpson's paradox check"
              title={`${stratifiedCheck.target_type.toUpperCase()} defect rate within each ${
                stratifiedCheck.stratifier_type
              } stratum`}
            />
            {allStratChecks.length > 1 && (
              <div className="inline-flex rounded-[4px] border border-line-light dark:border-line-dark bg-surface-subtle dark:bg-surface-dark-subtle p-0.5 gap-0.5">
                {allStratChecks.map((sc, idx) => (
                  <button
                    key={`${sc.target_type}-${sc.stratifier_type}`}
                    onClick={() => setStratIndex(idx)}
                    className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
                      idx === activeStratIdx
                        ? 'bg-surface-light dark:bg-surface-dark text-ink-primary dark:text-ink-dark-primary shadow-sm'
                        : 'text-ink-muted hover:text-ink-primary dark:hover:text-ink-dark-primary'
                    }`}
                  >
                    by {sc.stratifier_type}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5 items-center">
            <div className="lg:col-span-7 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stratifiedChartData}
                  margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                >
                  <CartesianGrid stroke={theme.grid} strokeDasharray="2 3" vertical={false} />
                  <XAxis
                    dataKey="stratum"
                    tick={{ fill: theme.tick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: theme.axis }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: theme.tick, fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [`${v}%`, 'Defect rate']}
                    contentStyle={theme.tooltipStyle}
                    labelStyle={theme.tooltipLabelStyle}
                  />
                  <Legend wrapperStyle={theme.legendStyle} />
                  {stratifiedKeys.map((k, idx) => (
                    <Bar
                      key={k}
                      dataKey={k}
                      name={`${targetTypeLabel} ${k}`}
                      fill={STRATA_PALETTE[idx % STRATA_PALETTE.length]}
                      radius={[2, 2, 0, 0]}
                      maxBarSize={42}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-5 overflow-x-auto">
              <table className="w-full font-mono text-[12px] tabular border border-line-light dark:border-line-dark rounded-[4px] overflow-hidden">
                <thead className="rt-table-head">
                  <tr>
                    <th className="text-left px-3 py-2">Stratum</th>
                    {stratifiedKeys.map((k) => (
                      <th key={k} className="text-right px-3 py-2">
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {stratifiedCheck.strata.map((st) => (
                    <tr key={st.stratum} className="rt-table-row">
                      <td className="px-3 py-2.5 font-medium text-ink-primary dark:text-ink-dark-primary">
                        {st.stratum}
                      </td>
                      {stratifiedKeys.map((k) => {
                        const cell = st.levels.find((l) => l.value === k);
                        return (
                          <td key={k} className="px-3 py-2.5 text-right">
                            {cell ? (
                              <>
                                <div className="font-semibold text-ink-primary dark:text-ink-dark-primary">
                                  {fmtPct(cell.defect_rate, 1)}
                                </div>
                                <div className="text-[10px] text-ink-muted">
                                  {cell.defect_count}/{cell.sample_count}
                                </div>
                              </>
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
