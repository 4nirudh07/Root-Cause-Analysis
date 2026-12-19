# RootTrace — Cross-System Root-Cause Analysis (`IND06`)

> **SIMULATED DATA ONLY:** Every record in this prototype is synthetically generated with seeded randomness (`backend/data_gen`). Statistical rankings indicate **plausible causes with evidence**, never definitive causal proof.

RootTrace joins inconsistent **raw-material**, **furnace**, and **assembly QC** logs into a unified unit-level lineage graph (`lot → heat → unit`), flags when naive defect rankings are misled by a **confounder** (e.g., Simpson's paradox from routing bias), and corrects them using joint L2-regularized logistic regression, bootstrap confidence intervals, stratified checks, source-log evidence, and counterfactual estimates.

---

## Architecture

```mermaid
flowchart LR
    subgraph Sources["Heterogeneous Source Logs (SIMULATED)"]
        RM["raw_material.csv\n(ISO 8601 UTC)"]
        FU["furnace.csv\n(DD/MM/YYYY HH:mm, lot_ids ;)"]
        AQ["assembly_qc.csv\n(Unix epoch, ~3% missing heat_id)"]
    end

    subgraph Backend["Python / FastAPI Backend"]
        ING["Normalize & Join\n(backend/analysis/ingest.py)"]
        NV["Naive Ranking\n(defect rate & lift)"]
        CO["Corrected Ranking\n(L2 Logistic Regression\n+ Bootstrap CI + Support Check)"]
        CF["Counterfactual &\nEvidence Extractor"]
        BM["30-Scenario Benchmark\n(cached JSON)"]
        API["FastAPI REST API\n(CORS + cached default)"]
    end

    subgraph Frontend["React + Vite + Tailwind UI"]
        OV["Overview\n(trend, KPIs, join health)"]
        LN["Lineage Explorer\n(React Flow lot→heat→unit)"]
        IN["Investigation\n(Animated Naive vs Corrected)"]
        EV["Evidence + Counterfactual\n(CI plot, before/after, raw logs)"]
        BT["Benchmark Tab\n(Top-1/Top-3 + failure cases)"]
    end

    RM --> ING
    FU --> ING
    AQ --> ING
    ING --> NV
    ING --> CO
    CO --> CF
    NV --> API
    CO --> API
    CF --> API
    BM --> API
    API --> OV
    API --> LN
    API --> IN
    API --> EV
    API --> BT
```

---

## Repository Layout

```text
IND06/
├── backend/
│   ├── data_gen/           # Deterministic synthetic data generator + CLI
│   ├── analysis/           # Normalization, join, naive, corrected, CF, evidence, benchmark
│   ├── app/                # FastAPI service + cached ScenarioStore
│   ├── tests/              # Pytest suite (coverage, top-1 recovery, decoy flag, API)
│   ├── data/               # Generated default CSVs, ground_truth.json, benchmark_cache.json
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── api.js
│       ├── App.jsx
│       └── components/     # Overview, Lineage (React Flow), Investigation, Evidence, Benchmark
├── docker-compose.yml
├── backend/Dockerfile
├── frontend/Dockerfile
└── README.md
```

---

## Local Setup & Run

> **Python note:** Written for Python 3.11+ (tested locally on Python 3.13.7). Node.js 18+ required for the frontend.

### 1. Backend

```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r backend\requirements.txt

# (Optional) Regenerate default synthetic dataset (seed=42)
.\.venv\Scripts\python.exe -m backend.data_gen.cli --seed 42 --out backend\data

# Run tests
.\.venv\Scripts\pytest.exe -v

# Start FastAPI server (http://127.0.0.1:8000)
.\.venv\Scripts\uvicorn.exe backend.app.main:app --reload --port 8000
```

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` directly to `http://127.0.0.1:8000`.

---

## How Confounder Correction Works

In the default seeded scenario (`default-ind06`, seed `42`):

- **Planted true cause:** Supplier `B` lot `LOT-2026-0141` has elevated moisture (`~5.77%` vs `~1.6%` baseline), driving sharply higher crack-defect rates (`~45.6%` vs `~4.0%`).
- **Planted confounder:** `~80–86%` of Supplier `B` heats (including most of `LOT-2026-0141`) are routed through Furnace `F3`, making `F3` look `~2.9×` worse than `F2` in naive univariate statistics.
- **Planted decoy:** `night` shift has zero true causal effect (`log_odds = 0`), with only minor random variance.
- **Weak secondary factor:** Higher `cooling_rate` adds a small real increase in defect log-odds.

RootTrace corrects misleading rankings using three steps:
1. **Joint L2-regularized logistic regression** (`backend/analysis/corrected.py`): models discrete factors (`lot` and `supplier` via fractional mass-balance shares for blended 2-lot heats, plus `furnace`, `line`, `shift`, `operator`) together with standardized continuous metrics (`moisture_pct`, `peak_temp`, `cooling_rate`). Because `F3` also runs clean heats and `LOT-2026-0141` runs on more than one furnace, `F3`'s adjusted coefficient collapses toward zero while `LOT-2026-0141` stays elevated.
2. **Stratified bootstrap CIs & support check:** resamples outcome-stratified data to compute 95% confidence intervals. Any factor with insufficient samples (`n < 30`), too few defects (`< 5`), or a CI overlapping `OR = 1.0` is labeled **`insufficient evidence`** and excluded from the plausible-cause ranking.
3. **Stratified verification & plain-language explanation:** compares furnace rates within material strata (e.g., within `LOT-2026-0141`, within good Supplier `B` lots, and within `A`/`C` lots) and automatically explains why a naive suspect collapsed.

---

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service status & `SIMULATED DATA` flag |
| `GET` | `/api/scenario` | Active scenario metadata, ground truth & coverage |
| `POST` | `/api/scenario/regenerate` | Regenerate default or random scenario (`mode`, `seed`, overrides) |
| `GET` | `/api/overview` | KPIs, daily defect trend, defect breakdown, join health |
| `GET` | `/api/lineage/{unit_id}` | `lot → heat → unit` graph with suspicion metadata |
| `GET` | `/api/rank/naive` | Unadjusted defect rate, lift, and continuous quartile bins |
| `GET` | `/api/rank/corrected` | Joint L2 logistic regression ranking, bootstrap CIs, stratified checks, confounder explanations |
| `GET` | `/api/counterfactual?factor=...` | Model counterfactual & empirical exclusion defect rates |
| `GET` | `/api/evidence?factor=...` | Supporting rows from all three source logs |
| `GET` | `/api/benchmark?n_scenarios=30` | Cached naive vs. corrected accuracy benchmark |

---

## Reproducing the Benchmark

```powershell
.\.venv\Scripts\python.exe -c "from backend.analysis import run_benchmark; import json; r = run_benchmark(n_scenarios=30, force=True); print(json.dumps(r['metrics'], indent=2))"
```

Results are cached to `backend/data/benchmark_cache.json` and exposed in the **Benchmark** tab (or via `GET /api/benchmark?force=true`).

---

## Limitations

- **Observational, not experimental:** even with joint adjustment and stratification, rankings represent *plausible causes with statistical evidence* — unobserved confounders could still exist in real plants.
- **Collinearity under L2 shrinkage:** when a single lot is uniquely tied to high moisture (or a single supplier), L2 regularization splits signal across correlated indicators, which explains occasional benchmark failure cases.
- **Missing lineage (~3%):** units missing `heat_id` cannot be traced upstream to furnaces or lots and are reported transparently in join coverage metrics and the Lineage Explorer.
- **Synthetic data only:** the generator models simplified manufacturing dynamics rather than a live MES/ERP deployment.

---

## Docker Deployment

```bash
docker compose up --build
```

- Frontend: `http://localhost:8080` (Nginx proxying `/api` to backend)
- Backend: `http://localhost:8000`
