import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowRight, Search, Unlink } from 'lucide-react';
import { api, fmtPct } from '../api';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusTag } from './ui';

const ACCENT = {
  plausible_cause: {
    stripe: 'border-t-signal dark:border-t-signal-dark',
    label: 'CAUSE',
    text: 'text-signal dark:text-signal-dark',
    pill: 'bg-signal-soft dark:bg-signal-dark-soft',
  },
  weak_cause: {
    stripe: 'border-t-ochre dark:border-t-ochre-dark',
    label: 'SECONDARY',
    text: 'text-ochre dark:text-ochre-dark',
    pill: 'bg-ochre-soft dark:bg-ochre-dark-soft',
  },
  confounded: {
    stripe: 'border-t-ochre dark:border-t-ochre-dark',
    label: 'CONFOUNDED',
    text: 'text-ochre dark:text-ochre-dark',
    pill: 'bg-ochre-soft dark:bg-ochre-dark-soft',
  },
  defect: {
    stripe: 'border-t-signal dark:border-t-signal-dark',
    label: 'DEFECT',
    text: 'text-signal dark:text-signal-dark',
    pill: 'bg-signal-soft dark:bg-signal-dark-soft',
  },
  pass: {
    stripe: 'border-t-pass dark:border-t-pass-dark',
    label: 'PASS',
    text: 'text-pass dark:text-pass-dark',
    pill: 'bg-pass-soft dark:bg-pass-dark-soft',
  },
  normal: {
    stripe: 'border-t-line-strong dark:border-t-line-dark-strong',
    label: 'NOMINAL',
    text: 'text-ink-muted dark:text-ink-dark-secondary',
    pill: 'bg-surface-subtle dark:bg-surface-dark-subtle',
  },
};

const STAGE_META = {
  lot: '01 · Raw material',
  heat: '02 · Furnace heat',
  unit: '03 · Assembly unit',
};

function BlueprintNode({ data }) {
  const a = ACCENT[data.status] || ACCENT.normal;
  return (
    <div
      className={`w-[252px] bg-surface-light dark:bg-surface-dark border border-line-strong/80 dark:border-line-dark-strong border-t-[3px] ${a.stripe} rounded-[5px] p-3.5 cursor-pointer transition-all shadow-panel dark:shadow-panel-dark ${
        data.selected
          ? 'ring-2 ring-accent dark:ring-accent-dark ring-offset-2 ring-offset-canvas-light dark:ring-offset-canvas-dark shadow-float'
          : 'hover:border-accent/60 dark:hover:border-accent-dark/60'
      }`}
    >
      {data.stage !== 'lot' && (
        <Handle
          type="target"
          position={Position.Left}
          className="!bg-accent dark:!bg-accent-dark !w-2.5 !h-2.5 !rounded-full !border-2 !border-surface-light dark:!border-surface-dark"
        />
      )}

      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-line-light dark:border-line-dark">
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted dark:text-ink-dark-secondary">
          {STAGE_META[data.stage] || data.stage}
        </span>
        <span
          className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-semibold tracking-[0.06em] ${a.text} ${a.pill}`}
        >
          {a.label}
        </span>
      </div>

      <div className="font-mono text-[13.5px] font-semibold text-ink-primary dark:text-ink-dark-primary truncate">
        {data.label}
      </div>
      <div className="text-[11.5px] text-ink-secondary dark:text-ink-dark-secondary mt-0.5 truncate">
        {data.subtitle}
      </div>

      {data.kvPairs && data.kvPairs.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-line-light dark:border-line-dark space-y-1.5">
          {data.kvPairs.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between text-[11px] tabular">
              <span className="text-ink-muted dark:text-ink-dark-secondary">{k}</span>
              <span className="font-mono font-semibold text-ink-primary dark:text-ink-dark-primary">
                {v}
              </span>
            </div>
          ))}
        </div>
      )}

      {data.stage !== 'unit' && (
        <Handle
          type="source"
          position={Position.Right}
          className="!bg-accent dark:!bg-accent-dark !w-2.5 !h-2.5 !rounded-full !border-2 !border-surface-light dark:!border-surface-dark"
        />
      )}
    </div>
  );
}

const nodeTypes = { blueprint: BlueprintNode };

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
      const y = lots.length === 1 ? 112 : idx * 182 + 24;
      const kv = [];
      if (n.data?.moisture_pct !== undefined) kv.push(['moisture', `${n.data.moisture_pct}%`]);
      if (n.data?.analysis?.odds_ratio) kv.push(['adj. OR', `${n.data.analysis.odds_ratio.toFixed(2)}×`]);
      nodes.push({
        id: n.id,
        type: 'blueprint',
        position: { x: 40, y },
        data: { ...n, selected: activeNodeId === n.id, kvPairs: kv },
      });
    });

    heats.forEach((n) => {
      const kv = [];
      if (n.data?.cooling_rate !== undefined) kv.push(['cooling', `${n.data.cooling_rate} °C/m`]);
      if (n.data?.analysis?.odds_ratio) kv.push(['adj. OR', `${n.data.analysis.odds_ratio.toFixed(2)}×`]);
      nodes.push({
        id: n.id,
        type: 'blueprint',
        position: { x: 364, y: 112 },
        data: { ...n, selected: activeNodeId === n.id, kvPairs: kv },
      });
    });

    units.forEach((n) => {
      const kv = [];
      if (n.data?.defect_type) kv.push(['defect', n.data.defect_type]);
      if (n.data?.torque !== undefined) kv.push(['torque', `${n.data.torque} Nm`]);
      nodes.push({
        id: n.id,
        type: 'blueprint',
        position: { x: heats.length ? 688 : 280, y: 112 },
        data: { ...n, selected: activeNodeId === n.id, kvPairs: kv },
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
        label: e.label,
        animated: isHot,
        style: {
          stroke: isHot ? (isDark ? '#F87171' : '#C82829') : isDark ? '#475569' : '#94A3B8',
          strokeWidth: isHot ? 2 : 1.35,
        },
        labelStyle: {
          fontFamily: 'IBM Plex Mono',
          fontSize: 10,
          fill: isDark ? '#CBD5E1' : '#475569',
        },
        labelBgStyle: {
          fill: isDark ? '#0B0F17' : '#F4F5F7',
        },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 2,
      };
    });

    return { flowNodes: nodes, flowEdges: edges };
  }, [lineage, activeNodeId, isDark]);

  const activeNode = lineage?.nodes?.find((n) => n.id === activeNodeId) || null;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const cleaned = manualInput.trim().toUpperCase();
    if (cleaned) setSelectedUnit(cleaned);
  };

  return (
    <div className="space-y-5 animate-view-enter">
      <PageHeader
        eyebrow="02 · Traceability Graph"
        title="Lineage Explorer"
        description="Trace any inspected unit backward from assembly QC through furnace heat to raw-material lot."
      />

      {/* Control Strip */}
      <div className="pane px-4 py-3.5 sm:px-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="lineage-unit-select" className="section-label block mb-1.5">
              Defective unit sample
            </label>
            <select
              id="lineage-unit-select"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="rt-control font-mono text-[11.5px] min-w-[260px] sm:min-w-[320px]"
            >
              {sampleUnits.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_id} | {u.defect_type} | {u.heat_id ? `${u.primary_lot} → ${u.heat_id}` : 'MISSING HEAT_ID'}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleManualSubmit} className="flex items-end gap-2">
            <div>
              <label htmlFor="lineage-manual-id" className="section-label block mb-1.5">
                Lookup by ID
              </label>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="lineage-manual-id"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="U000006"
                  className="rt-control pl-8 w-32 font-mono text-[11.5px]"
                />
              </div>
            </div>
            <button type="submit" className="rt-btn-dark py-[7px]">
              Trace
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-ink-secondary dark:text-ink-dark-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-signal dark:bg-signal-dark" />
            Plausible cause
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-ochre dark:bg-ochre-dark" />
            Confounded
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-ink-muted" />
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
          onRetry={() => setSelectedUnit(sampleUnits[0]?.unit_id || '')}
        />
      ) : !lineage ? (
        <EmptyState
          title="No unit selected"
          description="Choose a defective unit from the selector above to render its lot → heat → unit path."
        />
      ) : (
        <div className="pane-flush grid grid-cols-1 lg:grid-cols-12">
          {/* Interactive Graph Canvas */}
          <div className="lg:col-span-8 flex flex-col border-b lg:border-b-0 lg:border-r border-line-light dark:border-line-dark">
            {!lineage.traced && (
              <div className="border-b border-[#EBD09B] dark:border-[#6E4912] bg-ochre-soft dark:bg-ochre-dark-soft px-4 py-2.5 flex items-center gap-2.5 text-[12px] text-ochre dark:text-ochre-dark">
                <Unlink className="h-4 w-4 shrink-0" />
                <span>
                  Broken upstream link: <code className="font-mono font-semibold">heat_id</code> is
                  missing in <code className="font-mono">assembly_qc.csv</code>. This unit cannot
                  be traced to a furnace heat or raw-material lot.
                </span>
              </div>
            )}

            <div className="h-[460px] w-full bg-surface-subtle dark:bg-canvas-dark">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => setActiveNodeId(node.id)}
                fitView
                fitViewOptions={{ padding: 0.28 }}
              >
                <Background color={isDark ? '#1E293B' : '#CBD5E1'} gap={20} size={1} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          </div>

          {/* Docked Inspector Sidebar */}
          <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5 bg-surface-light dark:bg-surface-dark">
            {activeNode ? (
              <div className="space-y-4">
                <div className="pb-3.5 border-b border-line-light dark:border-line-dark">
                  <div className="section-label">
                    Selected node · {activeNode.stage}
                  </div>
                  <div className="font-mono text-[17px] font-semibold text-ink-primary dark:text-ink-dark-primary mt-1">
                    {activeNode.label}
                  </div>
                  <div className="text-[12.5px] text-ink-secondary dark:text-ink-dark-secondary mt-0.5">
                    {activeNode.subtitle}
                  </div>
                </div>

                {activeNode.data?.analysis && (
                  <div className="space-y-3 pb-4 border-b border-line-light dark:border-line-dark">
                    <div className="flex items-center justify-between gap-2">
                      <span className="section-label">Model verdict</span>
                      <StatusTag
                        status={
                          activeNode.status === 'confounded'
                            ? 'confounded'
                            : activeNode.data.analysis.support_label
                        }
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-[4px] bg-surface-subtle dark:bg-surface-dark-subtle border border-line-light dark:border-line-dark p-3 tabular">
                      <div>
                        <div className="text-[10px] font-medium text-ink-muted">Naive rate</div>
                        <div className="font-mono text-[12.5px] font-semibold mt-0.5">
                          {fmtPct(activeNode.data.analysis.naive_defect_rate, 1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-medium text-ink-muted">Adj. OR</div>
                        <div className="font-mono text-[12.5px] font-semibold mt-0.5">
                          {activeNode.data.analysis.odds_ratio?.toFixed(2) ?? '—'}×
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-medium text-ink-muted">95% CI</div>
                        <div className="font-mono text-[12px] font-semibold mt-0.5">
                          {activeNode.data.analysis.odds_ratio_ci_low?.toFixed(2) ?? '—'}–
                          {activeNode.data.analysis.odds_ratio_ci_high?.toFixed(2) ?? '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <div className="section-label mb-2">Source record fields</div>
                  <dl className="divide-y divide-line-light/70 dark:divide-line-dark text-[11.5px] tabular max-h-[220px] overflow-y-auto pr-1">
                    {Object.entries(activeNode.data || {})
                      .filter(
                        ([k, v]) =>
                          !['analysis', 'supplier_analysis', 'factor_key', 'supplier_factor_key'].includes(k) &&
                          v !== null &&
                          v !== undefined
                      )
                      .map(([k, v]) => (
                        <div key={k} className="flex items-start justify-between gap-3 py-1.5">
                          <dt className="font-mono text-ink-muted shrink-0">{k}</dt>
                          <dd className="font-mono text-right break-all text-ink-primary dark:text-ink-dark-primary">
                            {Array.isArray(v) ? v.join(', ') : String(v)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </div>
              </div>
            ) : (
              <div className="text-[12.5px] text-ink-muted">
                Click any node on the canvas to inspect its fields and statistical verdict.
              </div>
            )}

            {activeNode?.data?.factor_key && (
              <button
                onClick={() => onInspectFactor(activeNode.data.factor_key)}
                className="rt-btn-primary w-full py-2.5"
              >
                Inspect evidence & counterfactual
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
