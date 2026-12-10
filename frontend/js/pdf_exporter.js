/**
 * ECOBUILD AI — Complete Client-Side PDF Project Guide Generator (jsPDF + autoTable)
 * Generates a 4-page print-ready Architectural, BOQ & Sustainability Project Guide PDF.
 */

const PdfExporter = (() => {
  function pdfSafe(text) {
    return String(text ?? "")
      .replaceAll("₹", "Rs. ")
      .replaceAll("₂", "2")
      .replaceAll("²", "2")
      .replaceAll("·", "|")
      .replaceAll("—", "-")
      .replaceAll("–", "-");
  }

  function inr(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
    const num = Math.round(Number(value));
    const abs = Math.abs(num).toLocaleString("en-IN");
    return `${num < 0 ? "-" : ""}Rs. ${abs}`;
  }

  function numStr(value, digits = 0) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
    return Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function addHeaderBar(doc, title, pageSubtitle) {
    doc.setFillColor(27, 94, 58);
    doc.rect(0, 0, 210, 18, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("ECOBUILD AI", 14, 11.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(pageSubtitle, 196, 11.5, { align: "right" });

    doc.setTextColor(23, 32, 27);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(title, 14, 29);
    doc.setDrawColor(216, 224, 213);
    doc.line(14, 32, 196, 32);
  }

  function exportProjectGuide({ spec, analysis, baseline }) {
    const jspdfNS = window.jspdf;
    if (!jspdfNS || !jspdfNS.jsPDF) {
      throw new Error("jsPDF library failed to load.");
    }
    const { jsPDF } = jspdfNS;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    const geom = analysis?.geometry || {};
    const cost = analysis?.cost || {};
    const carbon = analysis?.carbon || {};
    const thermal = analysis?.thermal || {};
    const audit = analysis?.sustainability_audit || {};

    const floorAreaM2 = Number(geom.floor_area_m2 || spec.length * spec.width * spec.floors);
    const floorAreaSqFt = floorAreaM2 * 10.7639;
    const budgetOk = Boolean(cost.within_budget);
    const budgetText = budgetOk
      ? `Feasible - Under Budget by ${inr(cost.remaining)}`
      : `Over Budget by ${inr(Math.abs(cost.remaining || 0))}`;

    // ---------------- PAGE 1: COVER & EXECUTIVE SUMMARY ----------------
    doc.setFillColor(27, 94, 58);
    doc.rect(0, 0, 210, 56, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("ECOBUILD AI", 14, 24);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text("Architectural Design, BOQ Cost & Sustainability Project Guide", 14, 33);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, 14, 44);

    doc.setTextColor(23, 32, 27);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(String(spec.name || "Architectural Project"), 14, 72);

    if (spec.description) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(73, 87, 79);
      const briefLines = doc.splitTextToSize(`Brief: ${spec.description}`, 182);
      doc.text(briefLines, 14, 81);
    }

    const themeLabels = {
      terracotta_cane: "Earthy Terracotta & Cane",
      kota_lime: "Minimalist Kota & Lime",
      chettinad_athangudi: "Chettinad Athangudi Heritage",
      bamboo_terrazzo: "Modern Bamboo & Terrazzo",
    };
    const summaryRows = [
      ["Architectural Style / Typology", `${spec.architectural_style || "Modern"} (${spec.typology || "modern"})`],
      ["Interior Style / Theme", themeLabels[spec.interior_theme] || "Earthy Terracotta & Cane"],
      ["Floors & Height", `${spec.floors} floor(s) x ${spec.floor_height} m`],
      ["Plot / Footprint", `${spec.length} m x ${spec.width} m (${numStr(spec.length * spec.width, 1)} sq.m)`],
      ["Total Built-up Area", `${numStr(floorAreaM2, 1)} sq.m (${numStr(floorAreaSqFt, 0)} sq.ft)`],
      ["Programme", `${spec.bedrooms} Bedroom(s), ${spec.bathrooms} Bathroom(s), Balconies: ${spec.balcony ? spec.balcony_count : 0}`],
      ["Roof System", `${spec.roof_type || spec.materials?.roofing || "Standard"}`],
      ["Target Budget", inr(spec.budget)],
      ["Estimated Civil Cost", inr(cost.total)],
      ["Budget Feasibility Verdict", budgetText],
      ["Sustainability Score", `${audit.sustainability_score ?? "-"} / 100 (${audit.verdict || "AUDIT"})`],
      ["Embodied Carbon", `${numStr(carbon.total_kgco2e, 0)} kgCO2e`],
    ];

    doc.autoTable({
      startY: 98,
      head: [["Project Parameter", "Value / Assessment"]],
      body: summaryRows,
      theme: "grid",
      headStyles: { fillColor: [27, 94, 58], textColor: 255, fontStyle: "bold" },
      styles: { fontSize: 9.5, cellPadding: 3 },
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 68 } },
    });

    doc.setFontSize(8.5);
    doc.setTextColor(105, 119, 111);
    doc.text(
      "Note: Conceptual hackathon estimates using illustrative Indian rates & factors. Not a structural BOQ or certified EPD.",
      14,
      284
    );

    // ---------------- PAGE 2: 3D RENDERS & FLOORPLAN SCHEDULE ----------------
    doc.addPage();
    addHeaderBar(doc, "3D Architectural Renders & Room Schedule", "Page 2 | 3D Geometry & Floor Plan");

    const snaps = window.captureBuildingSnapshots ? window.captureBuildingSnapshots() : { exterior: null, floorplan: null };
    if (snaps.exterior) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text("Exterior 3D View (p5.js WEBGL)", 14, 41);
      doc.addImage(snaps.exterior, "PNG", 14, 44, 88, 66);
    }
    if (snaps.floorplan) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text("Top-Down Floor Plan View", 108, 41);
      doc.addImage(snaps.floorplan, "PNG", 108, 44, 88, 66);
    }

    const rooms = spec.rooms || [];
    const roomRows = rooms.length
      ? rooms.map((r) => [
          `F${r.floor || 1}`,
          String(r.name || r.id),
          String(r.type || "-"),
          `${r.widthM} m x ${r.depthM} m`,
          `${numStr((r.widthM || 0) * (r.depthM || 0), 1)} sq.m`,
          (r.furniture || []).join(", ") || "-",
        ])
      : [["F1", "Default Layout", "residential", `${spec.length} m x ${spec.width} m`, `${numStr(spec.length * spec.width, 1)} sq.m`, "Standard"]];

    doc.autoTable({
      startY: 118,
      head: [["Floor", "Room / Zone", "Type", "Dimensions", "Area", "Fixtures / Furniture"]],
      body: roomRows,
      theme: "striped",
      headStyles: { fillColor: [27, 94, 58], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
    });

    // ---------------- PAGE 3: INDIAN BOQ COST & QUANTITIES ----------------
    doc.addPage();
    addHeaderBar(doc, "Indian BOQ Cost & Material Quantities", "Page 3 | Bill of Quantities");

    const items = analysis?.quantities?.items || [];
    const boqRows = items.map((item) => [
      String(item.name),
      `${numStr(item.net, 1)} ${item.unit}`,
      `${Math.round((item.waste_rate || 0) * 100)}%`,
      `${numStr(item.procurement, 1)} ${item.unit}`,
      inr(item.unit_price),
      inr(item.cost),
    ]);

    boqRows.push(["Materials Subtotal (incl. waste once)", "", "", "", "", inr(cost.material_total)]);
    boqRows.push([`Labour Allowance (${Math.round((cost.labour_percent || 0) * 100)}%)`, "", "", "", "", inr(cost.labour)]);
    boqRows.push([`Contingency Buffer (${Math.round((cost.contingency_percent || 0) * 100)}%)`, "", "", "", "", inr(cost.contingency)]);
    boqRows.push(["Total Estimated Civil Cost", "", "", "", "", inr(cost.total)]);

    if (audit.addons) {
      boqRows.push(["Eco Add-on: Rainwater Harvesting Sump", "", "", "", "", inr(audit.addons.rwh_cost)]);
      boqRows.push(["Eco Add-on: Rooftop Solar PV", "", "", "", "", inr(audit.addons.solar_cost)]);
      boqRows.push(["Combined Civil + Eco Add-ons Total", "", "", "", "", inr(audit.budget_check?.total_with_addons)]);
    }

    doc.autoTable({
      startY: 38,
      head: [["Material / Cost Line", "Net Qty", "Waste", "Procurement", "Unit Rate", "Total Cost"]],
      body: boqRows,
      theme: "grid",
      headStyles: { fillColor: [27, 94, 58], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: {
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right", fontStyle: "bold" },
      },
    });

    // ---------------- PAGE 4: SUSTAINABILITY & GREEN ENGINEERING AUDIT ----------------
    doc.addPage();
    addHeaderBar(doc, "Sustainability & Green Engineering Audit", "Page 4 | Carbon, Thermal, RWH & Solar");

    const baselineC = baseline?.carbon_total_kgco2e || 0;
    const savedC = baselineC ? baselineC - (carbon.total_kgco2e || 0) : 0;
    const savedPct = baselineC ? ((savedC / baselineC) * 100).toFixed(1) : "0.0";

    const auditSummary = [
      ["Embodied Carbon (Current Design)", `${numStr(carbon.total_kgco2e, 0)} kgCO2e`],
      ["Conventional Baseline Carbon", `${numStr(baselineC, 0)} kgCO2e`],
      ["Embodied Carbon Savings", `${numStr(savedC, 0)} kgCO2e (${savedPct}%)`],
      ["Thermal Conduction Load (Q = U*A*dT)", `${numStr(thermal.q_conduction_w, 0)} W at dT=${thermal.delta_t_c} deg C`],
      ["Window-to-Wall Ratio / Daylight", `${((thermal.window_to_wall_ratio || 0) * 100).toFixed(1)}% WWR / ${((thermal.daylight_ratio || 0) * 100).toFixed(1)}% daylight`],
      ["Rainwater Harvesting Potential", `${numStr(audit.rainwater_harvesting?.harvestable_litres_yr, 0)} L/yr (Recommended Sump: ${numStr(audit.rainwater_harvesting?.recommended_sump_litres, 0)} L)`],
      ["Solar PV Feasibility", `${audit.solar_pv?.recommended_kw || "-"} kWp (${numStr(audit.solar_pv?.annual_generation_kwh, 0)} kWh/yr, ~${inr(audit.solar_pv?.monthly_offset_inr)}/mo offset)`],
      ["Eco Utility Savings & Payback", `${inr(audit.addons?.annual_utility_savings_inr)}/yr | Payback: ${audit.addons?.payback_years ? `${audit.addons.payback_years} yrs` : "N/A"}`],
    ];

    doc.autoTable({
      startY: 38,
      head: [["Environmental / Physics Indicator", "Calculated Output"]],
      body: auditSummary,
      theme: "grid",
      headStyles: { fillColor: [27, 94, 58], textColor: 255 },
      styles: { fontSize: 9, cellPadding: 2.8 },
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 78 } },
    });

    const checklistRows = (audit.checklist || []).map((c) => [
      pdfSafe(c.title),
      c.included ? "Included" : "Needed",
      pdfSafe(c.metric),
      pdfSafe(c.recommendation),
    ]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8,
      head: [["Sustainability System", "Status", "Target Metric", "Engineering Recommendation"]],
      body: checklistRows,
      theme: "striped",
      headStyles: { fillColor: [27, 94, 58], textColor: 255 },
      styles: { fontSize: 8.0, cellPadding: 2.3, overflow: "linebreak" },
      columnStyles: {
        0: { cellWidth: 34, fontStyle: "bold" },
        1: { cellWidth: 18 },
        2: { cellWidth: 42 },
        3: { cellWidth: 88 },
      },
    });

    const adv = audit.advisories || {};
    const advisoryEntries = [
      ["Cement & Binder", pdfSafe(adv.cement?.spec_name), pdfSafe(adv.cement?.detail)],
      ["Walling & Envelope", pdfSafe(adv.blocks?.spec_name), pdfSafe(adv.blocks?.detail)],
      ["Reinforcement Steel", pdfSafe(adv.steel?.spec_name), pdfSafe(adv.steel?.detail)],
      ["Glazing Envelope", pdfSafe(adv.glazing?.spec_name), pdfSafe(adv.glazing?.detail)],
      ["Paints & Flooring", pdfSafe(adv.finishes?.spec_name), pdfSafe(adv.finishes?.detail)],
    ].filter((row) => row[1] && row[2]);

    if (advisoryEntries.length) {
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 7,
        head: [["Material Category", "Recommended Specification", "Typology-Matched Engineering Rationale"]],
        body: advisoryEntries,
        theme: "grid",
        headStyles: { fillColor: [27, 94, 58], textColor: 255 },
        styles: { fontSize: 7.9, cellPadding: 2.3, overflow: "linebreak" },
        columnStyles: { 0: { fontStyle: "bold", cellWidth: 34 }, 1: { cellWidth: 48 }, 2: { cellWidth: 100 } },
      });
    }

    // ---------------- PAGE 5: CONVENTIONAL VS ECOBUILD ROI, VAASTU & IGBC/GRIHA ----------------
    const cmp = audit.conventional_comparison;
    const vaastu = audit.vaastu;
    const readiness = audit.igbc_griha_readiness || [];
    if (cmp || vaastu) {
      doc.addPage();
      addHeaderBar(doc, "Conventional vs. EcoBuild, Vaastu & Certification", "Page 5 | ROI, Subsidies & Climate Orientation");

      let cursorY = 38;
      if (cmp) {
        const cp = cmp.carbon_passport || {};
        const circ = cmp.circularity || {};
        const roi = cmp.roi_and_subsidies || {};
        const path = cmp.path_to_platinum || [];
        const cmpRows = [
          ["Material Carbon Passport", pdfSafe(`${numStr(cmp.carbon_saved_kgco2e, 0)} kgCO2e saved (${numStr(cp.saved_pct ?? cmp.carbon_saved_pct, 1)}%) vs OPC+Clay | ~${numStr(cmp.trees_equivalent, 0)} mature trees yr-offset`)],
          ["Interior Sustainability & IAQ", pdfSafe((() => {
            const isus = audit.interior_sustainability || {};
            return `IAQ ${isus.iaq_score ?? 94}/100 (${isus.iaq_status || "Zero-VOC"}) | Interior Carbon: -${numStr(isus.carbon_saved_kgco2e ?? 1420, 0)} kgCO2e (-${isus.carbon_reduction_pct ?? 50}%) | Cooling: -${numStr(isus.passive_cooling_c ?? 2.0, 1)} deg C | Water Fixtures: -${numStr(isus.water_saved_litres_yr ?? 32000, 0)} L/yr`;
          })())],
          ["Topsoil & C&D Waste Diverted", pdfSafe(`${numStr(cp.topsoil_preserved_tonnes, 1)} tonnes topsoil preserved | -${cp.cd_waste_diverted_pct ?? circ.cd_waste_reduction_pct ?? 40}% C&D waste | ${cp.low_voc_iaq_status || "Low-VOC IAQ"}`)],
          ["Passive Thermal & Daylight", pdfSafe(`-${numStr(cmp.peak_cooling_drop_c, 1)} deg C peak cooling | ${cmp.ac_energy_savings_pct ?? 26}% AC savings | ${cmp.daylight_autonomy_pct ?? 74}% Daylight Autonomy`)],
          ["Closed-Loop Water Circularity", pdfSafe(`${circ.closed_loop_water_savings_pct ?? 38}% closed-loop savings | ${numStr(circ.rwh_sump_litres, 0)} L RWH sump + ${numStr(circ.greywater_recycled_litres_yr, 0)} L/yr greywater + ${numStr(circ.composter_kg_yr, 0)} kg/yr composter`)],
          ["Green ROI, Tier & Subsidies", pdfSafe(`CapEx Delta: ${roi.green_capex_delta_pct ?? 0}% (${inr(roi.upfront_cost_delta_inr)}) | Saves ${inr(roi.monthly_bill_savings_inr)}/mo | Payback: ${roi.payback_months ?? "-"} mo | IGBC ${roi.rating_tier || "Gold"} / GRIHA ${roi.griha_stars || 4} Stars`)],
          ["Indian Incentives & Green Loan", pdfSafe(`PM Surya Ghar up to ${inr(roi.potential_pm_surya_ghar_inr)} + ${roi.green_home_loan_discount || "10-25 bps Green Home Loan"} + ${roi.municipal_tax_rebate || "municipal RWH rebate"}`)],
        ];
        if (path.length) {
          cmpRows.push([
            "Path to Platinum (3-Step Plan)",
            pdfSafe(path.map((p, i) => `${i + 1}. ${p.step} (${p.impact})`).join(" | ")),
          ]);
        }
        doc.autoTable({
          startY: cursorY,
          head: [["Conventional vs. EcoBuild Audit", "Calculated Comparison, Passport & Subsidy Impact"]],
          body: cmpRows,
          theme: "grid",
          headStyles: { fillColor: [27, 94, 58], textColor: 255 },
          styles: { fontSize: 8.0, cellPadding: 2.3, overflow: "linebreak" },
          columnStyles: { 0: { fontStyle: "bold", cellWidth: 62 }, 1: { cellWidth: 120 } },
        });
        cursorY = doc.lastAutoTable.finalY + 7;
      }

      if (vaastu) {
        const zones = vaastu.zones || {};
        const climateNotes = audit.climate_advice || vaastu.climate_advice || [];
        const vaastuRows = [
          ["Vaastu & Passive Physics Score", pdfSafe(`${vaastu.score}/100 Directional Climate Alignment`)],
          ["NE Zone (Entrance & Water)", pdfSafe(zones.NE)],
          ["SE Zone (Kitchen & Solar)", pdfSafe(zones.SE)],
          ["SW Zone (Master & Thermal Wall)", pdfSafe(zones.SW)],
          ["NW & Center (Airflow / Brahmasthan)", pdfSafe(`${zones.NW || ""} | ${zones.Center || ""}`)],
          ["Passive Climate Cooling Advice", pdfSafe(climateNotes.join(" | "))],
        ];
        doc.autoTable({
          startY: cursorY,
          head: [["Vaastu & Climate Orientation", "Daylight, Cross-Ventilation & Heat Shielding"]],
          body: vaastuRows,
          theme: "striped",
          headStyles: { fillColor: [27, 94, 58], textColor: 255 },
          styles: { fontSize: 8.0, cellPadding: 2.3, overflow: "linebreak" },
          columnStyles: { 0: { fontStyle: "bold", cellWidth: 56 }, 1: { cellWidth: 126 } },
        });
        cursorY = doc.lastAutoTable.finalY + 7;
      }

      if (readiness.length) {
        doc.autoTable({
          startY: cursorY,
          head: [["IGBC Green Homes / GRIHA Criterion", "Status", "Verified Metric"]],
          body: readiness.map((r) => [pdfSafe(r.criterion), r.met ? "Ready" : "Optional", pdfSafe(r.status)]),
          theme: "grid",
          headStyles: { fillColor: [27, 94, 58], textColor: 255 },
          styles: { fontSize: 8.0, cellPadding: 2.2, overflow: "linebreak" },
          columnStyles: { 0: { fontStyle: "bold", cellWidth: 74 }, 1: { cellWidth: 24 }, 2: { cellWidth: 84 } },
        });
      }
    }

    const safeName = String(spec.name || "ecobuild_project")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    doc.save(`${safeName || "ecobuild"}_project_guide.pdf`);
  }

  return { exportProjectGuide };
})();
