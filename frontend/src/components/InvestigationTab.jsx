import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Minus,
  Play,
  Sparkles,
} from 'lucide-react';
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
import EvidenceTab from './EvidenceTab';
import {
  CollapsibleMath,
  LoadingState,
  MiniForestPlot,
  PageHeader,
  SectionTitle,
  StatusTag,
} from './ui';

const ROW_H = 68;
const ROW_GAP = 10;
const SLOT = ROW_H + ROW_GAP;
const MAX_SUSPECTS = 7;

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function shortDisplayName(label) {
  if (!label) return '';
  return label.replace(/ \(Supplier ([A-Z])\)/, ' · Sup. $1');
}

function formatNarrative(corrected, topCause, topConfounder) {
  if (!topCause) {
    return 'No single factor passed the sample-size and confidence-interval checks. Inspect the statistical details below to review all evaluated variables.';
  }
  const causeLabel = topCause.label;
  const orText = topCause.odds_ratio ? topCause.odds_ratio.toFixed(1) : null;

  if (topConfounder) {
    const confLabel = topConfounder.confounder_label;
    const sharePct = topConfounder.share_of_cause_routed
      ? Math.round(topConfounder.share_of_cause_routed * 100)
      : null;
    const routingClause = sharePct
      ? ` because ${sharePct}% of ${causeLabel} units were routed through it`
      : ' because its batches were heavily associated with defects';

    return (
      <>
        <strong className="font-semibold text-ochre dark:text-ochre-dark">{confLabel}</strong>{' '}
        initially appeared responsible{routingClause}. However, after accounting for supplier,
        furnace, line, shift, and operator differences,{' '}
        <strong className="font-semibold text-signal dark:text-signal-dark">{causeLabel}</strong>{' '}
        emerges as the stronger suspect
        {orText ? ` (roughly ${orText}× higher odds of failing inspection)` : ''}.
      </>
    );
  }

  return (
    <>
      After accounting for supplier, furnace, line, shift, and operator differences,{' '}
      <strong className="font-semibold text-signal dark:text-signal-dark">{causeLabel}</strong>{' '}
      remains the strongest suspect
      {orText ? ` (roughly ${orText}× higher odds of failing inspection)` : ''}.
    </>
  );
}

export default function InvestigationTab({
  naive,
  corrected,
  overview,
  isDark,
  selectedFactor,
  onSelectFactor,
}) {
  const [phase, setPhase] = useState('revealing'); // 'revealing' | 'revealed'
  const [hoveredFactor, setHoveredFactor] = useState(null);
  const [stratIndex, setStratIndex] = useState(null);
  const timerRef = useRef(null);
  const evidenceSectionRef = useRef(null);

  const theme = getChartTheme(isDark);

  const runReveal = (duration = 420) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setPhase('revealing');
    timerRef.current = setTimeout(() => {
      setPhase('revealed');
    }, duration);
  };

  // Automatically execute the causal reveal when Investigation loads or scenario updates
  const topFactorKey = corrected?.supported_discrete_causes?.[0]?.factor || null;
  useEffect(() => {
    runReveal(420);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [corrected?.model_info?.n_observations, naive?.overall_defect_rate, topFactorKey]);

  const naiveLookup = useMemo(() => {
    const m = {};
    for (const r of naive?.ranked_factors || []) m[r.factor] = r;
    return m;
  }, [naive]);

  const correctedLookup = useMemo(() => {
    const m = {};
    for (const f of corrected?.all_factors || []) m[f.factor] = f;
    return m;
  }, [corrected]);

  const confounderExplanations = corrected?.confounder_explanations || [];
  const confounderSet = useMemo(
    () => new Set(confounderExplanations.map((c) => c.confounder_factor)),
    [confounderExplanations]
  );

  const supportedDiscrete = corrected?.supported_discrete_causes || [];
  const continuousFactors = (corrected?.all_factors || []).filter((f) => f.kind === 'continuous');
  const ruledOut = (corrected?.insufficient_evidence || []).filter((f) => f.kind === 'discrete');

  const topCause = supportedDiscrete[0] || null;
  const topConfounder = confounderExplanations[0] || null;

  // Build focused set of suspects appearing in BOTH columns (guaranteed to include #1 naive, #1 cause, & confounders)
  const { beforeList, afterList, beforeIndexMap, afterIndexMap } = useMemo(() => {
    const orderedCandidates = [];
    const seen = new Set();
    const pushFactor = (factor) => {
      if (!factor || seen.has(factor)) return;
      const nv = naiveLookup[factor];
      const co = correctedLookup[factor];
      if (!nv && !co) return;
      if (co && co.kind !== 'discrete') return;
      seen.add(factor);
      orderedCandidates.push(factor);
    };

    // Priority inclusions so the narrative is never truncated
    if (topCause) pushFactor(topCause.factor);
    if (naive?.ranked_factors?.[0]) pushFactor(naive.ranked_factors[0].factor);
    for (const ce of confounderExplanations.slice(0, 3)) pushFactor(ce.confounder_factor);
    for (const sc of supportedDiscrete.slice(0, 3)) pushFactor(sc.factor);
    for (const nr of naive?.ranked_factors || []) {
      if (orderedCandidates.length >= MAX_SUSPECTS) break;
      pushFactor(nr.factor);
    }

    const chosen = orderedCandidates.slice(0, MAX_SUSPECTS).map((factor) => {
      const nv = naiveLookup[factor];
      const co = correctedLookup[factor];
      return {
        factor,
        label: shortDisplayName(co?.label || nv?.label || factor),
        fullLabel: co?.label || nv?.label || factor,
        naiveRank: nv?.rank ?? 99,
        naiveRate: nv?.defect_rate ?? co?.naive_defect_rate ?? 0,
        sampleCount: nv?.sample_count ?? co?.sample_count ?? 0,
        correctedPos: co?.corrected_overall_discrete_pos ?? 99,
        correctedDiscreteRank: co?.corrected_discrete_rank ?? null,
        supported: Boolean(co?.supported),
        isConfounder: confounderSet.has(factor),
        oddsRatio: co?.odds_ratio ?? null,
        ciLow: co?.odds_ratio_ci_low ?? null,
        ciHigh: co?.odds_ratio_ci_high ?? null,
        supportLabel: co?.support_label ?? 'insufficient evidence',
        coef: co?.coef ?? -99,
      };
    });

    const before = [...chosen].sort(
      (a, b) => a.naiveRank - b.naiveRank || b.naiveRate - a.naiveRate
    );
    const after = [...chosen].sort((a, b) => {
      if (a.supported !== b.supported) return a.supported ? -1 : 1;
      if (a.correctedPos !== b.correctedPos) return a.correctedPos - b.correctedPos;
      return b.coef - a.coef;
    });

    const bMap = {};
    const aMap = {};
    before.forEach((item, idx) => {
      bMap[item.factor] = idx;
    });
    after.forEach((item, idx) => {
      aMap[item.factor] = idx;
    });

    return { beforeList: before, afterList: after, beforeIndexMap: bMap, afterIndexMap: aMap };
  }, [
    naive,
    naiveLookup,
    correctedLookup,
    confounderExplanations,
    confounderSet,
    supportedDiscrete,
    topCause,
  ]);

  const svgHeight = Math.max(ROW_H, beforeList.length * SLOT - ROW_GAP);

  const getLineColor = (item) => {
    if (item.supported && item.correctedDiscreteRank === 1) return theme.signal;
    if (item.isConfounder) return theme.amber;
    if (item.supported) return theme.accent;
    const bIdx = beforeIndexMap[item.factor];
    const aIdx = afterIndexMap[item.factor];
    if (aIdx < bIdx) return theme.pass;
    if (aIdx > bIdx + 1) return isDark ? '#64748B' : '#94A3B8';
    return isDark ? '#475569' : '#CBD5E1';
  };

  // Stratified Verification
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

  const handleSelectSuspect = (factor) => {
    onSelectFactor(factor);
    if (evidenceSectionRef.current) {
      evidenceSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-8 animate-view-enter">
      <PageHeader
        title="Investigation"
        description="Confounder-aware analysis compares initial suspect rankings against adjusted results to uncover the stronger root-cause signal."
        actions={
          <button
            type="button"
            onClick={() => runReveal(500)}
            disabled={phase === 'revealing'}
            className="rt-btn-secondary"
          >
            <Play className="h-3.5 w-3.5" />
            {phase === 'revealing' ? 'Running analysis...' : 'Replay analysis'}
          </button>
        }
      />

      {/* SECTION 1: HERO RANK-CHANGE VISUALIZATION */}
      {phase === 'revealing' ? (
        <LoadingState message="Adjusting for supplier, furnace, line, shift, and operator confounders..." />
      ) : (
        <section className="space-y-5 animate-view-enter">
          <div className="pane p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-line-light dark:border-line-dark">
              <SectionTitle
                title="How rankings change after confounder correction"
                description="Hover a suspect to trace its movement. Click any suspect to inspect its counterfactual evidence below."
              />
              <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium text-ink-secondary dark:text-ink-dark-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-signal dark:bg-signal-dark" />
                  Leading suspect
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-ochre dark:bg-ochre-dark" />
                  Confounded / dropped
                </span>
              </div>
            </div>

            {/* Column Headers (Desktop) */}
            <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_180px_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_240px_minmax(0,1fr)] gap-0 mt-5 mb-3">
              <div className="text-[13px] font-bold uppercase tracking-[0.06em] text-ink-muted dark:text-ink-dark-secondary">
                Before confounder correction
              </div>
              <div className="text-center text-[12px] font-medium text-ink-muted dark:text-ink-dark-secondary">
                Rank shift
              </div>
              <div className="text-[13px] font-bold uppercase tracking-[0.06em] text-accent dark:text-accent-dark">
                After confounder correction
              </div>
            </div>

            {/* Desktop Two-Column Slope Chart */}
            <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_180px_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_240px_minmax(0,1fr)] items-start">
              {/* LEFT COLUMN: BEFORE */}
              <div className="flex flex-col" style={{ gap: `${ROW_GAP}px` }}>
                {beforeList.map((item, idx) => {
                  const isHovered = hoveredFactor === item.factor;
                  const isDimmed = hoveredFactor && !isHovered;
                  const isTopAfter = item.supported && item.correctedDiscreteRank === 1;
                  return (
                    <button
                      type="button"
                      key={`before-${item.factor}`}
                      onMouseEnter={() => setHoveredFactor(item.factor)}
                      onMouseLeave={() => setHoveredFactor(null)}
                      onClick={() => handleSelectSuspect(item.factor)}
                      style={{ height: `${ROW_H}px`, animationDelay: `${idx * 35}ms` }}
                      className={`w-full px-4 rounded-[6px] border text-left flex items-center gap-3.5 transition-all animate-row-reveal ${
                        isHovered
                          ? 'border-accent dark:border-accent-dark bg-accent-soft/50 dark:bg-accent-dark-soft/40 shadow-sm'
                          : item.isConfounder && idx === 0
                          ? 'border-[#EBD09B] dark:border-[#6E4912] bg-ochre-soft/50 dark:bg-ochre-dark-soft/30'
                          : isTopAfter
                          ? 'border-[#F3C6C6] dark:border-[#632629] bg-signal-soft/35 dark:bg-signal-dark-soft/20'
                          : 'border-line-light dark:border-line-dark bg-surface-subtle/60 dark:bg-surface-dark-subtle/40 hover:border-line-strong'
                      } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                    >
                      <span
                        className={`text-[24px] font-bold leading-none tabular w-9 shrink-0 ${
                          item.isConfounder
                            ? 'text-ochre dark:text-ochre-dark'
                            : isTopAfter
                            ? 'text-signal dark:text-signal-dark'
                            : 'text-ink-muted'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold text-ink-primary dark:text-ink-dark-primary truncate">
                          {item.label}
                        </div>
                        <div className="text-[13px] text-ink-secondary dark:text-ink-dark-secondary tabular mt-0.5">
                          {fmtPct(item.naiveRate, 1)} raw defect rate
                          {item.naiveRank !== idx + 1 && item.naiveRank < 99 && (
                            <span className="text-ink-muted ml-1.5">(overall #{item.naiveRank})</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* CENTER SVG CONNECTORS */}
              <svg
                viewBox={`0 0 220 ${svgHeight}`}
                preserveAspectRatio="none"
                style={{ height: `${svgHeight}px` }}
                className="w-full overflow-visible pointer-events-none"
                aria-hidden="true"
              >
                {beforeList.map((item) => {
                  const bIdx = beforeIndexMap[item.factor];
                  const aIdx = afterIndexMap[item.factor];
                  if (bIdx === undefined || aIdx === undefined) return null;
                  const y1 = bIdx * SLOT + ROW_H / 2;
                  const y2 = aIdx * SLOT + ROW_H / 2;
                  const color = getLineColor(item);
                  const isHero = item.supported && item.correctedDiscreteRank === 1;
                  const isHovered = hoveredFactor === item.factor;
                  const isDimmed = hoveredFactor && !isHovered;
                  const strokeWidth = isHovered ? 4 : isHero ? 3.5 : item.isConfounder ? 2.5 : 1.75;
                  const dash = item.isConfounder && !isHero ? '6 4' : undefined;

                  return (
                    <g
                      key={`line-${item.factor}`}
                      style={{
                        opacity: isDimmed ? 0.14 : isHero || item.isConfounder || isHovered ? 1 : 0.65,
                        transition: 'opacity 180ms ease, stroke-width 180ms ease',
                      }}
                    >
                      <path
                        d={`M 4 ${y1} C 88 ${y1}, 132 ${y2}, 216 ${y2}`}
                        fill="none"
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={dash}
                        strokeLinecap="round"
                      />
                      <circle cx={4} cy={y1} r={isHero || isHovered ? 4.5 : 3.2} fill={color} />
                      <circle cx={216} cy={y2} r={isHero || isHovered ? 5 : 3.2} fill={color} />
                    </g>
                  );
                })}
              </svg>

              {/* RIGHT COLUMN: AFTER */}
              <div className="flex flex-col" style={{ gap: `${ROW_GAP}px` }}>
                {afterList.map((item, idx) => {
                  const isHovered = hoveredFactor === item.factor;
                  const isDimmed = hoveredFactor && !isHovered;
                  const bIdx = beforeIndexMap[item.factor];
                  const delta = bIdx - idx; // positive = moved UP in rank
                  const isHero = item.supported && item.correctedDiscreteRank === 1;

                  return (
                    <button
                      type="button"
                      key={`after-${item.factor}`}
                      onMouseEnter={() => setHoveredFactor(item.factor)}
                      onMouseLeave={() => setHoveredFactor(null)}
                      onClick={() => handleSelectSuspect(item.factor)}
                      style={{ height: `${ROW_H}px`, animationDelay: `${120 + idx * 45}ms` }}
                      className={`w-full px-4 rounded-[6px] border text-left flex items-center gap-3.5 transition-all animate-row-reveal ${
                        isHero
                          ? 'border-signal dark:border-signal-dark bg-signal-soft/80 dark:bg-signal-dark-soft/55 ring-1 ring-signal/25 dark:ring-signal-dark/30 shadow-sm'
                          : isHovered
                          ? 'border-accent dark:border-accent-dark bg-accent-soft/50 dark:bg-accent-dark-soft/40 shadow-sm'
                          : item.isConfounder
                          ? 'border-[#EBD09B] dark:border-[#6E4912] bg-ochre-soft/40 dark:bg-ochre-dark-soft/25'
                          : 'border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark hover:border-line-strong'
                      } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                    >
                      <span
                        className={`text-[24px] font-bold leading-none tabular w-9 shrink-0 ${
                          isHero
                            ? 'text-signal dark:text-signal-dark'
                            : item.isConfounder
                            ? 'text-ochre dark:text-ochre-dark'
                            : 'text-ink-muted'
                        }`}
                      >
                        #{idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[15.5px] font-bold truncate ${
                              isHero
                                ? 'text-signal-hover dark:text-signal-dark'
                                : 'text-ink-primary dark:text-ink-dark-primary'
                            }`}
                          >
                            {item.label}
                          </span>
                          {isHero && (
                            <span className="hidden xl:inline-flex px-2 py-0.5 rounded-[3px] bg-signal text-white text-[11px] font-semibold shrink-0">
                              Lead suspect
                            </span>
                          )}
                        </div>
                        <div className="text-[13px] text-ink-secondary dark:text-ink-dark-secondary mt-0.5 truncate">
                          {item.supported && item.oddsRatio
                            ? `~${item.oddsRatio.toFixed(1)}× higher failure odds after adjustment`
                            : item.isConfounder
                            ? 'Effect fades once routed lots are accounted for'
                            : 'Not enough independent evidence'}
                        </div>
                      </div>

                      {/* Movement badge */}
                      <div className="shrink-0">
                        {delta > 0 ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[12.5px] font-bold tabular ${
                              isHero
                                ? 'bg-signal text-white'
                                : 'bg-pass-soft dark:bg-pass-dark-soft text-pass dark:text-pass-dark'
                            }`}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                            +{delta}
                          </span>
                        ) : delta < 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[12.5px] font-bold tabular bg-ochre-soft dark:bg-ochre-dark-soft text-ochre dark:text-ochre-dark">
                            <ArrowDown className="h-3.5 w-3.5" />
                            {Math.abs(delta)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-1 rounded-[4px] text-[12px] font-semibold text-ink-muted bg-surface-subtle dark:bg-surface-dark-subtle">
                            <Minus className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile Fallback List */}
            <div className="md:hidden mt-4 space-y-2.5">
              {afterList.map((item, idx) => {
                const bIdx = beforeIndexMap[item.factor];
                const isHero = item.supported && item.correctedDiscreteRank === 1;
                return (
                  <button
                    type="button"
                    key={`mob-${item.factor}`}
                    onClick={() => handleSelectSuspect(item.factor)}
                    className={`w-full p-4 rounded-[6px] border text-left flex items-center justify-between gap-3 ${
                      isHero
                        ? 'border-signal bg-signal-soft/75 dark:bg-signal-dark-soft/45'
                        : 'border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[20px] font-bold tabular ${
                            isHero ? 'text-signal dark:text-signal-dark' : 'text-ink-muted'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="text-[15px] font-bold truncate">{item.label}</span>
                      </div>
                      <div className="text-[13px] text-ink-secondary dark:text-ink-dark-secondary mt-1">
                        Was #{bIdx + 1} before correction ({fmtPct(item.naiveRate, 1)} raw)
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-ink-muted shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* PLAIN-ENGLISH DISCOVERY EXPLANATION */}
          <div className="pane p-5 sm:p-6 border-l-[4px] border-l-signal dark:border-l-signal-dark bg-surface-light dark:bg-surface-dark flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-signal-soft dark:bg-signal-dark-soft text-signal dark:text-signal-dark flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-signal dark:text-signal-dark">
                  Key finding
                </div>
                <p className="text-[16px] leading-relaxed text-ink-primary dark:text-ink-dark-primary mt-1">
                  {formatNarrative(corrected, topCause, topConfounder)}
                </p>
              </div>
            </div>
            {topCause && (
              <button
                type="button"
                onClick={() => handleSelectSuspect(topCause.factor)}
                className="rt-btn-primary shrink-0"
              >
                See impact
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* SECTION 2: MERGED COUNTERFACTUAL & EVIDENCE */}
          <div ref={evidenceSectionRef} className="pt-2 scroll-mt-20">
            <EvidenceTab
              corrected={corrected}
              overview={overview}
              selectedFactor={selectedFactor}
              onSelectFactor={onSelectFactor}
              embedded
            />
          </div>

          {/* SECTION 3: COLLAPSIBLE STATISTICAL DETAILS */}
          <CollapsibleMath
            title="Show statistical details"
            subtitle="Adjusted odds ratios, 95% bootstrap confidence intervals, model setup, and stratified checks"
          >
            {/* Model Spec Summary */}
            <div className="flex flex-wrap gap-x-8 gap-y-2 text-[14px] text-ink-secondary dark:text-ink-dark-secondary pb-4 border-b border-line-light dark:border-line-dark">
              <span>
                <strong className="text-ink-primary dark:text-ink-dark-primary">Method:</strong>{' '}
                {corrected?.model_info?.method}
              </span>
              <span>
                <strong className="text-ink-primary dark:text-ink-dark-primary">Observations:</strong>{' '}
                {corrected?.model_info?.n_observations?.toLocaleString()} traceable units
              </span>
              <span>
                <strong className="text-ink-primary dark:text-ink-dark-primary">Features:</strong>{' '}
                {corrected?.model_info?.n_features}
              </span>
              <span>
                <strong className="text-ink-primary dark:text-ink-dark-primary">Bootstrap resamples:</strong>{' '}
                {corrected?.model_info?.n_bootstrap}
              </span>
            </div>

            {/* Full Confounder Explanations */}
            {confounderExplanations.length > 0 && (
              <div className="space-y-3">
                <div className="text-[15px] font-bold text-ink-primary dark:text-ink-dark-primary">
                  Confounder breakdown
                </div>
                {confounderExplanations.map((exp) => (
                  <div
                    key={exp.confounder_factor}
                    className="pane border-l-[3px] border-l-ochre dark:border-l-ochre-dark px-5 py-3.5 text-[14.5px] leading-relaxed text-ink-primary dark:text-ink-dark-primary"
                  >
                    {exp.message}
                  </div>
                ))}
              </div>
            )}

            {/* Detailed Adjusted Odds Ratio Table */}
            <div className="pane-flush">
              <div className="px-5 py-3.5 border-b border-line-light dark:border-line-dark text-[15px] font-bold text-ink-primary dark:text-ink-dark-primary">
                Full adjusted ranking (L2 logistic regression)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[14px] tabular">
                  <thead className="rt-table-head">
                    <tr>
                      <th className="px-5 py-2.5 text-left">Factor</th>
                      <th className="px-3 py-2.5 text-right">Units</th>
                      <th className="px-3 py-2.5 text-right">Naive rate</th>
                      <th className="px-3 py-2.5 text-center">95% CI plot</th>
                      <th className="px-3 py-2.5 text-right">Adjusted OR [CI]</th>
                      <th className="px-5 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...supportedDiscrete, ...continuousFactors, ...ruledOut.slice(0, 8)].map((f) => (
                      <tr
                        key={`detail-${f.factor}`}
                        onClick={() => handleSelectSuspect(f.factor)}
                        className="rt-table-row cursor-pointer"
                      >
                        <td className="px-5 py-2.5 font-medium text-ink-primary dark:text-ink-dark-primary">
                          {f.label}
                          {f.kind === 'continuous' && (
                            <span className="text-[12.5px] text-ink-muted ml-1.5">(per 1 SD)</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink-secondary dark:text-ink-dark-secondary">
                          {f.sample_count}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {fmtPct(f.naive_defect_rate, 1)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex justify-center">
                            <MiniForestPlot
                              or={f.odds_ratio}
                              ciLow={f.odds_ratio_ci_low}
                              ciHigh={f.odds_ratio_ci_high}
                              supported={f.supported}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                          {f.odds_ratio.toFixed(2)}×{' '}
                          <span className="font-normal text-[13px] text-ink-muted">
                            [{f.odds_ratio_ci_low.toFixed(2)}, {f.odds_ratio_ci_high.toFixed(2)}]
                          </span>
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <StatusTag
                            status={confounderSet.has(f.factor) ? 'confounded' : f.support_label}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Stratified Verification */}
            {stratifiedCheck && (
              <div className="pane p-5 sm:p-6">
                <div className="pb-4 border-b border-line-light dark:border-line-dark flex flex-wrap items-end justify-between gap-3">
                  <SectionTitle
                    title={`Stratified check: ${stratifiedCheck.target_type.toUpperCase()} rate within each ${stratifiedCheck.stratifier_type}`}
                  />
                  {allStratChecks.length > 1 && (
                    <div className="inline-flex rounded-[6px] border border-line-light dark:border-line-dark bg-surface-subtle dark:bg-surface-dark-subtle p-0.5 gap-0.5">
                      {allStratChecks.map((sc, idx) => (
                        <button
                          key={`${sc.target_type}-${sc.stratifier_type}`}
                          type="button"
                          onClick={() => setStratIndex(idx)}
                          className={`px-3 py-1 rounded-[4px] text-[13px] font-medium transition-colors ${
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
                  <div className="lg:col-span-7 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stratifiedChartData}
                        margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
                      >
                        <CartesianGrid stroke={theme.grid} strokeDasharray="2 3" vertical={false} />
                        <XAxis
                          dataKey="stratum"
                          tick={{ fill: theme.tick, fontSize: 13 }}
                          axisLine={{ stroke: theme.axis }}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fill: theme.tick, fontSize: 13 }}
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
                            radius={[3, 3, 0, 0]}
                            maxBarSize={44}
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="lg:col-span-5 overflow-x-auto">
                    <table className="w-full text-[13.5px] tabular border border-line-light dark:border-line-dark rounded-[6px] overflow-hidden">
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
                            <td className="px-3 py-2.5 font-medium">{st.stratum}</td>
                            {stratifiedKeys.map((k) => {
                              const cell = st.levels.find((l) => l.value === k);
                              return (
                                <td key={k} className="px-3 py-2.5 text-right">
                                  {cell ? (
                                    <>
                                      <div className="font-semibold">
                                        {fmtPct(cell.defect_rate, 1)}
                                      </div>
                                      <div className="text-[12px] text-ink-muted">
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
          </CollapsibleMath>
        </section>
      )}
    </div>
  );
}
