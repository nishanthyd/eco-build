/**
 * ECOBUILD AI — Typology 3/3: Hyper-Realistic A-Frame / Gable Timber Eco-Cabin
 * Features:
 *  - Elevated Stone Pier & Timber Deck Foundation with Cantilevered Front Porch & Glass Railings
 *  - Heavy Exposed Glulam Cedar A-Frame Structural Ribs & Ridge Beam
 *  - Full-Height Floor-to-Ceiling Mullioned Glass Front Gable Wall (Zero Z-Fighting)
 *  - Two-Level Interior: Ground Living Lounge + Hearth + Mezzanine Loft Bedroom with Railing
 *  - Standing-Seam Dark Architectural Metal Roof with Integrated Angled Solar PV Array
 */

import * as THREE from '/assets/three/three.module.js';

export function buildAFrameHouse(viewer, spec) {
  const { houseGroup, materials } = viewer;
  houseGroup.clear();
  viewer.interiorLights = [];
  viewer.state.floors = 2;

  const W = Math.max(7.5, Math.min(13, Number(spec.lengthM ?? spec.length) || 9.0));
  const D = Math.max(8.5, Math.min(15, Number(spec.widthM ?? spec.width) || 11.0));
  const apexH = 6.4;
  const plinthH = 0.55;
  const glassMat = viewer._resolveGlassMaterial
    ? viewer._resolveGlassMaterial(spec)
    : (materials.glassDouble || materials.glassSingle);

  // Custom Cabin Materials
  const standingSeamMat = new THREE.MeshStandardMaterial({
    color: 0x262b30,
    roughness: 0.34,
    metalness: 0.78,
  });
  const cedarCeilingMat = new THREE.MeshStandardMaterial({
    color: 0x9c643b,
    bumpMap: materials.wood.bumpMap,
    bumpScale: 0.02,
    roughness: 0.62,
  });
  const hearthSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d1f,
    roughness: 0.4,
    metalness: 0.85,
  });

  // =========================================================================
  // 1. STONE PIER FOUNDATION & CANTILEVERED TIMBER DECK
  // =========================================================================
  const deckDepth = 2.1;
  const cabinD = D - deckDepth;
  const cabinCenterZ = -deckDepth / 2;

  // Stone Foundation Piers & Main Deck Slab
  const deckSlab = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.6, 0.24, D + 0.6),
    materials.wood
  );
  deckSlab.position.set(0, plinthH, 0);
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  houseGroup.add(deckSlab);

  // Support Stone Piers beneath Deck
  [-W / 2, 0, W / 2].forEach((px) => {
    [-D / 2, 0, D / 2].forEach((pz) => {
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, plinthH, 0.48),
        materials.stone
      );
      pier.position.set(px, plinthH / 2, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      houseGroup.add(pier);
    });
  });

  // Front Timber Deck Steps
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.14, 0.38),
      materials.wood
    );
    step.position.set(0, 0.08 + s * 0.15, D / 2 + 1.05 - s * 0.36);
    step.castShadow = true;
    step.receiveShadow = true;
    houseGroup.add(step);
  }

  // Front Deck Glass & Cedar Balustrade
  const deckRailZ = D / 2 + 0.18;
  [-W * 0.31, W * 0.31].forEach((rx) => {
    const glassRail = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.36, 0.92, 0.04),
      glassMat
    );
    glassRail.position.set(rx, plinthH + 0.56, deckRailZ);
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.38, 0.07, 0.09),
      materials.wood
    );
    topCap.position.set(rx, plinthH + 1.04, deckRailZ);
    topCap.castShadow = true;
    houseGroup.add(glassRail, topCap);
  });

  const floorY = plinthH + 0.13;

  // =========================================================================
  // 2. EXPOSED GLULAM CEDAR A-FRAME TRUSS RIBS & ROOF PLANES
  // =========================================================================
  const halfW = W / 2;
  const slopeLen = Math.hypot(halfW + 0.45, apexH + 0.35);
  const slopeAngle = Math.atan2(halfW, apexH);

  // Heavy Glulam Cedar A-Frame Structural Ribs spaced along cabin depth
  const numRibs = 5;
  for (let i = 0; i < numRibs; i++) {
    const rz = cabinCenterZ - cabinD / 2 + 0.25 + (i * (cabinD - 0.5)) / (numRibs - 1);

    // Left & Right Diagonal Timber Rafters
    [-1, 1].forEach((side) => {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, slopeLen, 0.22),
        materials.wood
      );
      rib.position.set(
        side * (halfW / 2),
        floorY + apexH / 2 - 0.1,
        rz
      );
      rib.rotation.z = side * slopeAngle;
      rib.castShadow = true;
      houseGroup.add(rib);
    });
  }

  // Heavy Timber Ridge Beam at Apex
  const ridgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.32, cabinD + 1.2),
    materials.wood
  );
  ridgeBeam.position.set(0, floorY + apexH - 0.12, cabinCenterZ + 0.25);
  ridgeBeam.castShadow = true;
  houseGroup.add(ridgeBeam);

  // Roof System (Toggleable with Roof Button)
  viewer.roofGroup = new THREE.Group();
  viewer.roofGroup.name = 'roof_system';

  [-1, 1].forEach((side) => {
    // Exterior Standing-Seam Dark Metal Roof Panel
    const roofPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, slopeLen + 0.35, cabinD + 1.15),
      standingSeamMat
    );
    roofPanel.position.set(
      side * (halfW / 2 + 0.12),
      floorY + apexH / 2 + 0.02,
      cabinCenterZ + 0.22
    );
    roofPanel.rotation.z = side * slopeAngle;
    roofPanel.castShadow = true;
    roofPanel.receiveShadow = true;
    // Allow right roof slope to hide in Cutaway mode so interior loft is visible
    if (side === 1) roofPanel.userData.isCutawayTarget = true;

    // Warm Cedar Tongue-and-Groove Interior Ceiling Lining
    const innerCeiling = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, slopeLen - 0.1, cabinD + 0.8),
      cedarCeilingMat
    );
    innerCeiling.position.set(
      side * (halfW / 2 - 0.02),
      floorY + apexH / 2 - 0.04,
      cabinCenterZ + 0.1
    );
    innerCeiling.rotation.z = side * slopeAngle;
    if (side === 1) innerCeiling.userData.isCutawayTarget = true;

    viewer.roofGroup.add(roofPanel, innerCeiling);
  });

  // Integrated Solar PV Array mounted flush along Right Roof Slope
  const hasSolar = spec.solar_pv !== false && spec.hasSolar !== false;
  if (hasSolar) {
    const nx = Math.cos(slopeAngle);
    const ny = Math.sin(slopeAngle);
    [-1.05, 1.05].forEach((slopeOffset) => {
      const solarPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 1.65, cabinD * 0.72),
        materials.solarCell
      );
      solarPanel.position.set(
        halfW / 2 + 0.12 + nx * 0.14 - slopeOffset * Math.sin(slopeAngle),
        floorY + apexH / 2 + 0.02 + ny * 0.14 + slopeOffset * Math.cos(slopeAngle),
        cabinCenterZ + 0.22
      );
      solarPanel.rotation.z = slopeAngle;
      solarPanel.castShadow = true;
      solarPanel.userData.isCutawayTarget = true;
      viewer.roofGroup.add(solarPanel);
    });
  }

  viewer.roofGroup.visible = !viewer.state.roofHidden && viewer.state.viewMode !== 'floorplan';
  houseGroup.add(viewer.roofGroup);

  // =========================================================================
  // 3. TRIANGULAR GABLE WALLS (REAR TIMBER WALL + FRONT FULL-HEIGHT GLASS)
  // =========================================================================
  const buildTriangularGableWall = (zPos, mat, isGlassWall) => {
    const shape = new THREE.Shape();
    shape.moveTo(-halfW + 0.1, 0);
    shape.lineTo(halfW - 0.1, 0);
    shape.lineTo(0, apexH - 0.15);
    shape.closePath();

    const geom = isGlassWall
      ? new THREE.ShapeGeometry(shape)
      : new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, floorY, zPos);
    if (!isGlassWall) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    return mesh;
  };

  // Back Timber-Clad Gable Wall
  const backGable = buildTriangularGableWall(
    cabinCenterZ - cabinD / 2,
    materials.wood,
    false
  );
  houseGroup.add(backGable);

  // Front Floor-to-Ceiling Glass Gable Wall + Dark Aluminum Mullions
  const frontGlassZ = cabinCenterZ + cabinD / 2;
  const frontGlass = buildTriangularGableWall(
    frontGlassZ,
    glassMat,
    true
  );
  frontGlass.userData.isCutawayTarget = true;
  houseGroup.add(frontGlass);

  // Architectural Mullion Grid on Front Glass Facade
  const mullionGroup = new THREE.Group();
  mullionGroup.userData.isCutawayTarget = true;

  // Horizontal Transom Beam at Loft Level
  const loftH = 2.85;
  const loftSpanW = W * (1 - loftH / apexH) - 0.2;
  const transom = new THREE.Mesh(
    new THREE.BoxGeometry(loftSpanW, 0.12, 0.14),
    materials.darkSteel
  );
  transom.position.set(0, floorY + loftH, frontGlassZ);
  mullionGroup.add(transom);

  // Vertical Mullions
  [-W * 0.22, 0, W * 0.22].forEach((mx) => {
    const maxColH = apexH * (1 - Math.abs(mx) / halfW) - 0.18;
    if (maxColH > 0.5) {
      const vBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, maxColH, 0.12),
        materials.darkSteel
      );
      vBar.position.set(mx, floorY + maxColH / 2, frontGlassZ);
      mullionGroup.add(vBar);
    }
  });
  houseGroup.add(mullionGroup);

  // =========================================================================
  // 4. TWO-LEVEL CABIN INTERIORS (LOUNGE + HEARTH + MEZZANINE LOFT BEDROOM)
  // =========================================================================
  // Mezzanine Sleeping Loft Slab (Rear Half of Upper Level)
  const loftDepth = cabinD * 0.52;
  const loftZ = cabinCenterZ - cabinD / 2 + loftDepth / 2 + 0.15;
  const loftSlab = new THREE.Mesh(
    new THREE.BoxGeometry(loftSpanW, 0.18, loftDepth),
    materials.wood
  );
  loftSlab.position.set(0, floorY + loftH, loftZ);
  loftSlab.castShadow = true;
  loftSlab.receiveShadow = true;
  houseGroup.add(loftSlab);

  // Mezzanine Glass Balustrade overlooking Double-Height Living Room
  const loftRail = new THREE.Mesh(
    new THREE.BoxGeometry(loftSpanW - 0.2, 0.85, 0.04),
    glassMat
  );
  loftRail.position.set(0, floorY + loftH + 0.5, loftZ + loftDepth / 2 - 0.06);
  const loftTopRail = new THREE.Mesh(
    new THREE.BoxGeometry(loftSpanW - 0.1, 0.06, 0.08),
    materials.wood
  );
  loftTopRail.position.set(0, floorY + loftH + 0.94, loftZ + loftDepth / 2 - 0.06);
  houseGroup.add(loftRail, loftTopRail);

  // Loft King Bed & Mattress
  const loftBed = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.32, 1.75),
    materials.wood
  );
  loftBed.position.set(0, floorY + loftH + 0.24, loftZ - 0.25);
  loftBed.castShadow = true;
  const loftMattress = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.22, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.9 })
  );
  loftMattress.position.set(0, floorY + loftH + 0.46, loftZ - 0.25);
  houseGroup.add(loftBed, loftMattress);

  // Ground Floor: Cozy Sectional Sofa + Suspended Matte-Black Wood Stove
  const sofa = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.42, 0.88),
    new THREE.MeshStandardMaterial({ color: 0x525e56, roughness: 0.85 })
  );
  sofa.position.set(-W * 0.16, floorY + 0.21, frontGlassZ - 1.55);
  sofa.castShadow = true;
  houseGroup.add(sofa);

  // Modern Cylindrical Wood-Burning Fireplace & Flue Pipe
  const stoveX = W * 0.22;
  const stoveZ = frontGlassZ - 1.35;
  const stoveBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.72, 16),
    hearthSteelMat
  );
  stoveBody.position.set(stoveX, floorY + 0.48, stoveZ);
  stoveBody.castShadow = true;

  const fireCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    materials.warmGlow
  );
  fireCore.position.set(stoveX - 0.18, floorY + 0.46, stoveZ);

  const fluePipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, apexH - 1.4, 12),
    hearthSteelMat
  );
  fluePipe.position.set(stoveX, floorY + (apexH - 1.4) / 2 + 0.7, stoveZ);
  houseGroup.add(stoveBody, fireCore, fluePipe);

  // Warm Interior Cabin Lights (Ground + Loft)
  const groundLight = new THREE.PointLight(0xffbd6b, 1.8, 14, 1.4);
  groundLight.position.set(0, floorY + 2.2, frontGlassZ - 1.6);
  const loftLight = new THREE.PointLight(0xffbd6b, 1.5, 11, 1.4);
  loftLight.position.set(0, floorY + loftH + 1.8, loftZ);
  houseGroup.add(groundLight, loftLight);
  viewer.interiorLights.push(groundLight, loftLight);

  if (spec.rainwater_harvesting && typeof viewer.buildRainwaterUnit === 'function') {
    viewer.buildRainwaterUnit(W / 2 + 0.9, -D * 0.25);
  }
  if (typeof viewer._applyCutawayVisibility === 'function') {
    viewer._applyCutawayVisibility();
  }
}
