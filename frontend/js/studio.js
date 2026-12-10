/**
 * ECOBUILD AI — Clean 2-Zone Design Studio & Multi-View Workspace Controller
 */

const DEFAULT_BENGALURU_BRIEF =
  "Design a 2-floor Bengaluru 30×40 ft (9m × 7m) sustainable villa with 3 bedrooms, a balcony, rooftop garden, rainwater harvesting, and solar power. My budget is ₹25 lakh.";

const ACCEPTANCE_BRIEF =
  "Design a three-storey sustainable house with three bedrooms, two balconies, a rooftop garden and a front garden. My budget is ₹35 lakh.";

const PRESETS = {
  acceptance: ACCEPTANCE_BRIEF,
  courtyard:
    "Design a 2BHK vintage Thotti Mane with a central open courtyard, Mangalore tiled roof, and warm lighting within ₹28 Lakh",
  katcha: "generate the katcha house",
  compact:
    "Design a single-storey sustainable house 9m x 7m with two bedrooms, one bathroom, fly ash brick, cellulose insulation, reflective roof and a budget of ₹18 lakh.",
};

const VIEW_META = {
  studio: {
    title: "Design Studio",
    subtitle: "Visualise and customise your sustainable building",
  },
  sustainability: {
    title: "Sustainability Analytics",
    subtitle: "Understand pollution savings, natural cooling, rainwater harvesting, and solar benefits",
  },
  cost: {
    title: "Cost & Indian BOQ",
    subtitle: "See your total home cost, monthly savings, and detailed material breakdown",
  },
};

const StudioApp = (() => {
  let materialsDataset = null;
  let currentProjectId = null;
  let currentAnalysis = null;
  let currentBaseline = null;
  let currentRecommendations = null;
  let currentOptimisation = null;
  let currentRooms = [];
  let currentCourtyard = null;
  let currentFootprintShape = "rectangle";
  let currentWings = [];
  let currentVaastu = { vaastuZones: {}, vaastuScore: null, vaastuNotes: [], climateAdvice: [] };
  let currentEngineeringDefaults = {
    interiorNotes: "",
    deltaT: 19,
    labourPct: 40,
    contingencyPct: 8,
  };
  let uploadedFloorplanBase64 = null;
  let uploadedFloorplanMime = "image/png";
  let extractedFloorplanJson = null;
  let analyzeDebounce = null;
  let viewportDisplayMode = "3d"; // "2d" | "3d" | "board"
  let compareMode = "ecobuild"; // "ecobuild" | "traditional"
  let currentInteriorPriority = "balanced"; // "budget" | "balanced" | "max_green"
  let currentInteriorOverrides = { floor: null, wall: null, joinery: null };
  let waterSmart = true;
  let bldcFans = false;
  let activeSpaceTab = "exterior"; // "exterior" | "interior"
  let isBoqOpen = true;
  let selectedAlternative = null; // null | "lowest_cost" | "lowest_carbon" | "balanced"
  let pendingSwapPrevCost = null;
  let activeFocusRoomId = null;
  let lastXRayInfo = null;
  let activeSpeechRec = null;

  const $ = (id) => document.getElementById(id);

  function setViewportDisplayMode(mode) {
    viewportDisplayMode = mode;
    const isBoard = mode === "board";
    $("viewport-stage-3d").hidden = isBoard;
    $("presentation-board-view").hidden = !isBoard;

    document.querySelectorAll("#view-mode-group .seg-btn").forEach((btn) => {
      const target = btn.dataset.mode;
      const active =
        (mode === "board" && target === "board") ||
        (mode === "floorplan" && target === "floorplan") ||
        (mode === "exterior" && target === "exterior");
      btn.classList.toggle("is-active", active);
    });

    if (isBoard) {
      PresentationBoard.renderBoardToCanvas(
        $("presentation-board-canvas"),
        readSpecFromForm(),
        currentAnalysis
      );
    } else {
      window.setBuildingViewMode?.(mode);
      setTimeout(() => window.windowResized?.(), 20);
    }
  }

  function switchWorkspaceView(viewName) {
    const valid = ["studio", "sustainability", "cost"].includes(viewName) ? viewName : "studio";

    document.querySelectorAll("[data-nav-view]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.navView === valid);
    });

    ["studio", "sustainability", "cost"].forEach((name) => {
      const sec = $(`view-${name}`);
      if (sec) sec.hidden = name !== valid;
    });

    const meta = VIEW_META[valid];
    if (meta) {
      $("workspace-view-title").textContent = meta.title;
      $("workspace-view-subtitle").textContent = meta.subtitle;
    }

    if (valid === "studio") {
      setTimeout(() => window.windowResized?.(), 30);
    } else if ((valid === "cost" || valid === "sustainability") && !currentOptimisation) {
      runOptimiseBackground();
    }
    renderResultsViews();
  }

  function readSpecFromForm() {
    const styleVal = $("spec-style").value;
    const typologyVal = $("spec-typology").value;
    const courtyardChecked = $("spec-courtyard").checked;
    const archMap = {
      katcha: "Katcha Mud & Thatch",
      courtyard: "Heritage Thotti Mane",
      aframe: "A-Frame Timber Cabin",
      modern: styleVal === "traditional" ? "Traditional" : "Modern",
    };
    const roofMap = {
      katcha: "Sloped Thatch & Bamboo",
      courtyard: "Sloped Mangalore Tiled",
      aframe: "Steep Gable / A-Frame",
      modern: $("spec-rooftop-garden").checked ? "Flat Slab with Rooftop Garden" : "Flat Slab",
    };
    return {
      name: $("project-name-input").value.trim() || "Untitled design",
      description: $("brief-input").value.trim(),
      building_type: $("spec-building-type").value,
      style: styleVal,
      typology: typologyVal,
      interior_theme: $("spec-interior-theme")?.value || "terracotta_cane",
      interior_priority: currentInteriorPriority || "balanced",
      interior_floor_override: currentInteriorOverrides.floor,
      interior_wall_override: currentInteriorOverrides.wall,
      interior_joinery_override: currentInteriorOverrides.joinery,
      water_smart: waterSmart,
      bldc_fans: bldcFans,
      architectural_style: archMap[typologyVal] || "Modern",
      roof_type: roofMap[typologyVal] || "Flat Slab",
      floors: Number($("spec-floors").value) || 1,
      length: Number($("spec-length").value) || 10,
      width: Number($("spec-width").value) || 8,
      floor_height: Number($("spec-floor-height").value) || 3.0,
      bedrooms: Math.max(1, Math.min(6, Math.round(Number($("spec-bedrooms").value) || 1))),
      bathrooms: Math.max(1, Math.min(6, Math.round(Number($("spec-bathrooms").value) || 1))),
      balcony: $("spec-balcony").checked,
      balcony_count: $("spec-balcony").checked ? Number($("spec-balcony-count").value) || 0 : 0,
      rooftop_garden: $("spec-rooftop-garden").checked,
      front_garden: $("spec-front-garden").checked,
      has_central_courtyard: courtyardChecked,
      courtyard: currentCourtyard,
      footprintShape: currentFootprintShape,
      wings: currentWings,
      vaastuZones: currentVaastu.vaastuZones,
      vaastuScore: currentVaastu.vaastuScore,
      vaastuNotes: currentVaastu.vaastuNotes,
      climateAdvice: currentVaastu.climateAdvice,
      rainwater_harvesting: $("spec-rwh").checked,
      solar_pv: $("spec-solar").checked,
      interior_notes: currentEngineeringDefaults.interiorNotes || "",
      budget: Number($("spec-budget").value) || 3500000,
      priority: $("spec-priority").value,
      delta_t: Number(currentEngineeringDefaults.deltaT) || 19,
      labour_percent: (Number.isFinite(Number(currentEngineeringDefaults.labourPct)) ? Number(currentEngineeringDefaults.labourPct) : 40) / 100,
      contingency_percent: (Number(currentEngineeringDefaults.contingencyPct) || 8) / 100,
      rooms: currentRooms,
      materials: {
        cement: $("mat-cement").value,
        blocks: $("mat-blocks").value,
        steel: $("mat-steel").value,
        insulation: $("mat-insulation").value,
        roofing: $("mat-roofing").value,
        glass: $("mat-glass").value,
      },
      locks: {
        length: $("lock-length").checked,
        width: $("lock-width").checked,
      },
    };
  }

  function writeSpecToForm(spec) {
    if (!spec) return;
    $("project-name-input").value = spec.name || "Untitled design";
    if (spec.description) $("brief-input").value = spec.description;
    $("spec-building-type").value = spec.building_type || "residential";
    $("spec-typology").value = spec.typology || (spec.has_central_courtyard ? "courtyard" : "modern");
    if ($("spec-interior-theme")) {
      $("spec-interior-theme").value = spec.interior_theme || "terracotta_cane";
    }
    currentInteriorPriority = spec.interior_priority || "balanced";
    currentInteriorOverrides = {
      floor: spec.interior_floor_override || null,
      wall: spec.interior_wall_override || null,
      joinery: spec.interior_joinery_override || null,
    };
    waterSmart = spec.water_smart !== false;
    bldcFans = Boolean(spec.bldc_fans);
    document.querySelectorAll("#interior-priority-group .interior-prio-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.iprio === currentInteriorPriority);
    });
    $("spec-style").value = spec.style || "modern";
    $("spec-floors").value = spec.floors ?? 2;
    $("spec-length").value = spec.length ?? 12;
    $("spec-width").value = spec.width ?? 9;
    $("spec-floor-height").value = spec.floor_height ?? 3.0;
    $("spec-bedrooms").value = Math.max(1, Math.min(6, Math.round(Number(spec.bedrooms ?? 3))));
    $("spec-bathrooms").value = Math.max(1, Math.min(6, Math.round(Number(spec.bathrooms ?? 2))));
    $("spec-balcony").checked = Boolean(spec.balcony);
    $("spec-balcony-count").value = spec.balcony_count ?? (spec.balcony ? 1 : 0);
    $("spec-balcony-count").disabled = !spec.balcony;
    $("spec-rooftop-garden").checked = Boolean(spec.rooftop_garden);
    $("spec-front-garden").checked = Boolean(spec.front_garden);
    $("spec-courtyard").checked = Boolean(spec.has_central_courtyard);
    $("spec-rwh").checked = spec.rainwater_harvesting !== false;
    $("spec-solar").checked = spec.solar_pv !== false;
    $("spec-budget").value = spec.budget ?? 3500000;
    $("spec-priority").value = spec.priority || "balanced";
    currentEngineeringDefaults = {
      interiorNotes: spec.interior_notes || "",
      deltaT: spec.delta_t ?? 19,
      labourPct: Math.round((spec.labour_percent ?? 0.40) * 100),
      contingencyPct: Math.round((spec.contingency_percent ?? 0.08) * 100),
    };

    currentRooms = Array.isArray(spec.rooms) ? spec.rooms : [];
    currentCourtyard = spec.courtyard || null;
    currentFootprintShape = spec.footprintShape || (spec.has_central_courtyard ? "courtyard" : "rectangle");
    currentWings = Array.isArray(spec.wings) ? spec.wings : [];
    currentVaastu = {
      vaastuZones: spec.vaastuZones && typeof spec.vaastuZones === "object" ? spec.vaastuZones : {},
      vaastuScore: spec.vaastuScore ?? null,
      vaastuNotes: Array.isArray(spec.vaastuNotes) ? spec.vaastuNotes : [],
      climateAdvice: Array.isArray(spec.climateAdvice) ? spec.climateAdvice : [],
    };

    if (spec.materials) {
      $("mat-cement").value = spec.materials.cement;
      $("mat-blocks").value = spec.materials.blocks;
      $("mat-steel").value = spec.materials.steel;
      $("mat-insulation").value = spec.materials.insulation;
      $("mat-roofing").value = spec.materials.roofing;
      $("mat-glass").value = spec.materials.glass;
    }

    const locks = spec.locks || {};
    $("lock-length").checked = Boolean(locks.length);
    $("lock-width").checked = Boolean(locks.width);

    updateBudgetHint();
    updateViewportHeaderLabel(spec);
  }

  function updateBudgetHint() {
    const val = Number($("spec-budget").value) || 0;
    $("budget-human-label").textContent = `${EcoBuild.formatINR(val)} (${(val / 100000).toFixed(1)} lakh)`;
    const slider = $("spec-budget-slider");
    if (slider) {
      slider.value = String(Math.min(6000000, Math.max(600000, Math.round(val / 50000) * 50000)));
    }
  }

  function updateViewportHeaderLabel(spec) {
    const lbl = $("viewport-model-label");
    if (!lbl || !spec) return;
    const shapeTxt =
      spec.footprintShape && !["rectangle", "courtyard"].includes(spec.footprintShape)
        ? `${spec.footprintShape} · `
        : "";
    lbl.textContent = `${spec.architectural_style || "Modern"} · ${shapeTxt}${spec.floors}F · ${spec.length}m × ${spec.width}m`;
  }

  function populateMaterialDropdowns(dataset) {
    const categories = {
      cement: "mat-cement",
      blocks: "mat-blocks",
      steel: "mat-steel",
      insulation: "mat-insulation",
      roofing: "mat-roofing",
      glass: "mat-glass",
    };
    for (const [cat, selectId] of Object.entries(categories)) {
      const sel = $(selectId);
      const items = dataset.materials.filter((m) => m.category === cat);
      sel.innerHTML = items
        .map(
          (m) =>
            `<option value="${m.id}">${m.name} (₹${m.price_per_unit}/${m.unit})</option>`
        )
        .join("");
    }
  }

  function updateFloorPlanHUD(spec) {
    const hud = $("floorplan-hud");
    if (!hud || !window.getBuildingViewerState) return;
    const state = window.getBuildingViewerState();
    const isPlan = state.viewMode === "floorplan";
    hud.hidden = !isPlan;
    if (!isPlan) return;

    const floorNum = state.activeFloor || 1;
    const L = Number(spec.length) || 10;
    const W = Number(spec.width) || 8;
    const area = (L * W).toFixed(1);

    const allocatedAll = window.getBuildingAllocatedRooms?.() || [];
    const sourceRooms = allocatedAll.length > 0 ? allocatedAll : (currentRooms || []);
    const floorRooms = sourceRooms.filter((r) => (r.floor || 1) === floorNum);
    let roomRects = "";
    if (floorRooms.length > 0) {
      roomRects = floorRooms
        .map((r) => {
          const rawRx = 130 + ((r.x || 0) / L) * 240 - ((r.widthM || 3) / L) * 120;
          const rawRz = 85 + ((r.z || 0) / W) * 140 - ((r.depthM || 3) / W) * 70;
          const rw = Math.min(232, Math.max(30, ((r.widthM || 3) / L) * 240));
          const rd = Math.min(132, Math.max(24, ((r.depthM || 3) / W) * 140));
          const rx = Math.max(12, Math.min(248 - rw, rawRx));
          const rz = Math.max(17, Math.min(153 - rd, rawRz));
          const fill =
            r.type === "courtyard"
              ? "#f4e4d6"
              : r.type === "bathroom"
                ? "#e5f0ec"
                : r.type === "bedroom"
                  ? "#fdfaf2"
                  : "#f5f8f2";
          return `
            <rect x="${rx.toFixed(1)}" y="${rz.toFixed(1)}" width="${rw.toFixed(1)}" height="${rd.toFixed(1)}" fill="${fill}" stroke="#49574f" stroke-width="1.2"/>
            <text x="${(rx + rw / 2).toFixed(1)}" y="${(rz + rd / 2 + 2).toFixed(1)}" text-anchor="middle" font-size="6.8" fill="#17201b" font-weight="600">${r.name}</text>
          `;
        })
        .join("");
    } else {
      const halfL = (L / 2).toFixed(1);
      const halfW = (W / 2).toFixed(1);
      roomRects = `
        <line x1="10" y1="82" x2="250" y2="82" stroke="#49574f" stroke-width="1.5"/>
        <line x1="130" y1="15" x2="130" y2="82" stroke="#49574f" stroke-width="1.5"/>
        <text x="70" y="50" text-anchor="middle" font-size="8" fill="#17201b" font-weight="600">Master Bed</text>
        <text x="190" y="50" text-anchor="middle" font-size="8" fill="#17201b">Bed / Bath</text>
        <text x="70" y="122" text-anchor="middle" font-size="8" fill="#17201b">Living (${halfL}×${halfW}m)</text>
        <text x="190" y="122" text-anchor="middle" font-size="8" fill="#17201b">Kitchen (${halfL}×${halfW}m)</text>
      `;
    }

    hud.innerHTML = `
      <h3>Floor ${floorNum} Plan (${L}m × ${W}m = ${area} m²)</h3>
      <svg viewBox="0 0 260 175" width="100%" aria-label="Floor plan diagram">
        <rect x="10" y="15" width="240" height="140" fill="#f9fbf8" stroke="#2e5a36" stroke-width="2.5"/>
        ${roomRects}
        <text x="130" y="168" text-anchor="middle" font-size="7.8" fill="#6f7c6e">${spec.has_central_courtyard ? "Central Courtyard · " : ""}${spec.balcony ? `Balconies: ${spec.balcony_count} · ` : ""}Main Entrance</text>
      </svg>
    `;
  }

  function updateIndoorCards() {
    const isus = currentAnalysis?.sustainability_audit?.interior_sustainability || {};
    const score = currentAnalysis?.sustainability_audit?.sustainability_score;
    const costEl = $("int-stat-cost");
    const savedEl = $("int-stat-saved");
    const ecoEl = $("int-stat-eco");

    const finishCost = Number(isus.interior_cost_inr ?? 582381);
    const monthlySave = Number(isus.monthly_savings_inr ?? 2395);
    if (costEl) costEl.textContent = `₹${(finishCost / 100000).toFixed(2)}L`;
    if (savedEl) savedEl.textContent = EcoBuild.formatINR(monthlySave);
    if (ecoEl) ecoEl.textContent = `${score ?? 96}%`;
    const pillEl = $("int-healthy-pill");
    if (pillEl) {
      pillEl.textContent =
        isus.healthy_home_summary || "✓ Chemical-Free Air · Cool Stone Floors · 32,000 L Water Saved/yr";
    }
  }

  function syncViewerToolbar() {
    if (!window.getBuildingViewerState) return;
    const state = window.getBuildingViewerState();
    const spec = readSpecFromForm();
    const isBoard = viewportDisplayMode === "board";
    const is2D = state.viewMode === "floorplan";
    const isInterior = Boolean(state.interiorActive) && !isBoard && !is2D;
    const prevSpaceTab = activeSpaceTab;
    activeSpaceTab = isInterior ? "interior" : "exterior";

    document.querySelectorAll("#studio-space-toggle .seg-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.space === activeSpaceTab);
    });

    if ($("exterior-viewport-controls")) $("exterior-viewport-controls").hidden = isInterior;
    if ($("interior-viewport-controls")) $("interior-viewport-controls").hidden = !isInterior;
    if ($("floating-cam-rail")) $("floating-cam-rail").hidden = isInterior;
    if ($("sidebar-exterior-panel")) $("sidebar-exterior-panel").hidden = isInterior;
    if ($("sidebar-interior-panel")) $("sidebar-interior-panel").hidden = !isInterior;
    if (isInterior && $("floor-hover-pill")) $("floor-hover-pill").hidden = true;

    if (isInterior) {
      const lbl = $("viewport-model-label");
      if (lbl) lbl.textContent = `Interior · ${state.activeInteriorLabel || "Ground Floor"} · ${spec.length}m × ${spec.width}m`;
    } else {
      updateViewportHeaderLabel(spec);
    }

    document.querySelectorAll("#view-mode-group .seg-btn").forEach((btn) => {
      const target = btn.dataset.mode;
      const active = isBoard
        ? target === "board"
        : target === "floorplan"
          ? is2D
          : target === "exterior" && !is2D;
      btn.classList.toggle("is-active", active);
    });
    $("btn-toggle-roof")?.classList.toggle("is-active", state.hideRoof);
    $("btn-toggle-night")?.classList.toggle("is-active", state.nightMode);

    const switcher = $("interior-floor-switcher");
    if (switcher && isInterior) {
      const totalFloors = Math.max(1, Math.min(3, Number(state.floors) || 1));
      const fLabels = { 1: "F1 (Ground)", 2: "F2 (1st Floor)", 3: "F3 (2nd Floor)" };
      switcher.innerHTML = Array.from({ length: totalFloors }, (_, idx) => {
        const f = idx + 1;
        const activeCls = f === Number(state.activeInteriorFloor) ? "is-active" : "";
        return `<button type="button" class="seg-btn ${activeCls}" data-enter-floor="${f}">${fLabels[f] || `F${f}`}</button>`;
      }).join("");
      switcher.querySelectorAll("[data-enter-floor]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.enterBuildingFloorInterior?.(Number(btn.dataset.enterFloor));
        });
      });
    }

    document.querySelectorAll("#interior-cam-toggle .seg-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.icam === (state.interiorCameraMode || "cutaway"));
    });

    const furnBtn = $("btn-toggle-furniture");
    if (furnBtn) {
      const vis = state.furnitureVisible !== false;
      furnBtn.classList.toggle("is-active", vis);
      furnBtn.textContent = vis ? "Furniture: On" : "Furniture: Off";
    }

    const breezeBtn = $("btn-toggle-breeze");
    if (breezeBtn) {
      const bOn = Boolean(state.breezeActive);
      breezeBtn.classList.toggle("is-active", bOn);
      breezeBtn.textContent = bOn ? "Breeze: On" : "Breeze: Off";
    }

    const wsBtn = $("btn-toggle-water-smart");
    if (wsBtn) {
      wsBtn.classList.toggle("is-active", waterSmart);
      wsBtn.textContent = waterSmart ? "Water-Smart: On" : "Water-Smart: Off";
    }

    const roomBtnsWrap = $("interior-room-btns");
    if (roomBtnsWrap) {
      const alloc = window.getBuildingAllocatedRooms?.() || [];
      const fallbackList = [
        { id: "living", name: "Living" },
        { id: "kitchen", name: "Kitchen" },
        { id: "bedroom", name: "Bedroom" },
        { id: "bathroom", name: "Bath" },
      ];
      const buttonsData =
        alloc.length > 0
          ? alloc.map((r) => ({
              id: r.id,
              name: r.type === "living" ? "Living" : r.type === "kitchen" ? "Kitchen" : r.name,
            }))
          : fallbackList;
      roomBtnsWrap.innerHTML = buttonsData
        .map(
          (r) =>
            `<button type="button" class="room-focus-btn ${activeFocusRoomId === r.id ? "is-active" : ""}" data-room="${r.id}">${r.name}</button>`
        )
        .join("");
      roomBtnsWrap.querySelectorAll(".room-focus-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFocusRoomId = btn.dataset.room;
          roomBtnsWrap.querySelectorAll(".room-focus-btn").forEach((b) => {
            b.classList.toggle("is-active", b === btn);
          });
          $("xray-tooltip-card").hidden = true;
          window.focusBuildingInteriorRoom?.(btn.dataset.room);
        });
      });
    }

    updateIndoorCards();
    updateFloorPlanHUD(spec);
    if (prevSpaceTab !== activeSpaceTab && currentAnalysis) {
      renderSustainabilityIntoView();
    }
  }

  function updateFooterSummary() {
    const el = $("viewport-live-metrics");
    if (!el || !currentAnalysis) return;
    if (compareMode === "traditional" && currentBaseline) {
      const baseCost = EcoBuild.formatINR(currentBaseline.cost_total);
      const baseCarb = `${EcoBuild.formatNumber(Math.round((currentBaseline.carbon_total_kgco2e || 0) / 22), 0)} trees eq.`;
      el.textContent = `Traditional Baseline · ${baseCost} · ${baseCarb} · Eco Score ~38/100`;
    } else {
      const costText = EcoBuild.formatINR(currentAnalysis.cost?.total);
      const carbText = `${EcoBuild.formatNumber(Math.round((currentAnalysis.carbon?.total_kgco2e || 0) / 22), 0)} trees eq.`;
      const score = currentAnalysis.sustainability_audit?.sustainability_score;
      el.textContent = `${costText} · ${carbText} · Eco Score ${score ?? "—"}/100`;
    }
    const badgesEl = $("viewport-civic-badges");
    if (badgesEl && typeof window.renderEcoBuildCivicBadges === "function") {
      badgesEl.innerHTML = window.renderEcoBuildCivicBadges(readSpecFromForm(), currentAnalysis);
    }
  }

  function renderSustainabilityIntoView() {
    const host = $("view-sustainability");
    if (!host) return;
    const materialsMap = new Map((materialsDataset?.materials || []).map((m) => [m.id, m]));
    host.innerHTML = StudioCalculations.renderSustainabilityView(
      currentAnalysis,
      currentBaseline,
      currentRecommendations,
      currentOptimisation,
      { spaceMode: activeSpaceTab, materialsMap }
    );
    bindSustainabilityEvents();
  }

  function bindSustainabilityEvents() {
    const host = $("view-sustainability");
    if (!host) return;

    host.querySelectorAll(".apply-mat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sel = $(`mat-${btn.dataset.param}`);
        if (sel) {
          pendingSwapPrevCost = Number(currentAnalysis?.cost?.total ?? 0);
          sel.value = btn.dataset.material;
          onParameterChanged();
        }
      });
    });

    host.querySelectorAll(".apply-interior-swap-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.swapKind;
        const targetMat = btn.dataset.targetMat;
        const fallbackMat = btn.dataset.fallbackMat;
        const wasApplied = btn.dataset.applied === "1";
        const nextMat = wasApplied ? fallbackMat : targetMat;

        pendingSwapPrevCost = Number(currentAnalysis?.cost?.total ?? 0);
        if (kind === "floor" || kind === "wall" || kind === "joinery") {
          currentInteriorOverrides[kind] = nextMat;
          window.setBuildingInteriorSurfaceOverride?.(kind, nextMat);
        } else if (kind === "fans") {
          bldcFans = !wasApplied;
        }
        onParameterChanged();
      });
    });

    const incBtn = $("btn-toggle-included-upgrades");
    const incDrawer = $("included-upgrades-drawer");
    if (incBtn && incDrawer) {
      incBtn.addEventListener("click", () => {
        const isExpanding = incDrawer.hidden;
        incDrawer.hidden = !isExpanding;
        incBtn.setAttribute("aria-expanded", isExpanding ? "true" : "false");
        const count = incBtn.dataset.count || "0";
        incBtn.textContent = `Included (${count}) ${isExpanding ? "▴" : "▾"}`;
      });
    }

    $("btn-apply-eco-upgrades")?.addEventListener("click", () => {
      pendingSwapPrevCost = Number(currentAnalysis?.cost?.total ?? 0);
      if (activeSpaceTab === "interior") {
        currentInteriorOverrides.floor = "floor_kota_cool";
        currentInteriorOverrides.wall = "wall_lime_plaster";
        currentInteriorOverrides.joinery = "joinery_bamboo_reclaimed";
        bldcFans = true;
        waterSmart = true;
        window.setBuildingInteriorSurfaceOverride?.("floor", "floor_kota_cool");
        window.setBuildingInteriorSurfaceOverride?.("wall", "wall_lime_plaster");
        window.setBuildingInteriorSurfaceOverride?.("joinery", "joinery_bamboo_reclaimed");
        syncViewerToolbar();
        onParameterChanged();
        return;
      }
      $("mat-cement").value = "blended_psc";
      $("mat-blocks").value = "aac_block";
      $("mat-steel").value = "recycled_steel";
      $("mat-insulation").value = "mineral_wool";
      $("mat-glass").value = "double_glazed";
      $("spec-rwh").checked = true;
      $("spec-solar").checked = true;
      onParameterChanged();
    });
  }

  function renderResultsViews() {
    if (currentAnalysis) currentAnalysis.spec = readSpecFromForm();
    updateFooterSummary();
    syncViewerToolbar();
    const xrayCard = $("xray-tooltip-card");
    if (xrayCard && !xrayCard.hidden && lastXRayInfo?.interiorActive) {
      window.onBuildingXRaySelect?.(lastXRayInfo);
    }
    renderSustainabilityIntoView();
    $("view-cost").innerHTML = StudioCalculations.renderCostAndBoqView(
      currentAnalysis,
      currentOptimisation,
      { isBoqOpen, selectedAlternative }
    );
  }

  async function runAnalyze() {
    const spec = readSpecFromForm();
    updateViewportHeaderLabel(spec);
    window.updateBuildingModel?.(spec, currentAnalysis);
    try {
      const data = await EcoBuild.apiFetch("/api/analyze", {
        method: "POST",
        body: JSON.stringify(spec),
      });
      currentAnalysis = data.analysis;
      currentBaseline = data.baseline;
      currentRecommendations = data.recommendations;
      window.updateBuildingModel?.(spec, currentAnalysis);
      renderResultsViews();
      updateFloorPlanHUD(spec);
      if (viewportDisplayMode === "board") {
        PresentationBoard.renderBoardToCanvas($("presentation-board-canvas"), spec, currentAnalysis);
      }
      if (pendingSwapPrevCost !== null) {
        const prevC = pendingSwapPrevCost;
        pendingSwapPrevCost = null;
        const newC = Number(currentAnalysis?.cost?.total ?? prevC);
        const dCost = Math.round(newC - prevC);
        const dSign = dCost > 0 ? "+" : dCost < 0 ? "-" : "";
        const costPart = dCost === 0 ? "₹0 cost change" : `${dSign}${EcoBuild.formatINR(Math.abs(dCost))} cost`;
        const moSav =
          activeSpaceTab === "interior"
            ? Number(currentAnalysis?.sustainability_audit?.interior_sustainability?.monthly_savings_inr || 0)
            : Number(
                currentAnalysis?.sustainability_audit?.conventional_comparison?.roi_and_subsidies
                  ?.monthly_bill_savings_inr || 0
              );
        EcoBuild.showToast(`✓ Updated: ${costPart} · Saves ${EcoBuild.formatINR(moSav)}/mo`);
      }
    } catch (err) {
      EcoBuild.showToast(`Analysis error: ${err.message}`);
    }
  }

  function onParameterChanged() {
    $("spec-balcony-count").disabled = !$("spec-balcony").checked;
    updateBudgetHint();
    const spec = readSpecFromForm();
    updateViewportHeaderLabel(spec);
    updateFloorPlanHUD(spec);
    window.updateBuildingModel?.(spec, currentAnalysis);
    clearTimeout(analyzeDebounce);
    analyzeDebounce = setTimeout(runAnalyze, 180);
  }

  function handleFloorplanFile(file) {
    if (!file) return;
    uploadedFloorplanMime = file.type || "image/png";
    const reader = new FileReader();
    reader.onload = () => {
      uploadedFloorplanBase64 = reader.result;
      $("floorplan-preview-wrap").hidden = false;
      $("floorplan-preview-img").src = reader.result;
      $("floorplan-preview-img").hidden = false;
      $("btn-extract-floorplan").disabled = false;
      $("btn-clear-floorplan").hidden = false;
      $("dropzone-hint").textContent = file.name;
    };
    reader.readAsDataURL(file);
  }

  async function handleExtractFloorplan() {
    if (!uploadedFloorplanBase64) return;
    const btn = $("btn-extract-floorplan");
    btn.disabled = true;
    btn.textContent = "Extracting…";
    try {
      const res = await EcoBuild.apiFetch("/api/parse-floorplan", {
        method: "POST",
        body: JSON.stringify({
          image_base64: uploadedFloorplanBase64,
          mime_type: uploadedFloorplanMime,
          brief: $("brief-input").value.trim(),
        }),
      });
      if (res.requires_api_key) {
        EcoBuild.showToast(res.warning || "Add GOOGLE_API_KEY in API Keys modal");
        document.getElementById("sidebar-api-keys-btn")?.click();
        return;
      }
      extractedFloorplanJson = res.floorplan_json;
      writeSpecToForm(res.spec);
      currentAnalysis = res.analysis;
      currentBaseline = res.baseline;
      window.updateBuildingModel?.(res.spec, currentAnalysis);
      await runAnalyze();
      EcoBuild.showToast("Floorplan extracted & extruded into 3D");
    } catch (err) {
      EcoBuild.showToast(`Vision error: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Extract 3D";
    }
  }

  async function handleGenerateFromBrief() {
    const brief = $("brief-input").value.trim();
    if (brief.length < 3) {
      EcoBuild.showToast("Please enter a building description first.");
      return;
    }
    const btn = $("btn-generate-design");
    btn.disabled = true;
    btn.classList.add("is-loading-pulse");
    btn.textContent = "Designing...";
    try {
      if (uploadedFloorplanBase64 && !extractedFloorplanJson && EcoBuild.getKeys().googleKey) {
        const visionRes = await EcoBuild.apiFetch("/api/parse-floorplan", {
          method: "POST",
          body: JSON.stringify({
            image_base64: uploadedFloorplanBase64,
            mime_type: uploadedFloorplanMime,
            brief,
          }),
        });
        if (visionRes && visionRes.floorplan_json) {
          extractedFloorplanJson = visionRes.floorplan_json;
        }
      }

      const res = await EcoBuild.apiFetch("/api/parse", {
        method: "POST",
        body: JSON.stringify({
          brief,
          floorplan_json: extractedFloorplanJson,
        }),
      });
      const preBeds = Math.max(1, Math.min(6, Math.round(Number($("spec-bedrooms")?.value) || 3)));
      const preBaths = Math.max(1, Math.min(6, Math.round(Number($("spec-bathrooms")?.value) || 2)));
      const nextSpec = { ...(res.spec || {}) };
      if (!nextSpec.locks?.bedrooms) nextSpec.bedrooms = preBeds;
      if (!nextSpec.locks?.bathrooms) nextSpec.bathrooms = preBaths;
      selectedAlternative = null;
      currentRooms = [];
      writeSpecToForm(nextSpec);
      currentAnalysis = res.analysis;
      currentBaseline = res.baseline;
      currentOptimisation = null;
      window.updateBuildingModel?.(readSpecFromForm(), currentAnalysis);
      await runAnalyze();
      const viaLabel = res.source && res.source !== "fallback" ? `${res.source.toUpperCase()} AI ` : "";
      EcoBuild.showToast(`${viaLabel}3D PBR model, BOQ & sustainability guide generated`);
    } catch (err) {
      EcoBuild.showToast(`Parse error: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.classList.remove("is-loading-pulse");
      btn.textContent = "Generate";
    }
  }

  async function runOptimiseBackground() {
    try {
      const spec = readSpecFromForm();
      currentOptimisation = await EcoBuild.apiFetch("/api/optimise", {
        method: "POST",
        body: JSON.stringify(spec),
      });
      selectedAlternative = null;
      renderResultsViews();
    } catch (_) {
      // Ignore silent background error
    }
  }

  async function handleOptimise() {
    const btn = $("btn-optimise");
    btn.disabled = true;
    btn.classList.add("is-loading-pulse");
    btn.textContent = "Designing...";
    switchWorkspaceView("cost");
    try {
      const spec = readSpecFromForm();
      currentOptimisation = await EcoBuild.apiFetch("/api/optimise", {
        method: "POST",
        body: JSON.stringify(spec),
      });
      selectedAlternative = null;
      renderResultsViews();
      EcoBuild.showToast(
        currentOptimisation.feasible
          ? `Found ${currentOptimisation.pareto_count} Pareto-optimal designs`
          : "No design fits within the current budget"
      );
    } catch (err) {
      EcoBuild.showToast(`Optimisation error: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.classList.remove("is-loading-pulse");
      btn.textContent = "Optimise";
    }
  }

  async function handleSaveProject() {
    const spec = readSpecFromForm();
    const name = $("project-name-input").value.trim() || `${spec.floors}-storey design`;
    const btn = $("btn-save-project");
    btn.disabled = true;
    try {
      const payload = {
        name,
        spec,
        analysis: currentAnalysis,
        optimisation: currentOptimisation,
        baseline_carbon: currentBaseline ? currentBaseline.carbon_total_kgco2e : null,
        current_carbon: currentAnalysis ? currentAnalysis.carbon?.total_kgco2e : null,
      };
      let saved;
      if (currentProjectId) {
        saved = await EcoBuild.apiFetch(`/api/projects/${encodeURIComponent(currentProjectId)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        EcoBuild.showToast(`Updated "${saved.name}"`);
      } else {
        saved = await EcoBuild.apiFetch("/api/projects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        currentProjectId = saved.id;
        $("btn-save-project").textContent = "Saved ✓";
        const url = new URL(window.location.href);
        url.searchParams.set("project", saved.id);
        window.history.replaceState({}, "", url.toString());
        EcoBuild.showToast(`Saved "${saved.name}"`);
      }
    } catch (err) {
      EcoBuild.showToast(`Save failed: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  }

  function handleExportPdf() {
    try {
      const spec = readSpecFromForm();
      PdfExporter.exportProjectGuide({
        spec,
        analysis: currentAnalysis,
        baseline: currentBaseline,
      });
      EcoBuild.showToast("Downloaded complete PDF Project Guide");
    } catch (err) {
      EcoBuild.showToast(`PDF export failed: ${err.message}`);
    }
  }

  function bindEvents() {
    window.onBuildingViewerStateChange = syncViewerToolbar;

    document.querySelectorAll("[data-nav-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.navView;
        window.history.replaceState({}, "", target === "studio" ? "/studio.html" : `/studio.html#${target}`);
        switchWorkspaceView(target);
      });
    });

    window.addEventListener("hashchange", () => {
      const hash = window.location.hash.replace("#", "");
      if (["studio", "sustainability", "cost"].includes(hash)) {
        switchWorkspaceView(hash);
      }
    });

    $("btn-generate-design").addEventListener("click", handleGenerateFromBrief);

    // Compact floorplan upload trigger
    const fileInput = $("floorplan-file-input");
    $("btn-trigger-floorplan").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => handleFloorplanFile(e.target.files?.[0]));
    $("btn-extract-floorplan").addEventListener("click", handleExtractFloorplan);
    $("btn-clear-floorplan").addEventListener("click", () => {
      uploadedFloorplanBase64 = null;
      extractedFloorplanJson = null;
      fileInput.value = "";
      $("floorplan-preview-wrap").hidden = true;
      $("floorplan-preview-img").hidden = true;
      $("btn-extract-floorplan").disabled = true;
      $("btn-clear-floorplan").hidden = true;
    });

    $("btn-optimise").addEventListener("click", handleOptimise);
    $("btn-save-project").addEventListener("click", handleSaveProject);
    $("btn-export-pdf-top").addEventListener("click", handleExportPdf);
    $("sidebar-export-pdf-btn").addEventListener("click", handleExportPdf);

    $("spec-typology").addEventListener("change", () => {
      const typo = $("spec-typology").value;
      $("spec-courtyard").checked = typo === "courtyard";
      $("spec-style").value = typo === "katcha" || typo === "courtyard" ? "traditional" : "modern";
      currentRooms = [];
      if (typo === "courtyard") currentFootprintShape = "courtyard";
      else if (currentFootprintShape === "courtyard") currentFootprintShape = "rectangle";
      currentWings = [];
      onParameterChanged();
    });

    $("spec-courtyard").addEventListener("change", () => {
      if ($("spec-courtyard").checked) {
        $("spec-typology").value = "courtyard";
        $("spec-style").value = "traditional";
        currentFootprintShape = "courtyard";
      } else if ($("spec-typology").value === "courtyard") {
        $("spec-typology").value = "modern";
        currentFootprintShape = "rectangle";
      }
      currentRooms = [];
      currentWings = [];
      onParameterChanged();
    });

    const liveIds = [
      "spec-building-type",
      "spec-style",
      "spec-floors",
      "spec-length",
      "spec-width",
      "spec-floor-height",
      "spec-bedrooms",
      "spec-bathrooms",
      "spec-balcony",
      "spec-balcony-count",
      "spec-rooftop-garden",
      "spec-front-garden",
      "spec-rwh",
      "spec-solar",
      "spec-budget",
      "spec-priority",
      "mat-cement",
      "mat-blocks",
      "mat-steel",
      "mat-insulation",
      "mat-roofing",
      "mat-glass",
      "lock-length",
      "lock-width",
    ];
    ["spec-floors", "spec-length", "spec-width", "spec-bedrooms", "spec-bathrooms"].forEach((id) => {
      const el = $(id);
      if (el) {
        const handleClearRooms = () => {
          if (id === "spec-floors" || id === "spec-length" || id === "spec-width") {
            currentWings = [];
          }
          currentRooms = [];
        };
        el.addEventListener("input", handleClearRooms);
        el.addEventListener("change", handleClearRooms);
      }
    });
    ["spec-bedrooms", "spec-bathrooms"].forEach((id) => {
      const el = $(id);
      if (el) {
        const clampRoomVal = () => {
          const val = Math.max(1, Math.min(6, Math.round(Number(el.value) || 1)));
          if (String(val) !== String(el.value)) el.value = val;
        };
        el.addEventListener("change", clampRoomVal);
        el.addEventListener("blur", clampRoomVal);
      }
    });
    liveIds.forEach((id) => {
      const el = $(id);
      if (el) {
        const onManualChange = () => {
          selectedAlternative = null;
          onParameterChanged();
        };
        el.addEventListener("input", onManualChange);
        el.addEventListener("change", onManualChange);
      }
    });

    // Event delegation on #view-cost survives re-renders after optimiser/apply updates
    $("view-cost")?.addEventListener("click", async (ev) => {
      const boqToggle = ev.target.closest("#btn-toggle-boq-details");
      if (boqToggle) {
        const boqDrawer = $("boq-detailed-drawer");
        if (boqDrawer) {
          isBoqOpen = boqDrawer.hidden;
          boqDrawer.hidden = !isBoqOpen;
          boqToggle.setAttribute("aria-expanded", isBoqOpen ? "true" : "false");
          boqToggle.textContent = isBoqOpen
            ? "Hide Detailed Material & Cost Breakdown ▴"
            : "View Detailed Material & Cost Breakdown ▾";
        }
        return;
      }

      if (ev.target.closest("#btn-run-optimise-view")) {
        handleOptimise();
        return;
      }

      const applyBtn = ev.target.closest(".apply-opt-btn");
      if (applyBtn) {
        const idx = Number(applyBtn.dataset.optIndex);
        const optId = applyBtn.dataset.optId;
        const alt =
          currentOptimisation?.alternatives?.[idx] ||
          currentOptimisation?.alternatives?.find((a) => a.id === optId);
        if (!alt) return;

        selectedAlternative = alt.id;
        const currentName = $("project-name-input").value.trim();
        const nextSpec = {
          ...alt.spec,
          name: currentName && currentName !== "Untitled design" ? currentName : alt.spec.name,
          wings: [],
          rooms: [],
        };
        writeSpecToForm(nextSpec);
        updateBudgetHint();
        const appliedSpec = readSpecFromForm();
        updateViewportHeaderLabel(appliedSpec);
        updateFloorPlanHUD(appliedSpec);
        window.updateBuildingModel?.(appliedSpec, currentAnalysis);
        renderResultsViews();
        await runAnalyze();
        const finalCost = currentAnalysis?.cost?.total ?? alt.objectives?.cost ?? 0;
        const finalScore = currentAnalysis?.sustainability_audit?.sustainability_score ?? alt.sustainability_score ?? "—";
        EcoBuild.showToast(
          `✓ Applied ${alt.label}: ${EcoBuild.formatINR(finalCost)} · Eco Score ${finalScore}/100`
        );
      }
    });

    document.querySelectorAll("#studio-space-toggle .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.space === "interior" ? "interior" : "exterior";
        activeSpaceTab = target;
        if (viewportDisplayMode === "board" || viewportDisplayMode === "floorplan") {
          viewportDisplayMode = "exterior";
          $("viewport-stage-3d").hidden = false;
          $("presentation-board-view").hidden = true;
        }
        $("xray-tooltip-card").hidden = true;
        if (target === "interior") {
          const curFloor = window.getBuildingViewerState?.()?.activeInteriorFloor || 1;
          window.enterBuildingFloorInterior?.(curFloor, "cutaway");
        } else {
          window.exitBuildingFloorInterior?.();
        }
        renderSustainabilityIntoView();
      });
    });

    $("btn-back-to-exterior")?.addEventListener("click", () => {
      activeSpaceTab = "exterior";
      $("xray-tooltip-card").hidden = true;
      window.exitBuildingFloorInterior?.();
      renderSustainabilityIntoView();
    });

    document.querySelectorAll("#interior-cam-toggle .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("xray-tooltip-card").hidden = true;
        window.setBuildingInteriorCameraMode?.(btn.dataset.icam);
      });
    });

    document.querySelectorAll("#interior-priority-group .interior-prio-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pendingSwapPrevCost = Number(currentAnalysis?.cost?.total ?? 0);
        currentInteriorPriority = btn.dataset.iprio || "balanced";
        document.querySelectorAll("#interior-priority-group .interior-prio-btn").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        window.setBuildingInteriorPriority?.(currentInteriorPriority);
        onParameterChanged();
      });
    });

    $("spec-interior-theme")?.addEventListener("change", (e) => {
      currentInteriorOverrides = { floor: null, wall: null, joinery: null };
      window.setBuildingInteriorTheme?.(e.target.value);
      onParameterChanged();
    });

    $("btn-toggle-furniture")?.addEventListener("click", () => {
      window.toggleBuildingFurniture?.();
    });

    $("btn-toggle-breeze")?.addEventListener("click", () => {
      window.toggleBuildingBreeze?.();
    });

    $("btn-toggle-water-smart")?.addEventListener("click", () => {
      pendingSwapPrevCost = Number(currentAnalysis?.cost?.total ?? 0);
      waterSmart = !waterSmart;
      syncViewerToolbar();
      onParameterChanged();
    });

    document.querySelectorAll("#view-mode-group .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setViewportDisplayMode(btn.dataset.mode);
      });
    });

    document.querySelectorAll("#ecobuild-compare-toggle .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        compareMode = btn.dataset.compare === "traditional" ? "traditional" : "ecobuild";
        document.querySelectorAll("#ecobuild-compare-toggle .seg-btn").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        window.setBuildingComparisonMode?.(compareMode);
        updateFooterSummary();
        $("xray-tooltip-card").hidden = true;
      });
    });

    const micBtn = $("btn-voice-mic");
    if (micBtn) {
      micBtn.addEventListener("click", () => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        const hint = $("voice-status-hint");
        if (!SR) {
          EcoBuild.showToast("Voice recognition is not supported in this browser — enter text in Describe Building.");
          return;
        }
        if (activeSpeechRec) {
          try { activeSpeechRec.stop(); } catch (_) {}
          return;
        }
        const rec = new SR();
        activeSpeechRec = rec;
        rec.lang = "en-IN";
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        micBtn.classList.add("is-listening");
        if (hint) {
          hint.textContent = "Listening (en-IN / hi-IN / kn-IN)…";
          hint.hidden = false;
        }
        rec.onresult = (event) => {
          let text = "";
          let isFinal = false;
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            text += event.results[i][0].transcript;
            if (event.results[i].isFinal) isFinal = true;
          }
          if (text.trim()) $("brief-input").value = text.trim();
          if (isFinal) {
            handleGenerateFromBrief();
          }
        };
        rec.onerror = (ev) => {
          EcoBuild.showToast(`Mic error: ${ev.error || "unavailable"}`);
        };
        rec.onend = () => {
          activeSpeechRec = null;
          micBtn.classList.remove("is-listening");
          if (hint) hint.hidden = true;
        };
        rec.start();
      });
    }

    const budgetSlider = $("spec-budget-slider");
    if (budgetSlider) {
      const handleBudgetSlide = () => {
        const targetBudget = Number(budgetSlider.value) || 3500000;
        $("spec-budget").value = targetBudget;
        const autoBadge = $("budget-auto-badge");
        const curTotal = Number(currentAnalysis?.cost?.total || 0);
        if (curTotal > 0 && targetBudget < curTotal) {
          const ratio = targetBudget / curTotal;
          if ($("mat-insulation")?.value === "mineral_wool") $("mat-insulation").value = "insulation_none";
          if ($("mat-roofing")?.value === "green_roof_system") $("mat-roofing").value = "reflective_membrane";
          if ($("mat-glass")?.value === "double_glazed") $("mat-glass").value = "single_glazed";
          if (ratio < 0.88) {
            if ($("mat-roofing")) $("mat-roofing").value = "rcc_finish";
            if ($("mat-blocks")) $("mat-blocks").value = "flyash_brick";
            if ($("mat-cement")) $("mat-cement").value = "ppc";
          }
          if (autoBadge) autoBadge.hidden = false;
        } else if (autoBadge) {
          autoBadge.hidden = true;
        }
        onParameterChanged();
      };
      budgetSlider.addEventListener("input", handleBudgetSlide);
      budgetSlider.addEventListener("change", handleBudgetSlide);
    }

    window.onBuildingXRaySelect = (info) => {
      const card = $("xray-tooltip-card");
      if (!card) return;
      if (!info) {
        lastXRayInfo = null;
        card.hidden = true;
        return;
      }
      lastXRayInfo = info;
      const spec = readSpecFromForm();
      const costItems = currentAnalysis?.quantities?.items || [];
      const carbonLines = currentAnalysis?.carbon?.lines || [];
      const audit = currentAnalysis?.sustainability_audit || {};
      const thermal = currentAnalysis?.thermal || {};
      const findCost = (cat) => costItems.find((i) => i.category === cat);
      const findCarb = (cat, matId) =>
        carbonLines.find((c) => (matId && c.material_id === matId) || c.category === cat);
      const isTrad = info.compareMode === "traditional";

      let title = "Element Inspector";
      let line1 = "";
      let line2 = "";
      let swapSurface = null;
      let swapOptions = [];
      let activeMatId = null;

      if (info.interiorActive && ["floor", "flooring"].includes(info.category)) {
        const fCost = findCost("interior_flooring");
        swapSurface = "floor";
        activeMatId = currentInteriorOverrides.floor || fCost?.material_id || "floor_kota_cool";
        swapOptions = [
          { id: "floor_vitrified_standard", label: "Vitrified (Standard)" },
          { id: "floor_kota_cool", label: "Cool Kota Stone (-2°C)" },
          { id: "floor_athangudi", label: "Handmade Athangudi" },
        ];
        title = "Swap Floor Surface";
        line1 = `${fCost?.name || "Natural Floor"} · ${EcoBuild.formatINR(fCost?.unit_price || 110)}/sq.ft · BOQ ${EcoBuild.formatINR(fCost?.cost || 0)}`;
      } else if (info.interiorActive && ["interiorWalls", "walls"].includes(info.category)) {
        const wCost = findCost("interior_wall_finish");
        swapSurface = "wall";
        activeMatId = currentInteriorOverrides.wall || wCost?.material_id || "wall_lime_plaster";
        swapOptions = [
          { id: "wall_regular_paint", label: "Regular Paint" },
          { id: "wall_zero_voc_mineral", label: "Zero-Fume Paint" },
          { id: "wall_lime_plaster", label: "Breathable Lime Plaster" },
        ];
        title = "Swap Wall Finish";
        line1 = `${wCost?.name || "Chemical-Free Wall"} · ${EcoBuild.formatINR(wCost?.unit_price || 95)}/sq.ft · BOQ ${EcoBuild.formatINR(wCost?.cost || 0)}`;
      } else if (info.interiorActive && info.category === "cabinetry") {
        const jCost = findCost("interior_joinery");
        swapSurface = "joinery";
        activeMatId = currentInteriorOverrides.joinery || jCost?.material_id || "joinery_safe_e0";
        swapOptions = [
          { id: "joinery_standard_board", label: "Standard Board" },
          { id: "joinery_safe_e0", label: "Safe E0 Board" },
          { id: "joinery_bamboo_reclaimed", label: "Bamboo / Reclaimed Wood" },
        ];
        title = "Swap Wardrobe / Kitchen";
        line1 = `${jCost?.name || "Safe Cabinetry"} · ${EcoBuild.formatINR(jCost?.unit_price || 220)}/sq.ft · BOQ ${EcoBuild.formatINR(jCost?.cost || 0)}`;
      } else if (info.category === "walls") {
        const bCost = findCost("blocks");
        const bCarb = findCarb("blocks", bCost?.material_id);
        title = isTrad ? "Traditional Red Clay Brick" : (bCost?.name || "AAC / Eco Masonry");
        line1 = isTrad
          ? "Higher kiln carbon & mortar consumption vs AAC"
          : `${EcoBuild.formatNumber(bCost?.procurement ?? bCost?.net ?? 0, 1)} ${bCost?.unit || "m²"} · ${EcoBuild.formatINR(bCost?.cost || 0)}`;
        line2 = `Eco Footprint: ${EcoBuild.formatNumber(Math.round((bCarb?.emissions_kgco2e || 0) / 22), 0)} trees eq. · Chemical-Free Air`;
      } else if (info.category === "roof") {
        const rCost = findCost("roofing");
        const rCarb = findCarb("roofing", rCost?.material_id);
        title = isTrad ? "Traditional RCC Slab (No Solar)" : (rCost?.name || "Solar + Cool Roof");
        line1 = isTrad
          ? "Solar hidden in Traditional preview · higher heat gain"
          : `${audit.solar_pv?.recommended_kw ?? 3} kW Solar · Saves ${EcoBuild.formatINR(audit.solar_pv?.monthly_offset_inr || 0)}/mo`;
        line2 = `Roof Cost: ${EcoBuild.formatINR(rCost?.cost || 0)} · ${EcoBuild.formatNumber(Math.round((rCarb?.emissions_kgco2e || 0) / 22), 0)} trees eq.`;
      } else if (info.category === "windows") {
        const gCost = findCost("glass");
        const gCarb = findCarb("glass", gCost?.material_id);
        title = spec.materials?.glass === "double_glazed" ? "Double-Glass Cool Window" : "Standard Single Glass";
        line1 = `Glass Cost: ${EcoBuild.formatINR(gCost?.cost || 0)} · Blocks summer heat`;
        line2 = `Heat Gain: ${EcoBuild.formatNumber(thermal.q_conduction_w || 0, 0)} W · ${EcoBuild.formatNumber(Math.round((gCarb?.emissions_kgco2e || 0) / 22), 0)} trees eq.`;
      } else if (info.category === "bathroomFixtures") {
        const wfCost = findCost("water_fixtures");
        const isus = audit.interior_sustainability || {};
        title = wfCost?.name || "Water-Smart Fixtures";
        line1 = isus.water_smart !== false
          ? `Dual-Flush (3/6 L) + Aerators · Saves ${EcoBuild.formatNumber(isus.water_saved_litres_yr ?? 32000, 0)} L/yr`
          : "Standard Taps & Single-Flush · Turn Water-Smart On to save ~35% water";
        line2 = `Plumbing BOQ: ${EcoBuild.formatINR(wfCost?.cost || 0)} (${EcoBuild.formatNumber(wfCost?.net || 3, 0)} sets)`;
      } else {
        title = "Rainwater Harvesting Sump";
        line1 = `${EcoBuild.formatNumber(audit.rainwater_harvesting?.recommended_sump_litres || 5000, 0)} L filtration sump`;
        line2 = `Captures ${EcoBuild.formatNumber(audit.rainwater_harvesting?.harvestable_litres_yr || 42000, 0)} L/yr runoff`;
      }

      const swapHtml = swapSurface
        ? `<div class="swap-pill-row">${swapOptions
            .map(
              (o) =>
                `<button type="button" class="swap-pill-btn ${o.id === activeMatId ? "is-active" : ""}" data-swap-surface="${swapSurface}" data-swap-mat="${o.id}">${o.label}</button>`
            )
            .join("")}</div>`
        : "";

      card.innerHTML = `
        <div class="xray-tooltip-head">
          <span>${title}</span>
          <button type="button" id="xray-close-btn" class="xray-tooltip-close" aria-label="Close X-Ray tooltip">×</button>
        </div>
        ${swapHtml}
        <div class="xray-tooltip-line">${line1}</div>
        ${line2 ? `<div class="xray-tooltip-line">${line2}</div>` : ""}
      `;
      const cardW = swapSurface ? 355 : 278;
      const leftPx = Math.min(Math.max(12, info.localX + 12), Math.max(12, info.width - cardW));
      const topPx = Math.min(Math.max(12, info.localY - 24), Math.max(12, info.height - 125));
      card.style.left = `${leftPx}px`;
      card.style.top = `${topPx}px`;
      card.hidden = false;
      $("xray-close-btn")?.addEventListener("click", () => {
        lastXRayInfo = null;
        card.hidden = true;
      });
      card.querySelectorAll(".swap-pill-btn").forEach((sbtn) => {
        sbtn.addEventListener("click", () => {
          pendingSwapPrevCost = Number(currentAnalysis?.cost?.total ?? 0);
          const sKey = sbtn.dataset.swapSurface;
          const mId = sbtn.dataset.swapMat;
          currentInteriorOverrides[sKey] = mId;
          card.querySelectorAll(".swap-pill-btn").forEach((b) => b.classList.toggle("is-active", b === sbtn));
          window.setBuildingInteriorSurfaceOverride?.(sKey, mId);
          onParameterChanged();
        });
      });
    };

    window.onBuildingFloorHover = (info) => {
      const pill = $("floor-hover-pill");
      if (!pill) return;
      if (!info) {
        pill.hidden = true;
        return;
      }
      pill.textContent = `Click to Enter ${info.floorLabel}`;
      const leftPx = Math.min(Math.max(12, info.localX + 14), Math.max(12, info.width - 210));
      const topPx = Math.min(Math.max(12, info.localY - 28), Math.max(12, info.height - 42));
      pill.style.left = `${leftPx}px`;
      pill.style.top = `${topPx}px`;
      pill.hidden = false;
    };

    $("btn-copy-board-prompt")?.addEventListener("click", async () => {
      try {
        const prompt = PresentationBoard.buildDynamicBoardPrompt(readSpecFromForm(), currentAnalysis);
        await navigator.clipboard.writeText(prompt);
        EcoBuild.showToast("Copied dynamic presentation board prompt");
      } catch (_) {
        EcoBuild.showToast("Clipboard permission unavailable");
      }
    });

    $("btn-download-board-png")?.addEventListener("click", () => {
      const canvas = $("presentation-board-canvas");
      if (!canvas) return;
      const spec = readSpecFromForm();
      const safeName = String(spec.name || "ecobuild_board").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const link = document.createElement("a");
      link.download = `${safeName}_presentation_board.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      EcoBuild.showToast("Downloaded 16:9 presentation board PNG");
    });

    document.querySelectorAll("[data-cam-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (viewportDisplayMode === "board") {
          viewportDisplayMode = "exterior";
          $("viewport-stage-3d").hidden = false;
          $("presentation-board-view").hidden = true;
        }
        window.setBuildingCameraPreset?.(btn.dataset.camPreset);
      });
    });

    $("btn-toggle-roof").addEventListener("click", () => window.toggleBuildingRoof?.());
    $("btn-toggle-night").addEventListener("click", () => window.toggleBuildingNight?.());

    const sunSlider = $("sun-path-slider");
    const sunLabel = $("sun-path-time-label");
    if (sunSlider && sunLabel) {
      const formatSunTime = (val) => {
        const hrs = Math.floor(val);
        const mins = Math.round((val - hrs) * 60);
        const period = hrs >= 12 ? "PM" : "AM";
        const h12 = hrs > 12 ? hrs - 12 : hrs === 0 ? 12 : hrs;
        return `${h12}:${String(mins).padStart(2, "0")} ${period}`;
      };
      const applySun = () => {
        const val = Number(sunSlider.value) || 10.5;
        sunLabel.textContent = formatSunTime(val);
        window.setBuildingSunHour?.(val);
      };
      sunSlider.addEventListener("input", applySun);
      sunSlider.addEventListener("change", applySun);
    }
  }

  async function init() {
    bindEvents();
    try {
      materialsDataset = await EcoBuild.apiFetch("/api/materials");
      populateMaterialDropdowns(materialsDataset);
    } catch (err) {
      EcoBuild.showToast(`Failed to load material catalogue: ${err.message}`);
    }

    const params = new URLSearchParams(window.location.search);
    const projectId = params.get("project");
    const preset = params.get("preset");
    const initialHash = window.location.hash.replace("#", "");

    if (projectId) {
      try {
        const project = await EcoBuild.apiFetch(`/api/projects/${encodeURIComponent(projectId)}`);
        currentProjectId = project.id;
        currentOptimisation = project.optimisation || null;
        $("btn-save-project").textContent = "Update";
        writeSpecToForm({ ...project.spec, name: project.name });
        await runAnalyze();
      } catch (err) {
        EcoBuild.showToast(`Could not load project: ${err.message}`);
      }
    } else if (preset && PRESETS[preset]) {
      $("brief-input").value = PRESETS[preset];
      await handleGenerateFromBrief();
    } else {
      $("brief-input").value = DEFAULT_BENGALURU_BRIEF;
      writeSpecToForm({
        name: "Bengaluru 30×40 Sustainable Villa",
        description: DEFAULT_BENGALURU_BRIEF,
        building_type: "residential",
        typology: "modern",
        style: "modern",
        floors: 2,
        length: 9,
        width: 7,
        floor_height: 3.0,
        bedrooms: 3,
        bathrooms: 2,
        balcony: true,
        balcony_count: 1,
        rooftop_garden: true,
        front_garden: true,
        has_central_courtyard: false,
        rainwater_harvesting: true,
        solar_pv: true,
        budget: 2500000,
        priority: "balanced",
        materials: {
          cement: "ppc",
          blocks: "aac_block",
          steel: "recycled_steel",
          insulation: "mineral_wool",
          roofing: "green_roof_system",
          glass: "double_glazed",
        },
      });
      await runAnalyze();
    }

    if (["sustainability", "cost"].includes(initialHash)) {
      switchWorkspaceView(initialHash);
    }
    syncViewerToolbar();
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => {
  StudioApp.init();
});
