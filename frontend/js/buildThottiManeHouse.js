/**
 * ECOBUILD AI — Authentic South Indian Thotti Mane (Courtyard House) Three.js PBR Builder
 * Matches Reference Architecture:
 *  1. Aerial Roof: 4-way hipped Mangalore-tiled roof sloping inward to a square open sky-well + front gable portico
 *  2. Central Thotti Courtyard: Sunken stone-rimmed reflective water basin + tiered brass urn + tropical banana palm
 *  3. Colonnade & Gallery: Carved capital pillars, scalloped archway, terracotta tile walkways, & upper wooden balustrade
 *  4. Symmetrical Floorplan: Protruding Entry Portico + Front Porches, Foyer, Central Courtyard, Kitchen/Dining, 3 Bedrooms, & Rear Lanai
 */

import * as THREE from '/assets/three/three.module.js';

export function buildThottiManeHouse(viewer, spec) {
  const { houseGroup, materials } = viewer;
  houseGroup.clear();
  viewer.interiorLights = [];

  const W = Math.max(12, Math.min(18, Number(spec.lengthM ?? spec.length) || 14.5));
  const D = Math.max(12, Math.min(18, Number(spec.widthM ?? spec.width) || 14.5));
  const floors = Math.max(1, Math.min(2, Number(spec.floors) || 2));
  viewer.state.floors = floors;
  const wallH = 3.1;
  const plinthH = 0.55;

  // Authentic Heritage PBR Materials
  const sandstoneColMat = new THREE.MeshStandardMaterial({
    color: 0xc89a74,
    bumpMap: materials.stucco.bumpMap,
    bumpScale: 0.02,
    roughness: 0.72,
  });
  const terracottaWallMat = new THREE.MeshStandardMaterial({
    color: 0xb85d3b,
    bumpMap: materials.stucco.bumpMap,
    bumpScale: 0.025,
    roughness: 0.82,
  });
  const courtyardTileMat = new THREE.MeshStandardMaterial({
    color: 0x8f4632,
    bumpMap: materials.stone.bumpMap,
    bumpScale: 0.02,
    roughness: 0.45,
    metalness: 0.06,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0x454340,
    roughness: 0.4,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a845,
    roughness: 0.22,
    metalness: 0.9,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4732,
    roughness: 0.06,
    metalness: 0.1,
    reflectivity: 0.95,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });

  // =========================================================================
  // 1. RAISED STONE PLINTH & SYMMETRICAL PORCH / ENTRY FOOTPRINT
  // =========================================================================
  const porchDepth = 1.65;
  const entryWidth = 2.8;
  const entryProj = 2.1;

  // Main Plinth
  const mainPlinth = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.4, plinthH, D + 0.4),
    materials.stone
  );
  mainPlinth.position.y = plinthH / 2;
  mainPlinth.castShadow = true;
  mainPlinth.receiveShadow = true;
  houseGroup.add(mainPlinth);

  // Protruding Front Entry Portico Plinth
  const entryPlinth = new THREE.Mesh(
    new THREE.BoxGeometry(entryWidth + 0.4, plinthH, entryProj),
    materials.stone
  );
  entryPlinth.position.set(0, plinthH / 2, D / 2 + entryProj / 2);
  entryPlinth.castShadow = true;
  entryPlinth.receiveShadow = true;
  houseGroup.add(entryPlinth);

  // Front Entrance Steps
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(entryWidth, 0.16, 0.42),
      graniteMat
    );
    step.position.set(0, 0.08 + s * 0.16, D / 2 + entryProj + 0.95 - s * 0.38);
    step.castShadow = true;
    step.receiveShadow = true;
    houseGroup.add(step);
  }

  // Interlocking Grey Paver Courtyard Apron in Front
  const frontPaver = new THREE.Mesh(
    new THREE.BoxGeometry(W + 2.5, 0.06, 4.5),
    materials.stone
  );
  frontPaver.position.set(0, 0.03, D / 2 + 3.4);
  frontPaver.receiveShadow = true;
  houseGroup.add(frontPaver);

  const floorY = plinthH + 0.04;
  const tiledFloor = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.36, 0.08, D + 0.36),
    courtyardTileMat
  );
  tiledFloor.position.y = plinthH + 0.02;
  tiledFloor.receiveShadow = true;
  houseGroup.add(tiledFloor);

  // =========================================================================
  // 2. SUNKEN THOTTI WATER BASIN, BRASS FOUNTAIN URN & TROPICAL BANANA PALM
  // =========================================================================
  const courtW = W * 0.34;
  const courtD = D * 0.34;
  const basinW = courtW * 0.56;
  const basinD = courtD * 0.56;

  // Raised Walkways framing the Sunken Courtyard Perimeter
  const stepRimH = 0.18;
  const rimT = 0.28;
  [
    [0, -basinD / 2 - rimT / 2, basinW + rimT * 2, rimT],
    [0, basinD / 2 + rimT / 2, basinW + rimT * 2, rimT],
    [-basinW / 2 - rimT / 2, 0, rimT, basinD],
    [basinW / 2 + rimT / 2, 0, rimT, basinD],
  ].forEach(([rx, rz, rw, rd]) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(rw, stepRimH, rd), graniteMat);
    curb.position.set(rx, floorY + stepRimH / 2, rz);
    curb.castShadow = true;
    curb.receiveShadow = true;
    houseGroup.add(curb);
  });

  // Reflective Emerald-Green Rainwater Pool inside Thotti Basin
  const waterPool = new THREE.Mesh(
    new THREE.BoxGeometry(basinW, 0.08, basinD),
    waterMat
  );
  waterPool.position.set(0, floorY + 0.06, 0);
  waterPool.receiveShadow = true;
  houseGroup.add(waterPool);

  // Tiered Brass Urn Fountain in Center of Water Basin
  const urnGroup = new THREE.Group();
  const urnBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.28, 20), brassMat);
  urnBase.position.y = floorY + 0.2;
  const urnMid = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), brassMat);
  urnMid.scale.set(1, 0.55, 1);
  urnMid.position.y = floorY + 0.38;
  const urnTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.26, 16), brassMat);
  urnTop.position.y = floorY + 0.62;
  urnGroup.add(urnBase, urnMid, urnTop);
  urnGroup.castShadow = true;
  houseGroup.add(urnGroup);

  // Small Brass Pot & Glowing Floor Lantern on Courtyard Corner
  const cornerUrn = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), brassMat);
  cornerUrn.position.set(-courtW * 0.38, floorY + 0.22, courtD * 0.36);
  const lanternTop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.18, 12), materials.warmGlow);
  lanternTop.position.set(-courtW * 0.38, floorY + 0.46, courtD * 0.36);
  houseGroup.add(cornerUrn, lanternTop);

  // Lush Tropical Banana / Traveller's Palm in Courtyard Corner
  houseGroup.add(createCourtyardBananaPalm(-courtW * 0.34, -courtD * 0.32, floorY, materials));

  // =========================================================================
  // 3. CLASSICAL COLONNADE PILLARS, SCALLOPED ARCH & UPPER GALLERY BALUSTRADE
  // =========================================================================
  const colX = courtW / 2 + 0.25;
  const colZ = courtD / 2 + 0.25;

  // Ground & Upper Floor Carved Sandstone Pillars around the Courtyard Well
  for (let f = 0; f < floors; f++) {
    const levelY = floorY + f * wallH;
    const pillarPositions = [
      [-colX, -colZ], [0, -colZ], [colX, -colZ],
      [-colX, 0], [colX, 0],
      [-colX, colZ], [0, colZ], [colX, colZ],
    ];
    pillarPositions.forEach(([px, pz]) => {
      houseGroup.add(createCarvedSandstonePillar(px, levelY, pz, wallH, sandstoneColMat));
    });

    // Timber Entablature Beam & Ceiling Rafters over Courtyard Verandah
    const beamY = levelY + wallH - 0.14;
    [
      [0, beamY, -colZ, colX * 2 + 0.4, 0.24, 0.26],
      [0, beamY, colZ, colX * 2 + 0.4, 0.24, 0.26],
      [-colX, beamY, 0, 0.26, 0.24, colZ * 2 + 0.4],
      [colX, beamY, 0, 0.26, 0.24, colZ * 2 + 0.4],
    ].forEach(([bx, by, bz, bw, bh, bd]) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), materials.wood);
      beam.position.set(bx, by, bz);
      beam.castShadow = true;
      houseGroup.add(beam);
    });
  }

  // Second-Floor Carved Wooden Balustrade & Gallery Slab (if 2 floors)
  if (floors === 2) {
    const galleryY = floorY + wallH;
    const galSlabDepth = (D - courtD) / 2;
    const galSlabWidth = (W - courtW) / 2;
    [
      [0, -(courtD / 2 + galSlabDepth / 2), W, galSlabDepth],
      [0, courtD / 2 + galSlabDepth / 2, W, galSlabDepth],
      [-(courtW / 2 + galSlabWidth / 2), 0, galSlabWidth, courtD],
      [courtW / 2 + galSlabWidth / 2, 0, galSlabWidth, courtD],
    ].forEach(([gx, gz, gw, gd]) => {
      const gSlab = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.2, gd), materials.wood);
      gSlab.position.set(gx, galleryY, gz);
      gSlab.castShadow = true;
      gSlab.receiveShadow = true;
      houseGroup.add(gSlab);
    });

    // Carved Balustrade Railings facing Courtyard
    [
      [0, -colZ, colX * 2, 0.12],
      [0, colZ, colX * 2, 0.12],
      [-colX, 0, 0.12, colZ * 2],
      [colX, 0, 0.12, colZ * 2],
    ].forEach(([rx, rz, rw, rd]) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.85, rd), sandstoneColMat);
      rail.position.set(rx, galleryY + 0.48, rz);
      rail.castShadow = true;
      houseGroup.add(rail);
    });
  }

  // Warm Sconce Lights around Terracotta Courtyard Walls
  const courtMainLight = new THREE.PointLight(0xffaa4c, 2.4, 20, 1.4);
  courtMainLight.position.set(0, floorY + 2.6, 0);
  houseGroup.add(courtMainLight);
  viewer.interiorLights.push(courtMainLight);

  [
    [-colX - 1.2, -colZ + 0.5],
    [colX + 1.2, -colZ + 0.5],
    [-colX - 1.2, colZ - 0.5],
    [colX + 1.2, colZ - 0.5],
  ].forEach(([sx, sz]) => {
    const sconceGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), materials.warmGlow);
    sconceGlow.position.set(sx, floorY + 1.85, sz);
    const sLight = new THREE.PointLight(0xff9933, 1.1, 7, 1.6);
    sLight.position.set(sx, floorY + 1.85, sz);
    houseGroup.add(sconceGlow, sLight);
    viewer.interiorLights.push(sLight);
  });

  // =========================================================================
  // 4. EXTERIOR TERRACOTTA WALLS, FRONT PORCHES, REAR LANAI & ROOM INTERIORS
  // =========================================================================
  const totalH = wallH * floors;
  const wallT = 0.28;
  const frontWallZ = D / 2 - porchDepth;
  const rearWallZ = -D / 2 + 1.4; // Rear Lanai Verandah

  // Left & Right Exterior Terracotta Brick/Plaster Walls
  const leftExt = new THREE.Mesh(new THREE.BoxGeometry(wallT, totalH, D - porchDepth), terracottaWallMat);
  leftExt.position.set(-W / 2 + wallT / 2, floorY + totalH / 2, -porchDepth / 2);
  leftExt.castShadow = true;
  leftExt.receiveShadow = true;
  houseGroup.add(leftExt);

  const rightExt = new THREE.Mesh(new THREE.BoxGeometry(wallT, totalH, D - porchDepth), terracottaWallMat);
  rightExt.position.set(W / 2 - wallT / 2, floorY + totalH / 2, -porchDepth / 2);
  rightExt.castShadow = true;
  rightExt.userData.isCutawayTarget = true;
  houseGroup.add(rightExt);

  // Rear Wall separating Interior Wings from Garden Lanai
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(W, totalH, wallT), terracottaWallMat);
  rearWall.position.set(0, floorY + totalH / 2, rearWallZ);
  rearWall.castShadow = true;
  houseGroup.add(rearWall);

  // Front Wall with Carved Rosewood Main Entrance Door (Cutaway Target)
  const frontWallGroup = new THREE.Group();
  frontWallGroup.userData.isCutawayTarget = true;

  const sideWallW = (W - 1.8) / 2;
  [-W / 2 + sideWallW / 2, W / 2 - sideWallW / 2].forEach((fx) => {
    const fw = new THREE.Mesh(new THREE.BoxGeometry(sideWallW, totalH, wallT), terracottaWallMat);
    fw.position.set(fx, floorY + totalH / 2, frontWallZ);
    fw.castShadow = true;
    frontWallGroup.add(fw);
  });

  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(1.8, totalH - 2.35, wallT), terracottaWallMat);
  doorHeader.position.set(0, floorY + 2.35 + (totalH - 2.35) / 2, frontWallZ);
  const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.3, 0.1), materials.wood);
  mainDoor.position.set(0, floorY + 1.15, frontWallZ);
  mainDoor.castShadow = true;
  frontWallGroup.add(doorHeader, mainDoor);
  houseGroup.add(frontWallGroup);

  // Front Porch Pillars & Protruding Entry Portico Columns
  [-W / 2 + 0.35, -W * 0.25, -entryWidth / 2, entryWidth / 2, W * 0.25, W / 2 - 0.35].forEach((px) => {
    houseGroup.add(createCarvedSandstonePillar(px, floorY, D / 2 - 0.22, wallH, sandstoneColMat));
  });
  [-entryWidth / 2 + 0.15, entryWidth / 2 - 0.15].forEach((ex) => {
    houseGroup.add(createCarvedSandstonePillar(ex, floorY, D / 2 + entryProj - 0.2, wallH, sandstoneColMat));
  });

  // Interior Wing Rooms (Kitchen/Dining Left, Master Suite Right, Front Bedrooms)
  const diningTable = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.76, 2.2), materials.wood);
  diningTable.position.set(-W / 2 + 1.8, floorY + 0.38, -1.6);
  diningTable.castShadow = true;

  const kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.86, 2.8), graniteMat);
  kitchenCounter.position.set(-W / 2 + 0.65, floorY + 0.43, 0.8);

  const masterBed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 1.85), materials.wood);
  masterBed.position.set(W / 2 - 1.6, floorY + 0.21, -1.5);
  masterBed.castShadow = true;

  const bed2 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.42, 1.65), materials.wood);
  bed2.position.set(-W / 2 + 1.6, floorY + 0.21, frontWallZ - 1.4);

  const bed3 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.42, 1.65), materials.wood);
  bed3.position.set(W / 2 - 1.6, floorY + 0.21, frontWallZ - 1.4);

  houseGroup.add(diningTable, kitchenCounter, masterBed, bed2, bed3);

  // =========================================================================
  // 5. FOUR-SIDED INWARD-SLOPING MANGALORE HIP ROOF + FRONT GABLE PORTICO
  // =========================================================================
  const roofBaseY = floorY + totalH;
  viewer.roofGroup = new THREE.Group();
  viewer.roofGroup.name = 'roof_system';

  const overhang = 0.65;
  const outerW = W + overhang * 2;
  const outerD = D + overhang * 2;
  const wellW = courtW + 0.4;
  const wellD = courtD + 0.4;
  const roofRise = 1.65;

  // Build 4 Trapezoidal Hip Roof Slopes converging INWARD to the open central sky-well
  const buildHipSlope = (wBottom, wTop, slopeRun, rise, pos, rotY) => {
    const slopeLen = Math.hypot(slopeRun, rise);
    const tilt = Math.atan2(rise, slopeRun);

    const shape = new THREE.Shape();
    shape.moveTo(-wBottom / 2, 0);
    shape.lineTo(wBottom / 2, 0);
    shape.lineTo(wTop / 2, slopeLen);
    shape.lineTo(-wTop / 2, slopeLen);
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
    const mesh = new THREE.Mesh(geom, materials.terracotta);
    mesh.position.set(...pos);
    mesh.rotation.y = rotY;
    mesh.rotateX(-(Math.PI / 2 - tilt));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const runZ = (outerD - wellD) / 2;
  const runX = (outerW - wellW) / 2;

  // Back, Front, Left, Right Hipped Mangalore Roof Slopes
  viewer.roofGroup.add(
    buildHipSlope(outerW, wellW, runZ, roofRise, [0, roofBaseY, -outerD / 2], Math.PI),
    buildHipSlope(outerW, wellW, runZ, roofRise, [0, roofBaseY, outerD / 2], 0),
    buildHipSlope(outerD, wellD, runX, roofRise, [-outerW / 2, roofBaseY, 0], -Math.PI / 2),
    buildHipSlope(outerD, wellD, runX, roofRise, [outerW / 2, roofBaseY, 0], Math.PI / 2)
  );

  // Protruding Front Entry Gable Portico Roof
  const porticoRoofH = 0.95;
  const porticoSlope = Math.hypot(entryWidth / 2 + 0.35, porticoRoofH);
  const porticoAngle = Math.atan2(entryWidth / 2 + 0.35, porticoRoofH);
  [-1, 1].forEach((side) => {
    const pSlab = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, porticoSlope, entryProj + 0.6),
      materials.terracotta
    );
    pSlab.position.set(
      side * (entryWidth / 4 + 0.1),
      floorY + wallH + porticoRoofH / 2 - 0.05,
      D / 2 + entryProj / 2 + 0.1
    );
    pSlab.rotation.z = side * porticoAngle;
    pSlab.castShadow = true;
    viewer.roofGroup.add(pSlab);
  });

  // Hollow Open Courtyard Sky-Well Timber Collar Frame
  const collarT = 0.22;
  [
    [0, -wellD / 2, wellW + collarT * 2, collarT],
    [0, wellD / 2, wellW + collarT * 2, collarT],
    [-wellW / 2, 0, collarT, wellD],
    [wellW / 2, 0, collarT, wellD],
  ].forEach(([cx, cz, cw, cd]) => {
    const collarBeam = new THREE.Mesh(
      new THREE.BoxGeometry(cw, 0.22, cd),
      materials.wood
    );
    collarBeam.position.set(cx, roofBaseY + roofRise, cz);
    collarBeam.castShadow = true;
    viewer.roofGroup.add(collarBeam);
  });

  viewer.roofGroup.visible = !viewer.state.roofHidden && viewer.state.viewMode !== 'floorplan';
  houseGroup.add(viewer.roofGroup);

  if (spec.rainwater_harvesting && typeof viewer.buildRainwaterUnit === 'function') {
    viewer.buildRainwaterUnit(W / 2 + 0.9, -D * 0.25);
  }
  if (typeof viewer._applyCutawayVisibility === 'function') {
    viewer._applyCutawayVisibility();
  }
}

// ---------------- HELPER: CARVED SANDSTONE / TERRACOTTA PILLAR ----------------

function createCarvedSandstonePillar(x, baseY, z, height, colMat) {
  const g = new THREE.Group();
  g.position.set(x, baseY, z);

  // Stepped Square Plinth Base
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), colMat);
  base1.position.y = 0.09;
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.16, 16), colMat);
  base2.position.y = 0.26;

  // Tapered Classical Column Shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.16, height - 0.72, 18),
    colMat
  );
  shaft.position.y = height / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  // Flared Lotus / Carved Capital (Bodigai)
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 16), colMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.y = height - 0.36;

  const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.24, 16), colMat);
  capital.position.y = height - 0.22;
  capital.castShadow = true;

  const abacus = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.48), colMat);
  abacus.position.y = height - 0.06;

  g.add(base1, base2, shaft, neckRing, capital, abacus);
  return g;
}

// ---------------- HELPER: COURTYARD TROPICAL BANANA / PALM ----------------

function createCourtyardBananaPalm(x, z, floorY, materials) {
  const palm = new THREE.Group();
  palm.position.set(x, floorY, z);

  // Terracotta Ribbed Planter Pot
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.36, 16),
    materials.terracotta
  );
  pot.position.y = 0.18;
  pot.castShadow = true;

  // Slender Ringed Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 2.4, 12),
    new THREE.MeshStandardMaterial({ color: 0x6b7048, roughness: 0.85 })
  );
  trunk.position.y = 1.4;
  trunk.castShadow = true;
  palm.add(pot, trunk);

  // Broad Lush Green Banana / Traveller's Palm Leaves
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x4ca626,
    emissive: 0x163808,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });

  const angles = [-0.65, -0.32, 0, 0.32, 0.65];
  angles.forEach((ang, idx) => {
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 1.55), leafMat);
    frond.position.set(Math.sin(ang) * 0.55, 2.65 + (2 - Math.abs(idx - 2)) * 0.18, Math.cos(ang) * 0.35);
    frond.rotation.y = ang;
    frond.rotation.x = -0.38;
    frond.castShadow = true;
    palm.add(frond);
  });

  return palm;
}
