/**
 * Rendering helpers for the redesigned ECOBUILD AI workspace views:
 * 1. Sustainability Analytics (Circular Eco Gauge + Dual-Line Chart + Post-Plan Eco Upgrades)
 * 2. Cost & BOQ (3 Side-by-Side Optimisation Cards + Indian BOQ Table)
 */

const StudioCalculations = (() => {
  function esc(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function plainUiCopy(text) {
    if (!text) return "";
    return String(text)
      .replace(/Low-E\s*DGU\s*\(SHGC\s*<\s*0\.28\)/gi, "Heat-Blocking Glass")
      .replace(/Low-E\s+Double\s+Glazed\s+Units?\s*\(SHGC\s*<\s*0\.28\)/gi, "Heat-Blocking Glass")
      .replace(/SHGC\s*<\s*0\.28/gi, "Heat-Blocking Glass")
      .replace(/200\s*LPD(\s*SWH|\s*solar\s*water\s*heater)?/gi, "200L Solar Water Heater")
      .replace(/WWR\s*\d+(\.\d+)?%/gi, "Balanced Window Size")
      .replace(/\s*\([^)]*(?:IGBC|GRIHA)[^)]*\)/gi, "")
      .replace(/IGBC\s*\/?\s*GRIHA/gi, "Green Home")
      .replace(/CapEx\s*Δ/gi, "Upfront Difference");
  }

  function renderCivicBadgesHtml(spec, analysis) {
    const audit = analysis?.sustainability_audit || {};
    const len = Number(spec?.length || analysis?.geometry?.length || 12);
    const wid = Number(spec?.width || analysis?.geometry?.width || 9);
    const footprintM2 = Number(analysis?.geometry?.footprint_m2) || len * wid;
    const rwhLabel =
      footprintM2 >= 111
        ? "✓ BWSSB RWH Mandatory & Sized"
        : "✓ RWH Ready";

    const kw = Number(audit?.solar_pv?.recommended_kw) || (footprintM2 >= 80 ? 3 : footprintM2 >= 45 ? 2 : 1);
    const subsidyLabel =
      kw >= 3 ? "✓ PM Surya Ghar: -₹78k Subsidy" : kw >= 2 ? "✓ PM Surya Ghar: -₹60k Subsidy" : "✓ PM Surya Ghar: -₹30k Subsidy";

    return `<span class="civic-badge">${esc(rwhLabel)}</span><span class="civic-badge">${esc(subsidyLabel)}</span>`;
  }

  window.renderEcoBuildCivicBadges = renderCivicBadgesHtml;

  function renderSustainabilityView(analysis, baseline, recs, optimisation, options = {}) {
    if (!analysis) {
      return `<div class="alert-banner">Computing environmental and thermal performance…</div>`;
    }
    const isInteriorMode = options?.spaceMode === "interior";
    const materialsMap = options?.materialsMap instanceof Map ? options.materialsMap : new Map();

    const cost = analysis.cost;
    const carbon = analysis.carbon;
    const thermal = analysis.thermal;
    const waste = analysis.waste;
    const audit = analysis.sustainability_audit || {};

    const score = Number(audit.sustainability_score || 0);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);
    const verdictText = audit.verdict === "PASS" ? "Green Home Certified — PASS" : "Upgrades Recommended";

    const wastePct = cost.material_total ? ((waste.waste_cost / cost.material_total) * 100).toFixed(1) : "0.0";
    const baseCarbonT = (baseline?.carbon_total_kgco2e || carbon.total_kgco2e) / 1000;
    const curCarbonT = carbon.total_kgco2e / 1000;
    const optBal = optimisation?.alternatives?.find((a) => a.id === "balanced") || optimisation?.alternatives?.[0];
    const optCarbonT = optBal ? optBal.objectives.carbon_kgco2e / 1000 : curCarbonT * 0.85;

    const baseCostL = (baseline?.cost_total || cost.total) / 100000;
    const curCostL = cost.total / 100000;
    const optCostL = optBal ? optBal.objectives.cost / 100000 : curCostL * 0.92;

    const maxC = Math.max(baseCarbonT, curCarbonT, optCarbonT, 1);
    const maxM = Math.max(baseCostL, curCostL, optCostL, 1);

    const chartPt = (idx, val, maxVal) => {
      const x = 44 + idx * 110;
      const y = 135 - (val / maxVal) * 105;
      return [x, y];
    };

    const cPts = [chartPt(0, baseCarbonT, maxC), chartPt(1, curCarbonT, maxC), chartPt(2, optCarbonT, maxC)];
    const mPts = [chartPt(0, baseCostL, maxM), chartPt(1, curCostL, maxM), chartPt(2, optCostL, maxM)];

    const diffKg = baseline ? baseline.carbon_total_kgco2e - carbon.total_kgco2e : 0;
    const diffPct = baseline?.carbon_total_kgco2e ? ((diffKg / baseline.carbon_total_kgco2e) * 100).toFixed(1) : "0.0";
    const treesSavedBaseline = Math.max(0, Math.round(diffKg / 22));
    const takeaway =
      diffKg > 0
        ? `Pollution reduced by <strong>${diffPct}%</strong> (<strong>${EcoBuild.formatNumber(treesSavedBaseline, 0)} trees planted</strong> equivalent vs standard home).`
        : `Matches standard home baseline. Apply eco upgrades to lower pollution.`;

    const shortTitles = {
      rwh: "Rainwater Harvesting",
      solar: "Solar Power & 200L Solar Water Heater",
      ventilation: "Heat-Blocking Glass & Cooling",
      circularity: "Water & Waste Circularity",
    };
    const shortSub = {
      rwh: `${EcoBuild.formatNumber(audit.rainwater_harvesting?.harvestable_litres_yr, 0)} L/yr · ${EcoBuild.formatNumber(audit.rainwater_harvesting?.recommended_sump_litres, 0)} L sump`,
      solar: `${audit.solar_pv?.recommended_kw ?? "—"} kW Solar · 200L Solar Water Heater · Saves ${EcoBuild.formatINR(audit.solar_pv?.monthly_offset_inr)}/mo`,
      ventilation: `Balanced Window Size · Heat-Blocking Glass`,
      circularity: "Dual-plumbing reed-bed · Aerobic composter",
    };
    const renderChecklistCard = (c) => `
      <article class="upgrade-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
          <strong>${esc(shortTitles[c.id] || plainUiCopy(c.title))}</strong>
          <span class="badge ${c.included ? "badge-ok" : "badge-warn"}">${c.included ? "Included" : "Needed"}</span>
        </div>
        <div style="font-size:0.84rem; font-weight:600; color:var(--forest-700);">${esc(shortSub[c.id] || plainUiCopy(c.metric))}</div>
        <div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.35;">${esc(plainUiCopy(c.summary || c.recommendation))}</div>
      </article>
    `;

    const allChecklist = audit.checklist || [];
    const includedChecklist = allChecklist.filter((c) => Boolean(c.included));
    const neededChecklist = allChecklist.filter((c) => !c.included);
    const neededCards = neededChecklist.map(renderChecklistCard).join("");
    const includedCards = includedChecklist.map(renderChecklistCard).join("");

    const labelMap = {
      cement: "Cement & Binder",
      blocks: "Walling & Envelope",
      steel: "Reinforcement Steel",
      insulation: "Insulation & Finishes",
    };

    const matGroups = (recs?.groups || [])
      .filter((g) => ["cement", "blocks", "steel", "insulation"].includes(g.parameter) && g.alternatives && g.alternatives.length > 0)
      .map((g) => {
        const best = g.alternatives.find((a) => a.improves_carbon) || g.alternatives[0];
        const isOptimalAlready = !best.improves_carbon && !best.improves_cost;
        const treeDelta = Math.round(Math.abs(best.carbon_delta_kgco2e || 0) / 22);
        const treeLabel =
          treeDelta === 0
            ? "0 trees"
            : best.carbon_delta_kgco2e <= 0
              ? `Saves ${EcoBuild.formatNumber(treeDelta, 0)} trees`
              : `+${EcoBuild.formatNumber(treeDelta, 0)} trees`;
        const mSign = best.cost_delta > 0 ? "+" : "";
        const adv = audit.advisories?.[g.parameter];
        const advText = plainUiCopy(adv?.headline || g.advisory_headline || "");
        return `
          <article class="upgrade-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
              <strong>${esc(labelMap[g.parameter] || g.parameter)}</strong>
              <span class="badge badge-neutral">${esc(g.current_name)}</span>
            </div>
            <div style="font-size:0.82rem; font-weight:600;">
              ${isOptimalAlready ? `✓ Optimal: ${esc(adv?.spec_name || g.current_name)}` : `Use: ${esc(best.name)}`}
            </div>
            ${advText ? `<div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.35;">${esc(advText)}</div>` : ""}
            <div class="tabular" style="display:flex; gap:0.4rem; flex-wrap:wrap;">
              <span class="badge ${best.improves_carbon ? "badge-ok" : "badge-warn"}">${esc(treeLabel)}</span>
              <span class="badge ${best.improves_cost ? "badge-ok" : "badge-warn"}">${mSign}${EcoBuild.formatINR(best.cost_delta)}</span>
            </div>
            <button
              type="button"
              class="btn ${isOptimalAlready ? "btn-secondary" : "btn-soft"} btn-sm apply-mat-btn"
              data-param="${esc(g.parameter)}"
              data-material="${esc(best.material_id)}"
              style="margin-block-start:auto;"
            >${isOptimalAlready ? "Switch Option" : "Apply Swap"}</button>
          </article>
        `;
      })
      .join("");

    const interiorUpgradeBlock = () => {
      const isus = audit.interior_sustainability || {};
      const items = analysis.quantities?.items || cost.lines || [];
      const lineByCat = (cat) => items.find((i) => i.category === cat) || cost.lines?.find((l) => l.category === cat);
      const calcDelta = (cat, targetId, fallbackPrice, refQty) => {
        const curLine = lineByCat(cat);
        const curId = curLine?.material_id;
        const targetMat = materialsMap.get(targetId);
        const curMat = materialsMap.get(curId);
        const targetPrice = Number(targetMat?.price_per_unit ?? fallbackPrice);
        const curPrice = Number(curMat?.price_per_unit ?? curLine?.unit_price ?? fallbackPrice);
        const qty = Number(curLine?.procurement ?? curLine?.net ?? refQty ?? 1);
        return Math.round((targetPrice - curPrice) * qty);
      };

      const shortMatLabel = (raw, fallback) => {
        if (!raw) return fallback;
        return String(raw)
          .replace(/^Flooring:\s*/i, "")
          .replace(/^Interior Wall Finish:\s*/i, "")
          .replace(/^Modular Joinery & Doors:\s*/i, "");
      };

      const curFloor = lineByCat("interior_flooring");
      const curWall = lineByCat("interior_wall_finish");
      const curJoinery = lineByCat("interior_joinery");
      const curFans = lineByCat("interior_fans");

      const floorApplied = (isus.floor_id || curFloor?.material_id) === "floor_kota_cool";
      const wallApplied = (isus.wall_id || curWall?.material_id) === "wall_lime_plaster";
      const joineryApplied = ["joinery_bamboo_reclaimed", "joinery_safe_e0"].includes(
        isus.joinery_id || curJoinery?.material_id
      );
      const fansApplied = Boolean(isus.bldc_fans || curFans?.material_id === "bldc_fans");

      const interiorCards = [
        {
          kind: "floor",
          title: "Flooring (Cool & Natural)",
          currentName: floorApplied ? "Cool Kota Stone" : shortMatLabel(curFloor?.name, "Regular Vitrified Tile"),
          targetId: "floor_kota_cool",
          fallbackId: "floor_vitrified_standard",
          targetName: "Cool Kota Stone",
          benefit: "Keeps bare feet 2°C cooler in summer · Lasts 50+ years",
          pillLeft: "-₹350/mo AC bill",
          deltaInr: floorApplied ? 0 : calcDelta("interior_flooring", "floor_kota_cool", 110, 1200),
          applied: floorApplied,
        },
        {
          kind: "wall",
          title: "Wall Finish (Safe Air)",
          currentName: wallApplied ? "Breathable Lime Plaster" : shortMatLabel(curWall?.name, "Regular Plastic Paint"),
          targetId: "wall_lime_plaster",
          fallbackId: "wall_regular_paint",
          targetName: "Breathable Lime Plaster",
          benefit: "Zero chemical fumes · Stops wall dampness & mold naturally",
          pillLeft: "100% Chemical-Free",
          deltaInr: wallApplied ? 0 : calcDelta("interior_wall_finish", "wall_lime_plaster", 95, 1100),
          applied: wallApplied,
        },
        {
          kind: "joinery",
          title: "Wardrobes & Kitchen (Timber-Free)",
          currentName: joineryApplied ? "Bamboo & E0 Safe Board" : shortMatLabel(curJoinery?.name, "Standard MDF / Plywood"),
          targetId: "joinery_bamboo_reclaimed",
          fallbackId: "joinery_standard_board",
          targetName: "Bamboo & E0 Safe Board",
          benefit: "Zero glue fumes in bedrooms · Saves 3 mature trees",
          pillLeft: "Safe Bedroom Air",
          deltaInr: joineryApplied ? 0 : calcDelta("interior_joinery", "joinery_bamboo_reclaimed", 255, 250),
          applied: joineryApplied,
        },
        {
          kind: "fans",
          title: "Cooling Fans & Lights",
          currentName: fansApplied ? "BLDC Super-Efficient Fans" : "Standard Ceiling Fans",
          targetId: "bldc_fans",
          fallbackId: "standard_ceiling_fans",
          targetName: "BLDC Super-Efficient Fans",
          benefit: "Uses 60% less electricity than regular ceiling fans",
          pillLeft: "-₹520/mo power bill",
          deltaInr: fansApplied ? 0 : calcDelta("interior_fans", "bldc_fans", 3550, 8),
          applied: fansApplied,
        },
      ];

      const includedInteriorItems = [
        {
          title: "Low-Flow Water Aerators",
          metric: "35% Indoor Water Saved",
          desc: "Dual-flush cisterns (3/6 L) & aerated taps active in baths & kitchen",
        },
        {
          title: "2700K Warm LEDs",
          metric: "Flicker-Free Low Power",
          desc: "Warm circadian indoor lighting fitted across living & sleeping zones",
        },
        {
          title: "Cross-Ventilation Layout",
          metric: "Fresh Natural Airflow",
          desc: "Opposite windows & doorway paths purge heat naturally without extra AC",
        },
      ];

      const includedIntHtml = includedInteriorItems
        .map(
          (item) => `
          <article class="upgrade-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
              <strong>${esc(item.title)}</strong>
              <span class="badge badge-ok">Included</span>
            </div>
            <div style="font-size:0.84rem; font-weight:600; color:var(--forest-700);">${esc(item.metric)}</div>
            <div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.35;">${esc(item.desc)}</div>
          </article>`
        )
        .join("");

      const swapCardsHtml = interiorCards
        .map((card) => {
          const deltaLabel = card.applied
            ? "Active in 3D & BOQ"
            : `${card.deltaInr > 0 ? "+" : ""}${EcoBuild.formatINR(card.deltaInr)}`;
          return `
          <article class="upgrade-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
              <strong>${esc(card.title)}</strong>
              <span class="badge badge-neutral">${esc(card.currentName)}</span>
            </div>
            <div style="font-size:0.82rem; font-weight:600;">
              ${card.applied ? `✓ Optimal: ${esc(card.targetName)}` : `Swap to: ${esc(card.targetName)}`}
            </div>
            <div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.35;">${esc(card.benefit)}</div>
            <div class="tabular" style="display:flex; gap:0.4rem; flex-wrap:wrap;">
              <span class="badge badge-ok">${esc(card.pillLeft)}</span>
              <span class="badge ${card.applied || card.deltaInr <= 0 ? "badge-ok" : "badge-warn"}">${esc(deltaLabel)}</span>
            </div>
            <button
              type="button"
              class="btn ${card.applied ? "btn-secondary" : "btn-soft"} btn-sm apply-interior-swap-btn"
              data-swap-kind="${esc(card.kind)}"
              data-target-mat="${esc(card.targetId)}"
              data-fallback-mat="${esc(card.fallbackId)}"
              data-applied="${card.applied ? "1" : "0"}"
              aria-pressed="${card.applied ? "true" : "false"}"
              style="margin-block-start:auto;"
            >${card.applied ? "✓ Applied" : "Apply Swap"}</button>
          </article>`;
        })
        .join("");

      return {
        bannerBtnLabel: "Apply All Interior Upgrades",
        headerTitle: "Interior Health &amp; Eco Upgrades",
        includedCount: includedInteriorItems.length,
        includedHtml: includedIntHtml,
        cardsHtml: swapCardsHtml,
      };
    };

    const intBlock = isInteriorMode ? interiorUpgradeBlock() : null;

    return `
      <div style="display:grid; gap:1rem;">
        <div class="analytics-hero-row">
          <!-- Left Circular Eco Score Gauge -->
          <article class="gauge-card">
            <svg width="142" height="142" viewBox="0 0 142 142" aria-label="Eco Score ${score} out of 100">
              <circle cx="71" cy="71" r="${radius}" fill="none" stroke="#E2E5DC" stroke-width="12"/>
              <circle
                cx="71" cy="71" r="${radius}" fill="none"
                stroke="#2E5A36" stroke-width="12" stroke-linecap="round"
                stroke-dasharray="${circumference.toFixed(1)}"
                stroke-dashoffset="${dashOffset.toFixed(1)}"
                transform="rotate(-90 71 71)"
              />
              <text x="71" y="69" text-anchor="middle" font-size="26" font-weight="700" fill="#182218">${score}%</text>
              <text x="71" y="88" text-anchor="middle" font-size="11" fill="#6F7C6E">Eco Score</text>
            </svg>
            <span class="badge ${audit.verdict === "PASS" ? "badge-ok" : "badge-warn"}">${verdictText}</span>
          </article>

          <!-- Center Metric Summary Card -->
          <article class="metrics-list-card tabular">
            <div class="metric-row-item"><span>Trees Planted Equivalent</span><strong>${EcoBuild.formatNumber(treesSavedBaseline, 0)} trees</strong></div>
            <div class="metric-row-item"><span>Material Waste</span><strong>${wastePct}% (${EcoBuild.formatINR(waste.waste_cost)})</strong></div>
            <div class="metric-row-item"><span>Heat Gain Through Walls/Roof</span><strong>${EcoBuild.formatNumber(thermal.q_conduction_w, 0)} W</strong></div>
            <div class="metric-row-item"><span>Estimated Build Cost</span><strong>${EcoBuild.formatINR(cost.total)}</strong></div>
          </article>

          <!-- Right Pollution vs Cost Dual-Line Chart -->
          <article class="chart-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:0.88rem;">Pollution (Trees Eq.) vs. Cost (₹ Lakh)</strong>
              <div style="display:flex; gap:0.75rem; font-size:0.74rem;">
                <span style="color:#2E5A36; font-weight:600;">● Pollution</span>
                <span style="color:#9A6521; font-weight:600;">● Cost</span>
              </div>
            </div>
            <svg viewBox="0 0 300 165" width="100%" aria-label="Baseline vs Current vs Optimised comparison chart">
              <line x1="36" y1="25" x2="36" y2="140" stroke="#E2E5DC" stroke-width="1.2"/>
              <line x1="36" y1="140" x2="285" y2="140" stroke="#E2E5DC" stroke-width="1.2"/>
              <polyline fill="none" stroke="#2E5A36" stroke-width="2.5" points="${cPts.map((p) => p.join(",")).join(" ")}"/>
              <polyline fill="none" stroke="#9A6521" stroke-width="2.5" stroke-dasharray="5 3" points="${mPts.map((p) => p.join(",")).join(" ")}"/>
              ${cPts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="#2E5A36"/><text x="${p[0]}" y="${Math.max(14, p[1] - 9)}" text-anchor="middle" font-size="8.5" fill="#2E5A36" font-weight="600">${[baseCarbonT, curCarbonT, optCarbonT][i].toFixed(1)}t</text>`).join("")}
              ${mPts.map((p, i) => {
                const close = Math.abs(p[1] - cPts[i][1]) < 16;
                const yLabel = close ? Math.min(136, p[1] + 15) : Math.min(136, p[1] + 12);
                return `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#9A6521"/><text x="${p[0]}" y="${yLabel}" text-anchor="middle" font-size="8.5" fill="#9A6521" font-weight="600">₹${[baseCostL, curCostL, optCostL][i].toFixed(1)}L</text>`;
              }).join("")}
              <text x="44" y="156" text-anchor="middle" font-size="9" fill="#6F7C6E">Baseline</text>
              <text x="154" y="156" text-anchor="middle" font-size="9" fill="#182218" font-weight="600">Current</text>
              <text x="264" y="156" text-anchor="middle" font-size="9" fill="#2E5A36" font-weight="600">${optBal ? "Optimised" : "Target"}</text>
            </svg>
          </article>
        </div>

        <div class="takeaway-banner">
          <span>${isInteriorMode ? esc(audit.interior_sustainability?.healthy_home_summary || takeaway) : takeaway}</span>
          <button type="button" id="btn-apply-eco-upgrades" class="btn btn-primary btn-sm">${intBlock ? intBlock.bannerBtnLabel : "Apply Eco Upgrades"}</button>
        </div>

        <div class="section-head" style="margin-block-end:0; display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
            <span class="step-pill">2 · Explore &amp; Customize</span>
            <h2 style="margin:0;">${intBlock ? intBlock.headerTitle : "Green Engineering &amp; Material Upgrades"}</h2>
          </div>
          ${(intBlock ? intBlock.includedCount : includedChecklist.length) > 0 ? `
            <button
              type="button"
              id="btn-toggle-included-upgrades"
              class="badge badge-ok"
              data-count="${intBlock ? intBlock.includedCount : includedChecklist.length}"
              aria-expanded="false"
              aria-controls="included-upgrades-drawer"
              style="cursor:pointer; border:1px solid #c2d4a5; font-family:inherit; padding:0.32rem 0.72rem;"
            >Included (${intBlock ? intBlock.includedCount : includedChecklist.length}) ▾</button>
          ` : ""}
        </div>
        ${(intBlock ? intBlock.includedCount : includedChecklist.length) > 0 ? `
          <div id="included-upgrades-drawer" class="upgrades-grid" hidden style="padding:0.75rem; border:1px solid var(--border-subtle); border-radius:var(--radius-md); background:var(--bg-ivory);">
            ${intBlock ? intBlock.includedHtml : includedCards}
          </div>
        ` : ""}
        <div class="upgrades-grid">
          ${intBlock ? intBlock.cardsHtml : `${neededCards}${matGroups}`}
        </div>

        ${isInteriorMode ? "" : renderComparisonAndVaastuBlocks(audit)}
      </div>
    `;
  }

  function renderComparisonAndVaastuBlocks(audit) {
    const cmp = audit?.conventional_comparison;
    if (!cmp) return "";

    const cp = cmp.carbon_passport || {};
    const circ = cmp.circularity || {};
    const roi = cmp.roi_and_subsidies || {};
    const stars = Number(roi.griha_stars || 4);
    const certLabel =
      stars >= 5 ? "5★ Green Home Certified" : stars >= 3 ? "3★ Green Home Certified" : "Standard Home";
    const paybackMonthsStr =
      roi.payback_months != null ? `${roi.payback_months} mo (${roi.net_payback_with_subsidy_years ?? roi.payback_years} yr)` : "—";
    const treesCount = Math.max(0, Math.round(Number(cmp.carbon_saved_kgco2e || 0) / 22.0));
    const coolVal = Number(cmp.peak_cooling_drop_c || 0);
    const coolStr = EcoBuild.formatNumber(coolVal, Math.abs(coolVal % 1) < 0.05 ? 0 : 1);

    return `
      <div class="section-head" style="margin-block:0.35rem 0;">
        <h2>Your Home's Savings &amp; Eco Impact</h2>
        <span class="badge badge-ok" title="Qualifies for lower bank home loan rates under Indian IGBC/GRIHA standards">${esc(certLabel)}</span>
      </div>
      <div class="upgrades-grid">
        <article class="upgrade-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
            <strong>Pollution &amp; Trees Saved</strong>
            <span class="badge badge-ok">-${EcoBuild.formatNumber(cp.saved_pct ?? cmp.carbon_saved_pct, 1)}% Less Pollution</span>
          </div>
          <div style="font-size:0.84rem; font-weight:600; color:var(--forest-700);">
            Cuts Pollution = ${EcoBuild.formatNumber(treesCount, 0)} Trees Planted
          </div>
          <div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.38;">
            Cleaner building materials · Healthy, fume-free indoor air
          </div>
        </article>

        <article class="upgrade-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
            <strong>Natural Cooling &amp; Sunlight</strong>
            <span class="badge badge-ok">${esc(cmp.daylight_autonomy_pct ?? 74)}% Daylight</span>
          </div>
          <div style="font-size:0.84rem; font-weight:600; color:var(--forest-700);">
            ${esc(coolStr)}°C Cooler Indoors · ${esc(cmp.ac_energy_savings_pct ?? 26)}% Lower AC Bill
          </div>
          <div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.38;">
            Bright natural daylight all day · Cool roof &amp; heat-blocking walls
          </div>
        </article>

        <article class="upgrade-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
            <strong>Water &amp; Monthly Bill Savings</strong>
            <span class="badge badge-neutral">${esc(paybackMonthsStr)}</span>
          </div>
          <div style="font-size:0.84rem; font-weight:600; color:var(--forest-700);">
            Saves ${esc(circ.closed_loop_water_savings_pct ?? 38)}% Water &amp; ${EcoBuild.formatINR(roi.monthly_bill_savings_inr)} / month
          </div>
          <div style="font-size:0.75rem; color:var(--text-secondary); line-height:1.38;">
            Includes ${EcoBuild.formatINR(roi.potential_pm_surya_ghar_inr ?? 78000)} Govt Solar Subsidy + Bank Green Loan discount
          </div>
        </article>
      </div>
    `;
  }

  function renderCostAndBoqView(analysis, optimisation, options = {}) {
    if (!analysis) {
      return `<div class="alert-banner">Computing Indian BOQ and Pareto optimisation alternatives…</div>`;
    }
    const isBoqOpen = options?.isBoqOpen !== false;
    const selectedAltId = options?.selectedAlternative || null;

    const cost = analysis.cost;
    const audit = analysis.sustainability_audit || {};
    const items = analysis.quantities?.items || [];
    const carbonByMat = new Map((analysis.carbon?.lines || []).map((c) => [c.material_id, c]));
    const roi = audit.conventional_comparison?.roi_and_subsidies || {};
    const stars = Number(roi.griha_stars || 4);
    const ratingLabel = stars >= 5 ? "5★ Eco Certified" : stars >= 3 ? "3★ Eco Certified" : "Standard Home";
    const totalLakhs = (Number(cost.total || 0) / 100000).toFixed(2);
    const monthlySavings = Number(roi.monthly_bill_savings_inr ?? Math.round((audit.addons?.annual_utility_savings_inr || 0) / 12));
    const subsidySub = roi.pm_surya_ghar_subsidy_inr > 0
      ? `Includes ${EcoBuild.formatINR(roi.pm_surya_ghar_subsidy_inr)} Govt Solar Subsidy`
      : `Upfront Difference ready in breakdown`;

    const homeownerCostCard = `
      <section class="homeowner-cost-card" aria-label="Homeowner Cost Summary">
        <div class="section-head" style="margin:0;">
          <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
            <span class="step-pill">3 · Cost &amp; PDF Report</span>
            <h2 style="margin:0; font-size:1.05rem;">Your Home Cost &amp; Savings Summary</h2>
          </div>
          <span style="font-size:0.76rem; color:var(--text-muted);">Official specs included in Export PDF</span>
        </div>
        <div class="homeowner-cost-strip tabular">
          <div class="homeowner-cost-cell">
            <span class="homeowner-cost-label">Total Build Cost</span>
            <strong class="homeowner-cost-value">₹${totalLakhs} Lakh</strong>
            <span class="homeowner-cost-sub">${esc(subsidySub)}</span>
          </div>
          <div class="homeowner-cost-cell">
            <span class="homeowner-cost-label">Monthly Bill Savings</span>
            <strong class="homeowner-cost-value">${EcoBuild.formatINR(monthlySavings)} / mo</strong>
            <span class="homeowner-cost-sub">Solar + Water &amp; Passive Cooling</span>
          </div>
          <div class="homeowner-cost-cell">
            <span class="homeowner-cost-label">Green Home Rating</span>
            <strong class="homeowner-cost-value">${esc(ratingLabel)}</strong>
            <span class="homeowner-cost-sub">${esc(plainUiCopy(roi.green_home_loan_discount || "10–25 bps Lower Home Loan Rate"))}</span>
          </div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
          <button
            type="button"
            id="btn-toggle-boq-details"
            class="btn btn-secondary btn-sm"
            aria-expanded="${isBoqOpen ? "true" : "false"}"
            aria-controls="boq-detailed-drawer"
          >${isBoqOpen ? "Hide Detailed Material & Cost Breakdown ▴" : "View Detailed Material & Cost Breakdown ▾"}</button>
        </div>
      </section>
    `;

    const budgetBanner = cost.within_budget
      ? `<div class="takeaway-banner"><span><strong>Feasible:</strong> ${EcoBuild.formatINR(cost.total)} within ${EcoBuild.formatINR(cost.budget)} budget (${EcoBuild.formatINR(cost.remaining)} buffer).</span><button type="button" id="btn-run-optimise-view" class="btn btn-primary btn-sm">Re-run Optimiser</button></div>`
      : `<div class="alert-banner is-error" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;"><span><strong>Over Budget by ${EcoBuild.formatINR(Math.abs(cost.remaining))}:</strong> Optimise to fit ${EcoBuild.formatINR(cost.budget)}.</span><button type="button" id="btn-run-optimise-view" class="btn btn-primary btn-sm">Optimise My Design</button></div>`;

    let optCardsHtml = `<div class="alert-banner">Loading Pareto-optimal alternatives…</div>`;
    if (optimisation) {
      if (!optimisation.feasible) {
        const sug = (optimisation.suggestions || []).map((s) => `<li>${esc(s)}</li>`).join("");
        optCardsHtml = `
          <div class="alert-banner is-warn">
            <strong>No feasible design fits within ${EcoBuild.formatINR(cost.budget)}:</strong> ${esc(optimisation.reason)}
            <ul style="margin:0.5rem 0 0; padding-inline-start:1.2rem;">${sug}</ul>
          </div>
        `;
      } else {
        const curCarbon = optimisation.current.carbon_kgco2e;
        optCardsHtml = `
          <div class="optimise-cards-row">
            ${(optimisation.alternatives || [])
              .map((alt, idx) => {
                const isRec = alt.id === "balanced";
                const isExplicitApplied = selectedAltId === alt.id;
                const isHighlighted = selectedAltId ? isExplicitApplied : isRec;
                const obj = alt.objectives;
                const sum = alt.summary;
                const cDiff = curCarbon - obj.carbon_kgco2e;
                const scoreVal = isExplicitApplied
                  ? (audit.sustainability_score ?? alt.sustainability_score ?? "—")
                  : (alt.sustainability_score ?? audit.sustainability_score ?? "—");
                const solarKw = audit.solar_pv?.recommended_kw;

                return `
                  <article class="opt-compare-card ${isHighlighted ? "is-selected" : ""}" data-opt-id="${esc(alt.id)}">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
                      <h3 style="margin:0; font-size:1.02rem;">${esc(alt.label)}</h3>
                      ${
                        isExplicitApplied
                          ? `<span class="badge badge-ok">✓ Applied</span>`
                          : isRec
                            ? `<span class="badge badge-ok">Recommended</span>`
                            : `<span class="badge badge-neutral">${sum.length}m × ${sum.width}m</span>`
                      }
                    </div>
                    <div class="tabular" style="font-size:1.55rem; font-weight:700; color:var(--text-primary);">${EcoBuild.formatINR(obj.cost)}</div>
                    <ul style="margin:0; padding-inline-start:1.1rem; font-size:0.81rem; color:var(--text-secondary); display:grid; gap:0.32rem;" class="tabular">
                      <li>Trees Saved: <strong>${EcoBuild.formatNumber(Math.max(0, Math.round(Math.max(0, cDiff) / 22)), 0)} trees</strong> ${cDiff > 0 ? `<span style="color:var(--forest-700);">(-${EcoBuild.formatNumber(cDiff / 1000, 1)}t CO₂)</span>` : ""}</li>
                      <li>Eco Score: <strong>${scoreVal}/100</strong> · ${sum.floors}F, ${sum.bedrooms}BHK</li>
                      <li>${alt.spec?.rainwater_harvesting && alt.spec?.solar_pv ? `RWH + ${solarKw ? `${solarKw} kW ` : ""}Solar` : `${EcoBuild.formatNumber(sum.floor_area_m2, 0)} m² · ${EcoBuild.formatNumber(obj.thermal_w, 0)} W cooling load`}</li>
                    </ul>
                    <button
                      type="button"
                      class="btn ${isHighlighted ? "btn-sage" : "btn-secondary"} btn-sm apply-opt-btn"
                      data-opt-index="${idx}"
                      data-opt-id="${esc(alt.id)}"
                      aria-pressed="${isExplicitApplied ? "true" : "false"}"
                      style="margin-block-start:auto;"
                    >${isExplicitApplied ? `✓ Applied (${esc(alt.label)})` : `Apply ${esc(alt.label)}`}</button>
                  </article>
                `;
              })
              .join("")}
          </div>
        `;
      }
    }

    const boqRows = items
      .map((item) => {
        const c = carbonByMat.get(item.material_id);
        return `
          <tr>
            <td><strong>${esc(item.name)}</strong><br><span style="font-size:0.74rem; color:var(--text-muted);">${esc(item.category)}</span></td>
            <td class="num tabular">${EcoBuild.formatNumber(item.net, 1)} ${esc(item.unit)}</td>
            <td class="num tabular">${Math.round(item.waste_rate * 100)}%</td>
            <td class="num tabular">${EcoBuild.formatNumber(item.procurement, 1)} ${esc(item.unit)}</td>
            <td class="num tabular">${EcoBuild.formatINR(item.unit_price)}</td>
            <td class="num tabular"><strong>${EcoBuild.formatINR(item.cost)}</strong></td>
            <td class="num tabular">${c ? `${EcoBuild.formatNumber(Math.round(c.emissions_kgco2e / 22), 0)} trees` : "—"}</td>
          </tr>
        `;
      })
      .join("");

    const addons = audit.addons || {};
    const fiveYrSavings = (addons.annual_utility_savings_inr || 0) * 5;

    return `
      <div style="display:grid; gap:1rem;">
        ${homeownerCostCard}

        <div id="boq-detailed-drawer" ${isBoqOpen ? "" : "hidden"}>
          <div class="studio-card" style="padding:1rem 1.15rem; display:block;">
            <h3 style="margin:0 0 0.65rem; font-size:0.98rem;">Detailed Material &amp; Cost Breakdown (BOQ)</h3>
            <div style="overflow-x:auto;">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Material / Line Item</th>
                    <th class="num">Net Qty</th>
                    <th class="num">Waste</th>
                    <th class="num">Procurement</th>
                    <th class="num">Unit Rate</th>
                    <th class="num">Cost</th>
                    <th class="num">Trees Eq.</th>
                  </tr>
                </thead>
                <tbody>
                  ${boqRows}
                  <tr><td colspan="5"><strong>Materials Subtotal (incl. single-counted waste)</strong></td><td class="num tabular"><strong>${EcoBuild.formatINR(cost.material_total)}</strong></td><td></td></tr>
                  <tr><td colspan="5">Labour Allowance (${Math.round(cost.labour_percent * 100)}%)</td><td class="num tabular">${EcoBuild.formatINR(cost.labour)}</td><td></td></tr>
                  <tr><td colspan="5">Contingency Buffer (${Math.round(cost.contingency_percent * 100)}%)</td><td class="num tabular">${EcoBuild.formatINR(cost.contingency)}</td><td></td></tr>
                  <tr><td colspan="5"><strong>Total Estimated Build Cost</strong></td><td class="num tabular"><strong>${EcoBuild.formatINR(cost.total)}</strong></td><td></td></tr>
                  <tr><td colspan="5">Eco Add-ons (Rainwater Harvesting + Rooftop Solar)</td><td class="num tabular">${EcoBuild.formatINR(addons.addons_total)}</td><td></td></tr>
                  <tr><td colspan="5"><strong>Estimated 5-Year Utility Savings (Solar + Water)</strong></td><td class="num tabular" style="color:var(--forest-700);"><strong>${EcoBuild.formatINR(fiveYrSavings)}</strong></td><td></td></tr>
                  ${audit.conventional_comparison ? `
                  <tr><td colspan="5"><strong>Pollution Saved vs. Standard Red Brick Home</strong> · Cleaner Soil &amp; Low Waste</td><td></td><td class="num tabular" style="color:var(--forest-700);"><strong>${EcoBuild.formatNumber(Math.round((audit.conventional_comparison.carbon_saved_kgco2e || 0) / 22), 0)} trees</strong></td></tr>
                  <tr><td colspan="5">PM Surya Ghar Solar Subsidy · Upfront Difference &amp; Green Home Loan Eligible</td><td class="num tabular" style="color:var(--forest-700);">-${EcoBuild.formatINR(audit.conventional_comparison.roi_and_subsidies.pm_surya_ghar_subsidy_inr)}</td><td></td></tr>
                  ` : ""}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        ${budgetBanner}
        <div class="section-head" style="margin-block-end:0; flex-wrap:wrap; gap:0.5rem;">
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.5rem;">
            <h2 style="margin:0;">Smart Budget &amp; Eco Alternatives</h2>
            <div class="civic-badges-row">${renderCivicBadgesHtml(analysis?.spec || analysis?.input_spec, analysis)}</div>
          </div>
          <span style="font-size:0.8rem; color:var(--text-muted);" class="tabular">${optimisation?.feasible ? `${optimisation.pareto_count} best-value options found across ${EcoBuild.formatNumber(optimisation.searched, 0)} designs` : ""}</span>
        </div>
        ${optCardsHtml}
      </div>
    `;
  }

  return {
    renderSustainabilityView,
    renderCostAndBoqView,
  };
})();
