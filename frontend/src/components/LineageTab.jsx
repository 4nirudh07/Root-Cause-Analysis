import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowRight, Unlink } from 'lucide-react';
import { api, fmtPct } from '../api';
import { EmptyState, ErrorState, LoadingState, SupportBadge } from './ui';

const DOT = {
  plausible_cause: 'bg-red-600',
  weak_cause: 'bg-orange-500',
  confounded: 'bg-amber-500',
  defect: 'bg-red-600',
  pass: 'bg-emerald-600',
  normal: 'bg-neutral-400',
};

const RING = {
  plausible_cause: 'border-red-300 dark:border-red-800',
  weak_cause: 'border-orange-300 dark:border-orange-800',
  confounded: 'border-amber-300 dark:border-amber-800',
  defect: 'border-red-300 dark:border-red-800',
  pass: 'border-emerald-300 dark:border-emerald-800',
  normal: 'border-[#E5E5E5] dark:border-[#2B303C]',
};

function LineageCard({ data }) {
  return (
    <div
      className={`w-[248px] rounded-xl border bg-white dark:bg-[#161920] p-4 shadow-[0_2px_8px_rgba(0,0,0,0.04)] cursor-pointer transition ${
        RING[data.status] || RING.normal
      } ${data.selected ? 'ring-2 ring-neutral-900 dark:ring-white' : ''}`}
    >
      {data.stage !== 'lot' && (
        <Handle type="target" position={Position.Left} className="!bg-neutral-400 !w-2 !h-2 !border-0" />
      )}
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
          <span className={`h-2 w-2 rounded-full ${DOT[data.status] || DOT.normal}`} />
          {data.stage === 'lot' ? 'Material lot' : data.stage === 'heat' ? 'Furnace heat' : 'Assembly unit'}
        </span>
        {data.status === 'plausible_cause' && (
          <span className="text-[11px] font-medium text-red-600 dark:text-red-400">Cause</span>
        )}
        {data.status === 'confounded' && (
          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Confounded</span>
        )}
      </div>
      <div className="font-mono text-sm font-semibold truncate">{data.label}</div>
      <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 truncate">
        {data.subtitle}
      </div>
      {data.meta && (
        <div className="mt-3 pt-2.5 border-t border-[#F2F2F2] dark:border-[#242833] flex items-center justify-between text-xs tabular">
          <span className="text-neutral-400">{data.meta.k}</span>
          <span className="font-mono font-medium">{data.meta.v}</span>
        </div>
      )}
      {data.stage !== 'unit' && (
        <Handle type="source" position={Position.Right} className="!bg-neutral-400 !w-2 !h-2 !border-0" />
      )}
    </div>
  );
}

const nodeTypes = { card: LineageCard };

export default function LineageTab({ overview, isDark, onInspectFactor }) {
  const sampleUnits = overview?.sample_defective_units || [];
  const [selectedUnit, setSelectedUnit] = useState(sampleUnits[0]?.unit_id || '');
  const [manualInput, setManualInput] = useState('');
  const [lineage, setLineage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeNodeId, setActiveNodeId] = useState(null);

  useEffect(() => {
    if (sampleUnits.length > 0 && !sampleUnits.some((u) => u.unit_id === selectedUnit)) {
      setSelectedUnit(sampleUnits[0].unit_id);
    }
  }, [sampleUnits, selectedUnit]);

  useEffect(() => {
    if (!selectedUnit) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getLineage(selectedUnit)
      .then((res) => {
        if (!cancelled) {
          setLineage(res);
          const firstLot = res.nodes.find((n) => n.stage === 'lot');
          setActiveNodeId(firstLot?.id || res.nodes[0]?.id || null);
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
  }, [selectedUnit]);

  const { flowNodes, flowEdges } = useMemo(() => {
    if (!lineage) return { flowNodes: [], flowEdges: [] };
    const lots = lineage.nodes.filter((n) => n.stage === 'lot');
    const heats = lineage.nodes.filter((n) => n.stage === 'heat');
    const units = lineage.nodes.filter((n) => n.stage === 'unit');

    const nodes = [];
    lots.forEach((n, idx) => {
      nodes.push({
        id: n.id,
        type: 'card',
        position: { x: 40, y: lots.length === 1 ? 110 : idx * 176 + 24 },
        data: {
          ...n,
          selected: activeNodeId === n.id,
          meta: n.data?.analysis?.odds_ratio
            ? { k: 'Adjusted OR', v: `${n.data.analysis.odds_ratio.toFixed(2)}×` }
            : null,
        },
      });
    });

    heats.forEach((n) => {
      nodes.push({
        id: n.id,
        type: 'card',
        position: { x: 360, y: 110 },
        data: {
          ...n,
          selected: activeNodeId === n.id,
          meta: n.data?.analysis?.odds_ratio
            ? { k: 'Adjusted OR', v: `${n.data.analysis.odds_ratio.toFixed(2)}×` }
            : null,
        },
      });
    });

    units.forEach((n) => {
      nodes.push({
        id: n.id,
        type: 'card',
        position: { x: heats.length ? 680 : 280, y: 110 },
        data: {
          ...n,
          selected: activeNodeId === n.id,
          meta: n.data?.defect_type ? { k: 'Defect', v: n.data.defect_type } : null,
        },
      });
    });

    const hotIds = new Set(
      lineage.nodes
        .filter((n) => n.status === 'plausible_cause' || n.status === 'defect')
        .map((n) => n.id)
    );

    const edges = lineage.edges.map((e) => {
      const isHot = hotIds.has(e.source) && (hotIds.has(e.target) || e.target.startsWith('heat:'));
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: isHot,
        label: e.label,
        style: {
          stroke: isHot ? '#DC2626' : isDark ? '#4B5563' : '#A3A3A3',
          strokeWidth: isHot ? 2 : 1.5,
        },
        labelStyle: { fontSize: 11, fill: isDark ? '#9CA3AF' : '#737373' },
        labelBgStyle: { fill: isDark ? '#0F1115' : '#FAFAFA' },
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [lineage, activeNodeId, isDark]);

  const activeNode = lineage?.nodes?.find((n) => n.id === activeNodeId) || null;

  const handleManual = (e) => {
    e.preventDefault();
    const cleaned = manualInput.trim().toUpperCase();
    if (cleaned) setSelectedUnit(cleaned);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Unit lineage</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Follow any defective unit upstream from assembly through furnace heat to raw material lot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedUnit}
            onChange={(e) => setSelectedUnit(e.target.value)}
            className="rounded-lg border border-[#E2E2E2] dark:border-[#2C313E] bg-white dark:bg-[#161920] px-3 py-2 text-xs font-mono min-w-[260px]"
          >
            {sampleUnits.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.unit_id} · {u.defect_type} · {u.heat_id || 'missing heat_id'}
              </option>
            ))}
          </select>
          <form onSubmit={handleManual} className="flex items-center gap-1.5">
            <input
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Lookup ID"
              className="w-28 rounded-lg border border-[#E2E2E2] dark:border-[#2C313E] bg-white dark:bg-[#161920] px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#111] px-3 py-2 text-xs font-medium hover:opacity-90 transition"
            >
              Go
            </button>
          </form>
        </div>
      </div>

      {loading ? (
        <LoadingState message={`Loading path for ${selectedUnit}...`} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setSelectedUnit(sampleUnits[0]?.unit_id || '')} />
      ) : !lineage ? (
        <EmptyState
          title="Select a unit"
          description="Pick a defective unit above to inspect its production lineage."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="surface lg:col-span-8 overflow-hidden flex flex-col">
            {!lineage.traced && (
              <div className="border-b border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                <Unlink className="h-4 w-4 shrink-0" />
                This unit is missing a heat_id in assembly_qc.csv, so upstream lot and furnace links are unavailable.
              </div>
            )}
            <div className="h-[460px] w-full bg-[#F8F8F8] dark:bg-[#111318]">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => setActiveNodeId(node.id)}
                fitView
                fitViewOptions={{ padding: 0.28 }}
              >
                <Background color={isDark ? '#242833' : '#DCDCDC'} gap={20} size={1} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          </div>

          <div className="surface lg:col-span-4 p-6 flex flex-col justify-between gap-5">
            {activeNode ? (
              <div className="space-y-5">
                <div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 capitalize">
                    {activeNode.stage} details
                  </div>
                  <h2 className="font-mono text-lg font-semibold mt-0.5">{activeNode.label}</h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {activeNode.subtitle}
                  </p>
                </div>

                {activeNode.data?.analysis && (
                  <div className="rounded-lg bg-neutral-50 dark:bg-[#111318] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">Verdict</span>
                      <SupportBadge
                        label={activeNode.data.analysis.support_label}
                        confounded={activeNode.status === 'confounded'}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs tabular">
                      <span className="text-neutral-500 dark:text-neutral-400">Raw defect rate</span>
                      <span className="font-mono font-medium">
                        {fmtPct(activeNode.data.analysis.naive_defect_rate, 1)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs tabular">
                      <span className="text-neutral-500 dark:text-neutral-400">Adjusted odds ratio</span>
                      <span className="font-mono font-medium">
                        {activeNode.data.analysis.odds_ratio?.toFixed(2) ?? '—'}×
                        {activeNode.data.analysis.odds_ratio_ci_low !== undefined && (
                          <span className="text-neutral-400 ml-1">
                            ({activeNode.data.analysis.odds_ratio_ci_low.toFixed(2)}–{activeNode.data.analysis.odds_ratio_ci_high.toFixed(2)})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                    Normalized fields
                  </h3>
                  <dl className="divide-y divide-[#F2F2F2] dark:divide-[#20242E] text-xs">
                    {Object.entries(activeNode.data || {})
                      .filter(
                        ([k, v]) =>
                          !['analysis', 'supplier_analysis', 'factor_key', 'supplier_factor_key'].includes(k) &&
                          v !== null &&
                          v !== undefined
                      )
                      .map(([k, v]) => (
                        <div key={k} className="flex items-start justify-between gap-3 py-1.5">
                          <dt className="font-mono text-neutral-400 shrink-0">{k}</dt>
                          <dd className="font-mono text-right break-all">
                            {Array.isArray(v) ? v.join(', ') : String(v)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">Click a node to view its details.</p>
            )}

            {activeNode?.data?.factor_key && (
              <button
                onClick={() => onInspectFactor(activeNode.data.factor_key)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#111] px-4 py-2.5 text-sm font-medium hover:opacity-90 transition"
              >
                View evidence
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
