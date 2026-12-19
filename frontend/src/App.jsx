import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  FileSearch,
  GitBranch,
  LayoutDashboard,
  Moon,
  RefreshCw,
  Scale,
  Sun,
} from 'lucide-react';
import { api } from './api';
import BenchmarkTab from './components/BenchmarkTab';
import EvidenceTab from './components/EvidenceTab';
import InvestigationTab from './components/InvestigationTab';
import LineageTab from './components/LineageTab';
import OverviewTab from './components/OverviewTab';
import { ErrorState, LoadingState, SimulatedStamp } from './components/ui';

const NAV = [
  { id: 'overview', num: '01', label: 'Overview', icon: LayoutDashboard },
  { id: 'lineage', num: '02', label: 'Lineage', icon: GitBranch },
  { id: 'investigation', num: '03', label: 'Investigation', icon: Scale },
  { id: 'evidence', num: '04', label: 'Evidence & CF', icon: FileSearch },
  { id: 'benchmark', num: '05', label: 'Benchmark', icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [isDark, setIsDark] = useState(false);

  const [scenario, setScenario] = useState(null);
  const [overview, setOverview] = useState(null);
  const [naive, setNaive] = useState(null);
  const [corrected, setCorrected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState(null);

  const [checkedConfounders, setCheckedConfounders] = useState(false);
  const [selectedFactor, setSelectedFactor] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sc, ov, nv, co] = await Promise.all([
        api.getScenario(),
        api.getOverview(),
        api.getNaiveRanking(),
        api.getCorrectedRanking(),
      ]);
      setScenario(sc);
      setOverview(ov);
      setNaive(nv);
      setCorrected(co);
      const topFactor =
        co?.supported_discrete_causes?.[0]?.factor ||
        nv?.ranked_factors?.[0]?.factor ||
        null;
      setSelectedFactor(topFactor);
    } catch (err) {
      setError(err.message || 'Could not reach RootTrace API at /api.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRegenerate = async (mode) => {
    setRegenerating(true);
    setError(null);
    try {
      const seed = mode === 'random' ? Math.floor(Math.random() * 9000) + 100 : 42;
      await api.regenerateScenario({ mode, seed });
      setCheckedConfounders(false);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setRegenerating(false);
    }
  };

  const handleInspectFactor = (factor) => {
    setSelectedFactor(factor);
    setActiveTab('evidence');
  };

  const activeNav = NAV.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen flex bg-[#F6F6F3] dark:bg-[#0D0F11] text-[#14171A] dark:text-[#EAECEF]">
      {/* Left Sidebar Rail (desktop) */}
      <aside className="hidden md:flex w-[224px] shrink-0 flex-col justify-between border-r border-[#DFDFD9] dark:border-[#25292F] bg-white dark:bg-[#131619] sticky top-0 h-screen">
        <div>
          {/* Brand block */}
          <div className="px-4 py-4 border-b border-[#ECECE7] dark:border-[#20242A]">
            <div className="flex items-center gap-2.5">
              {/* Crisp geometric lineage mark */}
              <svg width="22" height="22" viewBox="0 0 22 22" className="shrink-0">
                <rect width="22" height="22" rx="2" fill={isDark ? '#EAECEF' : '#14171A'} />
                <line x1="6" y1="6" x2="11" y2="11" stroke={isDark ? '#0D0F11' : '#FFFFFF'} strokeWidth="1.6" />
                <line x1="6" y1="16" x2="11" y2="11" stroke={isDark ? '#0D0F11' : '#FFFFFF'} strokeWidth="1.6" />
                <line x1="11" y1="11" x2="16.5" y2="11" stroke="#C2362B" strokeWidth="1.8" />
                <rect x="4.5" y="4.5" width="3" height="3" fill={isDark ? '#0D0F11' : '#FFFFFF'} />
                <rect x="4.5" y="14.5" width="3" height="3" fill={isDark ? '#0D0F11' : '#FFFFFF'} />
                <rect x="9.5" y="9.5" width="3" height="3" fill={isDark ? '#0D0F11' : '#FFFFFF'} />
                <rect x="15" y="9.5" width="3" height="3" fill="#C2362B" />
              </svg>
              <div>
                <div className="font-mono text-xs font-semibold tracking-[0.14em] uppercase">
                  RootTrace
                </div>
                <div className="font-mono text-[9px] text-[#7A818B] tracking-[0.06em]">
                  IND06 · RCA CONSOLE
                </div>
              </div>
            </div>
            <div className="mt-3">
              <SimulatedStamp />
            </div>
          </div>

          {/* Navigation */}
          <nav className="py-2">
            {NAV.map(({ id, num, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-left text-[13px] border-l-2 transition ${
                    active
                      ? 'border-l-[#0E6B6B] bg-[#F2F6F6] dark:bg-[#172122] font-semibold text-[#0E6B6B] dark:text-[#66B8B8]'
                      : 'border-l-transparent text-[#5C626B] dark:text-[#98A0AB] hover:bg-[#F6F6F3] dark:hover:bg-[#1A1E23] hover:text-[#14171A] dark:hover:text-[#EAECEF]'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[#8A9099] w-4">{num}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom rail: Scenario metadata + Controls */}
        <div className="border-t border-[#ECECE7] dark:border-[#20242A] p-4 space-y-3">
          {scenario && (
            <div className="font-mono text-[10px] space-y-1 text-[#6B7078] dark:text-[#8A919C]">
              <div className="flex justify-between">
                <span>SCENARIO</span>
                <span className="text-[#14171A] dark:text-[#EAECEF] truncate ml-2">
                  {scenario.scenario_id}
                </span>
              </div>
              <div className="flex justify-between">
                <span>SEED</span>
                <span className="text-[#14171A] dark:text-[#EAECEF] tabular">{scenario.seed}</span>
              </div>
              <div className="flex justify-between">
                <span>TRACED</span>
                <span className="text-[#1D6B44] dark:text-[#6CC094] tabular">
                  {scenario.coverage?.pct_units_traced?.toFixed(1)}%
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => handleRegenerate('random')}
              disabled={regenerating || loading}
              className="w-full inline-flex items-center justify-center gap-1.5 border border-[#CFCFC9] dark:border-[#2E333B] py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] rounded-[2px] hover:bg-[#F6F6F3] dark:hover:bg-[#1D2126] disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3 w-3 ${regenerating ? 'animate-spin' : ''}`} />
              Random scenario
            </button>
            {scenario && !scenario.is_default && (
              <button
                onClick={() => handleRegenerate('default')}
                disabled={regenerating || loading}
                className="w-full bg-[#14171A] dark:bg-[#EAECEF] text-white dark:text-[#0D0F11] py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] rounded-[2px] hover:opacity-90 disabled:opacity-50 transition"
              >
                Reset default
              </button>
            )}
          </div>

          <button
            onClick={() => setIsDark((d) => !d)}
            className="w-full flex items-center justify-between border-t border-[#ECECE7] dark:border-[#20242A] pt-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#6B7078] hover:text-[#14171A] dark:hover:text-[#EAECEF]"
          >
            <span>{isDark ? 'Dark mode' : 'Light mode'}</span>
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Context Bar */}
        <header className="sticky top-0 z-20 h-12 border-b border-[#DFDFD9] dark:border-[#25292F] bg-white/95 dark:bg-[#131619]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:hidden font-mono text-xs font-semibold tracking-[0.1em] uppercase">
              RootTrace
            </span>
            <span className="hidden md:inline font-mono text-[11px] text-[#7A818B]">
              IND06 / {activeNav?.num} {activeNav?.label}
              {scenario ? ` / ${scenario.scenario_id}` : ''}
            </span>
            <span className="md:hidden">
              <SimulatedStamp />
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline font-mono text-[10px] text-[#7A818B]">
              Plausible causes with evidence — never proof
            </span>
            <button
              onClick={() => setIsDark((d) => !d)}
              className="md:hidden p-1.5 border border-[#DFDFD9] dark:border-[#25292F] rounded-[2px]"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Strip */}
        <nav className="md:hidden flex border-b border-[#DFDFD9] dark:border-[#25292F] bg-white dark:bg-[#131619] overflow-x-auto">
          {NAV.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap border-b-2 ${
                activeTab === id
                  ? 'border-[#0E6B6B] text-[#0E6B6B] font-semibold'
                  : 'border-transparent text-[#6B7078]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <LoadingState message="Normalizing source logs & fitting joint logistic model..." />
          ) : error ? (
            <ErrorState message={error} onRetry={loadAll} />
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewTab
                  overview={overview}
                  scenario={scenario}
                  isDark={isDark}
                  onRunInvestigation={() => setActiveTab('investigation')}
                  onOpenLineage={() => setActiveTab('lineage')}
                />
              )}
              {activeTab === 'lineage' && (
                <LineageTab
                  overview={overview}
                  isDark={isDark}
                  onInspectFactor={handleInspectFactor}
                />
              )}
              {activeTab === 'investigation' && (
                <InvestigationTab
                  naive={naive}
                  corrected={corrected}
                  isDark={isDark}
                  checkedConfounders={checkedConfounders}
                  onCheckConfounders={setCheckedConfounders}
                  onInspectFactor={handleInspectFactor}
                />
              )}
              {activeTab === 'evidence' && (
                <EvidenceTab
                  corrected={corrected}
                  selectedFactor={selectedFactor}
                  onSelectFactor={setSelectedFactor}
                />
              )}
              {activeTab === 'benchmark' && <BenchmarkTab isDark={isDark} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
