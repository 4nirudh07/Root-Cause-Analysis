import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  FileSearch,
  GitBranch,
  LayoutDashboard,
  Moon,
  RefreshCw,
  RotateCcw,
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
  { id: 'lineage', num: '02', label: 'Lineage Explorer', icon: GitBranch },
  { id: 'investigation', num: '03', label: 'Investigation', icon: Scale },
  { id: 'evidence', num: '04', label: 'Evidence & CF', icon: FileSearch },
  { id: 'benchmark', num: '05', label: 'Benchmark', icon: BarChart3 },
];

function getInitialDark() {
  try {
    return window.localStorage.getItem('roottrace-theme') === 'dark';
  } catch {
    return false;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [isDark, setIsDark] = useState(getInitialDark);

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
    try {
      window.localStorage.setItem('roottrace-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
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
    <div className="min-h-screen flex bg-canvas-light dark:bg-canvas-dark text-ink-primary dark:text-ink-dark-primary">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex w-[240px] shrink-0 flex-col justify-between border-r border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark sticky top-0 h-screen">
        <div>
          {/* Brand Header */}
          <div className="px-5 py-5 border-b border-line-light dark:border-line-dark">
            <div className="flex items-center gap-3">
              <svg width="26" height="26" viewBox="0 0 26 26" className="shrink-0" aria-hidden="true">
                <rect width="26" height="26" rx="4" fill={isDark ? '#F1F5F9' : '#0F172A'} />
                <line x1="7" y1="7" x2="13" y2="13" stroke={isDark ? '#0B0F17' : '#FFFFFF'} strokeWidth="1.8" strokeLinecap="round" />
                <line x1="7" y1="19" x2="13" y2="13" stroke={isDark ? '#0B0F17' : '#FFFFFF'} strokeWidth="1.8" strokeLinecap="round" />
                <line x1="13" y1="13" x2="19.5" y2="13" stroke="#C82829" strokeWidth="2.1" strokeLinecap="round" />
                <circle cx="7" cy="7" r="2" fill={isDark ? '#0B0F17' : '#FFFFFF'} />
                <circle cx="7" cy="19" r="2" fill={isDark ? '#0B0F17' : '#FFFFFF'} />
                <circle cx="13" cy="13" r="2.1" fill={isDark ? '#0F5C6E' : '#4FB3C8'} />
                <rect x="18" y="11" width="4" height="4" rx="0.7" fill="#C82829" />
              </svg>
              <div className="min-w-0">
                <div className="text-[14px] font-bold tracking-[-0.02em] leading-none">
                  RootTrace
                </div>
                <div className="font-mono text-[9.5px] text-ink-muted dark:text-ink-dark-secondary tracking-[0.08em] uppercase mt-1">
                  IND06 · RCA Console
                </div>
              </div>
            </div>
            <div className="mt-3.5">
              <SimulatedStamp />
            </div>
          </div>

          {/* Primary Navigation */}
          <div className="px-3 pt-4 pb-2">
            <div className="section-label px-2.5 mb-2">Workspace</div>
            <nav className="space-y-0.5" aria-label="Main navigation">
              {NAV.map(({ id, num, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    onClick={() => setActiveTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-[13px] rounded-[4px] transition-colors relative ${
                      active
                        ? 'bg-accent-soft dark:bg-accent-dark-soft font-semibold text-accent dark:text-accent-dark'
                        : 'text-ink-secondary dark:text-ink-dark-secondary hover:bg-surface-subtle dark:hover:bg-surface-dark-subtle hover:text-ink-primary dark:hover:text-ink-dark-primary'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-accent dark:bg-accent-dark" />
                    )}
                    <Icon className="h-[15px] w-[15px] shrink-0" strokeWidth={active ? 2.1 : 1.75} />
                    <span className="flex-1 truncate">{label}</span>
                    <span
                      className={`font-mono text-[10px] tabular ${
                        active ? 'text-accent/70 dark:text-accent-dark/70' : 'text-ink-muted/70'
                      }`}
                    >
                      {num}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bottom Rail: Active Scenario Metadata & Controls */}
        <div className="border-t border-line-light dark:border-line-dark p-4 space-y-3.5 bg-surface-subtle/60 dark:bg-canvas-dark/40">
          {scenario && (
            <div className="space-y-1.5">
              <div className="section-label">Active scenario</div>
              <div className="space-y-1 pt-0.5 text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted dark:text-ink-dark-secondary">ID</span>
                  <span className="font-mono text-[11px] font-medium truncate">
                    {scenario.scenario_id}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted dark:text-ink-dark-secondary">Seed</span>
                  <span className="font-mono text-[11px] font-medium tabular">
                    {scenario.seed}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted dark:text-ink-dark-secondary">Traced</span>
                  <span className="font-mono text-[11px] font-semibold text-pass dark:text-pass-dark tabular">
                    {scenario.coverage?.pct_units_traced?.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => handleRegenerate('random')}
              disabled={regenerating || loading}
              className="rt-btn-secondary w-full text-[11.5px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              Random scenario
            </button>
            {scenario && !scenario.is_default && (
              <button
                onClick={() => handleRegenerate('default')}
                disabled={regenerating || loading}
                className="rt-btn-dark w-full py-1.5 text-[11.5px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset default
              </button>
            )}
          </div>

          <button
            onClick={() => setIsDark((d) => !d)}
            className="w-full flex items-center justify-between border-t border-line-light dark:border-line-dark pt-3 text-[11.5px] font-medium text-ink-secondary dark:text-ink-dark-secondary hover:text-ink-primary dark:hover:text-ink-dark-primary transition-colors"
          >
            <span>{isDark ? 'Dark appearance' : 'Light appearance'}</span>
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Context Bar */}
        <header className="sticky top-0 z-20 h-[52px] border-b border-line-light dark:border-line-dark bg-surface-light/95 dark:bg-surface-dark/95 backdrop-blur-sm px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:hidden text-[14px] font-bold tracking-[-0.02em]">
              RootTrace
            </span>
            <div className="hidden md:flex items-center gap-2 text-[12px] min-w-0">
              <span className="font-mono text-[11px] text-ink-muted dark:text-ink-dark-secondary">
                IND06
              </span>
              <span className="text-line-strong dark:text-line-dark-strong">/</span>
              <span className="font-semibold text-ink-primary dark:text-ink-dark-primary truncate">
                {activeNav?.label}
              </span>
              {scenario && (
                <>
                  <span className="text-line-strong dark:text-line-dark-strong">/</span>
                  <span className="font-mono text-[11px] text-ink-muted dark:text-ink-dark-secondary truncate">
                    {scenario.scenario_id}
                  </span>
                </>
              )}
            </div>
            <span className="md:hidden">
              <SimulatedStamp />
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-[11.5px] text-ink-muted dark:text-ink-dark-secondary">
              Plausible causes with evidence — never proof
            </span>
            <button
              onClick={() => setIsDark((d) => !d)}
              className="md:hidden rt-btn-secondary p-1.5"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Strip */}
        <nav
          className="md:hidden flex border-b border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark overflow-x-auto px-2"
          aria-label="Mobile navigation"
        >
          {NAV.map(({ id, label }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`px-3 py-2.5 text-[12px] whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-accent dark:border-accent-dark text-accent dark:text-accent-dark font-semibold'
                    : 'border-transparent text-ink-secondary dark:text-ink-dark-secondary font-medium'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Main Workspace Canvas */}
        <main className="flex-1 px-4 py-5 sm:px-7 sm:py-6 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <LoadingState message="Normalizing source logs & fitting joint L2 logistic model..." />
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
