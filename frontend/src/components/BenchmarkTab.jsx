import React, { useEffect, useState } from 'react';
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
import { Badge, ErrorState, LoadingState } from './ui';

export default function BenchmarkTab({ isDark }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const grid = isDark ? '#242833' : '#F1F1F1';
  const tick = isDark ? '#8B92A0' : '#737373';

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

  if (loading) return <LoadingState message="Loading benchmark results..." />;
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
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Benchmark</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Naive vs. adjusted root-cause recovery across {n_scenarios} randomized confounded scenarios ({runtime_seconds}s).
          </p>
        </div>
        <button
          onClick={() => fetchBench(true)}
          disabled={rerunning}
          className="shrink-0 rounded-lg border border-[#E2E2E2] dark:border-[#2C313E] bg-white dark:bg-[#161920] px-3.5 py-2 text-sm font-medium hover:bg-neutral-50 dark:hover:bg-[#1D212A] disabled:opacity-50 transition"
        >
          {rerunning ? 'Re-running...' : 'Re-run benchmark'}
        </button>
      </div>

      {/* Headline numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-5 border-y border-[#EAEAEA] dark:border-[#242833]">
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Naive top-1</div>
          <div className="text-3xl font-semibold tabular mt-1">
            {(metrics.naive.top1_accuracy * 100).toFixed(1)}%
          </div>
          <div className="text-xs text-neutral-500 mt-1 tabular">
            {metrics.naive.top1_count}/{n_scenarios} correct
          </div>
        </div>
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Corrected top-1</div>
          <div className="text-3xl font-semibold tabular mt-1">
            {(metrics.corrected.top1_accuracy * 100).toFixed(1)}%
          </div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1 tabular">
            +{top1Delta} pts vs naive
          </div>
        </div>
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Naive top-3</div>
          <div className="text-3xl font-semibold tabular mt-1">
            {(metrics.naive.top3_accuracy * 100).toFixed(1)}%
          </div>
          <div className="text-xs text-neutral-500 mt-1 tabular">
            {metrics.naive.top3_count}/{n_scenarios} correct
          </div>
        </div>
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">Corrected top-3</div>
          <div className="text-3xl font-semibold tabular mt-1">
            {(metrics.corrected.top3_accuracy * 100).toFixed(1)}%
          </div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1 tabular">
            +{top3Delta} pts vs naive
          </div>
        </div>
      </div>

      {/* Chart + failures */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="surface p-6 lg:col-span-5">
          <h2 className="text-[15px] font-semibold mb-4">Accuracy comparison</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid stroke={grid} vertical={false} />
                <XAxis dataKey="metric" tick={{ fill: tick, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`${v}%`]}
                  contentStyle={{
                    backgroundColor: isDark ? '#161920' : '#FFFFFF',
                    borderColor: isDark ? '#2A2F3A' : '#E5E5E5',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Naive" fill={isDark ? '#4B5563' : '#D4D4D4'} radius={[4, 4, 0, 0]} maxBarSize={48} />
                <Bar dataKey="Corrected" fill={isDark ? '#F3F4F6' : '#171717'} radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface lg:col-span-7 overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#F0F0F0] dark:border-[#242833]">
            <h2 className="text-[15px] font-semibold">Failure cases</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {data.corrected_failure_count} adjusted misses · {data.naive_failure_count} naive misses
            </p>
          </div>
          <div className="overflow-x-auto max-h-[280px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white dark:bg-[#161920] text-neutral-500 border-b border-[#F0F0F0] dark:border-[#242833]">
                <tr>
                  <th className="px-6 py-2.5 text-left font-medium">Scenario</th>
                  <th className="px-3 py-2.5 text-left font-medium">Method</th>
                  <th className="px-3 py-2.5 text-left font-medium">True → Predicted</th>
                  <th className="px-6 py-2.5 text-right font-medium">Rank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
                {failure_cases.map((fc, idx) => (
                  <tr key={`${fc.method}-${fc.scenario_id}-${idx}`}>
                    <td className="px-6 py-2.5 font-mono">{fc.scenario_id}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={fc.method === 'corrected' ? 'cause' : 'confounded'}>
                        {fc.method}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      {fc.true_cause} <span className="text-neutral-400">→ {fc.predicted}</span>
                    </td>
                    <td className="px-6 py-2.5 text-right font-mono text-neutral-500">
                      #{fc.true_rank ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Expandable scenario table */}
      <div className="surface overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#F0F0F0] dark:border-[#242833]">
          <h2 className="text-[15px] font-semibold">All {scenarios.length} scenarios</h2>
          <button
            onClick={() => setShowAll((v) => !v)}
            className="text-xs font-medium text-neutral-600 dark:text-neutral-300 underline underline-offset-4 hover:opacity-70"
          >
            {showAll ? 'Hide table' : 'Show table'}
          </button>
        </div>
        {showAll && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono tabular">
              <thead className="text-neutral-500 border-b border-[#F0F0F0] dark:border-[#242833] text-left">
                <tr>
                  <th className="px-6 py-2.5 font-sans font-medium">Scenario</th>
                  <th className="px-3 py-2.5 font-sans font-medium">True cause</th>
                  <th className="px-3 py-2.5 font-sans font-medium">Confounder</th>
                  <th className="px-3 py-2.5 font-sans font-medium text-center">Naive #1</th>
                  <th className="px-3 py-2.5 font-sans font-medium text-center">Adjusted #1</th>
                  <th className="px-6 py-2.5 font-sans font-medium">Predicted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F4F4] dark:divide-[#20242E]">
                {scenarios.map((s) => (
                  <tr key={s.scenario_id}>
                    <td className="px-6 py-2">{s.scenario_id}</td>
                    <td className="px-3 py-2 font-medium">{s.true_cause}</td>
                    <td className="px-3 py-2 text-neutral-500">
                      {s.confounder} ({Math.round(s.confounder_strength * 100)}%)
                    </td>
                    <td className="px-3 py-2 text-center">
                      {s.naive_top1 ? <span className="text-emerald-600">Yes</span> : <span className="text-neutral-400">No</span>}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {s.corrected_top1 ? <span className="text-emerald-600">Yes</span> : <span className="text-red-600">No</span>}
                    </td>
                    <td className="px-6 py-2 text-neutral-500">{s.corrected_top1_pred}</td>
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
