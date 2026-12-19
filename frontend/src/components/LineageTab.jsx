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
import { EmptyState, ErrorState, LoadingState, StatusTag } from './ui';

const ACCENT = {
  plausible_cause: { stripe: 'border-t-[#C2362B]', label: 'CAUSE', text: 'text-[#C2362B] dark:text-[#EF8C84]' },
  weak_cause: { stripe: 'border-t-[#9E5E0E]', label: 'SECONDARY', text: 'text-[#9E5E0E] dark:text-[#E0A95B]' },
  confounded: { stripe: 'border-t-[#9E5E0E]', label: 'CONFOUNDED', text: 'text-[#9E5E0E] dark:text-[#E0A95B]' },
  defect: { stripe: 'border-t-[#C2362B]', label: 'DEFECT', text: 'text-[#C2362B] dark:text-[#EF8C84]' },
  pass: { stripe: 'border-t-[#1D6B44]', label: 'PASS', text: 'text-[#1D6B44] dark:text-[#6CC094]' },
  normal: { stripe: 'border-t-[#8A9099]', label: 'NOMINAL', text: 'text-[#6B7078] dark:text-[#8A919C]' },
};

function BlueprintNode({ data }) {
  const a = ACCENT[data.status] || ACCENT.normal;
  return (
    <div
      className={`w-[244px] bg-white dark:bg-[#131619] border border-[#D6D6D0] dark:border-[#2C3138] border-t-[3px] ${a.stripe} rounded-[2px] p-3 cursor-pointer transition-colors ${
        data.selected ? 'ring-2 ring-[#0E6B6B] ring-offset-1 dark:ring-offset-[#0D0F11]' : ''
      }`}
    >
      {data.stage !== 'lot' && (
        <Handle type="target" position={Position.Left} className="!bg-[#6B7078] !w-2 !h-2 !rounded-none !border-0" />
      )}
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#ECECE7] dark:border-[#20242A]">
        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[#6B7078] dark:text-[#7E8590]">
          {data.stage === 'lot' ? '01 · Raw material' : data.stage === 'heat' ? '02 · Furnace heat' : '03 · Assembly unit'}
        </span>
        <span className={`font-mono text-[9px] font-semibold tracking-[0.06em] ${a.text}`}>
          {a.label}
        </span>
      </div>
      <div className="font-mono text-[13px] font-semibold text-[#14171A] dark:text-[#EAECEF] truncate">
        {data.label}
      </div>
      <div className="text-[11px] text-[#5C626B] dark:text-[#98A0AB] mt-0.5 truncate">
        {data.subtitle}
      </div>
      {data.kvPairs && data.kvPairs.length > 0 && (
        <div className="mt-2.5 pt-2 border-t border-[#ECECE7] dark:border-[#20242A] space-y-1">
          {data.kvPairs.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between font-mono text-[10px] tabular">
              <span className="text-[#7A818B]">{k}</span>
              <span className="font-medium text-[#14171A] dark:text-[#EAECEF]">{v}</span>
            </div>
          ))}
        </div>
      )}
      {data.stage !== 'unit' && (
        <Handle type="source" position={Position.Right} className="!bg-[#6B7078] !w-2 !h-2 !rounded-none !border-0" />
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
      const y = lots.length === 1 ? 110 : idx * 175 + 24;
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
        position: { x: 356, y: 110 },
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
        position: { x: heats.length ? 672 : 280, y: 110 },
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
          stroke: isHot ? '#C2362B' : isDark ? '#495059' : '#9AA0A8',
          strokeWidth: isHot ? 1.8 : 1.25,
        },
        labelStyle: {
          fontFamily: 'IBM Plex Mono',
          fontSize: 10,
          fill: isDark ? '#98A0AB' : '#5C626B',
        },
        labelBgStyle: {
          fill: isDark ? '#0D0F11' : '#F6F6F3',
        },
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
    <div className="space-y-4 animate-view-enter">
      {/* Control Strip */}
      <div className="pane px-4 py-3 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="section-label block mb-1">Defective unit</label>
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="border border-[#CFCFC9] dark:border-[#2E333B] bg-white dark:bg-[#0D0F11] px-2.5 py-1.5 font-mono text-xs rounded-[2px] min-w-[290px]"
            >
              {sampleUnits.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_id} | {u.defect_type} | {u.heat_id ? `${u.primary_lot} → ${u.heat_id}` : 'MISSING HEAT_ID'}
                </option>
              ))}
            </select>
          </div>
          <form onSubmit={handleManualSubmit} className="flex items-end gap-1.5">
            <div>
              <label className="section-label block mb-1">Lookup by ID</label>
              <input
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="U000006"
                className="w-28 border border-[#CFCFC9] dark:border-[#2E333B] bg-white dark:bg-[#0D0F11] px-2.5 py-1.5 font-mono text-xs rounded-[2px]"
              />
            </div>
            <button
              type="submit"
              className="bg-[#14171A] dark:bg-[#EAECEF] text-white dark:text-[#0D0F11] px-3 py-1.5 font-mono text-xs font-medium rounded-[2px] hover:opacity-90 transition"
            >
              Trace
            </button>
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-[0.06em] text-[#6B7078] dark:text-[#8A919C]">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 bg-[#C2362B]" /> Cause</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 bg-[#9E5E0E]" /> Confounded</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 bg-[#8A9099]" /> Nominal</span>
        </div>
      </div>

      {loading ? (
        <LoadingState message={`Tracing lineage for ${selectedUnit}...`} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => setSelectedUnit(sampleUnits[0]?.unit_id || '')} />
      ) : !lineage ? (
        <EmptyState
          title="No unit selected"
          description="Choose a defective unit to render its lot → heat → unit path."
        />
      ) : (
        <div className="pane grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Canvas */}
          <div className="lg:col-span-8 flex flex-col border-b lg:border-b-0 lg:border-r border-[#DFDFD9] dark:border-[#25292F]">
            {!lineage.traced && (
              <div className="border-b border-[#E2C9A2] dark:border-[#5E421B] bg-[#FAF4EA] dark:bg-[#231B0E] px-4 py-2 flex items-center gap-2 text-xs text-[#8C500A] dark:text-[#E0A95B]">
                <Unlink className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Broken upstream link: <code className="font-mono font-medium">heat_id</code> is
                  missing in <code className="font-mono">assembly_qc.csv</code>. Unit cannot be traced to furnace or lot.
                </span>
              </div>
            )}
            <div className="h-[440px] w-full bg-[#FAF9F6] dark:bg-[#0D0F11]">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => setActiveNodeId(node.id)}
                fitView
                fitViewOptions={{ padding: 0.28 }}
              >
                <Background color={isDark ? '#232830' : '#D5D5CE'} gap={18} size={1} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          </div>

          {/* Docked Inspector */}
          <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-5">
            {activeNode ? (
              <div className="space-y-4">
                <div className="pb-3 border-b border-[#ECECE7] dark:border-[#20242A]">
                  <div className="section-label">Selected node · {activeNode.stage}</div>
                  <div className="font-mono text-base font-semibold mt-1">{activeNode.label}</div>
                  <div className="text-xs text-[#5C626B] dark:text-[#98A0AB] mt-0.5">
                    {activeNode.subtitle}
                  </div>
                </div>

                {activeNode.data?.analysis && (
                  <div className="space-y-2 pb-3 border-b border-[#ECECE7] dark:border-[#20242A]">
                    <div className="flex items-center justify-between">
                      <span className="section-label">Model verdict</span>
                      <StatusTag
                        status={
                          activeNode.status === 'confounded'
                            ? 'confounded'
                            : activeNode.data.analysis.support_label
                        }
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 font-mono tabular">
                      <div>
                        <div className="text-[10px] text-[#7A818B]">Naive %</div>
                        <div className="text-xs font-semibold">
                          {fmtPct(activeNode.data.analysis.naive_defect_rate, 1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#7A818B]">Adj. OR</div>
                        <div className="text-xs font-semibold">
                          {activeNode.data.analysis.odds_ratio?.toFixed(2) ?? '—'}×
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#7A818B]">95% CI</div>
                        <div className="text-xs font-semibold">
                          {activeNode.data.analysis.odds_ratio_ci_low?.toFixed(2) ?? '—'}–
                          {activeNode.data.analysis.odds_ratio_ci_high?.toFixed(2) ?? '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <div className="section-label mb-2">Record fields</div>
                  <dl className="divide-y divide-[#F0F0EC] dark:divide-[#1E2228] font-mono text-[11px] tabular">
                    {Object.entries(activeNode.data || {})
                      .filter(
                        ([k, v]) =>
                          !['analysis', 'supplier_analysis', 'factor_key', 'supplier_factor_key'].includes(k) &&
                          v !== null &&
                          v !== undefined
                      )
                      .map(([k, v]) => (
                        <div key={k} className="flex items-start justify-between gap-3 py-1.5">
                          <dt className="text-[#7A818B] shrink-0">{k}</dt>
                          <dd className="text-right break-all text-[#14171A] dark:text-[#EAECEF]">
                            {Array.isArray(v) ? v.join(', ') : String(v)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#6B7078]">Select a node on the canvas.</div>
            )}

            {activeNode?.data?.factor_key && (
              <button
                onClick={() => onInspectFactor(activeNode.data.factor_key)}
                className="w-full inline-flex items-center justify-center gap-1.5 bg-[#0E6B6B] text-white px-3.5 py-2 text-xs font-medium rounded-[2px] hover:bg-[#0B5757] transition"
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
