import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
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
import InvestigationTab from './components/InvestigationTab';
import LineageTab from './components/LineageTab';
import OverviewTab from './components/OverviewTab';
import { ErrorState, LoadingState, SimulatedStamp } from './components/ui';

const NAV = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'investigation', label: 'Investigation', icon: Scale },
  { id: 'lineage', label: 'Lineage', icon: GitBranch },
  { id: 'benchmark', label: 'Benchmark', icon: BarChart3 },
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
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setRegenerating(false);
    }
  };

  const handleInspectFactor = (factor) => {
    setSelectedFactor(factor);
    setActiveTab('investigation');
  };

  const activeNav = NAV.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen flex bg-canvas-light dark:bg-canvas-dark text-ink-primary dark:text-ink-dark-primary">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex w-[240px] shrink-0 flex-col justify-between border-r border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark sticky top-0 h-screen">
        <div>
          {/* Brand Header */}
          <div className="px-5 py-5 border-b border-line-light dark:border-line-dark">
            <div className="flex items-center gap-3">
              <svg width="28" height="28" viewBox="0 0 26 26" className="shrink-0" aria-hidden="true">
                <rect width="26" height="26" rx="5" fill={isDark ? '#F1F5F9' : '#0F172A'} />
                <line x1="7" y1="7" x2="13" y2="13" stroke={isDark ? '#0B0F17' : '#FFFFFF'} strokeWidth="1.8" strokeLinecap="round" />
                <line x1="7" y1="19" x2="13" y2="13" stroke={isDark ? '#0B0F17' : '#FFFFFF'} strokeWidth="1.8" strokeLinecap="round" />
                <line x1="13" y1="13" x2="19.5" y2="13" stroke="#C82829" strokeWidth="2.1" strokeLinecap="round" />
                <circle cx="7" cy="7" r="2" fill={isDark ? '#0B0F17' : '#FFFFFF'} />
                <circle cx="7" cy="19" r="2" fill={isDark ? '#0B0F17' : '#FFFFFF'} />
                <circle cx="13" cy="13" r="2.1" fill={isDark ? '#0F5C6E' : '#4FB3C8'} />
                <rect x="18" y="11" width="4" height="4" rx="0.7" fill="#C82829" />
              </svg>
              <div className="min-w-0">
                <div className="text-[17px] font-bold tracking-[-0.02em] leading-none">
                  RootTrace
                </div>
                <div className="text-[12px] text-ink-muted dark:text-ink-dark-secondary mt-1">
                  Defect investigation
                </div>
              </div>
            </div>
            <div className="mt-4">
              <SimulatedStamp />
            </div>
          </div>

          {/* 4-Item Navigation */}
          <nav className="px-3 pt-4 space-y-1" aria-label="Main navigation">
            {NAV.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-left text-[15px] rounded-[6px] transition-colors relative ${
                    active
                      ? 'bg-accent-soft dark:bg-accent-dark-soft font-semibold text-accent dark:text-accent-dark'
                      : 'text-ink-secondary dark:text-ink-dark-secondary hover:bg-surface-subtle dark:hover:bg-surface-dark-subtle hover:text-ink-primary dark:hover:text-ink-dark-primary font-medium'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-accent dark:bg-accent-dark" />
                  )}
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Controls */}
        <div className="border-t border-line-light dark:border-line-dark p-4 space-y-3 bg-surface-subtle/60 dark:bg-canvas-dark/40">
          {scenario && (
            <div className="space-y-1.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-muted">Scenario</span>
                <span className="font-mono text-[12px] font-semibold truncate">
                  {scenario.scenario_id}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-muted">Traced units</span>
                <span className="font-semibold text-pass dark:text-pass-dark tabular">
                  {scenario.coverage?.pct_units_traced?.toFixed(1)}%
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleRegenerate('random')}
              disabled={regenerating || loading}
              className="rt-btn-secondary w-full text-[13.5px] py-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              Random scenario
            </button>
            {scenario && !scenario.is_default && (
              <button
                type="button"
                onClick={() => handleRegenerate('default')}
                disabled={regenerating || loading}
                className="rt-btn-dark w-full text-[13.5px] py-2"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset default
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            className="w-full flex items-center justify-between border-t border-line-light dark:border-line-dark pt-3 text-[13.5px] font-medium text-ink-secondary dark:text-ink-dark-secondary hover:text-ink-primary dark:hover:text-ink-dark-primary transition-colors"
          >
            <span>{isDark ? 'Dark mode' : 'Light mode'}</span>
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 h-[56px] border-b border-line-light dark:border-line-dark bg-surface-light/95 dark:bg-surface-dark/95 backdrop-blur-sm px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:hidden text-[16px] font-bold tracking-[-0.02em]">
              RootTrace
            </span>
            <span className="hidden md:inline text-[14.5px] font-semibold text-ink-primary dark:text-ink-dark-primary truncate">
              {activeNav?.label}
            </span>
            <span className="md:hidden">
              <SimulatedStamp />
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-[13.5px] font-medium text-ink-muted dark:text-ink-dark-secondary">
              Plausible causes, never proof.
            </span>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="md:hidden rt-btn-secondary p-2"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Navigation Bar */}
        <nav
          className="md:hidden flex border-b border-line-light dark:border-line-dark bg-surface-light dark:bg-surface-dark overflow-x-auto px-2"
          aria-label="Mobile navigation"
        >
          {NAV.map(({ id, label }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3.5 py-3 text-[14px] whitespace-nowrap border-b-2 transition-colors ${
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
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-7 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <LoadingState message="Loading manufacturing logs and running analysis..." />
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
              {activeTab === 'investigation' && (
                <InvestigationTab
                  naive={naive}
                  corrected={corrected}
                  overview={overview}
                  isDark={isDark}
                  selectedFactor={selectedFactor}
                  onSelectFactor={setSelectedFactor}
                />
              )}
              {activeTab === 'lineage' && (
                <LineageTab
                  overview={overview}
                  scenario={scenario}
                  isDark={isDark}
                  onInspectFactor={handleInspectFactor}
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
