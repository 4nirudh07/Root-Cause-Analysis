import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowRight, Search, Unlink } from 'lucide-react';
import { api, fmtPct } from '../api';
import {
  CollapsibleMath,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from './ui';

const NODE_STYLE = {
  plausible_cause: {
    border: 'border-signal dark:border-signal-dark',
    topBar: 'border-t-signal dark:border-t-signal-dark',
    badgeText: 'HIGH RISK',
    badgeCls: 'bg-signal text-white',
    bg: 'bg-signal-soft/45 dark:bg-signal-dark-soft/40',
  },
  weak_cause: {
    border: 'border-[#EBD09B] dark:border-[#6E4912]',
    topBar: 'border-t-ochre dark:border-t-ochre-dark',
    badgeText: 'SECONDARY',
    badgeCls: 'bg-ochre text-white',
    bg: 'bg-ochre-soft/40 dark:bg-ochre-dark-soft/30',
  },
  confounded: {
    border: 'border-[#EBD09B] dark:border-[#6E4912]',
    topBar: 'border-t-ochre dark:border-t-ochre-dark',
    badgeText: 'CONFOUNDED',
    badgeCls: 'bg-ochre text-white',
    bg: 'bg-ochre-soft/40 dark:bg-ochre-dark-soft/30',
  },
  defect: {
    border: 'border-signal/70 dark:border-signal-dark/70',
    topBar: 'border-t-signal dark:border-t-signal-dark',
    badgeText: 'DEFECT',
    badgeCls: 'bg-signal-soft dark:bg-signal-dark-soft text-signal-hover dark:text-signal-dark border border-[#F3C6C6] dark:border-[#632629]',
    bg: 'bg-surface-light dark:bg-surface-dark',
  },
  pass: {
    border: 'border-[#B7DFC7] dark:border-[#1E5236]',
    topBar: 'border-t-pass dark:border-t-pass-dark',
    badgeText: 'PASS',
    badgeCls: 'bg-pass-soft dark:bg-pass-dark-soft text-pass dark:text-pass-dark border border-[#B7DFC7] dark:border-[#1E5236]',
    bg: 'bg-surface-light dark:bg-surface-dark',
  },
  normal: {
    border: 'border-line-strong dark:border-line-dark-strong',
    topBar: 'border-t-ink-muted',
    badgeText: 'NOMINAL',
    badgeCls: 'bg-surface-subtle dark:bg-surface-dark-subtle text-ink-secondary dark:text-ink-dark-secondary border border-line-light dark:border-line-dark-strong',
    bg: 'bg-surface-light dark:bg-surface-dark',
  },
};

function secondaryLine(node) {
  if (node.stage === 'lot') {
    return node.data?.supplier ? `Supplier ${node.data.supplier}` : node.subtitle;
  }
  if (node.stage === 'heat') {
    return node.data?.furnace_id ? `Furnace ${node.data.furnace_id}` : node.subtitle;
  }
  if (node.stage === 'unit') {
    const parts = [node.data?.line, node.data?.shift ? `${node.data.shift} shift` : null].filter(Boolean);
    return parts.length ? parts.join(' · ') : node.subtitle;
  }
  return node.subtitle;
}

/**
 * Projector-readable lineage node: ONLY 3 elements inside (ID, supplier/context, status badge).
 */
function BlueprintNode({ data }) {
  const s = NODE_STYLE[data.status] || NODE_STYLE.normal;
  return (
    <div
      className={`w-[300px] min-h-[144px] ${s.bg} border-2 ${s.border} border-t-[5px] ${s.topBar} rounded-[10px] p-5 cursor-pointer transition-all shadow-panel dark:shadow-panel-dark flex flex-col justify-between gap-4 ${
        data.selected
          ? 'ring-4 ring-accent/35 dark:ring-accent-dark/35 shadow-float scale-[1.015]'
          : 'hover:shadow-float'
      }`}
    >
      {data.stage !== 'lot' && (
        <Handle
          type="target"
          position={Position.Left}
          className="!bg-accent dark:!bg-accent-dark !w-3.5 !h-3.5 !rounded-full !border-2 !border-surface-light dark:!border-surface-dark"
        />
      )}

      <div>
        <div className="font-mono text-[20px] font-bold tracking-[-0.015em] text-ink-primary dark:text-ink-dark-primary leading-tight truncate">
          {data.label}
        </div>
        <div className="text-[15px] font-medium text-ink-secondary dark:text-ink-dark-secondary mt-1.5 truncate">
          {secondaryLine(data)}
        </div>
      </div>

      <div>
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-[4px] text-[12px] font-bold tracking-[0.05em] uppercase ${s.badgeCls}`}
        >
          {s.badgeText}
        </span>
      </div>

      {data.stage !== 'unit' && (
        <Handle
          type="source"
          position={Position.Right}
          className="!bg-accent dark:!bg-accent-dark !w-3.5 !h-3.5 !rounded-full !border-2 !border-surface-light dark:!border-surface-dark"
        />
      )}
    </div>
  );
}

const nodeTypes = { blueprint: BlueprintNode };

function AutoFitController({ fitKey }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!fitKey) return;
    const t = setTimeout(() => {
      fitView({ padding: 0.16, maxZoom: 1.05, duration: 220 });
    }, 40);
    return () => clearTimeout(t);
  }, [fitKey, fitView]);
  return null;
}

export default function LineageTab({ overview, scenario, isDark, onInspectFactor }) {
  const sampleUnits = overview?.sample_defective_units || [];

  // Prefer a unit tied to the planted/true cause lot if present in the sample list
  const preferredUnitId = useMemo(() => {
    const gtVal = scenario?.ground_truth?.true_cause?.value;
    if (gtVal) {
      const match = sampleUnits.find((u) => u.primary_lot === gtVal);
      if (match) return match.unit_id;
    }
    return sampleUnits[0]?.unit_id || '';
  }, [sampleUnits, scenario]);

  const [selectedUnit, setSelectedUnit] = useState(preferredUnitId);
  const [manualInput, setManualInput] = useState('');
  const [lineage, setLineage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeNodeId, setActiveNodeId] = useState(null);

  useEffect(() => {
    if (preferredUnitId && !sampleUnits.some((u) => u.unit_id === selectedUnit)) {
      setSelectedUnit(preferredUnitId);
    }
  }, [preferredUnitId, sampleUnits, selectedUnit]);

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
          // Pre-select the planted/high-risk cause node automatically
          const causeNode =
            res.nodes.find((n) => n.status === 'plausible_cause' && n.stage === 'lot') ||
            res.nodes.find((n) => n.status === 'plausible_cause') ||
            res.nodes.find((n) => n.stage === 'lot') ||
            res.nodes[0];
          setActiveNodeId(causeNode?.id || null);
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
    const midY = 120;

    lots.forEach((n, idx) => {
      const y = lots.length === 1 ? midY : idx * 204 + 18;
      nodes.push({
        id: n.id,
        type: 'blueprint',
        position: { x: 0, y },
        data: { ...n, selected: activeNodeId === n.id },
      });
    });

    heats.forEach((n) => {
      nodes.push({
        id: n.id,
        type: 'blueprint',
        position: { x: 470, y: midY },
        data: { ...n, selected: activeNodeId === n.id },
      });
    });

    units.forEach((n) => {
      nodes.push({
        id: n.id,
        type: 'blueprint',
        position: { x: heats.length ? 940 : 320, y: midY },
        data: { ...n, selected: activeNodeId === n.id },
      });
    });

    const hotIds = new Set(
      lineage.nodes
        .filter((n) => n.status === 'plausible_cause' || n.status === 'defect')
        .map((n) => n.id)
    );

    const edges = lineage.edges.map((e) => {
      const isHot = hotIds.has(e.source) && (hotIds.has(e.target) || e.target.startsWith('heat:'));
      const stroke = isHot
        ? isDark
          ? '#F87171'
          : '#C82829'
        : isDark
        ? '#64748B'
        : '#64748B';

      const cleanLabel = e.label
        ? e.label.charAt(0).toUpperCase() + e.label.slice(1)
        : undefined;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        label: cleanLabel,
        animated: isHot,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 18,
          height: 18,
        },
        style: {
          stroke,
          strokeWidth: isHot ? 3 : 2,
        },
        labelStyle: {
          fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
          fontSize: 13.5,
          fontWeight: 600,
          fill: isDark ? '#F1F5F9' : '#0F172A',
        },
        labelBgStyle: {
          fill: isDark ? '#1E293B' : '#FFFFFF',
          stroke: isDark ? '#475569' : '#CBD5E1',
          strokeWidth: 1,
        },
        labelBgPadding: [10, 5],
        labelBgBorderRadius: 6,
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [lineage, activeNodeId, isDark]);

  const activeNode = lineage?.nodes?.find((n) => n.id === activeNodeId) || null;
  const activeAnalysis = activeNode?.data?.analysis || null;
  const fitKey = lineage ? `${lineage.unit_id}-${lineage.nodes.length}` : null;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const cleaned = manualInput.trim().toUpperCase();
    if (cleaned) setSelectedUnit(cleaned);
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Lineage Explorer"
        description="Trace any inspected unit from raw-material lot through furnace heat to final assembly QC."
      />

      {/* Controls Bar */}
      <div className="pane px-5 py-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="lineage-unit-select"
              className="text-[13px] font-medium text-ink-secondary dark:text-ink-dark-secondary block mb-1.5"
            >
              Defective unit sample
            </label>
            <select
              id="lineage-unit-select"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="rt-control min-w-[280px] sm:min-w-[350px]"
            >
              {sampleUnits.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_id} — {u.defect_type} —{' '}
                  {u.heat_id ? `${u.primary_lot} → ${u.heat_id}` : 'Missing heat link'}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleManualSubmit} className="flex items-end gap-2">
            <div>
              <label
                htmlFor="lineage-manual-id"
                className="text-[13px] font-medium text-ink-secondary dark:text-ink-dark-secondary block mb-1.5"
              >
                Lookup unit ID
              </label>
              <div className="relative">
                <Search className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="lineage-manual-id"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="U000006"
                  className="rt-control pl-9 w-36 font-mono"
                />
              </div>
            </div>
            <button type="submit" className="rt-btn-dark py-[9px]">
              Trace
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium text-ink-secondary dark:text-ink-dark-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-signal dark:bg-signal-dark" />
            High risk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-ochre dark:bg-ochre-dark" />
            Confounded
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-ink-muted" />
            Nominal
          </span>
        </div>
      </div>

      {loading ? (
        <LoadingState message={`Tracing lineage for ${selectedUnit}...`} />
      ) : error ? (
        <ErrorState
          message={error}
          retryLabel="Back to sample unit"
          onRetry={() => setSelectedUnit(preferredUnitId || sampleUnits[0]?.unit_id || '')}
        />
      ) : !lineage ? (
        <EmptyState
          title="No unit selected"
          description="Choose a defective unit from the list above to visualize its supply-chain lineage."
        />
      ) : (
        <div className="pane-flush grid grid-cols-1 xl:grid-cols-12">
          {/* Interactive Graph Canvas */}
          <div className="xl:col-span-8 flex flex-col border-b xl:border-b-0 xl:border-r border-line-light dark:border-line-dark">
            {!lineage.traced && (
              <div className="border-b border-[#EBD09B] dark:border-[#6E4912] bg-ochre-soft dark:bg-ochre-dark-soft px-5 py-3 flex items-center gap-3 text-[14px] text-ochre dark:text-ochre-dark">
                <Unlink className="h-4 w-4 shrink-0" />
                <span>
                  Broken upstream link: <code className="font-mono font-semibold">heat_id</code> is
                  missing in <code className="font-mono">assembly_qc.csv</code>. This unit cannot
                  be traced back to a furnace or raw-material lot.
                </span>
              </div>
            )}

            <div className="h-[490px] w-full bg-surface-subtle dark:bg-canvas-dark">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => setActiveNodeId(node.id)}
                fitView
                fitViewOptions={{ padding: 0.16, maxZoom: 1.05 }}
                minZoom={0.45}
                maxZoom={1.6}
              >
                <AutoFitController fitKey={fitKey} />
                <Background color={isDark ? '#1E293B' : '#CBD5E1'} gap={22} size={1.2} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          </div>

          {/* Dedicated Node Details Side Panel */}
          <div className="xl:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-6 bg-surface-light dark:bg-surface-dark">
            {activeNode ? (
              <div className="space-y-5">
                <div className="pb-4 border-b border-line-light dark:border-line-dark">
                  <div className="text-[13px] font-medium text-ink-muted capitalize">
                    {activeNode.stage === 'lot'
                      ? 'Raw-material lot'
                      : activeNode.stage === 'heat'
                      ? 'Furnace heat'
                      : 'Assembly unit'}
                  </div>
                  <div className="font-mono text-[22px] font-bold text-ink-primary dark:text-ink-dark-primary mt-1">
                    {activeNode.label}
                  </div>
                  <div className="text-[15px] text-ink-secondary dark:text-ink-dark-secondary mt-0.5">
                    {secondaryLine(activeNode)}
                  </div>
                </div>

                {/* Plain-English Verdict */}
                {activeAnalysis && (
                  <div className="space-y-2.5 pb-4 border-b border-line-light dark:border-line-dark">
                    <div className="text-[13.5px] font-semibold text-ink-primary dark:text-ink-dark-primary">
                      What the analysis found
                    </div>
                    <p className="text-[14.5px] leading-relaxed text-ink-secondary dark:text-ink-dark-secondary">
                      {activeNode.status === 'confounded' ? (
                        <>
                          This node looks risky on raw numbers (
                          <strong className="text-ink-primary dark:text-ink-dark-primary tabular">
                            {fmtPct(activeAnalysis.naive_defect_rate, 1)}
                          </strong>
                          ), but that association fades once upstream lot quality is accounted for.
                        </>
                      ) : activeAnalysis.odds_ratio && activeAnalysis.support_label === 'plausible cause' ? (
                        <>
                          Linked batches show roughly{' '}
                          <strong className="text-signal dark:text-signal-dark tabular">
                            {activeAnalysis.odds_ratio.toFixed(1)}× higher failure odds
                          </strong>{' '}
                          even after accounting for other production factors.
                        </>
                      ) : (
                        <>
                          No strong independent defect risk was found for this node after
                          confounder adjustment.
                        </>
                      )}
                    </p>
                  </div>
                )}

                {/* Key Readable Metrics */}
                <dl className="divide-y divide-line-light dark:divide-line-dark text-[14.5px] tabular">
                  {activeNode.data?.supplier && (
                    <div className="flex justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Supplier</dt>
                      <dd className="font-semibold">Supplier {activeNode.data.supplier}</dd>
                    </div>
                  )}
                  {activeNode.data?.moisture_pct !== undefined && (
                    <div className="flex justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Moisture content</dt>
                      <dd
                        className={`font-semibold ${
                          activeNode.data.moisture_pct > 3.5
                            ? 'text-signal dark:text-signal-dark'
                            : ''
                        }`}
                      >
                        {activeNode.data.moisture_pct}%
                      </dd>
                    </div>
                  )}
                  {activeNode.data?.carbon_pct !== undefined && (
                    <div className="flex justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Carbon content</dt>
                      <dd className="font-semibold">{activeNode.data.carbon_pct}%</dd>
                    </div>
                  )}
                  {activeNode.data?.cooling_rate !== undefined && (
                    <div className="flex justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Cooling rate</dt>
                      <dd className="font-semibold">{activeNode.data.cooling_rate} °C/min</dd>
                    </div>
                  )}
                  {activeNode.data?.peak_temp !== undefined && (
                    <div className="flex justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Peak temperature</dt>
                      <dd className="font-semibold">{activeNode.data.peak_temp} °C</dd>
                    </div>
                  )}
                  {activeAnalysis?.naive_defect_rate !== null &&
                    activeAnalysis?.naive_defect_rate !== undefined && (
                      <div className="flex justify-between gap-3 py-2.5">
                        <dt className="text-ink-muted">Observed defect rate</dt>
                        <dd className="font-semibold">
                          {fmtPct(activeAnalysis.naive_defect_rate, 1)}
                        </dd>
                      </div>
                    )}
                  {activeNode.data?.defect_type && (
                    <div className="flex justify-between gap-3 py-2.5">
                      <dt className="text-ink-muted">Defect type</dt>
                      <dd className="font-semibold text-signal dark:text-signal-dark">
                        {activeNode.data.defect_type}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-ink-muted">Traceability</dt>
                    <dd
                      className={`font-semibold ${
                        lineage.traced
                          ? 'text-pass dark:text-pass-dark'
                          : 'text-ochre dark:text-ochre-dark'
                      }`}
                    >
                      {lineage.traced ? 'Complete (lot → heat → unit)' : 'Missing heat_id'}
                    </dd>
                  </div>
                </dl>

                {/* Collapsible Technical Fields */}
                <CollapsibleMath title="Show the math">
                  <div className="space-y-3">
                    {activeAnalysis?.odds_ratio && (
                      <div className="rounded-[6px] bg-surface-subtle dark:bg-surface-dark-subtle p-3.5 text-[13.5px] tabular space-y-1">
                        <div>
                          <span className="text-ink-muted">Adjusted odds ratio:</span>{' '}
                          <strong>{activeAnalysis.odds_ratio.toFixed(2)}×</strong>
                        </div>
                        <div>
                          <span className="text-ink-muted">95% bootstrap CI:</span>{' '}
                          <strong>
                            [{activeAnalysis.odds_ratio_ci_low?.toFixed(2) ?? '—'},{' '}
                            {activeAnalysis.odds_ratio_ci_high?.toFixed(2) ?? '—'}]
                          </strong>
                        </div>
                      </div>
                    )}
                    <dl className="divide-y divide-line-light/70 dark:divide-line-dark text-[12.5px] font-mono tabular max-h-48 overflow-y-auto pr-1">
                      {Object.entries(activeNode.data || {})
                        .filter(
                          ([k, v]) =>
                            ![
                              'analysis',
                              'supplier_analysis',
                              'factor_key',
                              'supplier_factor_key',
                            ].includes(k) &&
                            v !== null &&
                            v !== undefined
                        )
                        .map(([k, v]) => (
                          <div key={k} className="flex items-start justify-between gap-3 py-1.5">
                            <dt className="text-ink-muted shrink-0">{k}</dt>
                            <dd className="text-right break-all">
                              {Array.isArray(v) ? v.join(', ') : String(v)}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </div>
                </CollapsibleMath>
              </div>
            ) : (
              <div className="text-[14.5px] text-ink-muted">
                Click a node in the graph to inspect its details.
              </div>
            )}

            {activeNode?.data?.factor_key && (
              <button
                type="button"
                onClick={() => onInspectFactor(activeNode.data.factor_key)}
                className="rt-btn-primary w-full"
              >
                Open counterfactual evidence
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
