import React, { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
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
import { Badge, CIPlot, SupportBadge } from './ui';

const STRAT_COLORS = ['#94A3B8', '#171717', '#DC2626', '#D97706'];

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

  const grid = isDark ? '#242833' : '#F1F1F1';
  const tick = isDark ? '#8B92A0' : '#737373';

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

  const stratifiedCheck = useMemo(() => {
    const checks = corrected?.stratified_checks || [];
    return checks.find((c) => c.stratifier_type.includes('lot')) || checks[0] || null;
  }, [corrected]);

  const stratifiedChartData = useMemo(() => {
    if (!stratifiedCheck) return [];
    return stratifiedCheck.strata.map((s) => {
      const row = { stratum: s.stratum };
      for (const lv of s.levels) row[lv.value] = Number((lv.defect_rate * 100).toFixed(2));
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

  const handleCheck = () => {
    setRevealing(true);
    setTimeout(() => {
      onCheckConfounders(true);
      setRevealing(false);
    }, 200);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Root-cause investigation</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Compare raw defect rates against a joint logistic model across{' '}
            {corrected?.model_info?.n_observations?.toLocaleString()} traced units. Rankings are
            plausible causes with evidence, not proof.
          </p>
        </div>
        {!checkedConfounders ? (
          <button
            onClick={handleCheck}
            disabled={revealing}
            className="shrink-0 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#111] px-4 py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-60 transition"
          >
            {revealing ? 'Checking...' : 'Check for confounders'}
          </button>
        ) : (
          <button
            onClick={() => onCheckConfounders(false)}
            className="shrink-0 rounded-lg border border-[#E2E2E2] dark:border-[#2C313E] bg-white dark:bg-[#161920] px-3.5 py-2 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-[#1D212A] transition"
          >
            Reset comparison
          </button>
        )}
      </div>

      {/* Plain-language confounder notes */}
      {checkedConfounders && (corrected?.confounder_explanations || []).length > 0 && (
        <div className="space-y-2.5 animate-fade-in">
          {corrected.confounder_explanations.map((exp) => (
            <div
              key={exp.confounder_factor}
              className="surface p-4 border-l-[3px] border-l-amber-500 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <p className="text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                <span className="font-semibold text-amber-700 dark:text-amber-400 mr-1.5">
                  Confounder found:
                </span>
                {exp.message}
              </p>
              <button
                onClick={() => onInspectFactor(exp.explained_by_factor)}
                className="shrink-0 inline-flex items-center gap-1 text-sm font-medium hover:opacity-70 transition whitespace-nowrap"
              >
                See evidence
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Side-by-side comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Naive */}
        <div className="surface overflow-hidden">
          <div className="px-6 py-4 border-b border-[#F0F0F0] dark:border-[#242833] flex items-baseline justify-between">
            <div>
              <h2 className="text-[15px] font-semibold">Unadjusted ranking</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Raw defect rate per factor level
              </p>
            </div>
            <span className="text-xs text-neutral-400 tabular">
              Overall {fmtPct(naive?.overall_defect_rate, 1)}
            </span>
          </div>

          <div className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
            {topNaive.map((row) => {
              const adj = correctedLookup[row.factor];
              const isConf = checkedConfounders && confounderSet.has(row.factor);
              const isCause = checkedConfounders && adj?.supported;
              const isDropped = checkedConfounders && adj && !adj.supported && !isConf;

              return (
                <button
                  key={row.factor}
                  onClick={() => onInspectFactor(row.factor)}
                  className={`w-full text-left px-6 py-3 flex items-center justify-between gap-4 hover:bg-neutral-50 dark:hover:bg-[#1B1F28] transition ${
                    isDropped ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-neutral-400 w-5 shrink-0 tabular">
                      {row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className={`text-sm font-medium truncate ${isDropped ? 'line-through' : ''}`}>
                        {row.label}
                      </div>
                      <div className="text-xs text-neutral-400 tabular">
                        {row.sample_count} units · {row.lift.toFixed(1)}× lift
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {checkedConfounders && (
                      isCause ? (
                        <Badge tone="cause">#{adj.corrected_discrete_rank}</Badge>
                      ) : isConf ? (
                        <Badge tone="confounded">Confounded</Badge>
                      ) : (
                        <Badge tone="neutral">Not supported</Badge>
                      )
                    )}
                    <span className="font-mono text-sm font-medium tabular w-12 text-right">
                      {fmtPct(row.defect_rate, 1)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Corrected */}
        <div className="surface overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#F0F0F0] dark:border-[#242833] flex items-baseline justify-between">
            <div>
              <h2 className="text-[15px] font-semibold">Adjusted ranking</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                L2 logistic regression · {corrected?.model_info?.n_bootstrap} bootstrap CIs
              </p>
            </div>
            <span className="text-xs text-neutral-400">95% CI vs 1.0×</span>
          </div>

          {!checkedConfounders ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <p className="text-sm font-medium max-w-xs">
                Run the joint model to see which suspects hold up after controlling for routing and process variables.
              </p>
              <button
                onClick={handleCheck}
                className="mt-4 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#111] px-4 py-2 text-sm font-medium hover:opacity-90 transition"
              >
                Check for confounders
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F0F0] dark:divide-[#242833] animate-fade-in">
              {/* Supported discrete */}
              <div className="py-1">
                <div className="px-6 py-2 text-xs font-medium text-red-700 dark:text-red-400">
                  Plausible causes ({supportedDiscrete.length})
                </div>
                {supportedDiscrete.map((f) => (
                  <button
                    key={f.factor}
                    onClick={() => onInspectFactor(f.factor)}
                    className="w-full text-left px-6 py-3 flex items-center justify-between gap-3 hover:bg-red-50/40 dark:hover:bg-red-950/20 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">
                        {f.corrected_discrete_rank}. {f.label}
                      </div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400 tabular">
                        Was #{f.naive_rank ?? '—'} unadjusted · {f.sample_count} units
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <CIPlot
                        or={f.odds_ratio}
                        ciLow={f.odds_ratio_ci_low}
                        ciHigh={f.odds_ratio_ci_high}
                        supported
                      />
                      <div className="text-right font-mono tabular w-20">
                        <div className="text-sm font-semibold text-red-700 dark:text-red-400">
                          {f.odds_ratio.toFixed(2)}×
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          {f.odds_ratio_ci_low.toFixed(2)}–{f.odds_ratio_ci_high.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Continuous */}
              <div className="py-1">
                <div className="px-6 py-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Process measurements (per 1 SD)
                </div>
                {continuousFactors.map((cf) => (
                  <button
                    key={cf.factor}
                    onClick={() => onInspectFactor(cf.factor)}
                    className="w-full text-left px-6 py-2.5 flex items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-[#1B1F28] transition"
                  >
                    <span className="text-sm truncate">{cf.label}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <CIPlot
                        or={cf.odds_ratio}
                        ciLow={cf.odds_ratio_ci_low}
                        ciHigh={cf.odds_ratio_ci_high}
                        supported={cf.supported}
                      />
                      <span className="font-mono text-xs tabular text-neutral-600 dark:text-neutral-300 w-20 text-right">
                        {cf.odds_ratio.toFixed(2)}×
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Insufficient evidence */}
              <div>
                <button
                  onClick={() => setShowRuledOut((v) => !v)}
                  className="w-full px-6 py-2.5 flex items-center justify-between text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
                >
                  <span>Not supported ({ruledOut.length})</span>
                  <span>{showRuledOut ? 'Hide' : 'Show'}</span>
                </button>
                {showRuledOut && (
                  <div className="pb-2">
                    {ruledOut.map((f) => (
                      <button
                        key={f.factor}
                        onClick={() => onInspectFactor(f.factor)}
                        className="w-full text-left px-6 py-2 flex items-center justify-between gap-2 hover:bg-neutral-50 dark:hover:bg-[#1B1F28] transition text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate text-neutral-600 dark:text-neutral-300">{f.label}</span>
                          <SupportBadge label={f.support_label} confounded={confounderSet.has(f.factor)} />
                        </div>
                        <span className="font-mono text-xs text-neutral-400 tabular shrink-0">
                          {f.odds_ratio.toFixed(2)}× ({f.odds_ratio_ci_low.toFixed(2)}–{f.odds_ratio_ci_high.toFixed(2)})
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Stratified verification */}
      {checkedConfounders && stratifiedCheck && (
        <div className="surface p-6 animate-fade-in">
          <div className="mb-5">
            <h2 className="text-[15px] font-semibold">
              Stratified check: {stratifiedCheck.target_type} rate inside each{' '}
              {stratifiedCheck.stratifier_type}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Comparing furnaces within the same material group removes the routing bias.
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stratifiedChartData} margin={{ top: 4, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={grid} vertical={false} />
                  <XAxis dataKey="stratum" tick={{ fill: tick, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v) => [`${v}%`, 'Defect rate']}
                    contentStyle={{
                      backgroundColor: isDark ? '#161920' : '#FFFFFF',
                      borderColor: isDark ? '#2A2F3A' : '#E5E5E5',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {stratifiedKeys.map((k, idx) => (
                    <Bar
                      key={k}
                      dataKey={k}
                      name={`Furnace ${k}`}
                      fill={isDark && idx === 1 ? '#E5E7EB' : STRAT_COLORS[idx % STRAT_COLORS.length]}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="lg:col-span-5 overflow-x-auto">
              <table className="w-full text-xs tabular">
                <thead>
                  <tr className="border-b border-[#EAEAEA] dark:border-[#242833] text-neutral-500">
                    <th className="py-2 pr-3 text-left font-medium">Group</th>
                    {stratifiedKeys.map((k) => (
                      <th key={k} className="py-2 px-3 text-right font-medium">{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
                  {stratifiedCheck.strata.map((st) => (
                    <tr key={st.stratum}>
                      <td className="py-2.5 pr-3 font-medium">{st.stratum}</td>
                      {stratifiedKeys.map((k) => {
                        const cell = st.levels.find((l) => l.value === k);
                        return (
                          <td key={k} className="py-2.5 px-3 text-right">
                            {cell ? (
                              <>
                                <div className="font-mono font-medium">{fmtPct(cell.defect_rate, 1)}</div>
                                <div className="text-[10px] text-neutral-400">
                                  {cell.defect_count}/{cell.sample_count}
                                </div>
                              </>
                            ) : (
                              <span className="text-neutral-300 dark:text-neutral-600">—</span>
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
