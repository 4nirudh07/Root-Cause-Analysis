import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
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
import { api } from '../api';
import { getChartTheme } from '../theme';
import { ErrorState, KpiTile, LoadingState, PageHeader, SectionTitle } from './ui';

export default function BenchmarkTab({ isDark }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const theme = getChartTheme(isDark);

  const fetchBench = (force = false) => {
    if (force) setRerunning(true);
    else setLoading(true);
    setError(null);
    api
      .getBenchmark(30, force)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => {
        setLoading(false);
        setRerunning(false);
      });
  };

  useEffect(() => {
    fetchBench(false);
  }, []);

  if (loading) return <LoadingState message="Loading cached 30-scenario benchmark..." />;
  if (error) return <ErrorState message={error} onRetry={() => fetchBench(false)} />;
  if (!data) return null;

  const { metrics, failure_cases, scenarios, n_scenarios, runtime_seconds } = data;
  const top1Delta = ((metrics.corrected.top1_accuracy - metrics.naive.top1_accuracy) * 100).toFixed(1);
  const top3Delta = ((metrics.corrected.top3_accuracy - metrics.naive.top3_accuracy) * 100).toFixed(1);

  const chartData = [
    {
      metric: 'Top-1 accuracy',
      Naive: Number((metrics.naive.top1_accuracy * 100).toFixed(1)),
      Corrected: Number((metrics.corrected.top1_accuracy * 100).toFixed(1)),
    },
    {
      metric: 'Top-3 accuracy',
      Naive: Number((metrics.naive.top3_accuracy * 100).toFixed(1)),
      Corrected: Number((metrics.corrected.top3_accuracy * 100).toFixed(1)),
    },
  ];

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        eyebrow={`05 · Evaluation Suite · ${n_scenarios} Scenarios`}
        title="Confounder-Recovery Benchmark"
        description={`Cached benchmark across ${n_scenarios} randomized scenarios (runtime ${runtime_seconds}s · base seed ${data.base_seed}).`}
        actions={
          <button
            onClick={() => fetchBench(true)}
            disabled={rerunning}
            className="rt-btn-secondary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? 'animate-spin' : ''}`} />
            {rerunning ? 'Running benchmark...' : 'Re-run benchmark'}
          </button>
        }
      />

      {/* Unified KPI Strip */}
      <div className="pane-flush grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-line-light dark:divide-line-dark">
        <KpiTile
          label="Naive top-1"
          value={`${(metrics.naive.top1_accuracy * 100).toFixed(1)}%`}
          tone="amber"
          sub={`${metrics.naive.top1_count}/${n_scenarios} scenarios`}
        />
        <KpiTile
          label="Corrected top-1"
          value={`${(metrics.corrected.top1_accuracy * 100).toFixed(1)}%`}
          tone="accent"
          sub={`${metrics.corrected.top1_count}/${n_scenarios} (${Number(top1Delta) >= 0 ? '+' : ''}${top1Delta} pp)`}
        />
        <KpiTile
          label="Naive top-3"
          value={`${(metrics.naive.top3_accuracy * 100).toFixed(1)}%`}
          sub={`${metrics.naive.top3_count}/${n_scenarios} scenarios`}
        />
        <KpiTile
          label="Corrected top-3"
          value={`${(metrics.corrected.top3_accuracy * 100).toFixed(1)}%`}
          tone="pass"
          sub={`${metrics.corrected.top3_count}/${n_scenarios} (${Number(top3Delta) >= 0 ? '+' : ''}${top3Delta} pp)`}
        />
      </div>

      {/* Chart + Failure Cases */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="pane p-5 sm:p-6 lg:col-span-5 flex flex-col">
          <div className="pb-3.5 border-b border-line-light dark:border-line-dark">
            <SectionTitle eyebrow="Accuracy comparison" title="Naive vs. corrected (%)" />
          </div>
          <div className="h-[272px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={theme.grid} strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="metric"
                  tick={{ fill: theme.tick, fontSize: 11, fontFamily: 'Helvetica Neue' }}
                  axisLine={{ stroke: theme.axis }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: theme.tick, fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [`${v}%`]}
                  contentStyle={theme.tooltipStyle}
                  labelStyle={theme.tooltipLabelStyle}
                />
                <Legend wrapperStyle={theme.legendStyle} />
                <Bar dataKey="Naive" fill="#B45309" radius={[2, 2, 0, 0]} maxBarSize={44} />
                <Bar dataKey="Corrected" fill={theme.accent} radius={[2, 2, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="pane-flush lg:col-span-7 flex flex-col">
          <div className="px-5 sm:px-6 py-4 border-b border-line-light dark:border-line-dark">
            <SectionTitle
              eyebrow={`Failure ledger · ${data.corrected_failure_count} corrected, ${data.naive_failure_count} naive`}
              title="Misses under confounding & L2 shrinkage"
            />
          </div>
          <div className="overflow-x-auto max-h-[304px]">
            <table className="w-full text-[12px] tabular">
              <thead className="sticky top-0 rt-table-head z-10">
                <tr>
                  <th className="px-4 py-2.5 text-left">Scenario</th>
                  <th className="px-2 py-2.5 text-left">Method</th>
                  <th className="px-2 py-2.5 text-left">True → Pred</th>
                  <th className="px-2 py-2.5 text-right">Rank</th>
                  <th className="px-4 py-2.5 text-left">Note</th>
                </tr>
              </thead>
              <tbody>
                {failure_cases.map((fc, idx) => (
                  <tr key={`${fc.method}-${fc.scenario_id}-${idx}`} className="rt-table-row">
                    <td className="px-4 py-2.5 font-mono text-[11.5px] font-semibold">
                      {fc.scenario_id}
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={`inline-flex px-1.5 py-[1px] rounded-[2px] text-[10px] font-semibold uppercase tracking-[0.04em] ${
                          fc.method === 'corrected'
                            ? 'bg-signal-soft dark:bg-signal-dark-soft text-signal dark:text-signal-dark'
                            : 'bg-ochre-soft dark:bg-ochre-dark-soft text-ochre dark:text-ochre-dark'
                        }`}
                      >
                        {fc.method}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 font-mono text-[11.5px] whitespace-nowrap">
                      {fc.true_cause}{' '}
                      <span className="text-ink-muted">→ {fc.predicted}</span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[11.5px] text-ink-muted">
                      #{fc.true_rank ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary">
                      {fc.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Expandable 30-Scenario Audit Matrix */}
      <div className="pane-flush">
        <button
          onClick={() => setShowAll((v) => !v)}
          className="w-full px-5 sm:px-6 py-3.5 border-b border-line-light dark:border-line-dark flex items-center justify-between hover:bg-surface-subtle dark:hover:bg-surface-dark-subtle transition-colors"
        >
          <span className="section-label">
            Full scenario audit matrix ({scenarios.length})
          </span>
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-accent dark:text-accent-dark">
            {showAll ? 'Collapse' : `Expand all ${scenarios.length}`}
            {showAll ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        {showAll && (
          <div className="overflow-x-auto animate-fade-in">
            <table className="w-full font-mono text-[11.5px] tabular">
              <thead className="rt-table-head">
                <tr>
                  <th className="px-5 sm:px-6 py-2.5 text-left">Scenario</th>
                  <th className="px-3 py-2.5 text-left">True cause</th>
                  <th className="px-3 py-2.5 text-left">Confounder</th>
                  <th className="px-3 py-2.5 text-center">Naive #1</th>
                  <th className="px-3 py-2.5 text-center">Corr. #1</th>
                  <th className="px-5 sm:px-6 py-2.5 text-left">Corrected prediction</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map((s) => (
                  <tr key={s.scenario_id} className="rt-table-row">
                    <td className="px-5 sm:px-6 py-2 font-medium">{s.scenario_id}</td>
                    <td className="px-3 py-2 font-semibold">{s.true_cause}</td>
                    <td className="px-3 py-2 text-ink-secondary dark:text-ink-dark-secondary">
                      {s.confounder} ({Math.round(s.confounder_strength * 100)}%)
                    </td>
                    <td
                      className={`px-3 py-2 text-center font-semibold ${
                        s.naive_top1
                          ? 'text-pass dark:text-pass-dark'
                          : 'text-ochre dark:text-ochre-dark'
                      }`}
                    >
                      {s.naive_top1 ? '✓' : '×'}
                    </td>
                    <td
                      className={`px-3 py-2 text-center font-semibold ${
                        s.corrected_top1
                          ? 'text-pass dark:text-pass-dark'
                          : 'text-signal dark:text-signal-dark'
                      }`}
                    >
                      {s.corrected_top1 ? '✓' : '×'}
                    </td>
                    <td className="px-5 sm:px-6 py-2 text-ink-secondary dark:text-ink-dark-secondary">
                      {s.corrected_top1_pred}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
