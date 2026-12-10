"""Dynamic, self-contained p5.js WEBGL code & line-by-line walkthrough generator.

Supports any architectural typology (Katcha Mud & Thatch, Heritage Thotti Mane /
Nalukettu Courtyard, A-Frame Timber Cabin, and Modern Multi-Storey Eco House)
plus uploaded 2D floorplan rooms[].
"""

from __future__ import annotations

import json

from backend.models import BuildingSpec


def _default_rooms_for_spec(spec: BuildingSpec) -> list[dict]:
    if spec.rooms:
        return [r.model_dump() for r in spec.rooms]

    L = float(spec.length)
    W = float(spec.width)
    rooms: list[dict] = []

    if spec.typology == "katcha":
        rooms.append({
            "id": "chabutra_verandah",
            "name": "Mud Verandah (Chabutra)",
            "floor": 1,
            "type": "verandah",
            "x": 0.0,
            "z": round(W * 0.36, 2),
            "widthM": round(max(2.0, L * 0.86), 2),
            "depthM": round(max(1.5, W * 0.24), 2),
            "furniture": ["woven_mat", "earthen_pots"],
        })
        rooms.append({
            "id": "main_mud_room",
            "name": "Living & Charpai Room",
            "floor": 1,
            "type": "bedroom",
            "x": round(-L * 0.22, 2),
            "z": round(-W * 0.08, 2),
            "widthM": round(L * 0.48, 2),
            "depthM": round(W * 0.62, 2),
            "furniture": ["charpai", "woven_mat", "lantern"],
        })
        rooms.append({
            "id": "hearth_kitchen",
            "name": "Chulha Kitchen & Pantry",
            "floor": 1,
            "type": "kitchen",
            "x": round(L * 0.24, 2),
            "z": round(-W * 0.08, 2),
            "widthM": round(L * 0.42, 2),
            "depthM": round(W * 0.62, 2),
            "furniture": ["chulha", "earthen_pots"],
        })
        return rooms

    if spec.typology == "aframe":
        rooms.append({
            "id": "living_lounge",
            "name": "Timber Living Lounge",
            "floor": 1,
            "type": "living",
            "x": round(-L * 0.22, 2),
            "z": round(W * 0.14, 2),
            "widthM": round(L * 0.46, 2),
            "depthM": round(W * 0.48, 2),
            "furniture": ["L_sofa", "coffee_table", "rug"],
        })
        rooms.append({
            "id": "cabin_kitchen",
            "name": "Cabin Kitchenette",
            "floor": 1,
            "type": "kitchen",
            "x": round(L * 0.24, 2),
            "z": round(W * 0.14, 2),
            "widthM": round(L * 0.42, 2),
            "depthM": round(W * 0.48, 2),
            "furniture": ["kitchen_counter", "dining_table"],
        })
        rooms.append({
            "id": "cabin_bedroom",
            "name": "Bedroom / Loft",
            "floor": min(spec.floors, 2),
            "type": "bedroom",
            "x": 0.0,
            "z": round(-W * 0.24, 2),
            "widthM": round(L * 0.65, 2),
            "depthM": round(W * 0.36, 2),
            "furniture": ["bed", "side_lamp"],
        })
        return rooms

    if spec.typology == "courtyard" or spec.has_central_courtyard:
        cw = (spec.courtyard or {}).get("widthM", round(min(4.0, L * 0.28), 2))
        cd = (spec.courtyard or {}).get("depthM", round(min(3.4, W * 0.28), 2))
        rooms.append({
            "id": "courtyard",
            "name": "Central Courtyard (Nadumuttam)",
            "floor": 1,
            "type": "courtyard",
            "x": 0.0,
            "z": -0.2,
            "widthM": cw,
            "depthM": cd,
            "furniture": ["tulsi_katte"],
        })
        rooms.append({
            "id": "living_hall",
            "name": "Living Hall",
            "floor": 1,
            "type": "living",
            "x": round(-L * 0.30, 2),
            "z": round(W * 0.14, 2),
            "widthM": round(L * 0.34, 2),
            "depthM": round(W * 0.42, 2),
            "furniture": ["L_sofa", "coffee_table", "rug", "standing_lamp"],
        })
        rooms.append({
            "id": "kitchen_dining",
            "name": "Kitchen & Dining",
            "floor": 1,
            "type": "kitchen",
            "x": round(L * 0.30, 2),
            "z": round(W * 0.14, 2),
            "widthM": round(L * 0.34, 2),
            "depthM": round(W * 0.42, 2),
            "furniture": ["kitchen_counter", "dining_table"],
        })
        rooms.append({
            "id": "bedroom_1",
            "name": "Master Bedroom",
            "floor": 1,
            "type": "bedroom",
            "x": round(-L * 0.25, 2),
            "z": round(-W * 0.30, 2),
            "widthM": round(L * 0.44, 2),
            "depthM": round(W * 0.32, 2),
            "furniture": ["bed", "wardrobe", "side_lamp"],
        })
        rooms.append({
            "id": "bedroom_2",
            "name": "Bedroom 2",
            "floor": 1,
            "type": "bedroom",
            "x": round(L * 0.25, 2),
            "z": round(-W * 0.30, 2),
            "widthM": round(L * 0.44, 2),
            "depthM": round(W * 0.32, 2),
            "furniture": ["bed", "wardrobe", "study_desk"],
        })
        return rooms

    # Modern / Duplex / Villa residential layout
    rooms.append({
        "id": "living_hall",
        "name": "Living Hall",
        "floor": 1,
        "type": "living",
        "x": round(-L * 0.25, 2),
        "z": round(W * 0.24, 2),
        "widthM": round(L * 0.46, 2),
        "depthM": round(W * 0.46, 2),
        "furniture": ["L_sofa", "coffee_table", "rug", "standing_lamp"],
    })
    rooms.append({
        "id": "kitchen_dining",
        "name": "Kitchen & Dining",
        "floor": 1,
        "type": "kitchen",
        "x": round(L * 0.25, 2),
        "z": round(W * 0.22, 2),
        "widthM": round(L * 0.46, 2),
        "depthM": round(W * 0.46, 2),
        "furniture": ["kitchen_counter", "dining_table"],
    })
    for b in range(spec.bedrooms):
        floor_num = 1 if (spec.floors == 1 or b == 0) else (2 + ((b - 1) % max(1, spec.floors - 1)))
        side_x = -L * 0.25 if b % 2 == 0 else L * 0.25
        side_z = -W * 0.24 if floor_num == 1 else (W * 0.18 if b % 2 == 1 else -W * 0.16)
        rooms.append({
            "id": f"bedroom_{b + 1}",
            "name": f"Bedroom {b + 1}",
            "floor": floor_num,
            "type": "bedroom",
            "x": round(side_x, 2),
            "z": round(side_z, 2),
            "widthM": round(L * 0.42, 2),
            "depthM": round(W * 0.38, 2),
            "furniture": ["bed", "wardrobe", "side_lamp"],
        })
    for bath in range(spec.bathrooms):
        floor_num = 1 if (spec.floors == 1 or bath == 0) else (2 + ((bath - 1) % max(1, spec.floors - 1)))
        bath_x = -L * 0.34 if bath % 2 == 0 else L * 0.34
        bath_z = -W * 0.34 if bath < 3 else W * 0.34
        rooms.append({
            "id": f"bathroom_{bath + 1}",
            "name": f"Bath {bath + 1}",
            "floor": floor_num,
            "type": "bathroom",
            "x": round(bath_x, 2),
            "z": round(bath_z, 2),
            "widthM": round(L * 0.24, 2),
            "depthM": round(W * 0.24, 2),
            "furniture": ["vanity", "wc"],
        })
    return rooms


def synthesize_p5_code(spec: BuildingSpec, rooms_override: list[dict] | None = None) -> dict:
    """Return executable p5.js WEBGL source code and exact line-by-line breakdown."""
    rooms = rooms_override or _default_rooms_for_spec(spec)
    spec_payload = {
        "name": spec.name,
        "typology": spec.typology,
        "architecturalStyle": spec.architectural_style,
        "floors": spec.floors,
        "length": spec.length,
        "width": spec.width,
        "floorHeight": spec.floor_height,
        "hasCentralCourtyard": spec.has_central_courtyard,
        "courtyard": spec.courtyard,
        "balcony": spec.balcony,
        "balconyCount": spec.balcony_count,
        "rooftopGarden": spec.rooftop_garden,
        "frontGarden": spec.front_garden,
        "rainwaterHarvesting": spec.rainwater_harvesting,
        "solarPV": spec.solar_pv,
        "blocks": spec.materials.blocks,
        "roofing": spec.materials.roofing,
        "glass": spec.materials.glass,
        "rooms": rooms,
    }
    spec_json = json.dumps(spec_payload, indent=2)

    sections: list[tuple[str, str, str, str, str]] = []

    sec_setup = f"""// ECOBUILD AI — Generated p5.js WEBGL Sketch ({spec.name} | {spec.architectural_style})
let hideRoof = false;
let cutawayMode = false;
let nightMode = false;
let camX = 0, camY = -125, camZ = 470;
let camYaw = 0, camPitch = -0.32;
let isDragging = false, prevMouseX = 0, prevMouseY = 0;
const SCALE = 24, GROUND_Y = 160;

const BUILDING_SPEC = {spec_json};

function setup() {{
  let cnv = createCanvas(windowWidth, windowHeight, WEBGL);
  cnv.elt.setAttribute('tabindex', '0');
  cnv.elt.oncontextmenu = () => false;
}}

function draw() {{
  updateCameraMovement();
  lightFalloff(1.0, 0.0035, 0.000012);
  if (nightMode) {{
    background(18, 22, 36);
    ambientLight(35, 32, 42);
    directionalLight(65, 80, 120, -0.4, 0.8, -0.5);
  }} else {{
    background(215, 180, 145);
    ambientLight(75, 68, 60);
    directionalLight(175, 145, 110, -0.6, 0.8, -0.4);
  }}
  let b = nightMode ? 1.15 : 0.85;
  for (let f = 1; f <= BUILDING_SPEC.floors; f++) {{
    let ly = GROUND_Y - 16 - (f - 0.5) * BUILDING_SPEC.floorHeight * SCALE;
    pointLight(185 * b, 135 * b, 75 * b, 0, ly, 0);
  }}
  drawFoundationAndGarden();
  drawWallsAndOpenings();
  drawInteriors();
  if (!hideRoof) drawRoofAndSustainability();
}}"""
    sections.append((
        "setup & lighting",
        f"Scene Setup & Golden-Dusk / Night Lighting ({spec.architectural_style})",
        "setup() / draw()",
        "Configures the p5.js WEBGL canvas with lightFalloff(1.0, 0.0035, 0.000012) and Golden Dusk / Cozy Night Lantern ambient and point lighting.",
        "exterior",
    ))

    sec_foundation = """function drawFoundationAndGarden() {
  let Lpx = BUILDING_SPEC.length * SCALE;
  let Wpx = BUILDING_SPEC.width * SCALE;
  let isKatcha = BUILDING_SPEC.typology === 'katcha';
  drawBox(0, GROUND_Y + 6, 0, Lpx + 520, 10, Wpx + 520, 75, 110, 62);
  drawBox(0, GROUND_Y, 10, Lpx + 130, 4, Wpx + 130, isKatcha ? 148 : 135, isKatcha ? 124 : 82, isKatcha ? 90 : 60);
  drawBox(0, GROUND_Y - (isKatcha ? 4 : 8), 0, Lpx + 20, isKatcha ? 8 : 16, Wpx + 20, isKatcha ? 132 : 115, isKatcha ? 96 : 64, isKatcha ? 62 : 48);
  if (BUILDING_SPEC.frontGarden) {
    drawBox(-Lpx * 0.3, GROUND_Y - 2, Wpx * 0.5 + 75, Lpx * 0.42, 4, 80, 66, 126, 62);
    drawBox(Lpx * 0.3, GROUND_Y - 2, Wpx * 0.5 + 75, Lpx * 0.42, 4, 80, 66, 126, 62);
  }
}"""
    sections.append((
        "drawFoundationAndGarden",
        f"Plinth, Mud/Stone Apron & Garden ({spec.length:g}m × {spec.width:g}m)",
        "drawFoundationAndGarden()",
        f"Builds the {spec.length:g}m × {spec.width:g}m plinth ({'low earthen plinth' if spec.typology == 'katcha' else 'raised stone/laterite plinth'}) and site landscaping.",
        "exterior",
    ))

    sec_walls = """function drawWallsAndOpenings() {
  let Lpx = BUILDING_SPEC.length * SCALE;
  let Wpx = BUILDING_SPEC.width * SCALE;
  let Hpx = BUILDING_SPEC.floorHeight * SCALE;
  let wallCol = BUILDING_SPEC.typology === 'katcha'
    ? [168, 126, 86]
    : (BUILDING_SPEC.typology === 'aframe' ? [138, 92, 54] : (BUILDING_SPEC.blocks === 'clay_brick' ? [196, 122, 88] : [228, 224, 214]));
  for (let f = 1; f <= BUILDING_SPEC.floors; f++) {
    let baseY = GROUND_Y - 16 - (f - 1) * Hpx;
    let midY = baseY - Hpx / 2;
    drawBox(0, baseY + 2, 0, Lpx + 4, 5, Wpx + 4, 184, 178, 168);
    drawBox(0, midY, -Wpx / 2, Lpx, Hpx, 6, ...wallCol);
    drawBox(-Lpx / 2, midY, 0, 6, Hpx, Wpx, ...wallCol);
    if (!cutawayMode) {
      drawBox(Lpx / 2, midY, 0, 6, Hpx, Wpx, ...wallCol);
      drawBox(0, midY, Wpx / 2, Lpx, Hpx, 6, ...wallCol);
    }
  }
}"""
    sections.append((
        "drawWallsAndOpenings",
        f"{spec.floors}-Storey Envelope Walls ({spec.typology.upper()} typology)",
        "drawWallsAndOpenings()",
        f"Extrudes {spec.floors}-floor walls for the {spec.architectural_style} typology using {'rammed-earth mud plaster (168,126,86)' if spec.typology == 'katcha' else spec.materials.blocks} and dynamic cutaway openings.",
        "living",
    ))

    sec_interiors = """function drawInteriors() {
  let Hpx = BUILDING_SPEC.floorHeight * SCALE;
  if (BUILDING_SPEC.hasCentralCourtyard && BUILDING_SPEC.courtyard) {
    let cw = BUILDING_SPEC.courtyard.widthM * SCALE;
    let cd = BUILDING_SPEC.courtyard.depthM * SCALE;
    drawBox(0, GROUND_Y - 18, -4, cw, 4, cd, 98, 38, 30);
    drawBox(0, GROUND_Y - 28, -4, 18, 18, 18, 150, 62, 44);
  }
  for (let room of BUILDING_SPEC.rooms) {
    let ry = GROUND_Y - 17 - (room.floor - 1) * Hpx;
    let rx = room.x * SCALE, rz = room.z * SCALE;
    let rw = room.widthM * SCALE, rd = room.depthM * SCALE;
    drawBox(rx, ry - 12, rz - rd / 2, rw, 24, 3, 206, 198, 186);
    if (room.furniture && room.furniture.includes('charpai')) drawBox(rx, ry - 5, rz, 42, 8, 24, 134, 88, 48);
    if (room.furniture && room.furniture.includes('chulha')) drawBox(rx + 12, ry - 6, rz - 12, 18, 12, 14, 124, 88, 62);
    if (room.type === 'living') drawBox(rx, ry - 6, rz, 28, 10, 44, 88, 108, 96);
    if (room.type === 'bedroom' && (!room.furniture || !room.furniture.includes('charpai'))) drawBox(rx, ry - 7, rz, 44, 10, 36, 108, 68, 42);
    if (room.type === 'kitchen' && (!room.furniture || !room.furniture.includes('chulha'))) drawBox(rx, ry - 10, rz - 12, 46, 20, 14, 212, 208, 198);
  }
}"""
    cam_interior_focus = "courtyard" if spec.typology == "courtyard" else ("living" if spec.typology == "katcha" else "bedrooms")
    sections.append((
        "drawInteriors",
        f"Procedural Rooms & Typology Furniture ({len(rooms)} zones)",
        "drawInteriors()",
        "Generates room partitions and typology-matched furniture (charpai, chulha & earthen pots for Katcha; Tulsi Katte for Courtyard; sofas, beds & counters for Modern/A-Frame) directly from rooms[].",
        cam_interior_focus,
    ))

    sec_roof = """function drawRoofAndSustainability() {
  let Lpx = BUILDING_SPEC.length * SCALE;
  let Wpx = BUILDING_SPEC.width * SCALE;
  let roofY = GROUND_Y - 16 - BUILDING_SPEC.floors * BUILDING_SPEC.floorHeight * SCALE;
  if (BUILDING_SPEC.typology === 'katcha') {
    push(); translate(0, roofY - 22, -Wpx * 0.28); rotateX(0.42); fill(186, 152, 86); noStroke(); box(Lpx + 34, 7, Wpx * 0.64); pop();
    push(); translate(0, roofY - 22, Wpx * 0.28); rotateX(-0.42); fill(186, 152, 86); noStroke(); box(Lpx + 34, 7, Wpx * 0.64); pop();
  } else if (BUILDING_SPEC.typology === 'aframe') {
    push(); translate(0, roofY - 38, -Wpx * 0.26); rotateX(0.72); fill(96, 62, 38); noStroke(); box(Lpx + 26, 7, Wpx * 0.78); pop();
    push(); translate(0, roofY - 38, Wpx * 0.26); rotateX(-0.72); fill(96, 62, 38); noStroke(); box(Lpx + 26, 7, Wpx * 0.78); pop();
  } else if (BUILDING_SPEC.hasCentralCourtyard) {
    push(); translate(0, roofY - 18, -Wpx * 0.34); rotateX(0.32); fill(148, 58, 36); noStroke(); box(Lpx + 28, 7, Wpx * 0.38); pop();
    push(); translate(0, roofY - 18, Wpx * 0.34); rotateX(-0.32); fill(148, 58, 36); noStroke(); box(Lpx + 28, 7, Wpx * 0.38); pop();
  } else {
    drawBox(0, roofY + 2, 0, Lpx + 8, 6, Wpx + 8, 186, 186, 178);
    if (BUILDING_SPEC.rooftopGarden) drawBox(0, roofY - 3, 0, Lpx - 10, 4, Wpx - 10, 62, 134, 66);
  }
  if (BUILDING_SPEC.solarPV) {
    push(); translate(Lpx * 0.2, roofY - 14, -Wpx * 0.15); rotateX(0.35); fill(32, 54, 96); noStroke(); box(46, 3, 28); pop();
  }
  if (BUILDING_SPEC.rainwaterHarvesting) {
    drawBox(-Lpx * 0.5 - 16, GROUND_Y - 12, -Wpx * 0.35, 22, 24, 22, 64, 128, 148);
  }
}

function drawBox(x, y, z, w, h, d, r, g, b) {
  push(); translate(x, y, z); noStroke(); fill(r, g, b); box(w, h, d); pop();
}
function updateCameraMovement() {
  let lookX = camX + sin(camYaw) * cos(camPitch) * 100;
  let lookY = camY - sin(camPitch) * 100;
  let lookZ = camZ - cos(camYaw) * cos(camPitch) * 100;
  camera(camX, camY, camZ, lookX, lookY, lookZ, 0, 1, 0);
}
function mouseDragged() { camYaw += (mouseX - prevMouseX) * 0.005; camPitch = constrain(camPitch - (mouseY - prevMouseY) * 0.005, -1.5, 1.5); prevMouseX = mouseX; prevMouseY = mouseY; }
function mousePressed() { prevMouseX = mouseX; prevMouseY = mouseY; }
function keyPressed() { if (key === 'r' || key === 'R') hideRoof = !hideRoof; if (key === 'x' || key === 'X') cutawayMode = !cutawayMode; if (key === 'l' || key === 'L') nightMode = !nightMode; }"""
    sections.append((
        "drawRoofAndSustainability",
        f"Roof Geometry ({spec.roof_type}), Solar PV & RWH",
        "drawRoofAndSustainability()",
        f"Constructs the {spec.roof_type} roof system alongside optional rooftop Solar PV panels and Rainwater Harvesting sump.",
        "exterior",
    ))

    code_lines: list[str] = []
    breakdown: list[dict] = []
    raw_blocks = [sec_setup, sec_foundation, sec_walls, sec_interiors, sec_roof]
    for block, (_, comp, fn_name, expl, cam_target) in zip(raw_blocks, sections):
        start_line = len(code_lines) + 1
        block_lines = block.splitlines()
        code_lines.extend(block_lines)
        end_line = len(code_lines)
        code_lines.append("")
        breakdown.append({
            "lineRange": f"Lines {start_line}–{end_line}",
            "functionName": fn_name,
            "architecturalComponent": comp,
            "engineeringExplanation": expl,
            "cameraPreset": cam_target,
        })

    return {
        "p5jsCode": "\n".join(code_lines).strip() + "\n",
        "lineByLineBreakdown": breakdown,
    }
