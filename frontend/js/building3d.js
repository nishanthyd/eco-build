/**
 * ECOBUILD AI — Universal Dynamic Procedural 3D Building Engine (p5.js WEBGL)
 *
 * Dynamically renders ANY architectural typology from buildingState:
 * 1. "katcha"    -> Mud-plaster walls, bamboo posts, sloped thatched roof, chabutra, charpai, chulha, earthen pots
 * 2. "courtyard" -> Heritage Thotti Mane / Nalukettu: sunken Nadumuttam courtyard, Tulsi Katte, carved pillars, Jagali swing, Mangalore roofs
 * 3. "aframe"    -> Steep pitched A-frame timber cabin, deck porch, loft & gable glazing
 * 4. "modern"    -> 1-3 storey contemporary/duplex/villa shells, balconies, rooftop garden, Solar PV & RWH
 *
 * Also supports 2D floorplan rooms[] extrusion and synchronous high-res snapshot capture for PDF export.
 */

let hideRoof = false;
let cutawayMode = false;
let nightMode = false;
let viewMode = "exterior"; // "exterior" | "interior" | "floorplan"
let activeFloor = 0;

// Free-Roam + Orbit Camera State
let camX = 0;
let camY = -165;
let camZ = 580;
let camYaw = 0;
let camPitch = -0.27;
let isDragging = false;
let prevMouseX = 0;
let prevMouseY = 0;

const SCALE = 24;
const GROUND_Y = 160;

let buildingState = {
  building_type: "residential",
  typology: "modern",
  architectural_style: "Modern",
  floors: 3,
  length: 12,
  width: 9,
  floor_height: 3.0,
  bedrooms: 3,
  bathrooms: 2,
  balcony: true,
  balcony_count: 2,
  rooftop_garden: true,
  front_garden: true,
  has_central_courtyard: false,
  courtyard: null,
  rainwater_harvesting: true,
  solar_pv: true,
  style: "modern",
  rooms: [],
  materials: {
    cement: "ppc",
    blocks: "aac_block",
    steel: "recycled_steel",
    insulation: "mineral_wool",
    roofing: "green_roof_system",
    glass: "double_glazed",
  },
  geometry: null,
};

let p5CanvasRef = null;
let viewerContainerEl = null;

function _containerSize() {
  const el = document.getElementById("viewer-container");
  if (!el) return { w: 720, h: 520 };
  const rect = el.getBoundingClientRect();
  return {
    w: Math.max(320, Math.floor(rect.width)),
    h: Math.max(360, Math.floor(rect.height)),
  };
}

function setup() {
  viewerContainerEl = document.getElementById("viewer-container");
  const { w, h } = _containerSize();
  setAttributes("preserveDrawingBuffer", true);
  const cnv = createCanvas(w, h, WEBGL);
  p5CanvasRef = cnv;
  if (viewerContainerEl) {
    cnv.parent(viewerContainerEl);
  }
  cnv.elt.setAttribute("tabindex", "0");
  cnv.elt.setAttribute("aria-label", "Interactive 3D building model canvas");
  cnv.elt.oncontextmenu = () => false;

  if (typeof ResizeObserver !== "undefined" && viewerContainerEl) {
    const ro = new ResizeObserver(() => windowResized());
    ro.observe(viewerContainerEl);
  }
}

function windowResized() {
  const { w, h } = _containerSize();
  if (w > 0 && h > 0) {
    resizeCanvas(w, h);
  }
}

// ---------------- LIVE STATE SYNC & SNAPSHOT CAPTURE ----------------

window.updateBuildingModel = function updateBuildingModel(spec, analysis) {
  if (!spec) return;
  buildingState = {
    ...buildingState,
    ...spec,
    typology: spec.typology || (spec.has_central_courtyard ? "courtyard" : "modern"),
    materials: {
      ...buildingState.materials,
      ...(spec.materials || {}),
    },
    rooms: Array.isArray(spec.rooms) ? spec.rooms : [],
    geometry: analysis && analysis.geometry ? analysis.geometry : buildingState.geometry,
  };
  if (activeFloor > buildingState.floors) {
    activeFloor = 0;
  }
  _notifyViewerState();
};

window.captureBuildingSnapshots = function captureBuildingSnapshots() {
  if (!p5CanvasRef?.elt) return { exterior: null, floorplan: null };
  const saved = {
    camX,
    camY,
    camZ,
    camYaw,
    camPitch,
    hideRoof,
    cutawayMode,
    viewMode,
    activeFloor,
  };

  try {
    // 1. Exterior 3D View
    viewMode = "exterior";
    cutawayMode = false;
    hideRoof = false;
    camX = 0;
    camY = -165;
    camZ = 580;
    camYaw = 0;
    camPitch = -0.27;
    redraw();
    const exterior = p5CanvasRef.elt.toDataURL("image/png");

    // 2. Top-Down Interior Floor Plan
    viewMode = "floorplan";
    cutawayMode = false;
    hideRoof = true;
    activeFloor = 1;
    camX = 0;
    camY = -440;
    camZ = 20;
    camYaw = 0;
    camPitch = -1.52;
    redraw();
    const floorplan = p5CanvasRef.elt.toDataURL("image/png");

    return { exterior, floorplan };
  } finally {
    camX = saved.camX;
    camY = saved.camY;
    camZ = saved.camZ;
    camYaw = saved.camYaw;
    camPitch = saved.camPitch;
    hideRoof = saved.hideRoof;
    cutawayMode = saved.cutawayMode;
    viewMode = saved.viewMode;
    activeFloor = saved.activeFloor;
    redraw();
    _notifyViewerState();
  }
};

window.captureIsometricBoardSnapshot = function captureIsometricBoardSnapshot() {
  if (!p5CanvasRef?.elt) return null;
  const saved = {
    camX,
    camY,
    camZ,
    camYaw,
    camPitch,
    hideRoof,
    cutawayMode,
    viewMode,
    activeFloor,
    nightMode,
  };
  try {
    const Lpx = buildingState.length * SCALE;
    const Wpx = buildingState.width * SCALE;
    viewMode = "exterior";
    cutawayMode = false;
    hideRoof = false;
    nightMode = false;
    camX = Math.max(290, Lpx * 1.15);
    camY = -185 - buildingState.floors * 26;
    camZ = Math.max(360, Wpx * 1.65);
    camYaw = -0.66;
    camPitch = -0.34;
    redraw();
    return p5CanvasRef.elt.toDataURL("image/png");
  } finally {
    camX = saved.camX;
    camY = saved.camY;
    camZ = saved.camZ;
    camYaw = saved.camYaw;
    camPitch = saved.camPitch;
    hideRoof = saved.hideRoof;
    cutawayMode = saved.cutawayMode;
    viewMode = saved.viewMode;
    activeFloor = saved.activeFloor;
    nightMode = saved.nightMode;
    redraw();
    _notifyViewerState();
  }
};

window.setBuildingViewMode = function setBuildingViewMode(mode) {
  viewMode = mode;
  if (mode === "exterior") {
    cutawayMode = false;
    hideRoof = false;
    setCameraView(0, -165, 580, 0, -0.27, false);
  } else if (mode === "interior") {
    cutawayMode = true;
    hideRoof = true;
    setCameraView(185, -90, 380, -0.45, -0.25, true);
  } else if (mode === "floorplan") {
    cutawayMode = false;
    hideRoof = true;
    if (activeFloor === 0) activeFloor = 1;
    setCameraView(0, -490, 22, 0, -1.52, true);
  }
  _notifyViewerState();
};

window.setBuildingActiveFloor = function setBuildingActiveFloor(floorNum) {
  activeFloor = Number(floorNum) || 0;
  _notifyViewerState();
};

window.toggleBuildingRoof = function toggleBuildingRoof() {
  hideRoof = !hideRoof;
  _notifyViewerState();
  return hideRoof;
};

window.toggleBuildingCutaway = function toggleBuildingCutaway() {
  cutawayMode = !cutawayMode;
  _notifyViewerState();
  return cutawayMode;
};

window.toggleBuildingNight = function toggleBuildingNight() {
  nightMode = !nightMode;
  _notifyViewerState();
  return nightMode;
};

window.setBuildingCameraPreset = function setBuildingCameraPreset(preset) {
  const Lpx = buildingState.length * SCALE;
  const Wpx = buildingState.width * SCALE;
  const Hpx = buildingState.floor_height * SCALE;
  const baseFloorY = GROUND_Y - 16 - Hpx * 0.48;

  if (preset === "exterior") {
    viewMode = "exterior";
    cutawayMode = false;
    setCameraView(0, -165, 580, 0, -0.27, false);
  } else if (preset === "interior") {
    viewMode = "interior";
    cutawayMode = true;
    setCameraView(185, -90, 380, -0.45, -0.25, true);
  } else if (preset === "courtyard") {
    viewMode = "interior";
    cutawayMode = true;
    setCameraView(0, baseFloorY - 12, Wpx * 0.24, 0, -0.08, true);
  } else if (preset === "living") {
    viewMode = "interior";
    cutawayMode = true;
    setCameraView(-Lpx * 0.26, baseFloorY, Wpx * 0.34, -0.45, -0.1, true);
  } else if (preset === "kitchen") {
    viewMode = "interior";
    cutawayMode = true;
    setCameraView(Lpx * 0.26, baseFloorY, Wpx * 0.34, 0.45, -0.1, true);
  } else if (preset === "bedrooms") {
    const bedFloor = buildingState.floors >= 2 ? 2 : 1;
    activeFloor = bedFloor;
    const bedY = GROUND_Y - 16 - (bedFloor - 1) * Hpx - Hpx * 0.48;
    viewMode = "interior";
    cutawayMode = true;
    setCameraView(0, bedY, -Wpx * 0.14, 0, -0.1, true);
  } else if (preset === "floorplan") {
    viewMode = "floorplan";
    if (activeFloor === 0) activeFloor = 1;
    setCameraView(0, -455, 22, 0, -1.52, true);
  }
  _notifyViewerState();
};

window.getBuildingViewerState = function getBuildingViewerState() {
  return {
    viewMode,
    hideRoof,
    cutawayMode,
    nightMode,
    activeFloor,
    floors: buildingState.floors,
  };
};

function _notifyViewerState() {
  if (typeof window.onBuildingViewerStateChange === "function") {
    window.onBuildingViewerStateChange(window.getBuildingViewerState());
  }
}

// ---------------- CAMERA NAVIGATION ----------------

function _isTypingInInput() {
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function _isMouseInsideCanvas() {
  return mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
}

function setCameraView(x, y, z, yaw, pitch, roofHidden) {
  camX = x;
  camY = y;
  camZ = z;
  camYaw = yaw;
  camPitch = pitch;
  hideRoof = roofHidden;
}

function keyPressed() {
  if (_isTypingInInput()) return;
  if (key === "r" || key === "R") window.toggleBuildingRoof();
  else if (key === "x" || key === "X") window.toggleBuildingCutaway();
  else if (key === "l" || key === "L") window.toggleBuildingNight();
  else if (key === "1") window.setBuildingCameraPreset("exterior");
  else if (key === "2") window.setBuildingCameraPreset("courtyard");
  else if (key === "3") window.setBuildingCameraPreset("living");
  else if (key === "4") window.setBuildingCameraPreset("kitchen");
  else if (key === "5") window.setBuildingCameraPreset("bedrooms");
  else if (key === "6") window.setBuildingCameraPreset("floorplan");
}

function mousePressed(event) {
  if (!_isMouseInsideCanvas()) return;
  if (event && event.target !== p5CanvasRef?.elt) return;
  isDragging = true;
  prevMouseX = mouseX;
  prevMouseY = mouseY;
}

function mouseReleased() {
  isDragging = false;
}

function mouseDragged() {
  if (!isDragging) return;
  const dx = mouseX - prevMouseX;
  const dy = mouseY - prevMouseY;
  prevMouseX = mouseX;
  prevMouseY = mouseY;

  if (keyIsDown(SHIFT)) {
    camX -= cos(camYaw) * dx * 0.85;
    camZ -= sin(camYaw) * dx * 0.85;
    camY -= dy * 0.85;
  } else {
    camYaw += dx * 0.0055;
    camPitch = constrain(camPitch - dy * 0.0055, -HALF_PI + 0.03, HALF_PI - 0.05);
  }
}

function mouseWheel(event) {
  if (!_isMouseInsideCanvas()) return true;
  if (event && event.target !== p5CanvasRef?.elt) return true;
  const zoomSpeed = -event.delta * 0.45;
  camX += sin(camYaw) * cos(camPitch) * zoomSpeed;
  camY -= sin(camPitch) * zoomSpeed;
  camZ -= cos(camYaw) * cos(camPitch) * zoomSpeed;
  return false;
}

function updateCameraMovement() {
  if (_isTypingInInput()) {
    const lookX = camX + sin(camYaw) * cos(camPitch) * 100;
    const lookY = camY - sin(camPitch) * 100;
    const lookZ = camZ - cos(camYaw) * cos(camPitch) * 100;
    camera(camX, camY, camZ, lookX, lookY, lookZ, 0, 1, 0);
    return;
  }

  const moveSpeed = 5.5;
  const forwardX = sin(camYaw);
  const forwardZ = -cos(camYaw);
  const rightX = cos(camYaw);
  const rightZ = sin(camYaw);

  if (keyIsDown(87) || keyIsDown(UP_ARROW)) {
    camX += forwardX * moveSpeed;
    camZ += forwardZ * moveSpeed;
  }
  if (keyIsDown(83) || keyIsDown(DOWN_ARROW)) {
    camX -= forwardX * moveSpeed;
    camZ -= forwardZ * moveSpeed;
  }
  if (keyIsDown(65) || keyIsDown(LEFT_ARROW)) {
    camX -= rightX * moveSpeed;
    camZ -= rightZ * moveSpeed;
  }
  if (keyIsDown(68) || keyIsDown(RIGHT_ARROW)) {
    camX += rightX * moveSpeed;
    camZ += rightZ * moveSpeed;
  }
  if (keyIsDown(69)) camY -= moveSpeed;
  if (keyIsDown(81)) camY += moveSpeed;

  const lookX = camX + sin(camYaw) * cos(camPitch) * 100;
  const lookY = camY - sin(camPitch) * 100;
  const lookZ = camZ - cos(camYaw) * cos(camPitch) * 100;
  camera(camX, camY, camZ, lookX, lookY, lookZ, 0, 1, 0);
}

// ---------------- MAIN DRAW LOOP ----------------

function draw() {
  updateCameraMovement();

  lightFalloff(1.0, 0.0035, 0.000012);

  if (nightMode) {
    background(18, 22, 36);
    ambientLight(35, 32, 42);
    directionalLight(65, 80, 120, -0.4, 0.8, -0.5);
  } else {
    background(215, 180, 145);
    ambientLight(75, 68, 60);
    directionalLight(175, 145, 110, -0.6, 0.8, -0.4);
  }

  const Lpx = buildingState.length * SCALE;
  const Wpx = buildingState.width * SCALE;
  const Hpx = buildingState.floor_height * SCALE;
  const b = nightMode ? 1.15 : 0.85;

  for (let f = 1; f <= buildingState.floors; f++) {
    const roomLightY = GROUND_Y - 16 - (f - 0.5) * Hpx;
    pointLight(185 * b, 135 * b, 75 * b, 0, roomLightY, 0);
    pointLight(180 * b, 135 * b, 75 * b, -Lpx * 0.25, roomLightY, Wpx * 0.14);
    pointLight(175 * b, 130 * b, 70 * b, Lpx * 0.25, roomLightY, -Wpx * 0.14);
  }

  drawGround(Lpx, Wpx);
  drawCompoundAndGarden(Lpx, Wpx);
  drawEcoBuilding(Lpx, Wpx, Hpx);
}

// ---------------- TYPOLOGY & PALETTES ----------------

function _activeTypology() {
  if (buildingState.typology && buildingState.typology !== "modern") {
    return buildingState.typology;
  }
  if (buildingState.has_central_courtyard) return "courtyard";
  const styleText = (buildingState.architectural_style || "").toLowerCase();
  if (styleText.includes("katcha") || styleText.includes("mud") || styleText.includes("thatch")) return "katcha";
  if (styleText.includes("a-frame") || styleText.includes("cabin") || styleText.includes("gable")) return "aframe";
  if (styleText.includes("thotti") || styleText.includes("nalukettu") || styleText.includes("courtyard")) return "courtyard";
  return "modern";
}

function getWallPalette() {
  const typo = _activeTypology();
  const blocks = buildingState.materials?.blocks || "aac_block";
  if (typo === "katcha") {
    return { r: 168, g: 126, b: 86, trimR: 128, trimG: 92, trimB: 58 };
  }
  if (typo === "aframe") {
    return { r: 138, g: 92, b: 54, trimR: 84, trimG: 52, trimB: 30 };
  }
  if (typo === "courtyard") {
    return blocks === "clay_brick"
      ? { r: 196, g: 122, b: 88, trimR: 110, trimG: 54, trimB: 38 }
      : { r: 198, g: 185, b: 162, trimR: 110, trimG: 54, trimB: 38 };
  }
  if (blocks === "clay_brick") return { r: 196, g: 122, b: 88, trimR: 122, trimG: 62, trimB: 42 };
  if (blocks === "flyash_brick") return { r: 198, g: 180, b: 146, trimR: 120, trimG: 108, trimB: 86 };
  return { r: 230, g: 227, b: 218, trimR: 72, trimG: 94, trimB: 80 };
}

function getGlazingColors() {
  const glass = buildingState.materials?.glass || "single_glazed";
  if (glass === "double_glazed") {
    return {
      frame: [42, 54, 48],
      pane: nightMode ? [195, 150, 75] : [132, 184, 198],
      emissive: nightMode ? [185, 130, 58] : [65, 115, 128],
    };
  }
  return {
    frame: [70, 34, 18],
    pane: nightMode ? [190, 140, 68] : [164, 204, 214],
    emissive: nightMode ? [175, 118, 52] : [90, 128, 138],
  };
}

// ---------------- GROUND & COMPOUND ----------------

function drawGround(Lpx, Wpx) {
  const typo = _activeTypology();
  const siteW = Math.max(880, Lpx + 460);
  const siteD = Math.max(820, Wpx + 460);

  push();
  translate(0, GROUND_Y + 6, 0);
  noStroke();
  fill(75, 110, 62);
  box(siteW + 260, 10, siteD + 260);
  pop();

  if (typo === "katcha") {
    // Swept packed earthen courtyard apron around Katcha house
    drawBox(0, GROUND_Y, 10, Lpx + 140, 4, Wpx + 140, 152, 122, 84);
  } else {
    drawBox(0, GROUND_Y, 10, Lpx + 130, 4, Wpx + 130, 135, 82, 60);
  }
}

function drawCompoundAndGarden(Lpx, Wpx) {
  const typo = _activeTypology();
  const halfSiteX = Math.max(350, Lpx * 0.5 + 160);
  const halfSiteZ = Math.max(320, Wpx * 0.5 + 160);
  const frontWallZ = halfSiteZ;
  const backWallZ = -halfSiteZ;

  // Pathway
  const startZ = Wpx * 0.5 + 34;
  for (let z = startZ; z <= frontWallZ + 18; z += 32) {
    drawBox(0, GROUND_Y - 1, z, 72, 3, 22, typo === "katcha" ? 162 : 145, typo === "katcha" ? 132 : 138, typo === "katcha" ? 96 : 125);
  }

  if (typo === "katcha") {
    // Bamboo & mud-post rural fence instead of brick compound wall
    for (let x = -halfSiteX; x <= halfSiteX; x += 48) {
      if (Math.abs(x) < 52) continue;
      drawBambooPost(x, GROUND_Y - 18, frontWallZ, 36);
      drawBambooPost(x, GROUND_Y - 18, backWallZ, 36);
    }
    drawBox(-halfSiteX * 0.55, GROUND_Y - 22, frontWallZ, halfSiteX * 0.78, 3, 3, 158, 130, 74);
    drawBox(halfSiteX * 0.55, GROUND_Y - 22, frontWallZ, halfSiteX * 0.78, 3, 3, 158, 130, 74);
  } else {
    drawBox(-halfSiteX, GROUND_Y - 16, 0, 12, 34, halfSiteZ * 2, 125, 65, 48);
    drawBox(halfSiteX, GROUND_Y - 16, 0, 12, 34, halfSiteZ * 2, 125, 65, 48);
    drawBox(0, GROUND_Y - 16, backWallZ, halfSiteX * 2 + 12, 34, 12, 125, 65, 48);

    const gateHalf = 56;
    const segW = halfSiteX - gateHalf;
    drawBox(-(gateHalf + segW / 2), GROUND_Y - 16, frontWallZ, segW, 34, 12, 125, 65, 48);
    drawBox(gateHalf + segW / 2, GROUND_Y - 16, frontWallZ, segW, 34, 12, 125, 65, 48);
    drawBox(-gateHalf, GROUND_Y - 26, frontWallZ, 20, 54, 20, 120, 58, 42);
    drawBox(gateHalf, GROUND_Y - 26, frontWallZ, 20, 54, 20, 120, 58, 42);
  }

  drawCoconutTree(-halfSiteX + 55, backWallZ + 60);
  drawMangoTree(halfSiteX - 55, backWallZ + 70);

  if (buildingState.front_garden) {
    const gardenZ = Wpx * 0.5 + 80;
    const bedW = Math.max(92, Lpx * 0.42);
    drawBox(-Lpx * 0.34 - 24, GROUND_Y - 2, gardenZ, bedW, 5, 86, 66, 126, 62);
    drawBox(Lpx * 0.34 + 24, GROUND_Y - 2, gardenZ, bedW, 5, 86, 66, 126, 62);
    for (const gx of [-Lpx * 0.45, -Lpx * 0.28, Lpx * 0.28, Lpx * 0.45]) {
      drawGardenShrub(gx, GROUND_Y - 12, gardenZ - 16, 12);
      drawGardenShrub(gx * 0.9, GROUND_Y - 10, gardenZ + 22, 10);
    }
    drawCoconutTree(-halfSiteX + 60, frontWallZ - 58);
    drawMangoTree(halfSiteX - 65, frontWallZ - 55);
  }
}

// ---------------- MAIN BUILDING ----------------

function drawEcoBuilding(Lpx, Wpx, Hpx) {
  const floors = buildingState.floors || 1;
  const typo = _activeTypology();
  const plinthH = typo === "katcha" ? 8 : 16;
  const plinthY = GROUND_Y - plinthH / 2;

  if (typo === "katcha") {
    // Low mud plinth (chabutra)
    drawBox(0, plinthY, 0, Lpx + 28, plinthH, Wpx + 48, 146, 106, 70);
    // Bamboo corner posts
    for (const bx of [-Lpx / 2 - 4, Lpx / 2 + 4]) {
      for (const bz of [-Wpx / 2 - 4, Wpx / 2 + 4]) {
        drawBambooPost(bx, GROUND_Y - plinthH - Hpx / 2, bz, Hpx + 4);
      }
    }
  } else {
    drawBox(0, plinthY, 0, Lpx + 20, plinthH, Wpx + 20, typo === "courtyard" ? 115 : 118, typo === "courtyard" ? 64 : 114, typo === "courtyard" ? 48 : 106);
    drawBox(0, plinthY - plinthH / 2 - 1, 0, Lpx + 24, 3, Wpx + 24, typo === "courtyard" ? 130 : 72, typo === "courtyard" ? 46 : 92, typo === "courtyard" ? 36 : 78);
    for (let i = 0; i < 3; i++) {
      drawBox(0, GROUND_Y - 12 + i * 4, Wpx * 0.5 + 14 + i * 11, 72, 5, 13, 125, 70, 52);
    }
  }

  if (buildingState.rainwater_harvesting && typo !== "katcha") {
    drawRwhSystem(Lpx, Wpx, Hpx, floors);
  }

  const showSingleFloor =
    (viewMode === "floorplan" || (cutawayMode && activeFloor > 0)) && activeFloor > 0;
  const maxFloor = showSingleFloor ? Math.min(activeFloor, floors) : floors;

  for (let f = 1; f <= maxFloor; f++) {
    const floorBaseY = GROUND_Y - plinthH - (f - 1) * Hpx;
    const isTopShownFloor = f === maxFloor;
    const cutThisFloor = cutawayMode || (viewMode === "floorplan" && isTopShownFloor);

    drawFloorSlab(f, Lpx, Wpx, floorBaseY, typo);
    drawFloorWallsAndOpenings(f, Lpx, Wpx, Hpx, floorBaseY, cutThisFloor, typo);

    if (f === 1 && typo === "courtyard") {
      drawCentralCourtyard(Lpx, Wpx, Hpx, floorBaseY);
      drawFrontJagali(Lpx, Wpx, Hpx, floorBaseY);
    } else if (f === 1 && typo === "katcha") {
      drawKatchaVerandah(Lpx, Wpx, Hpx, floorBaseY);
    } else if (f === 1 && typo === "aframe") {
      drawAframePorch(Lpx, Wpx, Hpx, floorBaseY);
    }

    if (buildingState.rooms && buildingState.rooms.length > 0) {
      drawRoomsFromSpec(f, Lpx, Wpx, Hpx, floorBaseY);
    } else {
      drawFloorInteriorsFallback(f, Lpx, Wpx, Hpx, floorBaseY);
    }

    if (f < floors) {
      drawStaircaseFlight(f, Lpx, Wpx, Hpx, floorBaseY);
    }
  }

  drawBalconies(Lpx, Wpx, Hpx, maxFloor);

  const roofBaseY = GROUND_Y - plinthH - floors * Hpx;
  if (!hideRoof && viewMode !== "floorplan" && !showSingleFloor) {
    drawRoofAssembly(Lpx, Wpx, roofBaseY, typo);
  }
}

function drawKatchaVerandah(Lpx, Wpx, Hpx, floorBaseY) {
  const halfW = Wpx / 2;
  const verZ = halfW + 14;
  // Front mud verandah (chabutra)
  drawBox(0, floorBaseY - 2, verZ, Lpx + 12, 4, 28, 152, 114, 76);
  // Supporting bamboo verandah posts
  for (const px of [-Lpx * 0.45, -Lpx * 0.18, Lpx * 0.18, Lpx * 0.45]) {
    drawBambooPost(px, floorBaseY - Hpx * 0.46, verZ + 10, Hpx * 0.92);
  }
  drawBox(0, floorBaseY - Hpx * 0.9, verZ + 10, Lpx + 10, 4, 4, 158, 128, 72);
  // Earthen pots on chabutra
  drawEarthenPot(-Lpx * 0.34, floorBaseY - 8, verZ);
  drawEarthenPot(-Lpx * 0.28, floorBaseY - 7, verZ + 4);
  drawGlowingLantern(0, floorBaseY - Hpx * 0.72, verZ + 4, 4);
}

function drawAframePorch(Lpx, Wpx, Hpx, floorBaseY) {
  const halfW = Wpx / 2;
  drawBox(0, floorBaseY - 2, halfW + 18, Lpx * 0.9, 5, 36, 128, 84, 48);
  drawBox(0, floorBaseY - 18, halfW + 34, Lpx * 0.9, 3, 3, 92, 58, 32);
}

function drawRwhSystem(Lpx, Wpx, Hpx, floors) {
  const tankX = -Lpx * 0.5 - 24;
  const tankZ = -Wpx * 0.34;
  const pipeH = floors * Hpx + 12;
  drawBox(tankX + 12, GROUND_Y - pipeH / 2 - 4, tankZ, 3, pipeH, 3, 78, 128, 145);
  drawBox(tankX, GROUND_Y - 14, tankZ, 26, 26, 26, 68, 124, 144);
  drawBox(tankX, GROUND_Y - 28, tankZ, 28, 3, 28, 52, 86, 102);
}

function drawFloorSlab(floorNum, Lpx, Wpx, floorBaseY, typo) {
  if (typo === "katcha") {
    drawBox(0, floorBaseY + 1, 0, Lpx + 4, 3, Wpx + 4, 142, 104, 68);
    drawBox(0, floorBaseY - 0.5, 0, Lpx - 8, 1.5, Wpx - 8, 156, 120, 82);
    return;
  }
  drawBox(0, floorBaseY + 2, 0, Lpx + 4, 5, Wpx + 4, 194, 192, 184);
  if (floorNum === 1 && typo === "courtyard") {
    drawBox(0, floorBaseY - 0.5, 0, Lpx - 10, 1.5, Wpx - 10, 132, 62, 46);
  } else {
    drawBox(0, floorBaseY - 0.5, 0, Lpx - 10, 1.5, Wpx - 10, 218, 216, 208);
  }
}

function drawFloorWallsAndOpenings(floorNum, Lpx, Wpx, Hpx, floorBaseY, cutWalls, typo) {
  const pal = getWallPalette();
  const wallT = typo === "katcha" ? 8 : 6;
  const wallMidY = floorBaseY - Hpx / 2;
  const halfL = Lpx / 2;
  const halfW = Wpx / 2;

  const drawWin = (x, y, z, side) => {
    if (typo === "katcha") drawWoodenShutterWindow(x, y, z, side);
    else if (typo === "courtyard") drawVintageWindow(x, y, z, side);
    else drawModernWindow(x, y, z, side, 36, Hpx * 0.48);
  };

  // Back wall (-Z)
  drawBox(0, wallMidY, -halfW, Lpx, Hpx, wallT, pal.r, pal.g, pal.b);
  drawBox(0, floorBaseY - 5, -halfW - 0.5, Lpx + 2, 10, wallT + 1, pal.trimR, pal.trimG, pal.trimB);
  drawWin(-Lpx * 0.28, wallMidY, -halfW - 4, false);
  drawWin(Lpx * 0.28, wallMidY, -halfW - 4, false);

  // Left wall (-X)
  drawBox(-halfL, wallMidY, 0, wallT, Hpx, Wpx, pal.r, pal.g, pal.b);
  drawBox(-halfL - 0.5, floorBaseY - 5, 0, wallT + 1, 10, Wpx + 2, pal.trimR, pal.trimG, pal.trimB);
  drawWin(-halfL - 4, wallMidY, -Wpx * 0.22, true);
  drawWin(-halfL - 4, wallMidY, Wpx * 0.22, true);

  // Right wall (+X)
  if (!cutWalls) {
    drawBox(halfL, wallMidY, 0, wallT, Hpx, Wpx, pal.r, pal.g, pal.b);
    drawBox(halfL + 0.5, floorBaseY - 5, 0, wallT + 1, 10, Wpx + 2, pal.trimR, pal.trimG, pal.trimB);
    drawWin(halfL + 4, wallMidY, -Wpx * 0.22, true);
    drawWin(halfL + 4, wallMidY, Wpx * 0.22, true);
  } else if (viewMode === "floorplan") {
    drawBox(halfL, floorBaseY - 12, 0, wallT, 24, Wpx, pal.r, pal.g, pal.b);
  }

  // Front wall (+Z)
  if (!cutWalls) {
    if (floorNum === 1) {
      const sideSeg = (Lpx - 46) / 2;
      drawBox(-(23 + sideSeg / 2), wallMidY, halfW, sideSeg, Hpx, wallT, pal.r, pal.g, pal.b);
      drawBox(23 + sideSeg / 2, wallMidY, halfW, sideSeg, Hpx, wallT, pal.r, pal.g, pal.b);
      drawBox(0, floorBaseY - Hpx + 10, halfW, 46, 20, wallT, pal.r, pal.g, pal.b);

      if (typo === "katcha" || typo === "courtyard") {
        drawCarvedMainDoor(0, floorBaseY - 24, halfW + 1);
      } else {
        drawModernMainDoor(0, floorBaseY - 24, halfW + 1);
      }
      drawWin(-Lpx * 0.3, wallMidY, halfW + 4, false);
      drawWin(Lpx * 0.3, wallMidY, halfW + 4, false);
    } else {
      drawBox(0, wallMidY, halfW, Lpx, Hpx, wallT, pal.r, pal.g, pal.b);
      drawWin(-Lpx * 0.28, wallMidY, halfW + 4, false);
      drawWin(Lpx * 0.28, wallMidY, halfW + 4, false);
    }
  } else if (viewMode === "floorplan") {
    drawBox(0, floorBaseY - 12, halfW, Lpx, 24, wallT, pal.r, pal.g, pal.b);
  }
}

// ---------------- HERITAGE COURTYARD & JAGALI ----------------

function drawCentralCourtyard(Lpx, Wpx, Hpx, floorBaseY) {
  const cw = (buildingState.courtyard?.widthM || Math.min(4.0, buildingState.length * 0.28)) * SCALE;
  const cd = (buildingState.courtyard?.depthM || Math.min(3.4, buildingState.width * 0.28)) * SCALE;
  const cx = (buildingState.courtyard?.x || 0) * SCALE;
  const cz = (buildingState.courtyard?.z || -0.2) * SCALE;

  drawBox(cx, floorBaseY - 1, cz - cd / 2, cw + 10, 5, 7, 72, 68, 66);
  drawBox(cx, floorBaseY - 1, cz + cd / 2, cw + 10, 5, 7, 72, 68, 66);
  drawBox(cx - cw / 2, floorBaseY - 1, cz, 7, 5, cd, 72, 68, 66);
  drawBox(cx + cw / 2, floorBaseY - 1, cz, 7, 5, cd, 72, 68, 66);
  drawBox(cx, floorBaseY + 1, cz, cw - 4, 2, cd - 4, 98, 38, 30);

  drawBox(cx, floorBaseY - 10, cz, 18, 18, 18, 150, 62, 44);
  drawBox(cx, floorBaseY - 20, cz, 22, 4, 22, 130, 48, 35);
  push();
  translate(cx, floorBaseY - 28, cz);
  fill(38, 115, 48);
  noStroke();
  sphere(9);
  pop();
  drawGlowingLantern(cx, floorBaseY - 22, cz + 11, 3.2);

  const pxOff = cw / 2 + 12;
  const pzOff = cd / 2 + 12;
  for (const px of [cx - pxOff, cx, cx + pxOff]) {
    for (const pz of [cz - pzOff, cz, cz + pzOff]) {
      if (px === cx && pz === cz) continue;
      drawCarvedWoodenPillar(px, floorBaseY - Hpx / 2, pz, Hpx * 0.94);
    }
  }
}

function drawFrontJagali(Lpx, Wpx, Hpx, floorBaseY) {
  const halfW = Wpx / 2;
  const jagZ = halfW + 18;
  drawBox(-Lpx * 0.28, floorBaseY - 7, jagZ, Lpx * 0.36, 14, 34, 130, 50, 36);
  drawBox(Lpx * 0.28, floorBaseY - 7, jagZ, Lpx * 0.36, 14, 34, 130, 50, 36);

  for (const px of [-Lpx * 0.44, -Lpx * 0.16, Lpx * 0.16, Lpx * 0.44]) {
    drawCarvedWoodenPillar(px, floorBaseY - Hpx / 2, halfW + 32, Hpx * 0.94);
  }
  const swX = -Lpx * 0.28;
  drawBox(swX - 18, floorBaseY - Hpx * 0.56, jagZ, 1.5, Hpx * 0.55, 1.5, 180, 145, 50);
  drawBox(swX + 18, floorBaseY - Hpx * 0.56, jagZ, 1.5, Hpx * 0.55, 1.5, 180, 145, 50);
  drawBox(swX, floorBaseY - 24, jagZ, 44, 3.5, 18, 85, 44, 24);
  drawGlowingLantern(0, floorBaseY - Hpx * 0.72, jagZ, 4.5);
}

// ---------------- DYNAMIC ROOMS[] & FURNITURE ----------------

function drawRoomsFromSpec(floorNum, Lpx, Wpx, Hpx, floorBaseY) {
  const partH = viewMode === "floorplan" ? 22 : Hpx * 0.9;
  const partY = floorBaseY - partH / 2;
  const floorY = floorBaseY - 1;
  const typo = _activeTypology();
  const floorRooms = buildingState.rooms.filter((r) => (r.floor || 1) === floorNum);

  for (const room of floorRooms) {
    if (room.type === "courtyard" || room.type === "verandah") {
      if (room.type === "verandah") {
        const rx = (room.x || 0) * SCALE;
        const rz = (room.z || 0) * SCALE;
        drawWovenMat(rx, floorY, rz, 44, 28);
      }
      continue;
    }

    const rx = (room.x || 0) * SCALE;
    const rz = (room.z || 0) * SCALE;
    const rw = Math.max(48, (room.widthM || 3.5) * SCALE);
    const rd = Math.max(48, (room.depthM || 3.5) * SCALE);

    const pCol = typo === "katcha" ? [174, 134, 94] : [214, 210, 200];
    const gap = Math.min(26, rw * 0.35);
    const seg = Math.max(8, (rw - gap) / 2);
    drawBox(rx - (gap / 2 + seg / 2), partY, rz - rd / 2, seg, partH, 3.5, ...pCol);
    drawBox(rx + (gap / 2 + seg / 2), partY, rz - rd / 2, seg, partH, 3.5, ...pCol);
    drawBox(rx - rw / 2, partY, rz, 3.5, partH, rd * 0.85, ...pCol);

    const furn = room.furniture || [];
    const rType = (room.type || "").toLowerCase();

    if (furn.includes("charpai")) {
      drawCharpai(rx, floorY, rz);
      drawWovenMat(rx + 26, floorY, rz + 18, 30, 22);
      drawGlowingLantern(rx - 22, floorY - 12, rz - 20, 4);
    } else if (furn.includes("chulha")) {
      drawChulhaHearth(rx + 12, floorY, rz - 14);
      drawEarthenPot(rx - 14, floorY - 6, rz + 10);
      drawEarthenPot(rx - 4, floorY - 6, rz + 16);
    } else if (rType === "living" || furn.includes("L_sofa") || furn.includes("sofa")) {
      drawLivingSet(rx, floorY, rz);
    } else if (rType === "kitchen" || rType === "dining" || furn.includes("kitchen_counter")) {
      drawKitchenDiningSet(rx, floorY, rz);
    } else if (rType === "bedroom" || furn.includes("bed")) {
      drawBedroomSet(rx, floorY, rz, Math.min(50, rw * 0.56), Math.min(40, rd * 0.52));
    } else if (rType === "bathroom" || furn.includes("vanity")) {
      drawBathroomSet(rx, floorY, rz);
    }
  }
}

function drawFloorInteriorsFallback(floorNum, Lpx, Wpx, Hpx, floorBaseY) {
  const partH = viewMode === "floorplan" ? 22 : Hpx * 0.92;
  const partY = floorBaseY - partH / 2;
  drawBox(-Lpx * 0.28, partY, -Wpx * 0.05, Lpx * 0.38, partH, 4, 218, 214, 204);
  drawBox(Lpx * 0.28, partY, -Wpx * 0.05, Lpx * 0.38, partH, 4, 218, 214, 204);
  drawBox(0, partY, -Wpx * 0.27, 4, partH, Wpx * 0.44, 218, 214, 204);

  const floorY = floorBaseY - 1;
  const qX = Lpx * 0.25;
  const qZ = Wpx * 0.24;
  drawBedroomSet(-qX, floorY, -qZ, Math.min(54, Lpx * 0.22), Math.min(44, Wpx * 0.24));
  drawBathroomSet(Lpx * 0.34, floorY, -Wpx * 0.35);

  if (floorNum === 1) {
    drawLivingSet(-qX, floorY, qZ);
    drawKitchenDiningSet(qX, floorY, qZ * 0.85);
  } else {
    drawBedroomSet(qX, floorY, qZ * 0.8, Math.min(48, Lpx * 0.2), Math.min(40, Wpx * 0.22));
  }
}

// ---------------- BALCONIES ----------------

function drawBalconies(Lpx, Wpx, Hpx, maxFloorShown) {
  if (!buildingState.balcony || !buildingState.balcony_count) return;
  const count = Math.min(buildingState.balcony_count, 6);
  const bWidth = Math.min(3.0, buildingState.length * 0.4) * SCALE;
  const bDepth = 1.2 * SCALE;
  const halfW = Wpx / 2;

  const placements = [];
  const floors = buildingState.floors;
  if (floors === 1) {
    for (let i = 0; i < count; i++) {
      placements.push({ floor: 1, x: i % 2 === 0 ? -Lpx * 0.25 : Lpx * 0.25 });
    }
  } else {
    let idx = 0;
    for (let i = 0; i < count; i++) {
      const floor = 2 + (idx % (floors - 1));
      const slotOnFloor = Math.floor(idx / (floors - 1));
      placements.push({ floor, x: slotOnFloor === 0 ? -Lpx * 0.24 : Lpx * 0.24 });
      idx++;
    }
  }

  const glassColors = getGlazingColors();

  for (const p of placements) {
    if (p.floor > maxFloorShown) continue;
    const floorBaseY = GROUND_Y - 16 - (p.floor - 1) * Hpx;
    const zCenter = halfW + bDepth / 2;

    drawBox(p.x, floorBaseY + 1, zCenter, bWidth, 5, bDepth, 178, 182, 176);

    const railH = 22;
    drawBox(p.x, floorBaseY - railH, halfW + bDepth - 2, bWidth, 3, 3, 52, 66, 58);
    drawBox(p.x - bWidth / 2 + 2, floorBaseY - railH, zCenter, 3, 3, bDepth, 52, 66, 58);
    drawBox(p.x + bWidth / 2 - 2, floorBaseY - railH, zCenter, 3, 3, bDepth, 52, 66, 58);

    push();
    translate(p.x, floorBaseY - railH / 2, halfW + bDepth - 2);
    noStroke();
    fill(glassColors.pane[0], glassColors.pane[1], glassColors.pane[2], 145);
    box(bWidth - 6, railH - 4, 2);
    pop();

    if (!cutawayMode && viewMode !== "floorplan") {
      drawSlidingDoor(p.x, floorBaseY - Hpx * 0.38, halfW + 2, Math.min(bWidth * 0.72, 46), Hpx * 0.72);
    }
    drawGardenShrub(p.x - bWidth * 0.34, floorBaseY - 7, zCenter + 4, 6);
    drawGardenShrub(p.x + bWidth * 0.34, floorBaseY - 7, zCenter + 4, 6);
  }
}

// ---------------- FURNITURE (MODERN, HERITAGE & KATCHA) ----------------

function drawCharpai(cx, floorY, cz) {
  // Wooden cot legs & woven rope bed
  drawBox(cx, floorY - 7, cz, 44, 3, 26, 126, 84, 46);
  drawBox(cx, floorY - 5.5, cz, 38, 2, 22, 198, 174, 124);
  for (const lx of [-19, 19]) {
    for (const lz of [-10, 10]) {
      drawBox(cx + lx, floorY - 3.5, cz + lz, 3, 7, 3, 104, 66, 36);
    }
  }
}

function drawWovenMat(cx, floorY, cz, w, d) {
  drawBox(cx, floorY - 0.8, cz, w, 1.5, d, 194, 172, 114);
}

function drawChulhaHearth(cx, floorY, cz) {
  drawBox(cx, floorY - 6, cz, 22, 12, 16, 134, 92, 64);
  drawGlowingLantern(cx, floorY - 12, cz + 2, 3.8);
  // Cooking pot
  push();
  translate(cx, floorY - 15, cz);
  fill(68, 42, 32);
  noStroke();
  sphere(5.5);
  pop();
}

function drawEarthenPot(cx, floorY, cz) {
  push();
  translate(cx, floorY, cz);
  fill(164, 78, 46);
  noStroke();
  sphere(6);
  pop();
}

function drawLivingSet(cx, floorY, cz) {
  drawBox(cx, floorY - 0.5, cz, 56, 1, 44, 152, 178, 156);
  drawBox(cx - 22, floorY - 6, cz, 18, 10, 44, 88, 108, 96);
  drawBox(cx - 29, floorY - 14, cz, 5, 16, 44, 72, 90, 80);
  drawBox(cx + 4, floorY - 6, cz, 18, 2.5, 28, 128, 88, 56);
  drawBox(cx - 26, floorY - 20, cz - 24, 3, 40, 3, 92, 62, 38);
  drawGlowingLantern(cx - 26, floorY - 42, cz - 24, 4.5);
}

function drawKitchenDiningSet(cx, floorY, cz) {
  drawBox(cx + 8, floorY - 10, cz - 20, 50, 20, 16, 212, 208, 198);
  drawBox(cx + 8, floorY - 21, cz - 20, 52, 2.5, 18, 56, 62, 58);
  drawBox(cx, floorY - 11, cz + 14, 40, 3, 22, 122, 82, 52);
  drawBox(cx - 15, floorY - 5.5, cz + 14, 4, 11, 16, 92, 60, 36);
  drawBox(cx + 15, floorY - 5.5, cz + 14, 4, 11, 16, 92, 60, 36);
}

function drawBedroomSet(cx, floorY, cz, bedW, bedD) {
  drawBox(cx, floorY - 6, cz, bedW, 10, bedD, 108, 68, 42);
  drawBox(cx, floorY - 13, cz, bedW - 4, 5, bedD - 4, 232, 230, 224);
  drawBox(cx + 4, floorY - 14, cz, bedW - 14, 5.5, bedD - 3, 88, 132, 104);
  drawBox(cx - bedW * 0.34, floorY - 16, cz - bedD * 0.22, 9, 4, 13, 244, 242, 238);
  drawBox(cx - bedW * 0.34, floorY - 16, cz + bedD * 0.22, 9, 4, 13, 244, 242, 238);
  drawBox(cx - bedW * 0.48, floorY - 19, cz, 4, 24, bedD, 86, 52, 30);
  drawBox(cx - bedW * 0.35, floorY - 8, cz - bedD * 0.72, 12, 16, 12, 102, 62, 38);
  drawGlowingLantern(cx - bedW * 0.35, floorY - 19, cz - bedD * 0.72, 3.5);
}

function drawBathroomSet(cx, floorY, cz) {
  drawBox(cx, floorY - 9, cz - 10, 24, 18, 12, 224, 228, 226);
  drawBox(cx, floorY - 19, cz - 10, 12, 3, 9, 245, 248, 248);
  drawBox(cx - 16, floorY - 7, cz + 6, 10, 14, 14, 242, 244, 244);
}

function drawStaircaseFlight(floorNum, Lpx, Wpx, Hpx, floorBaseY) {
  const steps = 8;
  const stairX = Lpx * 0.5 - 16;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    drawBox(stairX, floorBaseY - t * Hpx, lerp(-18, 22, t), 18, 4, 8, 146, 122, 98);
  }
}

// ---------------- ROOFS (THATCH, A-FRAME, MANGALORE, MODERN GREEN/SOLAR) ----------------

function drawRoofAssembly(Lpx, Wpx, roofBaseY, typo) {
  if (typo === "katcha") {
    drawThatchRoof(Lpx, Wpx, roofBaseY);
    return;
  }
  if (typo === "aframe") {
    drawAframeRoof(Lpx, Wpx, roofBaseY);
    if (buildingState.solar_pv) {
      drawSolarArray(0, roofBaseY - 46, Wpx * 0.16, Lpx * 0.34);
    }
    return;
  }

  const roofing = buildingState.materials?.roofing || "rcc_finish";
  drawBox(0, roofBaseY + 2, 0, Lpx + 8, 6, Wpx + 8, 186, 186, 178);

  if (buildingState.rooftop_garden) {
    const paraH = 16;
    const paraY = roofBaseY - paraH / 2;
    drawBox(0, paraY, -Wpx / 2, Lpx + 6, paraH, 5, 206, 204, 196);
    drawBox(0, paraY, Wpx / 2, Lpx + 6, paraH, 5, 206, 204, 196);
    drawBox(-Lpx / 2, paraY, 0, 5, paraH, Wpx + 6, 206, 204, 196);
    drawBox(Lpx / 2, paraY, 0, 5, paraH, Wpx + 6, 206, 204, 196);

    drawBox(0, roofBaseY - 2, 0, Lpx - 10, 4, Wpx - 10, 82, 62, 46);
    drawBox(-Lpx * 0.16, roofBaseY - 4.5, -Wpx * 0.12, Lpx * 0.52, 2.5, Wpx * 0.54, 62, 134, 66);
    drawBox(Lpx * 0.24, roofBaseY - 4.5, Wpx * 0.16, Lpx * 0.34, 2.5, Wpx * 0.44, 68, 142, 72);

    drawBox(Lpx * 0.22, roofBaseY - 4, -Wpx * 0.2, Lpx * 0.28, 3, Wpx * 0.32, 152, 108, 72);
    for (const px of [Lpx * 0.1, Lpx * 0.34]) {
      for (const pz of [-Wpx * 0.33, -Wpx * 0.07]) {
        drawBox(px, roofBaseY - 24, pz, 4, 42, 4, 118, 76, 44);
      }
    }
    drawBox(Lpx * 0.22, roofBaseY - 45, -Wpx * 0.2, Lpx * 0.3, 3, Wpx * 0.32, 128, 84, 50);

    drawGardenShrub(-Lpx * 0.3, roofBaseY - 14, -Wpx * 0.26, 13);
    drawGardenShrub(-Lpx * 0.08, roofBaseY - 12, -Wpx * 0.2, 10);
    drawGardenShrub(-Lpx * 0.26, roofBaseY - 13, Wpx * 0.18, 11);
    drawGardenShrub(Lpx * 0.25, roofBaseY - 12, Wpx * 0.24, 10);

    if (buildingState.solar_pv) {
      drawSolarArray(-Lpx * 0.2, roofBaseY - 14, Wpx * 0.22, Lpx * 0.32);
    }
    return;
  }

  if (typo === "courtyard") {
    drawMangaloreRoofs(Lpx, Wpx, roofBaseY);
    if (buildingState.solar_pv) {
      drawSolarArray(Lpx * 0.24, roofBaseY - 26, -Wpx * 0.24, Lpx * 0.28);
    }
    return;
  }

  const isReflective = roofing === "reflective_membrane";
  const topColor = isReflective ? [238, 244, 240] : [168, 170, 165];
  drawBox(0, roofBaseY - 1.5, 0, Lpx - 6, 3, Wpx - 6, topColor[0], topColor[1], topColor[2]);

  const pH = 12;
  const pY = roofBaseY - pH / 2;
  drawBox(0, pY, -Wpx / 2, Lpx + 4, pH, 5, 212, 214, 208);
  drawBox(0, pY, Wpx / 2, Lpx + 4, pH, 5, 212, 214, 208);
  drawBox(-Lpx / 2, pY, 0, 5, pH, Wpx + 4, 212, 214, 208);
  drawBox(Lpx / 2, pY, 0, 5, pH, Wpx + 4, 212, 214, 208);

  if (buildingState.solar_pv) {
    drawSolarArray(0, roofBaseY - 10, -Wpx * 0.15, Lpx * 0.45);
  }
}

function drawThatchRoof(Lpx, Wpx, roofBaseY) {
  const slopeH = Math.min(54, Wpx * 0.32);
  const halfSpan = Wpx * 0.65;
  const angle = Math.atan2(slopeH, halfSpan);
  const slopeLen = Math.hypot(halfSpan, slopeH);

  // Layered straw thatch planes overhanging chabutra verandah
  push();
  translate(0, roofBaseY - slopeH * 0.48, -halfSpan * 0.42);
  rotateX(angle);
  fill(186, 152, 86);
  noStroke();
  box(Lpx + 42, 9, slopeLen);
  pop();

  push();
  translate(0, roofBaseY - slopeH * 0.48, halfSpan * 0.48);
  rotateX(-angle);
  fill(178, 144, 78);
  noStroke();
  box(Lpx + 42, 9, slopeLen + 20);
  pop();

  // Bamboo ridge pole
  push();
  translate(0, roofBaseY - slopeH - 2, 0);
  rotateZ(HALF_PI);
  fill(142, 114, 62);
  noStroke();
  cylinder(4.5, Lpx + 46);
  pop();
}

function drawAframeRoof(Lpx, Wpx, roofBaseY) {
  const slopeH = Math.min(82, Wpx * 0.55);
  const halfSpan = Wpx * 0.58;
  const angle = Math.atan2(slopeH, halfSpan);
  const slopeLen = Math.hypot(halfSpan, slopeH);

  push();
  translate(0, roofBaseY - slopeH * 0.46, -halfSpan * 0.46);
  rotateX(angle);
  fill(96, 62, 38);
  noStroke();
  box(Lpx + 28, 8, slopeLen);
  pop();

  push();
  translate(0, roofBaseY - slopeH * 0.46, halfSpan * 0.46);
  rotateX(-angle);
  fill(96, 62, 38);
  noStroke();
  box(Lpx + 28, 8, slopeLen);
  pop();

  drawBox(0, roofBaseY - slopeH - 2, 0, Lpx + 30, 8, 9, 68, 42, 24);
}

function drawSolarArray(cx, cy, cz, spanW) {
  const panelW = Math.min(54, spanW * 0.44);
  for (const offset of [-panelW * 0.62, panelW * 0.62]) {
    drawBox(cx + offset, cy + 4, cz, 4, 10, 4, 90, 96, 102);
    push();
    translate(cx + offset, cy, cz);
    rotateX(0.32);
    noStroke();
    fill(32, 56, 98);
    box(panelW, 2.5, 32);
    fill(190, 208, 224);
    box(panelW - 4, 3, 1.2);
    pop();
  }
}

function drawMangaloreRoofs(Lpx, Wpx, roofBaseY) {
  const tileR = 148;
  const tileG = 58;
  const tileB = 36;
  const slopeH = Math.min(48, Wpx * 0.22);
  const halfSpan = Wpx * 0.56;
  const angle = Math.atan2(slopeH, halfSpan);
  const slopeLen = Math.hypot(halfSpan, slopeH);

  if (buildingState.has_central_courtyard) {
    push();
    translate(0, roofBaseY - slopeH * 0.45, -Wpx * 0.34);
    rotateX(0.32);
    fill(tileR, tileG, tileB);
    noStroke();
    box(Lpx + 28, 7, Wpx * 0.38);
    pop();

    push();
    translate(0, roofBaseY - slopeH * 0.45, Wpx * 0.34);
    rotateX(-0.32);
    fill(tileR, tileG, tileB);
    noStroke();
    box(Lpx + 28, 7, Wpx * 0.38);
    pop();

    push();
    translate(-Lpx * 0.34, roofBaseY - slopeH * 0.45, 0);
    rotateZ(0.32);
    fill(tileR, tileG, tileB);
    noStroke();
    box(Lpx * 0.36, 7, Wpx + 24);
    pop();

    push();
    translate(Lpx * 0.34, roofBaseY - slopeH * 0.45, 0);
    rotateZ(-0.32);
    fill(tileR, tileG, tileB);
    noStroke();
    box(Lpx * 0.36, 7, Wpx + 24);
    pop();
    return;
  }

  push();
  translate(0, roofBaseY - slopeH * 0.5, -halfSpan * 0.45);
  rotateX(angle);
  fill(tileR, tileG, tileB);
  noStroke();
  box(Lpx + 28, 7, slopeLen);
  pop();

  push();
  translate(0, roofBaseY - slopeH * 0.5, halfSpan * 0.45);
  rotateX(-angle);
  fill(tileR, tileG, tileB);
  noStroke();
  box(Lpx + 28, 7, slopeLen);
  pop();

  drawBox(0, roofBaseY - slopeH - 2, 0, Lpx + 30, 8, 10, 118, 42, 26);
}

// ---------------- ARCHITECTURAL DETAIL HELPERS ----------------

function drawBambooPost(x, y, z, h) {
  push();
  translate(x, y, z);
  fill(164, 134, 74);
  noStroke();
  cylinder(3.2, h);
  pop();
}

function drawWoodenShutterWindow(x, y, z, rotateSide) {
  push();
  translate(x, y, z);
  if (rotateSide) rotateY(HALF_PI);
  drawBox(0, 0, 0, 28, 28, 5, 92, 56, 30);
  drawBox(-18, 0, 2, 10, 26, 2.5, 114, 70, 38);
  drawBox(18, 0, 2, 10, 26, 2.5, 114, 70, 38);
  push();
  translate(0, 0, 1);
  noStroke();
  emissiveMaterial(185, 128, 56);
  box(20, 20, 2);
  pop();
  pop();
}

function drawCarvedWoodenPillar(x, y, z, h) {
  drawBox(x, y + h / 2 - 5, z, 13, 10, 13, 82, 78, 76);
  push();
  translate(x, y, z);
  fill(82, 40, 20);
  noStroke();
  cylinder(5, h - 18);
  pop();
  drawBox(x, y - h / 2 + 5, z, 20, 7, 11, 72, 34, 18);
  drawBox(x, y - h / 2 + 5, z, 11, 7, 20, 72, 34, 18);
}

function drawCarvedMainDoor(x, y, z) {
  drawBox(x, y, z, 42, 52, 8, 65, 30, 15);
  drawBox(x - 9, y + 1, z + 2, 16, 46, 3, 98, 50, 24);
  drawBox(x + 9, y + 1, z + 2, 16, 46, 3, 98, 50, 24);
}

function drawModernMainDoor(x, y, z) {
  drawBox(x, y, z, 38, 48, 7, 52, 64, 56);
  drawBox(x - 4, y + 1, z + 2, 24, 42, 3, 128, 92, 58);
  drawBox(x + 12, y + 1, z + 2, 7, 38, 3, 154, 198, 206);
}

function drawVintageWindow(x, y, z, rotateSide) {
  push();
  translate(x, y, z);
  if (rotateSide) rotateY(HALF_PI);
  drawBox(0, 0, 0, 36, 40, 6, 70, 34, 18);
  drawBox(0, 21, 2, 42, 4, 9, 60, 28, 15);
  push();
  translate(0, 0, 1.5);
  noStroke();
  emissiveMaterial(175, 118, 52);
  box(28, 32, 2);
  pop();
  for (const bx of [-9, -3, 3, 9]) {
    drawBox(bx, 0, 3, 2, 32, 2, 55, 25, 12);
  }
  pop();
}

function drawModernWindow(x, y, z, rotateSide, winW, winH) {
  const g = getGlazingColors();
  push();
  translate(x, y, z);
  if (rotateSide) rotateY(HALF_PI);
  drawBox(0, 0, 0, winW, winH, 5, g.frame[0], g.frame[1], g.frame[2]);
  drawBox(0, -winH * 0.52, 4, winW + 6, 3.5, 9, 132, 136, 130);
  push();
  translate(0, 0, 1.5);
  noStroke();
  emissiveMaterial(g.emissive[0], g.emissive[1], g.emissive[2]);
  fill(g.pane[0], g.pane[1], g.pane[2]);
  box(winW - 6, winH - 6, 2);
  pop();
  drawBox(0, 0, 3, 2, winH - 6, 2, g.frame[0], g.frame[1], g.frame[2]);
  pop();
}

function drawSlidingDoor(x, y, z, doorW, doorH) {
  const g = getGlazingColors();
  drawBox(x, y, z, doorW, doorH, 5, g.frame[0], g.frame[1], g.frame[2]);
  push();
  translate(x, y, z + 1.5);
  noStroke();
  emissiveMaterial(g.emissive[0], g.emissive[1], g.emissive[2]);
  fill(g.pane[0], g.pane[1], g.pane[2]);
  box(doorW - 6, doorH - 6, 2);
  pop();
  drawBox(x, y, z + 3, 2.5, doorH - 6, 2, g.frame[0], g.frame[1], g.frame[2]);
}

function drawGlowingLantern(x, y, z, radius) {
  push();
  translate(x, y, z);
  noStroke();
  emissiveMaterial(225, 155, 58);
  sphere(radius);
  pop();
}

function drawBox(x, y, z, w, h, d, r, g, b) {
  push();
  translate(x, y, z);
  noStroke();
  fill(r, g, b);
  box(w, h, d);
  pop();
}

// ---------------- TREES & SHRUBS ----------------

function drawGardenShrub(x, y, z, radius) {
  drawBox(x, y + radius * 0.65, z, radius * 1.4, 5, radius * 1.4, 136, 86, 62);
  push();
  translate(x, y, z);
  fill(46, 128, 56);
  noStroke();
  sphere(radius);
  pop();
}

function drawCoconutTree(x, z) {
  for (let i = 0; i < 8; i++) {
    push();
    translate(x + i * 2.2, GROUND_Y - 12 - i * 21, z);
    rotateZ(-0.07);
    fill(98, 72, 52);
    noStroke();
    cylinder(6.5 - i * 0.3, 23);
    pop();
  }
  const topX = x + 16;
  const topY = GROUND_Y - 180;
  for (let a = 0; a < TWO_PI; a += PI / 3) {
    push();
    translate(topX + cos(a) * 20, topY + 5, z + sin(a) * 20);
    rotateY(-a);
    rotateZ(0.45);
    fill(38, 102, 42);
    noStroke();
    box(46, 3, 12);
    pop();
  }
}

function drawMangoTree(x, z) {
  push();
  translate(x, GROUND_Y - 44, z);
  fill(82, 52, 30);
  noStroke();
  cylinder(12, 82);
  pop();
  for (const offset of [
    [0, GROUND_Y - 96, 0, 42],
    [-22, GROUND_Y - 84, 14, 30],
    [22, GROUND_Y - 86, -14, 32],
  ]) {
    push();
    translate(x + offset[0], offset[1], z + offset[2]);
    fill(32, 92, 36);
    noStroke();
    sphere(offset[3]);
    pop();
  }
}
