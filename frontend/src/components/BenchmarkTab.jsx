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
import { ErrorState, LoadingState } from './ui';

export default function BenchmarkTab({ isDark }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState(false);
  const [error, setError] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const grid = isDark ? '#22262C' : '#ECECE7';
  const tick = isDark ? '#7E8590' : '#6B7078';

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
    <div className="space-y-5 animate-view-enter">
      {/* Header strip */}
      <div className="pane px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="section-label">Evaluation suite · {n_scenarios} randomized scenarios</div>
          <p className="text-xs text-[#5C626B] dark:text-[#98A0AB] mt-1 font-mono">
            Cached JSON · runtime {runtime_seconds}s · base seed {data.base_seed}
          </p>
        </div>
        <button
          onClick={() => fetchBench(true)}
          disabled={rerunning}
          className="border border-[#14171A] dark:border-[#EAECEF] px-3.5 py-1.5 font-mono text-xs font-medium uppercase tracking-[0.05em] rounded-[2px] hover:bg-[#14171A] hover:text-white dark:hover:bg-[#EAECEF] dark:hover:text-[#0D0F11] disabled:opacity-50 transition"
        >
          {rerunning ? 'Running...' : 'Re-run benchmark'}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="pane grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#DFDFD9] dark:divide-[#25292F]">
        <div className="p-4">
          <div className="section-label">Naive top-1</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 text-[#9E5E0E] dark:text-[#E0A95B]">
            {(metrics.naive.top1_accuracy * 100).toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-[#6B7078] mt-1">
            {metrics.naive.top1_count}/{n_scenarios} scenarios
          </div>
        </div>
        <div className="p-4">
          <div className="section-label">Corrected top-1</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 text-[#0E6B6B] dark:text-[#66B8B8]">
            {(metrics.corrected.top1_accuracy * 100).toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-[#1D6B44] dark:text-[#6CC094] mt-1">
            {metrics.corrected.top1_count}/{n_scenarios} (+{top1Delta} pp)
          </div>
        </div>
        <div className="p-4">
          <div className="section-label">Naive top-3</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5">
            {(metrics.naive.top3_accuracy * 100).toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-[#6B7078] mt-1">
            {metrics.naive.top3_count}/{n_scenarios} scenarios
          </div>
        </div>
        <div className="p-4">
          <div className="section-label">Corrected top-3</div>
          <div className="font-mono text-2xl font-semibold tabular mt-1.5 text-[#0E6B6B] dark:text-[#66B8B8]">
            {(metrics.corrected.top3_accuracy * 100).toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] text-[#1D6B44] dark:text-[#6CC094] mt-1">
            {metrics.corrected.top3_count}/{n_scenarios} (+{top3Delta} pp)
          </div>
        </div>
      </div>

      {/* Chart + Failure Cases */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="pane p-5 lg:col-span-5">
          <div className="pb-3 border-b border-[#ECECE7] dark:border-[#20242A]">
            <div className="section-label">Accuracy comparison</div>
            <h3 className="text-[15px] font-semibold mt-0.5">Naive vs. corrected (%)</h3>
          </div>
          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={grid} strokeDasharray="2 3" vertical={false} />
                <XAxis
                  dataKey="metric"
                  tick={{ fill: tick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: grid }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: tick, fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [`${v}%`]}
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
                <Bar dataKey="Naive" fill="#B5833F" maxBarSize={44} />
                <Bar dataKey="Corrected" fill="#0E6B6B" maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="pane lg:col-span-7 overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#ECECE7] dark:border-[#20242A]">
            <div className="section-label">
              Failure ledger · {data.corrected_failure_count} corrected, {data.naive_failure_count} naive
            </div>
            <h3 className="text-[15px] font-semibold mt-0.5">Misses under confounding & L2 shrinkage</h3>
          </div>
          <div className="overflow-x-auto max-h-[296px]">
            <table className="w-full font-mono text-[11px] tabular">
              <thead className="sticky top-0 bg-[#FAF9F7] dark:bg-[#171A1E] border-b border-[#ECECE7] dark:border-[#20242A] text-[10px] uppercase tracking-[0.06em] text-[#6B7078]">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Scenario</th>
                  <th className="px-2 py-2 text-left font-medium">Method</th>
                  <th className="px-2 py-2 text-left font-medium">True → Pred</th>
                  <th className="px-2 py-2 text-right font-medium">Rank</th>
                  <th className="px-4 py-2 text-left font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                {failure_cases.map((fc, idx) => (
                  <tr key={`${fc.method}-${fc.scenario_id}-${idx}`}>
                    <td className="px-4 py-2 font-medium">{fc.scenario_id}</td>
                    <td
                      className={`px-2 py-2 uppercase text-[10px] font-semibold ${
                        fc.method === 'corrected'
                          ? 'text-[#C2362B] dark:text-[#EF8C84]'
                          : 'text-[#9E5E0E] dark:text-[#E0A95B]'
                      }`}
                    >
                      {fc.method}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {fc.true_cause} → <span className="text-[#6B7078]">{fc.predicted}</span>
                    </td>
                    <td className="px-2 py-2 text-right text-[#6B7078]">#{fc.true_rank ?? '—'}</td>
                    <td className="px-4 py-2 font-sans text-[#5C626B] dark:text-[#98A0AB]">
                      {fc.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Expandable 30-scenario audit table */}
      <div className="pane overflow-hidden">
        <div className="px-5 py-3 border-b border-[#ECECE7] dark:border-[#20242A] flex items-center justify-between">
          <div className="section-label">Full scenario audit matrix ({scenarios.length})</div>
          <button
            onClick={() => setShowAll((v) => !v)}
            className="font-mono text-[11px] font-medium text-[#0E6B6B] dark:text-[#66B8B8] hover:underline"
          >
            {showAll ? 'Collapse' : 'Expand all 30'}
          </button>
        </div>
        {showAll && (
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[11px] tabular">
              <thead className="bg-[#FAF9F7] dark:bg-[#171A1E] border-b border-[#ECECE7] dark:border-[#20242A] text-[10px] uppercase tracking-[0.06em] text-[#6B7078]">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Scenario</th>
                  <th className="px-3 py-2 text-left font-medium">True cause</th>
                  <th className="px-3 py-2 text-left font-medium">Confounder</th>
                  <th className="px-3 py-2 text-center font-medium">Naive #1</th>
                  <th className="px-3 py-2 text-center font-medium">Corr. #1</th>
                  <th className="px-4 py-2 text-left font-medium">Corrected prediction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228]">
                {scenarios.map((s) => (
                  <tr key={s.scenario_id}>
                    <td className="px-4 py-1.5">{s.scenario_id}</td>
                    <td className="px-3 py-1.5 font-medium">{s.true_cause}</td>
                    <td className="px-3 py-1.5 text-[#6B7078]">
                      {s.confounder} ({Math.round(s.confounder_strength * 100)}%)
                    </td>
                    <td className={`px-3 py-1.5 text-center font-semibold ${s.naive_top1 ? 'text-[#1D6B44]' : 'text-[#9E5E0E]'}`}>
                      {s.naive_top1 ? '✓' : '×'}
                    </td>
                    <td className={`px-3 py-1.5 text-center font-semibold ${s.corrected_top1 ? 'text-[#1D6B44]' : 'text-[#C2362B]'}`}>
                      {s.corrected_top1 ? '✓' : '×'}
                    </td>
                    <td className="px-4 py-1.5 text-[#6B7078]">{s.corrected_top1_pred}</td>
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
