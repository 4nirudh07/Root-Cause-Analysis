/**
 * Centralized design tokens for SVG / Recharts / React Flow visualizations.
 * Matches Tailwind tokens in tailwind.config.js and CSS variables in index.css.
 */
export function getChartTheme(isDark) {
  return {
    grid: isDark ? '#1E293B' : '#E2E8F0',
    axis: isDark ? '#334155' : '#CBD5E1',
    tick: isDark ? '#94A3B8' : '#64748B',
    surface: isDark ? '#111827' : '#FFFFFF',
    border: isDark ? '#334155' : '#CBD5E1',
    ink: isDark ? '#F1F5F9' : '#0F172A',
    accent: isDark ? '#4FB3C8' : '#0F5C6E',
    signal: isDark ? '#F87171' : '#C82829',
    amber: isDark ? '#FBBF24' : '#B45309',
    pass: isDark ? '#4ADE80' : '#157347',
    muted: isDark ? '#64748B' : '#94A3B8',
    tooltipStyle: {
      backgroundColor: isDark ? '#111827' : '#FFFFFF',
      border: `1px solid ${isDark ? '#334155' : '#CBD5E1'}`,
      borderRadius: '4px',
      boxShadow: isDark
        ? '0 8px 24px -6px rgba(0, 0, 0, 0.55)'
        : '0 8px 24px -6px rgba(15, 23, 42, 0.14)',
      color: isDark ? '#F1F5F9' : '#0F172A',
      fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      fontSize: '12px',
      padding: '8px 10px',
    },
    tooltipLabelStyle: {
      fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
      fontSize: '11px',
      fontWeight: 600,
      marginBottom: '4px',
      color: isDark ? '#94A3B8' : '#475569',
    },
    legendStyle: {
      fontSize: '11px',
      fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      paddingTop: '8px',
    },
  };
}

export const DEFECT_TYPE_COLORS = {
  crack: '#C82829',
  warp: '#B45309',
  surface_pit: '#0F5C6E',
  tolerance: '#64748B',
};

export const STRATA_PALETTE = ['#64748B', '#0F5C6E', '#C82829', '#B45309', '#157347'];
