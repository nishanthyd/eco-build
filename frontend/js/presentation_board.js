/**
 * ECOBUILD AI — Dynamic 16:9 Architectural Presentation Board Renderer
 * Combines:
 * - Left: Crisp 2D CAD Technical Floorplan Blueprint (double-line walls, door arcs, dimensions, leader callouts)
 * - Right: Isometric 3D Cutaway Snapshot + Ink-Style Sustainability Callout Annotations
 * - Dynamic AI Prompt Generator populated from the current BuildingSpec & Analysis
 */

const PresentationBoard = (() => {
  function buildDynamicBoardPrompt(spec, analysis) {
    const rooms = spec.rooms && spec.rooms.length ? spec.rooms : [];
    const roomList = rooms.length
      ? rooms.map((r) => `${r.name} (${r.widthM}m x ${r.depthM}m)`).join(", ")
      : `${spec.bedrooms} bedrooms, living hall, kitchen & dining, ${spec.bathrooms} bathrooms`;

    const ecoScore = analysis?.sustainability_audit?.sustainability_score ?? "—";
    const solarKw = analysis?.sustainability_audit?.solar_pv?.recommended_kw;
    const sumpL = analysis?.sustainability_audit?.rainwater_harvesting?.recommended_sump_litres;

    return `Architectural presentation sheet on a clean, warm off-white textured paper background (#F5F3EC), composed as a two-part split layout (16:9 aspect ratio) with fine technical drafting linework and editorial architectural annotation callouts:

LEFT SIDE: 2D ARCHITECTURAL TECHNICAL FLOORPLAN BLUEPRINT
- Crisp black CAD-style architectural linework with double-line exterior walls (${spec.length}m × ${spec.width}m, ${spec.floors} floor(s)), door swing arcs, window mullions, dimension strings along all four sides, and section cut arrows (A-A, B-B).
- Interior Room Layout: ${roomList}.
- Technical Callout Labels: "${spec.typology === "katcha" ? "COMPACTED EARTH PLINTH" : "REVERSED GRADIENT FOUNDATION"}", "${spec.rooftop_garden ? "EXTENSIVE GREEN ROOFTOP GARDEN" : "PASSIVE THERMAL OVERHANG"}", "${spec.materials.blocks.replaceAll("_", " ").toUpperCase()} + ${spec.materials.cement.toUpperCase()}".

RIGHT SIDE: ISOMETRIC INK & WATERCOLOR SUSTAINABLE HOUSE
- Hand-drawn fine black ink linework washed with soft architectural watercolor tones for a ${spec.floors}-storey ${spec.architectural_style || "Modern"} building (${spec.roof_type || "Flat Slab"}).
- Sustainable Systems & Callout Labels: "GLAZING: ${spec.materials.glass.replaceAll("_", " ").toUpperCase()}", "STRUCTURE: ${spec.materials.steel.replaceAll("_", " ").toUpperCase()}"${spec.solar_pv && solarKw ? `, "SOLAR ARRAYS (${solarKw} kWp)"` : ""}${spec.rainwater_harvesting && sumpL ? `, "RAINWATER HARVESTING (${sumpL} L SUMP)"` : ""}.
- Bottom italic caption: "Sustainable ${spec.architectural_style || "Modern"} residence (${spec.length}m × ${spec.width}m, Eco Score ${ecoScore}/100) balancing passive daylighting and low-carbon materials."

Style: Studio architectural competition board, clean ink drafting + muted watercolor wash, crisp legible typography, 16:9 aspect ratio.`;
  }

  function renderBoardToCanvas(canvas, spec, analysis) {
    if (!canvas || !spec) return;
    const W = 1280;
    const H = 720;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // 1. Warm Textured Architectural Paper (#F5F3EC)
    ctx.fillStyle = "#F5F3EC";
    ctx.fillRect(0, 0, W, H);

    // Subtle paper grain dots
    ctx.fillStyle = "rgba(45, 52, 42, 0.028)";
    for (let i = 0; i < 900; i++) {
      const gx = (i * 197) % W;
      const gy = (i * 313) % H;
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }

    // Outer technical border & center split rule
    ctx.strokeStyle = "#C9C5B6";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, W - 36, H - 36);
    ctx.beginPath();
    ctx.moveTo(632, 34);
    ctx.lineTo(632, H - 34);
    ctx.stroke();

    // Header Title Strip
    ctx.fillStyle = "#182218";
    ctx.font = "700 13px Inter, sans-serif";
    ctx.fillText("ECOBUILD AI  |  ARCHITECTURAL PRESENTATION BOARD", 36, 44);
    ctx.font = "500 11px Inter, sans-serif";
    ctx.fillStyle = "#5A6557";
    ctx.fillText(
      `${(spec.name || "Design").toUpperCase()}  ·  ${(spec.architectural_style || "Modern").toUpperCase()}  ·  ${spec.floors} STOREY  ·  ${spec.length}m × ${spec.width}m`,
      36,
      62
    );

    // ---------------- LEFT SIDE: 2D CAD TECHNICAL BLUEPRINT ----------------
    const L = Number(spec.length) || 12;
    const Wd = Number(spec.width) || 9;
    const planAreaX = 115;
    const planAreaY = 155;
    const maxPlanW = 415;
    const maxPlanH = 420;
    const scale = Math.min(maxPlanW / L, maxPlanH / Wd);
    const pxW = L * scale;
    const pxH = Wd * scale;
    const ox = planAreaX + (maxPlanW - pxW) / 2;
    const oy = planAreaY + (maxPlanH - pxH) / 2;

    // Subtle blueprint grid under footprint
    ctx.strokeStyle = "rgba(24, 34, 24, 0.05)";
    ctx.lineWidth = 0.7;
    for (let x = ox; x <= ox + pxW; x += scale) {
      ctx.beginPath();
      ctx.moveTo(x, oy);
      ctx.lineTo(x, oy + pxH);
      ctx.stroke();
    }
    for (let y = oy; y <= oy + pxH; y += scale) {
      ctx.beginPath();
      ctx.moveTo(ox, y);
      ctx.lineTo(ox + pxW, y);
      ctx.stroke();
    }

    // CAD Double-Line Exterior Walls
    ctx.strokeStyle = "#1B201B";
    ctx.lineWidth = 2.2;
    ctx.strokeRect(ox, oy, pxW, pxH);
    ctx.lineWidth = 1.1;
    ctx.strokeRect(ox + 6, oy + 6, pxW - 12, pxH - 12);

    // Front Deck / Porch (SLAB)
    const deckH = 38;
    ctx.strokeStyle = "#3A4239";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(ox + pxW * 0.12, oy + pxH, pxW * 0.42, deckH);
    for (let dy = oy + pxH + 8; dy < oy + pxH + deckH; dy += 7) {
      ctx.beginPath();
      ctx.moveTo(ox + pxW * 0.12, dy);
      ctx.lineTo(ox + pxW * 0.54, dy);
      ctx.stroke();
    }
    ctx.fillStyle = "#1B201B";
    ctx.font = "600 9px Inter, sans-serif";
    ctx.fillText("SLAB / DECK", ox + pxW * 0.25, oy + pxH + 22);

    // Rooms CAD Partition & Furniture Symbols
    const rooms = spec.rooms && spec.rooms.length ? spec.rooms.filter((r) => (r.floor || 1) === 1) : [];
    if (rooms.length > 0) {
      for (const r of rooms) {
        const rx = ox + ((r.x || 0) + L / 2 - (r.widthM || 3) / 2) * scale;
        const ry = oy + ((r.z || 0) + Wd / 2 - (r.depthM || 3) / 2) * scale;
        const rw = Math.max(46, (r.widthM || 3) * scale);
        const rd = Math.max(42, (r.depthM || 3) * scale);

        const clampedX = Math.max(ox + 6, Math.min(ox + pxW - 52, rx));
        const clampedY = Math.max(oy + 6, Math.min(oy + pxH - 48, ry));
        const clampedW = Math.min(rw, ox + pxW - 6 - clampedX);
        const clampedD = Math.min(rd, oy + pxH - 6 - clampedY);

        ctx.strokeStyle = r.type === "courtyard" ? "#2E5A36" : "#252B25";
        ctx.lineWidth = 1.3;
        ctx.strokeRect(clampedX, clampedY, clampedW, clampedD);

        // Door swing arc
        ctx.strokeStyle = "rgba(27, 32, 27, 0.55)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(clampedX + 10, clampedY + clampedD, 14, -Math.PI / 2, 0);
        ctx.stroke();

        // Simple CAD furniture symbol
        const cx = clampedX + clampedW / 2;
        const cy = clampedY + clampedD / 2;
        if (r.type === "bedroom" || (r.furniture || []).includes("bed") || (r.furniture || []).includes("charpai")) {
          ctx.strokeRect(cx - 18, cy - 13, 36, 26);
          ctx.strokeRect(cx - 16, cy - 10, 9, 8);
          ctx.strokeRect(cx - 16, cy + 2, 9, 8);
        } else if (r.type === "living") {
          ctx.strokeRect(cx - 20, cy - 12, 10, 24);
          ctx.strokeRect(cx - 4, cy - 6, 12, 12);
        } else if (r.type === "kitchen") {
          ctx.strokeRect(clampedX + 6, clampedY + 6, clampedW * 0.65, 11);
          ctx.strokeRect(cx - 10, cy + 2, 20, 10);
        }

        // Room label & dimension
        ctx.fillStyle = "#182218";
        ctx.font = "700 8.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(r.name || r.type).toUpperCase(), cx, cy + (r.type === "courtyard" ? 0 : 22));
        ctx.font = "500 8px Inter, sans-serif";
        ctx.fillStyle = "#5A6557";
        ctx.fillText(`${r.widthM}m × ${r.depthM}m`, cx, cy + 32);
        ctx.textAlign = "left";
      }
    } else {
      ctx.strokeStyle = "#252B25";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ox + 6, oy + pxH * 0.5);
      ctx.lineTo(ox + pxW - 6, oy + pxH * 0.5);
      ctx.moveTo(ox + pxW * 0.5, oy + 6);
      ctx.lineTo(ox + pxW * 0.5, oy + pxH - 6);
      ctx.stroke();
    }

    // Dimension Strings on All 4 Sides
    _drawDimString(ctx, ox, oy - 22, ox + pxW, oy - 22, `${L.toFixed(2)} m`);
    _drawDimString(ctx, ox, oy + pxH + 54, ox + pxW, oy + pxH + 54, `${L.toFixed(2)} m`);
    _drawDimStringV(ctx, ox - 24, oy, ox - 24, oy + pxH, `${Wd.toFixed(2)} m`);
    _drawDimStringV(ctx, ox + pxW + 24, oy, ox + pxW + 24, oy + pxH, `${Wd.toFixed(2)} m`);

    // Section Cut Arrows (A-A, B-B)
    ctx.fillStyle = "#1B201B";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.fillText("A", ox + pxW * 0.34, oy - 36);
    ctx.fillText("A", ox + pxW * 0.34, oy + pxH + 72);
    ctx.fillText("B", ox - 42, oy + pxH * 0.48);
    ctx.fillText("B", ox + pxW + 38, oy + pxH * 0.48);

    // Left-Side Technical Leader Callouts
    _drawLeaderCallout(
      ctx,
      ox + 28,
      oy + 10,
      36,
      96,
      spec.typology === "katcha" ? "COMPACTED EARTH PLINTH" : "REVERSED GRADIENT FOUNDATION",
      "left"
    );
    _drawLeaderCallout(
      ctx,
      ox + pxW - 14,
      oy + 14,
      430,
      96,
      spec.rooftop_garden ? "EXTENSIVE GREEN ROOF" : "PASSIVE THERMAL OVERHANG",
      "left"
    );
    _drawLeaderCallout(
      ctx,
      ox + pxW * 0.72,
      oy + pxH - 8,
      405,
      646,
      `${spec.materials.blocks.replaceAll("_", " ").toUpperCase()} + ${spec.materials.cement.toUpperCase()}`,
      "left"
    );
    _drawLeaderCallout(
      ctx,
      ox + pxW * 0.28,
      oy + pxH + 20,
      36,
      646,
      "ZERO-EMISSIONS COMPRESSED SLAB",
      "left"
    );

    // ---------------- RIGHT SIDE: ISOMETRIC 3D CUTAWAY & CALLOUTS ----------------
    const isoImgUrl = window.captureIsometricBoardSnapshot ? window.captureIsometricBoardSnapshot() : null;
    const renderRightPanel = (imgEl) => {
      const rx = 656;
      const ry = 135;
      const rw = 588;
      const rh = 445;

      // Soft architectural watercolor ground wash behind isometric view
      const grad = ctx.createRadialGradient(rx + rw * 0.5, ry + rh * 0.58, 30, rx + rw * 0.5, ry + rh * 0.55, 290);
      grad.addColorStop(0, "rgba(182, 204, 158, 0.38)");
      grad.addColorStop(1, "rgba(245, 243, 236, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(rx, ry, rw, rh);

      if (imgEl) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(rx + 18, ry + 18, rw - 36, rh - 36, 12);
        ctx.clip();
        ctx.drawImage(imgEl, rx + 18, ry + 18, rw - 36, rh - 36);
        ctx.restore();
        ctx.strokeStyle = "#2E382D";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(rx + 18, ry + 18, rw - 36, rh - 36, 12);
        ctx.stroke();
      }

      const audit = analysis?.sustainability_audit || {};
      const solarKw = audit.solar_pv?.recommended_kw;
      const sumpL = audit.rainwater_harvesting?.recommended_sump_litres;
      const costText = analysis?.cost?.total ? `INR ${Math.round(analysis.cost.total).toLocaleString("en-IN")}` : "—";
      const ecoScore = audit.sustainability_score ?? "—";

      // Right-Side Technical Leader Callouts
      _drawLeaderCallout(
        ctx,
        rx + 170,
        ry + 90,
        660,
        94,
        `ARCH SYSTEM: ${(spec.architectural_style || "Modern").toUpperCase()}`,
        "left"
      );
      _drawLeaderCallout(
        ctx,
        rx + 410,
        ry + 85,
        980,
        94,
        spec.solar_pv && solarKw ? `SOLAR ARRAYS (${solarKw} kWp)` : `ROOF: ${(spec.roof_type || "Standard").toUpperCase()}`,
        "left"
      );
      _drawLeaderCallout(
        ctx,
        rx + 95,
        ry + 250,
        650,
        598,
        `GLAZING: ${spec.materials.glass.replaceAll("_", " ").toUpperCase()}`,
        "left"
      );
      _drawLeaderCallout(
        ctx,
        rx + 470,
        ry + 260,
        965,
        598,
        spec.rainwater_harvesting && sumpL ? `RWH SUMP: ${sumpL.toLocaleString("en-IN")} L` : `STEEL: ${spec.materials.steel.replaceAll("_", " ").toUpperCase()}`,
        "left"
      );

      // Bottom italic architectural caption
      ctx.fillStyle = "#333D32";
      ctx.font = "italic 12px Georgia, serif";
      ctx.fillText(
        `"${spec.floors}-storey ${spec.architectural_style || "Modern"} residence (${L}m × ${Wd}m) · Est. Civil Cost ${costText} · Eco Score ${ecoScore}/100."`,
        660,
        668
      );
    };

    if (isoImgUrl) {
      const img = new Image();
      img.onload = () => renderRightPanel(img);
      img.src = isoImgUrl;
    } else {
      renderRightPanel(null);
    }
  }

  function _drawDimString(ctx, x1, y1, x2, y2, label) {
    ctx.strokeStyle = "#5A6557";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.moveTo(x1, y1 - 5);
    ctx.lineTo(x1, y1 + 5);
    ctx.moveTo(x2, y2 - 5);
    ctx.lineTo(x2, y2 + 5);
    ctx.stroke();

    ctx.fillStyle = "#F5F3EC";
    const mid = (x1 + x2) / 2;
    ctx.fillRect(mid - 24, y1 - 7, 48, 14);
    ctx.fillStyle = "#182218";
    ctx.font = "600 9px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, mid, y1 + 3);
    ctx.textAlign = "left";
  }

  function _drawDimStringV(ctx, x1, y1, x2, y2, label) {
    ctx.strokeStyle = "#5A6557";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.moveTo(x1 - 5, y1);
    ctx.lineTo(x1 + 5, y1);
    ctx.moveTo(x2 - 5, y2);
    ctx.lineTo(x2 + 5, y2);
    ctx.stroke();

    ctx.save();
    ctx.translate(x1, (y1 + y2) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#F5F3EC";
    ctx.fillRect(-22, -7, 44, 14);
    ctx.fillStyle = "#182218";
    ctx.font = "600 9px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, 0, 3);
    ctx.restore();
  }

  function _drawLeaderCallout(ctx, targetX, targetY, labelX, labelY, text) {
    ctx.strokeStyle = "#2E382D";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(targetX, targetY);
    ctx.lineTo(labelX + 40, labelY + 5);
    ctx.stroke();

    ctx.fillStyle = "#182218";
    ctx.beginPath();
    ctx.arc(targetX, targetY, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "700 8.8px Inter, sans-serif";
    ctx.fillStyle = "#182218";
    ctx.fillText(text, labelX, labelY);
  }

  return {
    buildDynamicBoardPrompt,
    renderBoardToCanvas,
  };
})();
