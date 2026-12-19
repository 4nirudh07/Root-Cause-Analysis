import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import { getChartTheme } from '../theme';
import {
  CollapsibleMath,
  ErrorState,
  LoadingState,
  PageHeader,
  SectionTitle,
} from './ui';

export default function BenchmarkTab({ isDark }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState(null);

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

  if (loading) return <LoadingState message="Loading 30-scenario benchmark results..." />;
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
        title="Benchmark"
        description={`Tested across ${n_scenarios} randomized simulated scenarios to measure how reliably confounder correction recovers the planted root cause. Plausible causes, never proof.`}
        actions={
          <button
            type="button"
            onClick={() => fetchBench(true)}
            disabled={rerunning}
            className="rt-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${rerunning ? 'animate-spin' : ''}`} />
            {rerunning ? 'Running benchmark...' : 'Re-run benchmark'}
          </button>
        }
      />

      {/* Hero Improvement Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="pane p-6 sm:p-7 lg:col-span-5 border-l-[4px] border-l-accent dark:border-l-accent-dark flex flex-col justify-between">
          <div className="text-[14px] font-semibold text-accent dark:text-accent-dark">
            Top-1 accuracy gain
          </div>
          <div className="text-[42px] sm:text-[48px] font-bold tracking-[-0.035em] leading-none text-ink-primary dark:text-ink-dark-primary mt-2 tabular">
            {Number(top1Delta) >= 0 ? '+' : ''}
            {top1Delta} pp
          </div>
          <div className="text-[15px] text-ink-secondary dark:text-ink-dark-secondary mt-3 tabular">
            From{' '}
            <strong className="text-ochre dark:text-ochre-dark">
              {(metrics.naive.top1_accuracy * 100).toFixed(1)}%
            </strong>{' '}
            (naive) to{' '}
            <strong className="text-accent dark:text-accent-dark">
              {(metrics.corrected.top1_accuracy * 100).toFixed(1)}%
            </strong>{' '}
            (confounder-corrected)
          </div>
        </div>

        <div className="pane lg:col-span-7 grid grid-cols-2 divide-x divide-line-light dark:divide-line-dark">
          <div className="p-6 flex flex-col justify-center">
            <div className="text-[13.5px] font-medium text-ink-muted">Top-1 recovery</div>
            <div className="text-[32px] font-bold tracking-[-0.025em] mt-1 tabular text-accent dark:text-accent-dark">
              {metrics.corrected.top1_count}/{n_scenarios}
            </div>
            <div className="text-[14px] text-ink-secondary dark:text-ink-dark-secondary mt-1.5 tabular">
              vs. {metrics.naive.top1_count}/{n_scenarios} naive
            </div>
          </div>
          <div className="p-6 flex flex-col justify-center">
            <div className="text-[13.5px] font-medium text-ink-muted">Top-3 recovery</div>
            <div className="text-[32px] font-bold tracking-[-0.025em] mt-1 tabular text-pass dark:text-pass-dark">
              {(metrics.corrected.top3_accuracy * 100).toFixed(1)}%
            </div>
            <div className="text-[14px] text-ink-secondary dark:text-ink-dark-secondary mt-1.5 tabular">
              {metrics.corrected.top3_count}/{n_scenarios} ({Number(top3Delta) >= 0 ? '+' : ''}
              {top3Delta} pp vs. naive)
            </div>
          </div>
        </div>
      </div>

      {/* Comparison Chart with Direct Value Labels + Visible Failure Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="pane p-5 sm:p-6 lg:col-span-5 flex flex-col">
          <div className="pb-3.5 border-b border-line-light dark:border-line-dark">
            <SectionTitle title="Naive vs. confounder-corrected" />
          </div>
          <div className="h-[290px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 28, right: 16, left: -10, bottom: 4 }}
                barGap={10}
              >
                <CartesianGrid stroke={theme.grid} strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="metric"
                  tick={{ fill: theme.tick, fontSize: 13.5, fontWeight: 500 }}
                  axisLine={{ stroke: theme.axis }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 112]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: theme.tick, fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [`${v}%`]}
                  contentStyle={theme.tooltipStyle}
                  labelStyle={theme.tooltipLabelStyle}
                />
                <Legend wrapperStyle={theme.legendStyle} />
                <Bar
                  dataKey="Naive"
                  fill="#B45309"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={52}
                >
                  <LabelList
                    dataKey="Naive"
                    position="top"
                    formatter={(v) => `${v}%`}
                    style={{
                      fill: isDark ? '#FBBF24' : '#B45309',
                      fontSize: 13.5,
                      fontWeight: 700,
                    }}
                  />
                </Bar>
                <Bar
                  dataKey="Corrected"
                  fill={theme.accent}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={52}
                >
                  <LabelList
                    dataKey="Corrected"
                    position="top"
                    formatter={(v) => `${v}%`}
                    style={{
                      fill: isDark ? '#4FB3C8' : '#0F5C6E',
                      fontSize: 13.5,
                      fontWeight: 700,
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[13px] text-ink-muted mt-2 tabular">
            Cached from {n_scenarios} simulated scenarios · runtime {runtime_seconds}s · base seed{' '}
            {data.base_seed}.
          </p>
        </div>

        <div className="pane-flush lg:col-span-7 flex flex-col">
          <div className="px-5 sm:px-6 py-4 border-b border-line-light dark:border-line-dark">
            <SectionTitle
              title="Where the models missed (failure ledger)"
              description={`${data.corrected_failure_count} corrected misses and ${data.naive_failure_count} naive misses — shown transparently to document limitations.`}
            />
          </div>
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-[13.5px] tabular">
              <thead className="sticky top-0 rt-table-head z-10">
                <tr>
                  <th className="px-4 py-2.5 text-left">Scenario</th>
                  <th className="px-2 py-2.5 text-left">Method</th>
                  <th className="px-2 py-2.5 text-left">True → Predicted</th>
                  <th className="px-2 py-2.5 text-right">Rank</th>
                  <th className="px-4 py-2.5 text-left">Why it missed</th>
                </tr>
              </thead>
              <tbody>
                {failure_cases.map((fc, idx) => (
                  <tr key={`${fc.method}-${fc.scenario_id}-${idx}`} className="rt-table-row">
                    <td className="px-4 py-2.5 font-mono text-[12.5px] font-semibold whitespace-nowrap">
                      {fc.scenario_id}
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-[3px] text-[11.5px] font-semibold capitalize ${
                          fc.method === 'corrected'
                            ? 'bg-signal-soft dark:bg-signal-dark-soft text-signal dark:text-signal-dark'
                            : 'bg-ochre-soft dark:bg-ochre-dark-soft text-ochre dark:text-ochre-dark'
                        }`}
                      >
                        {fc.method}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 font-mono text-[12px] whitespace-nowrap">
                      {fc.true_cause} <span className="text-ink-muted">→ {fc.predicted}</span>
                    </td>
                    <td className="px-2 py-2.5 text-right text-ink-muted">
                      #{fc.true_rank ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary dark:text-ink-dark-secondary leading-snug">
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
      <CollapsibleMath
        title={`Show all ${scenarios.length} benchmark scenarios`}
        subtitle="Scenario-by-scenario audit of planted cause, confounder strength, and top-1 outcome"
      >
        <div className="pane-flush">
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px] tabular">
              <thead className="rt-table-head">
                <tr>
                  <th className="px-5 py-2.5 text-left">Scenario</th>
                  <th className="px-3 py-2.5 text-left">Planted cause</th>
                  <th className="px-3 py-2.5 text-left">Confounder</th>
                  <th className="px-3 py-2.5 text-center">Naive #1</th>
                  <th className="px-3 py-2.5 text-center">Corrected #1</th>
                  <th className="px-5 py-2.5 text-left">Corrected top prediction</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map((s) => (
                  <tr key={s.scenario_id} className="rt-table-row">
                    <td className="px-5 py-2 font-mono text-[12.5px] font-medium">
                      {s.scenario_id}
                    </td>
                    <td className="px-3 py-2 font-mono text-[12.5px] font-semibold">
                      {s.true_cause}
                    </td>
                    <td className="px-3 py-2 text-ink-secondary dark:text-ink-dark-secondary">
                      <span className="font-mono text-[12px]">{s.confounder}</span> (
                      {Math.round(s.confounder_strength * 100)}%)
                    </td>
                    <td
                      className={`px-3 py-2 text-center font-bold ${
                        s.naive_top1
                          ? 'text-pass dark:text-pass-dark'
                          : 'text-ochre dark:text-ochre-dark'
                      }`}
                    >
                      {s.naive_top1 ? '✓' : '×'}
                    </td>
                    <td
                      className={`px-3 py-2 text-center font-bold ${
                        s.corrected_top1
                          ? 'text-pass dark:text-pass-dark'
                          : 'text-signal dark:text-signal-dark'
                      }`}
                    >
                      {s.corrected_top1 ? '✓' : '×'}
                    </td>
                    <td className="px-5 py-2 font-mono text-[12px] text-ink-secondary dark:text-ink-dark-secondary">
                      {s.corrected_top1_pred}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </CollapsibleMath>
    </div>
  );
}
