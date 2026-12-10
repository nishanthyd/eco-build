/**
 * ECOBUILD AI — Typology 2/3: Hyper-Realistic Katcha Mud & Thatch Vernacular House
 * Features:
 *  - Raised Rammed-Earth Mud Plinth (Chabutra) with Hand-Finished Cow-Dung/Red-Clay Floor
 *  - Load-Bearing Cob / Adobe Mud-Plaster Walls with White Lime-Wash Window Borders
 *  - Natural Bamboo Verandah Posts & Roof Rafter Framing
 *  - Steep Overhanging Multi-Tiered Thatched Straw Roof with Bamboo Ridge Pole
 *  - Authentic Vernacular Interior: Woven Charpai Cots, Clay Chulha Stove, Stacked Matka Pots, & Warm Oil Lanterns
 */

import * as THREE from '/assets/three/three.module.js';

export function buildKatchaHouse(viewer, spec) {
  const { houseGroup, materials } = viewer;
  houseGroup.clear();
  viewer.interiorLights = [];
  viewer.state.floors = 1;

  const W = Math.max(7, Math.min(13, Number(spec.lengthM ?? spec.length) || 9.2));
  const D = Math.max(6, Math.min(11, Number(spec.widthM ?? spec.width) || 7.5));
  const wallH = 2.75;
  const plinthH = 0.42;

  // Custom Vernacular Materials
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0xb59b5c,
    roughness: 0.55,
    metalness: 0.04,
  });
  const earthenFloorMat = new THREE.MeshStandardMaterial({
    color: 0x6e563d,
    bumpMap: materials.mudPlaster.bumpMap,
    bumpScale: 0.035,
    roughness: 0.96,
  });
  const limeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xede6d6,
    roughness: 0.9,
  });
  const terracottaPotMat = new THREE.MeshStandardMaterial({
    color: 0xb55333,
    roughness: 0.68,
  });
  const juteRopeMat = new THREE.MeshStandardMaterial({
    color: 0xc8ad78,
    roughness: 0.95,
  });

  // =========================================================================
  // 1. RAISED EARTHEN PLINTH (CHABUTRA) & ENTRANCE STEP
  // =========================================================================
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.9, plinthH, D + 0.9),
    materials.mudPlaster
  );
  plinth.position.y = plinthH / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  houseGroup.add(plinth);

  const floorY = plinthH + 0.02;
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.85, 0.04, D + 0.85),
    earthenFloorMat
  );
  innerFloor.position.y = plinthH + 0.01;
  innerFloor.receiveShadow = true;
  houseGroup.add(innerFloor);

  // Two Mud Entrance Steps
  for (let s = 0; s < 2; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.16, 0.42),
      materials.mudPlaster
    );
    step.position.set(0, 0.08 + s * 0.15, D / 2 + 0.95 - s * 0.38);
    step.castShadow = true;
    step.receiveShadow = true;
    houseGroup.add(step);
  }

  // =========================================================================
  // 2. COB / ADOBE MUD WALLS, BAMBOO VERANDAH & LIME-WASH WINDOWS
  // =========================================================================
  const wallT = 0.34; // Thick insulating 340mm cob earth walls
  const porchDepth = 1.55;
  const frontWallZ = D / 2 - porchDepth;
  const roomD = D - porchDepth;

  // Back Mud Wall
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(W, wallH, wallT),
    materials.mudPlaster
  );
  backWall.position.set(0, floorY + wallH / 2, -D / 2 + wallT / 2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  houseGroup.add(backWall);

  // Left Mud Wall with White Lime-Washed Ventilation Window
  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(wallT, wallH, roomD),
    materials.mudPlaster
  );
  leftWall.position.set(-W / 2 + wallT / 2, floorY + wallH / 2, -porchDepth / 2);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  houseGroup.add(leftWall);
  addFolkWindow(houseGroup, -W / 2 - 0.01, floorY + 1.45, -porchDepth / 2, true, limeTrimMat, materials.wood);

  // Right Mud Wall (Cutaway Target)
  const rightWall = new THREE.Mesh(
    new THREE.BoxGeometry(wallT, wallH, roomD),
    materials.mudPlaster
  );
  rightWall.position.set(W / 2 - wallT / 2, floorY + wallH / 2, -porchDepth / 2);
  rightWall.castShadow = true;
  rightWall.userData.isCutawayTarget = true;
  houseGroup.add(rightWall);

  // Front Mud Wall with Wooden Doorway & Lime-Border Windows (Cutaway Target)
  const frontGroup = new THREE.Group();
  frontGroup.userData.isCutawayTarget = true;

  const sideSpan = (W - 1.25) / 2;
  [-W / 2 + sideSpan / 2, W / 2 - sideSpan / 2].forEach((fx) => {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(sideSpan, wallH, wallT), materials.mudPlaster);
    seg.position.set(fx, floorY + wallH / 2, frontWallZ);
    seg.castShadow = true;
    seg.receiveShadow = true;
    frontGroup.add(seg);
  });

  // Rustic Wooden Door Frame & Plank Door
  const doorLintel = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, wallH - 2.05, wallT),
    materials.mudPlaster
  );
  doorLintel.position.set(0, floorY + 2.05 + (wallH - 2.05) / 2, frontWallZ);
  const doorPlank = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 1.98, 0.08),
    materials.wood
  );
  doorPlank.position.set(0, floorY + 1.0, frontWallZ);
  doorPlank.castShadow = true;
  frontGroup.add(doorLintel, doorPlank);

  // Folk Windows flanking Front Door
  addFolkWindow(frontGroup, -W * 0.28, floorY + 1.45, frontWallZ + wallT / 2 + 0.01, false, limeTrimMat, materials.wood);
  addFolkWindow(frontGroup, W * 0.28, floorY + 1.45, frontWallZ + wallT / 2 + 0.01, false, limeTrimMat, materials.wood);

  houseGroup.add(frontGroup);

  // Front Verandah Bamboo Support Posts & Low Mud Sitting Bench
  [-W / 2 + 0.25, -W * 0.22, W * 0.22, W / 2 - 0.25].forEach((bx) => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, wallH, 10),
      bambooMat
    );
    post.position.set(bx, floorY + wallH / 2, D / 2 - 0.22);
    post.castShadow = true;
    houseGroup.add(post);
  });

  // Front Porch Mud Bench (Chabutra)
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.34, 0.42, 0.65),
    materials.mudPlaster
  );
  bench.position.set(-W * 0.28, floorY + 0.21, D / 2 - 0.85);
  bench.castShadow = true;
  bench.receiveShadow = true;
  houseGroup.add(bench);

  // =========================================================================
  // 3. VERNACULAR INTERIORS: CHARPAI COTS, CLAY CHULHA STOVE & MATKA POTS
  // =========================================================================
  // Interior Mud Partition Wall separating Living/Kitchen from Sleeping Chamber
  const partWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, wallH * 0.88, roomD * 0.68),
    materials.mudPlaster
  );
  partWall.position.set(0.3, floorY + (wallH * 0.88) / 2, -D / 2 + (roomD * 0.68) / 2 + 0.2);
  partWall.castShadow = true;
  houseGroup.add(partWall);

  // Left Room: Traditional Wooden & Woven Jute Charpai Cot
  const charpaiGroup = new THREE.Group();
  charpaiGroup.position.set(-W * 0.24, floorY, -D * 0.14);
  const cotFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 1.05), materials.wood);
  cotFrame.position.y = 0.42;
  cotFrame.castShadow = true;
  const cotMesh = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.04, 0.92), juteRopeMat);
  cotMesh.position.y = 0.45;
  charpaiGroup.add(cotFrame, cotMesh);
  [[-0.88, -0.46], [0.88, -0.46], [-0.88, 0.46], [0.88, 0.46]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.44, 8), materials.wood);
    leg.position.set(lx, 0.22, lz);
    charpaiGroup.add(leg);
  });
  houseGroup.add(charpaiGroup);

  // Right Room: Earthen Clay Chulha (Wood-Fired Stove) & Stacked Terracotta Matkas
  const chulhaBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.28, 0.65),
    materials.mudPlaster
  );
  chulhaBase.position.set(W * 0.27, floorY + 0.14, -D / 2 + 0.72);
  chulhaBase.castShadow = true;
  houseGroup.add(chulhaBase);

  // Glowing Ember Fire inside Chulha + Clay Cooking Handi
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), materials.warmGlow);
  ember.position.set(W * 0.27, floorY + 0.28, -D / 2 + 0.65);
  const handi = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), terracottaPotMat);
  handi.position.set(W * 0.27, floorY + 0.44, -D / 2 + 0.65);
  houseGroup.add(ember, handi);

  // Stacked Terracotta Water Pots (Matkas) in Kitchen Corner
  const potX = W / 2 - 0.75;
  const potZ = -D / 2 + 0.75;
  const pot1 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), terracottaPotMat);
  pot1.position.set(potX, floorY + 0.26, potZ);
  pot1.castShadow = true;
  const pot2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), terracottaPotMat);
  pot2.position.set(potX, floorY + 0.64, potZ);
  pot2.castShadow = true;
  houseGroup.add(pot1, pot2);

  // Warm Oil Lantern Light Inside
  const katchaLight = new THREE.PointLight(0xffb454, 1.85, 13, 1.5);
  katchaLight.position.set(-0.4, floorY + 2.1, -0.3);
  houseGroup.add(katchaLight);
  viewer.interiorLights.push(katchaLight);

  const lanternBulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), materials.warmGlow);
  lanternBulb.position.set(-0.4, floorY + 2.25, -0.3);
  houseGroup.add(lanternBulb);

  // =========================================================================
  // 4. OVERHANGING MULTI-TIERED THATCHED STRAW ROOF & BAMBOO RIDGE
  // =========================================================================
  const topY = floorY + wallH;
  viewer.roofGroup = new THREE.Group();
  viewer.roofGroup.name = 'roof_system';

  const overhang = 0.95;
  const roofW = W + overhang * 2;
  const roofD = D + overhang * 2;
  const peakH = 2.15;

  // Main Pitched Thatch Roof (4-sided Hip Thatch Pyramid)
  const mainThatch = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(roofW, roofD) * 0.76, peakH, 4),
    materials.thatch
  );
  mainThatch.position.y = topY + peakH / 2 - 0.18;
  mainThatch.rotation.y = Math.PI / 4;
  mainThatch.scale.set(roofW / Math.max(roofW, roofD), 1, roofD / Math.max(roofW, roofD));
  mainThatch.castShadow = true;
  mainThatch.receiveShadow = true;
  viewer.roofGroup.add(mainThatch);

  // Thick Thatch Eave Collar Layer for Realistic Layered Straw Depth
  const lowerThatch = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(roofW, roofD) * 0.78, peakH * 0.55, 4),
    materials.thatch
  );
  lowerThatch.position.y = topY + peakH * 0.22 - 0.22;
  lowerThatch.rotation.y = Math.PI / 4;
  lowerThatch.scale.set(roofW / Math.max(roofW, roofD), 1, roofD / Math.max(roofW, roofD));
  lowerThatch.castShadow = true;
  viewer.roofGroup.add(lowerThatch);

  // Bamboo Ridge Cap Beam at Peak
  const ridgeBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, Math.max(1.2, (roofW - roofD) * 0.65), 10),
    bambooMat
  );
  ridgeBeam.rotation.z = Math.PI / 2;
  ridgeBeam.position.y = topY + peakH - 0.16;
  viewer.roofGroup.add(ridgeBeam);

  viewer.roofGroup.visible = !viewer.state.roofHidden && viewer.state.viewMode !== 'floorplan';
  houseGroup.add(viewer.roofGroup);

  if (typeof viewer._applyCutawayVisibility === 'function') {
    viewer._applyCutawayVisibility();
  }
}

function addFolkWindow(parent, x, y, z, rotateSide, limeMat, woodMat) {
  const win = new THREE.Group();
  win.position.set(x, y, z);
  if (rotateSide) win.rotation.y = Math.PI / 2;

  // Traditional White Lime-Wash Decorative Border around Mud Window
  const limeBorder = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 0.04), limeMat);
  const darkRecess = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.78, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x261d15, roughness: 0.9 })
  );
  darkRecess.position.z = 0.01;

  win.add(limeBorder, darkRecess);

  // Vertical Wooden Window Bars
  [-0.24, -0.08, 0.08, 0.24].forEach((bx) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 8), woodMat);
    bar.position.set(bx, 0, 0.04);
    win.add(bar);
  });

  parent.add(win);
}
