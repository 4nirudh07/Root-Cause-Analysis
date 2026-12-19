import React, { useState } from 'react';
import { FileUp, Loader2, X } from 'lucide-react';
import { api } from '../api';

const SLOTS = [
  {
    key: 'rawMaterial',
    title: 'raw_material.csv',
    cols: 'lot_id, supplier, received_at, moisture_pct, carbon_pct',
  },
  {
    key: 'furnace',
    title: 'furnace.csv',
    cols: 'heat_id, furnace_id, lot_ids, start_time, end_time, peak_temp, cooling_rate',
  },
  {
    key: 'assemblyQc',
    title: 'assembly_qc.csv',
    cols: 'unit_id, line, shift, operator, heat_id, ts, torque, inspection, defect_type',
  },
];

export default function UploadModal({ onClose, onUploaded }) {
  const [files, setFiles] = useState({
    rawMaterial: null,
    furnace: null,
    assemblyQc: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const allSelected = files.rawMaterial && files.furnace && files.assemblyQc;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!allSelected) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.uploadCsvs(files);
      onUploaded();
      onClose();
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="surface w-full max-w-lg p-6 shadow-xl animate-fade-in">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Upload production logs</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Drop in all three CSV files. ISO 8601, DD/MM/YYYY HH:mm, and Unix epoch timestamps are handled automatically.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="p-1 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          {SLOTS.map((slot) => {
            const file = files[slot.key];
            return (
              <label
                key={slot.key}
                className={`block rounded-lg border border-dashed px-4 py-3 cursor-pointer transition ${
                  file
                    ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-[#D4D4D4] dark:border-[#323846] hover:bg-neutral-50 dark:hover:bg-[#1B1F28]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-medium">{slot.title}</div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                      {file ? `${file.name} (${(file.size / 1024).toFixed(1)} KB)` : slot.cols}
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-neutral-600 dark:text-neutral-300">
                    <FileUp className="h-3.5 w-3.5" />
                    {file ? 'Change' : 'Choose'}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] || null;
                    setFiles((prev) => ({ ...prev, [slot.key]: picked }));
                    setError(null);
                  }}
                />
              </label>
            );
          })}

          {error && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-[#E5E5E5] dark:border-[#2C313E] px-3.5 py-2 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-[#1D212A] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!allSelected || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-white text-white dark:text-[#111] px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-40 transition"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? 'Analyzing...' : 'Analyze files'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
