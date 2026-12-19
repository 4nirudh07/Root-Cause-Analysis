import React, { useCallback, useEffect, useState } from 'react';
import { Moon, RefreshCw, Sun, Upload } from 'lucide-react';
import { api } from './api';
import BenchmarkTab from './components/BenchmarkTab';
import EvidenceTab from './components/EvidenceTab';
import InvestigationTab from './components/InvestigationTab';
import LineageTab from './components/LineageTab';
import OverviewTab from './components/OverviewTab';
import UploadModal from './components/UploadModal';
import { ErrorState, LoadingState } from './components/ui';

const NAV = [
  { id: 'overview', label: 'Overview' },
  { id: 'lineage', label: 'Lineage' },
  { id: 'investigation', label: 'Investigation' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'benchmark', label: 'Benchmark' },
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
  const [uploadOpen, setUploadOpen] = useState(false);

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
      setError(err.message || 'Could not reach the RootTrace API.');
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

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0F1115] text-[#171717] dark:text-[#F3F4F6]">
      {/* Clean single-row top navigation */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#EAEAEA] dark:border-[#242833] bg-white/90 dark:bg-[#161920]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Brand */}
          <button
            onClick={() => setActiveTab('overview')}
            className="flex items-center gap-2.5 shrink-0"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0">
              <circle cx="4" cy="5" r="2.2" fill="currentColor" opacity="0.45" />
              <circle cx="4" cy="15" r="2.2" fill="#DC2626" />
              <circle cx="10.5" cy="10" r="2.2" fill="currentColor" opacity="0.7" />
              <circle cx="16.5" cy="10" r="2.4" fill="#DC2626" />
              <path
                d="M6 6L9 8.7M6 14L9 11.3M12.7 10H14.1"
                stroke="currentColor"
                strokeOpacity="0.4"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-semibold text-[15px] tracking-tight">RootTrace</span>
          </button>

          {/* Center nav links */}
          <nav className="hidden md:flex items-center gap-1 h-full">
            {NAV.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative h-full px-3.5 text-sm transition ${
                    active
                      ? 'font-medium text-[#171717] dark:text-white'
                      : 'text-neutral-500 hover:text-[#171717] dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-3.5 right-3.5 h-[2px] bg-[#171717] dark:bg-white rounded-t-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-2 shrink-0">
            {scenario && !scenario.is_default && (
              <button
                onClick={() => handleRegenerate('default')}
                disabled={regenerating || loading}
                className="text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white px-2.5 py-1.5 transition"
              >
                Reset
              </button>
            )}
            <button
              onClick={() => setUploadOpen(true)}
              disabled={regenerating || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] dark:border-[#2C313E] px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-[#1D212A] disabled:opacity-50 transition"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Upload CSVs</span>
            </button>
            <button
              onClick={() => handleRegenerate('random')}
              disabled={regenerating || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] dark:border-[#2C313E] px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-[#1D212A] disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">New scenario</span>
            </button>
            <button
              onClick={() => setIsDark((d) => !d)}
              className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#222630] transition"
              aria-label="Toggle color theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile nav */}
      <nav className="md:hidden flex border-b border-[#EAEAEA] dark:border-[#242833] bg-white dark:bg-[#161920] px-2 overflow-x-auto">
        {NAV.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`px-3 py-2.5 text-sm whitespace-nowrap border-b-2 ${
              activeTab === item.id
                ? 'border-[#171717] dark:border-white font-medium'
                : 'border-transparent text-neutral-500'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Main workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <LoadingState message="Loading analysis..." />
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
      {uploadOpen && (
        <UploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            setCheckedConfounders(false);
            loadAll();
          }}
        />
      )}
    </div>
  );
}
