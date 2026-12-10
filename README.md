# ECOBUILD AI

**AI-powered sustainable home design studio, interactive 3D architecture & interior visualizer, multi-objective Pareto optimiser, and Indian BOQ cost engine.**

ECOBUILD AI helps homeowners, architects, and builders design affordable green homes from a natural-language prompt, voice input (`en-IN` / `kn-IN` / `hi-IN`), or an uploaded 2D floorplan—combining real-time 3D exterior and walk-in interior modelling with deterministic Indian engineering calculations and a bank/contractor-ready PDF report.

---

## Key Features

- **Natural Language, Voice & Floorplan-to-3D Intake:**
  - Parse building briefs using **Groq** (`llama-3.3-70b-versatile`), **Google Gemini** (`gemini-2.5-flash` / `2.0-flash`), or the built-in **deterministic regex fallback parser** (works offline with zero API keys).
  - Upload a 2D floorplan image (`Gemini Vision`) or dictate a brief directly via the Web Speech API.
- **Interactive Three.js 3D Exterior & Interior Studio:**
  - **4 Exterior Architectural Typologies:** `Modern`, `Thotti Mane` (courtyard), `Katcha` (mud & thatch), and `A-Frame` timber cabin, plus multi-wing footprints (`L-shape`, `U-shape`, `T-shape`).
  - **Sun-Path & Comparison Controls:** Live `7 AM – 6 PM` solar shadow simulator, Day/Night lighting, `2D Floorplan` HUD, `Presentation Board`, and `EcoBuild vs. Traditional` toggle.
  - **Walk-In Interior Studio:** Floor-by-floor cutaway & eye-level walkthrough (`F1–F3`), procedural allocation for `1–6` bedrooms & bathrooms, 4 Indian sustainable finish themes, click-to-swap 3D surfaces (Floor, Wall, Wardrobe/Kitchen), animated **Cross-Ventilation Breeze**, and **Water-Smart** fixture toggles.
- **Deterministic Engineering & Multi-Objective Optimisation:**
  - Single-counted waste procurement (`backend/quantity_calculator.py`, `cost_calculator.py`, `carbon_calculator.py`) and steady-state thermal conduction (`Q = U × A × ΔT`).
  - **Pareto Multi-Objective Search** (`backend/optimiser.py`) generating feasible `Lowest cost`, `Lowest carbon`, and `Balanced` design options synced directly with the 3D model, sidebar inputs, and itemized BOQ.
- **Homeowner Sustainability Analytics & PDF Export:**
  - Plain-English homeowner impact cards (`Trees Planted`, `Cool Stone`, `₹/mo Saved`), `PM Surya Ghar` solar subsidy & `BWSSB` RWH badges, and multi-page client-side PDF generation (`jsPDF` + `AutoTable`) with full `IGBC`/`GRIHA`, `kgCO2e`, and BOQ breakdowns.

---

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic v2, NumPy, SciPy, `httpx`, SQLite
- **AI / Vision:** Groq (`llama-3.3-70b-versatile`), Google Gemini (`gemini-2.5-flash` / `gemini-2.0-flash`), deterministic fallback parser
- **Frontend:** Vanilla ES Modules, HTML5/CSS3, Three.js + `OrbitControls`, `p5.js`, `jsPDF` + `jsPDF-AutoTable`, Web Speech API

---

## Project Structure

```text
ECOBUILD-AI/
├── backend/
│   ├── main.py                    # FastAPI app, REST API & static asset serving
│   ├── models.py                  # Pydantic BuildingSpec & validation schemas
│   ├── database.py                # SQLite project CRUD persistence
│   ├── ai_processor.py            # Groq / Gemini brief & floorplan parser + deterministic fallback
│   ├── materials_data.py          # Material catalogue loader & validator
│   ├── geometry.py                # Dimensions, WWR, openings & partition geometry
│   ├── quantity_calculator.py     # Structural, envelope, MEP & interior finish quantities
│   ├── cost_calculator.py         # Single-waste procurement, labour & contingency costing
│   ├── carbon_calculator.py       # Embodied carbon breakdown (kgCO2e)
│   ├── thermal_calculator.py      # Steady-state conduction (Q = U * A * dT) & solar proxy
│   ├── sustainability_audit.py    # Eco Score, RWH, Solar PV, PM Surya Ghar, Vaastu & interior health
│   ├── optimiser.py               # Exhaustive Pareto front search & min-max scoring
│   ├── material_recommender.py    # Whole-building counterfactual material recommender
│   ├── p5_synthesizer.py          # Procedural room allocator & p5.js code generator
│   ├── data/materials.json        # Illustrative Indian material prices, carbon & U-values
│   └── tests/test_engine_and_api.py
├── frontend/
│   ├── index.html                 # Overview dashboard
│   ├── studio.html                # Interactive 3D Design Studio, Sustainability & Cost BOQ workspace
│   ├── projects.html              # Saved projects repository
│   ├── css/{style,studio,projects}.css
│   ├── js/                        # Three.js builders, calculations, PDF exporter & studio controller
│   └── assets/                    # Local bundled Three.js, p5.js & jsPDF libraries
├── .env.example
├── .gitignore
└── requirements.txt
```

---

## Setup & Running Locally

1. Create a Python 3.11+ virtual environment and install dependencies:

```bash
cd ECOBUILD-AI
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

2. Configure optional AI keys (the app runs fully offline using its deterministic fallback parser without keys):

```bash
cp .env.example .env
# Optional: add GEMINI_API_KEY or GROQ_API_KEY in .env
```

3. Start the FastAPI server and open the studio in your browser:

```bash
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

Visit `http://localhost:8000/studio.html` (or `http://localhost:8000/index.html`).

4. Run the backend test suite:

```bash
.venv/bin/python -m pytest -v
```

---

## Disclaimers & Assumptions

- Material unit prices, waste allowances, and emission factors in `backend/data/materials.json` are **illustrative demonstration figures** (`"verified": false`)—not verified supplier quotes, certified Environmental Product Declarations (EPDs), or structural engineering specifications.
- Thermal calculations compute simplified steady-state conduction (`Q = U × A × ΔT`) and a separate solar-gain proxy; they are not dynamic EnergyPlus simulations or official statutory compliance models.
