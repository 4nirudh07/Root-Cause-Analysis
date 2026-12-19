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
import { MiniForestPlot, StatusTag } from './ui';

const STRAT_COLORS = ['#7A818B', '#0E6B6B', '#C2362B', '#9E5E0E'];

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

  const grid = isDark ? '#22262C' : '#ECECE7';
  const tick = isDark ? '#7E8590' : '#6B7078';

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

  const handleCheck = () => {
    setRevealing(true);
    setTimeout(() => {
      onCheckConfounders(true);
      setRevealing(false);
    }, 220);
  };

  return (
    <div className="space-y-5 animate-view-enter">
      {/* Methodology & Trigger Strip */}
      <div className="pane px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <div className="section-label">Method · Joint confounding adjustment</div>
          <p className="text-xs text-[#3B4046] dark:text-[#C4C9D1] mt-1 leading-relaxed">
            Compares unadjusted univariate defect rates against L2-regularized logistic regression
            ({corrected?.model_info?.n_observations?.toLocaleString()} units,{' '}
            {corrected?.model_info?.n_features} features,{' '}
            {corrected?.model_info?.n_bootstrap} bootstrap resamples). Outputs indicate{' '}
            <strong className="font-semibold">plausible causes with evidence</strong>, never proof.
          </p>
        </div>
        {!checkedConfounders ? (
          <button
            onClick={handleCheck}
            disabled={revealing}
            className="bg-[#0E6B6B] text-white px-4 py-2 font-mono text-xs font-medium uppercase tracking-[0.06em] rounded-[2px] hover:bg-[#0B5757] disabled:opacity-60 transition shrink-0"
          >
            {revealing ? 'Adjusting...' : 'Check for confounders'}
          </button>
        ) : (
          <button
            onClick={() => onCheckConfounders(false)}
            className="border border-[#CFCFC9] dark:border-[#2E333B] px-3.5 py-1.5 font-mono text-xs font-medium text-[#3B4046] dark:text-[#C4C9D1] rounded-[2px] hover:bg-[#F0F0EC] dark:hover:bg-[#1D2126] transition shrink-0"
          >
            Reset view
          </button>
        )}
      </div>

      {/* Plain-language Confounder Diagnostics */}
      {checkedConfounders && (corrected?.confounder_explanations || []).length > 0 && (
        <div className="space-y-2.5 animate-view-enter">
          {corrected.confounder_explanations.map((exp) => (
            <div
              key={exp.confounder_factor}
              className="pane border-l-[3px] border-l-[#9E5E0E] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="section-label text-[#9E5E0E] dark:text-[#E0A95B]">
                  Confounder detected · {exp.confounder_label}
                </div>
                <p className="text-[13px] text-[#14171A] dark:text-[#EAECEF] mt-1 leading-relaxed">
                  {exp.message}
                </p>
              </div>
              <button
                onClick={() => onInspectFactor(exp.explained_by_factor)}
                className="shrink-0 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#0E6B6B] dark:text-[#66B8B8] hover:underline"
              >
                Inspect {exp.explained_by_factor.split('=')[1] || exp.explained_by_factor}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Split Comparison Table (Naive vs Adjusted) */}
      <div className="pane grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#DFDFD9] dark:divide-[#25292F] overflow-hidden">
        {/* LEFT: Naive Univariate Table */}
        <div className="flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#ECECE7] dark:border-[#20242A] flex items-baseline justify-between">
            <div>
              <div className="section-label">Before adjustment</div>
              <h3 className="text-sm font-semibold mt-0.5">Naive univariate ranking</h3>
            </div>
            <span className="font-mono text-[11px] text-[#6B7078] dark:text-[#8A919C] tabular">
              mean {fmtPct(naive?.overall_defect_rate, 2)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#ECECE7] dark:border-[#20242A] bg-[#FAF9F7] dark:bg-[#171A1E] font-mono text-[10px] uppercase tracking-[0.07em] text-[#6B7078] dark:text-[#8A919C]">
                  <th className="px-4 py-2 text-left w-10">#</th>
                  <th className="px-2 py-2 text-left">Factor</th>
                  <th className="px-2 py-2 text-right">n</th>
                  <th className="px-2 py-2 text-right">Rate</th>
                  <th className="px-2 py-2 text-right">Lift</th>
                  {checkedConfounders && <th className="px-4 py-2 text-right">Delta</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                {topNaive.map((row, idx) => {
                  const adj = correctedLookup[row.factor];
                  const isConf = checkedConfounders && confounderSet.has(row.factor);
                  const isCause = checkedConfounders && adj?.supported;
                  const isDropped = checkedConfounders && adj && !adj.supported && !isConf;
                  const barW = Math.min(100, (row.defect_rate / Math.max(0.01, topNaive[0].defect_rate)) * 100);

                  return (
                    <tr
                      key={row.factor}
                      onClick={() => onInspectFactor(row.factor)}
                      style={checkedConfounders ? { animationDelay: `${idx * 30}ms` } : undefined}
                      className={`cursor-pointer transition-colors hover:bg-[#F6F6F3] dark:hover:bg-[#1A1E23] ${
                        checkedConfounders ? 'animate-row-reveal' : ''
                      } ${isDropped ? 'opacity-50' : ''} ${
                        isConf ? 'bg-[#FAF4EA]/60 dark:bg-[#231B0E]/40' : isCause ? 'bg-[#FBF1F0]/60 dark:bg-[#261211]/40' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono tabular text-[#7A818B]">
                        {String(row.rank).padStart(2, '0')}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className={`font-medium ${isDropped ? 'line-through' : ''}`}>
                          {row.label}
                        </div>
                        <div className="h-[3px] w-28 bg-[#EAEAE4] dark:bg-[#25292F] mt-1">
                          <div
                            className="h-full transition-all duration-500"
                            style={{
                              width: `${barW}%`,
                              backgroundColor: isConf ? '#9E5E0E' : isCause ? '#C2362B' : '#7A818B',
                            }}
                          />
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular text-[#6B7078] dark:text-[#8A919C]">
                        {row.sample_count}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular font-medium">
                        {fmtPct(row.defect_rate, 1)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular text-[#5C626B] dark:text-[#98A0AB]">
                        {row.lift.toFixed(2)}×
                      </td>
                      {checkedConfounders && (
                        <td className="px-4 py-2.5 text-right font-mono text-[10px] whitespace-nowrap">
                          {isCause ? (
                            <span className="text-[#C2362B] dark:text-[#EF8C84] font-semibold">
                              → #{adj.corrected_discrete_rank}
                            </span>
                          ) : isConf ? (
                            <span className="text-[#9E5E0E] dark:text-[#E0A95B] font-semibold">
                              CONF.
                            </span>
                          ) : (
                            <span className="text-[#7A818B]">NS</span>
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

        {/* RIGHT: Corrected L2 Model Table */}
        <div className="flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#ECECE7] dark:border-[#20242A] flex items-baseline justify-between">
            <div>
              <div className="section-label text-[#0E6B6B] dark:text-[#66B8B8]">After adjustment</div>
              <h3 className="text-sm font-semibold mt-0.5">Corrected ranking (joint L2 logistic)</h3>
            </div>
            <span className="font-mono text-[10px] text-[#6B7078] dark:text-[#8A919C]">
              95% CI vs OR = 1.0
            </span>
          </div>

          {!checkedConfounders ? (
            <div className="flex-1 flex flex-col justify-center p-8">
              <div className="max-w-sm space-y-3">
                <div className="section-label">Model specification ready</div>
                <p className="text-sm font-medium">
                  Hold all production stages constant simultaneously to isolate true defect drivers.
                </p>
                <dl className="divide-y divide-[#ECECE7] dark:divide-[#20242A] font-mono text-[11px] text-[#5C626B] dark:text-[#98A0AB] pt-1">
                  <div className="flex justify-between py-1.5">
                    <dt>Discrete blocks</dt>
                    <dd>lot, supplier, furnace, line, shift, operator</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt>Continuous</dt>
                    <dd>moisture_pct, peak_temp, cooling_rate</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt>Support filter</dt>
                    <dd>n ≥ 30, defects ≥ 5, CI excludes 1.0</dd>
                  </div>
                </dl>
                <button
                  onClick={handleCheck}
                  className="mt-2 bg-[#0E6B6B] text-white px-4 py-2 font-mono text-xs font-medium uppercase tracking-[0.06em] rounded-[2px] hover:bg-[#0B5757] transition"
                >
                  Check for confounders
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 divide-y divide-[#ECECE7] dark:divide-[#20242A] animate-view-enter">
              {/* Supported discrete causes */}
              <div>
                <div className="px-4 py-2 bg-[#FAF9F7] dark:bg-[#171A1E] font-mono text-[10px] uppercase tracking-[0.08em] text-[#A82A20] dark:text-[#EF8C84] font-semibold">
                  Supported plausible causes · Discrete ({supportedDiscrete.length})
                </div>
                {supportedDiscrete.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[#6B7078]">
                    No discrete factor passed sample-size and 95% CI criteria.
                  </p>
                ) : (
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                      {supportedDiscrete.map((f, i) => (
                        <tr
                          key={f.factor}
                          onClick={() => onInspectFactor(f.factor)}
                          style={{ animationDelay: `${i * 50}ms` }}
                          className="cursor-pointer animate-row-reveal hover:bg-[#FBF1F0] dark:hover:bg-[#261211]/60 transition"
                        >
                          <td className="px-4 py-2.5 font-mono tabular text-[#A82A20] dark:text-[#EF8C84] font-semibold w-10">
                            {String(f.corrected_discrete_rank).padStart(2, '0')}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="font-medium">{f.label}</div>
                            <div className="font-mono text-[10px] text-[#6B7078] dark:text-[#8A919C]">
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
                            <div className="font-semibold text-[#A82A20] dark:text-[#EF8C84]">
                              {f.odds_ratio.toFixed(2)}×
                            </div>
                            <div className="text-[10px] text-[#7A818B]">
                              [{f.odds_ratio_ci_low.toFixed(2)}, {f.odds_ratio_ci_high.toFixed(2)}]
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Continuous variables */}
              <div>
                <div className="px-4 py-2 bg-[#FAF9F7] dark:bg-[#171A1E] font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B7078] dark:text-[#8A919C] font-semibold">
                  Continuous variables · Per 1 SD
                </div>
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                    {continuousFactors.map((cf) => (
                      <tr
                        key={cf.factor}
                        onClick={() => onInspectFactor(cf.factor)}
                        className="cursor-pointer hover:bg-[#F6F6F3] dark:hover:bg-[#1A1E23] transition"
                      >
                        <td className="px-4 py-2 font-medium">{cf.label}</td>
                        <td className="px-2 py-2">
                          <MiniForestPlot
                            or={cf.odds_ratio}
                            ciLow={cf.odds_ratio_ci_low}
                            ciHigh={cf.odds_ratio_ci_high}
                            supported={cf.supported}
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular whitespace-nowrap">
                          {cf.odds_ratio.toFixed(2)}×{' '}
                          <span className="text-[10px] text-[#7A818B]">
                            [{cf.odds_ratio_ci_low.toFixed(2)}, {cf.odds_ratio_ci_high.toFixed(2)}]
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <StatusTag status={cf.support_label} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Insufficient evidence */}
              <div>
                <button
                  onClick={() => setShowRuledOut((v) => !v)}
                  className="w-full px-4 py-2 bg-[#FAF9F7] dark:bg-[#171A1E] font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B7078] dark:text-[#8A919C] font-semibold flex items-center justify-between hover:text-[#14171A] dark:hover:text-[#EAECEF]"
                >
                  <span>Not supported / Insufficient evidence ({ruledOut.length})</span>
                  <span>{showRuledOut ? '−' : '+'}</span>
                </button>
                {showRuledOut && (
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                      {ruledOut.map((f) => (
                        <tr
                          key={f.factor}
                          onClick={() => onInspectFactor(f.factor)}
                          className="cursor-pointer hover:bg-[#F6F6F3] dark:hover:bg-[#1A1E23] transition"
                        >
                          <td className="px-4 py-2 text-[#3B4046] dark:text-[#C4C9D1]">{f.label}</td>
                          <td className="px-2 py-2">
                            <MiniForestPlot
                              or={f.odds_ratio}
                              ciLow={f.odds_ratio_ci_low}
                              ciHigh={f.odds_ratio_ci_high}
                              supported={false}
                              width={88}
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular text-[11px] text-[#6B7078] whitespace-nowrap">
                            {f.odds_ratio.toFixed(2)}× [{f.odds_ratio_ci_low.toFixed(2)}, {f.odds_ratio_ci_high.toFixed(2)}]
                          </td>
                          <td className="px-4 py-2 text-right">
                            <StatusTag status={confounderSet.has(f.factor) ? 'confounded' : f.support_label} />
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

      {/* Stratified Verification (Chart + Exact Cross-Tab) */}
      {checkedConfounders && stratifiedCheck && (
        <div className="pane p-5 animate-view-enter">
          <div className="pb-4 border-b border-[#ECECE7] dark:border-[#20242A]">
            <div className="section-label">Stratified verification · Simpson&apos;s paradox check</div>
            <h3 className="text-[15px] font-semibold mt-0.5">
              {stratifiedCheck.target_type.toUpperCase()} defect rate within each{' '}
              {stratifiedCheck.stratifier_type} stratum
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-4 items-center">
            <div className="lg:col-span-7 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stratifiedChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke={grid} strokeDasharray="2 3" vertical={false} />
                  <XAxis
                    dataKey="stratum"
                    tick={{ fill: tick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: grid }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: tick, fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [`${v}%`, 'Defect rate']}
                    contentStyle={{
                      backgroundColor: isDark ? '#131619' : '#FFFFFF',
                      border: `1px solid ${isDark ? '#2C3138' : '#D4D4CE'}`,
                      borderRadius: '3px',
                      boxShadow: 'none',
                      fontFamily: 'IBM Plex Mono',
                      fontSize: '11px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'IBM Plex Mono' }} />
                  {stratifiedKeys.map((k, idx) => (
                    <Bar
                      key={k}
                      dataKey={k}
                      name={`Furnace ${k}`}
                      fill={STRAT_COLORS[idx % STRAT_COLORS.length]}
                      maxBarSize={42}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-5 overflow-x-auto">
              <table className="w-full font-mono text-xs tabular border border-[#ECECE7] dark:border-[#20242A]">
                <thead>
                  <tr className="bg-[#FAF9F7] dark:bg-[#171A1E] border-b border-[#ECECE7] dark:border-[#20242A] text-[10px] uppercase tracking-[0.06em] text-[#6B7078]">
                    <th className="text-left px-3 py-2">Stratum</th>
                    {stratifiedKeys.map((k) => (
                      <th key={k} className="text-right px-3 py-2">{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                  {stratifiedCheck.strata.map((st) => (
                    <tr key={st.stratum}>
                      <td className="px-3 py-2 font-medium">{st.stratum}</td>
                      {stratifiedKeys.map((k) => {
                        const cell = st.levels.find((l) => l.value === k);
                        return (
                          <td key={k} className="px-3 py-2 text-right">
                            {cell ? (
                              <>
                                <div className="font-semibold">{fmtPct(cell.defect_rate, 1)}</div>
                                <div className="text-[10px] text-[#7A818B]">
                                  {cell.defect_count}/{cell.sample_count}
                                </div>
                              </>
                            ) : (
                              <span className="text-[#8A9099]">—</span>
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
