const API_BASE = import.meta.env.VITE_API_BASE || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  return res.json();
}

export const api = {
  getScenario: () => request('/api/scenario'),
  regenerateScenario: (payload) =>
    request('/api/scenario/regenerate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOverview: () => request('/api/overview'),
  getLineage: (unitId) => request(`/api/lineage/${encodeURIComponent(unitId)}`),
  getNaiveRanking: () => request('/api/rank/naive'),
  getCorrectedRanking: () => request('/api/rank/corrected'),
  getCounterfactual: (factor) =>
    request(`/api/counterfactual?factor=${encodeURIComponent(factor)}`),
  getEvidence: (factor, maxRows = 12) =>
    request(`/api/evidence?factor=${encodeURIComponent(factor)}&max_rows=${maxRows}`),
  getBenchmark: (nScenarios = 30, force = false) =>
    request(`/api/benchmark?n_scenarios=${nScenarios}&force=${force}`),
  uploadCsvs: async ({ rawMaterial, furnace, assemblyQc }) => {
    const form = new FormData();
    form.append('raw_material', rawMaterial);
    form.append('furnace', furnace);
    form.append('assembly_qc', assemblyQc);
    const res = await fetch(`${API_BASE}/api/upload`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      let detail = `Upload failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail) detail = body.detail;
      } catch {
        // ignore non-json error body
      }
      throw new Error(detail);
    }
    return res.json();
  },
};

export function fmtPct(val, digits = 1) {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${(val * 100).toFixed(digits)}%`;
}

export function fmtNum(val, digits = 2) {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return Number(val).toFixed(digits);
}
