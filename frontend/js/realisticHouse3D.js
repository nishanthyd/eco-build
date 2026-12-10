/**
 * ECOBUILD AI — Hyper-Realistic 3D Architectural PBR Engine (Three.js)
 * Features:
 *  - Procedural PBR CanvasTextures (Stucco Plaster, Clay Brick, Fly-Ash, Mud Plaster,
 *    Teak Timber, Mangalore Terracotta Tile, Thatch, Natural Stone, Lush Grass)
 *  - Real-time Directional Sun Shadows (PCFSoftShadowMap) + ACESFilmicToneMapping
 *  - Parametric Support for: Modern Eco-Villa, Heritage Thotti Mane Courtyard,
 *    Katcha Mud & Thatch, and A-Frame Timber Cabin
 *  - Hollow floor shells, recessed mullion glass (depthWrite: false), cantilevered balconies,
 *    interiors, tilted Solar PV, rooftop green gardens, and RWH unit
 *  - OrbitControls + Camera Presets + Cutaway, Top Plan & Golden-Hour / Night Modes
 *  - Seamless window.* bridge for studio.js, pdf_exporter.js, and presentation_board.js
 */

import * as THREE from "/assets/three/three.module.js";
import { OrbitControls } from "/assets/three/OrbitControls.js";
import { buildThottiManeHouse } from "/js/buildThottiManeHouse.js";
import { buildKatchaHouse } from "/js/buildKatchaHouse.js";
import { buildAFrameHouse } from "/js/buildAFrameHouse.js";

export class EcoBuild3DViewer {
  constructor(containerElement) {
    this.container = containerElement;
    this.scene = new THREE.Scene();
    this.houseGroup = new THREE.Group();
    this.envGroup = new THREE.Group();
    this.interiorLights = [];
    this.roofGroup = null;
    this.lastSpecHash = "";
    this.currentAnalysis = null;
    this._cameraAnim = null;
    this._lastFrameTime = performance.now();
    this._keysDown = new Set();
    this._hoveredFloorIndex = null;

    this.state = {
      cutaway: false,
      roofHidden: false,
      nightMode: false,
      viewMode: "exterior", // "exterior" | "interior" | "floorplan"
      compareMode: "ecobuild", // "ecobuild" | "traditional"
      interiorActive: false,
      activeInteriorFloor: 1,
      activeInteriorLabel: "Ground Floor",
      interiorCameraMode: "cutaway", // "cutaway" | "eye"
      interiorTheme: "terracotta_cane",
      furnitureVisible: true,
      breezeActive: false,
      activeFloor: 0,
      floors: 3,
    };

    this.currentSpec = {
      typology: "modern",
      architectural_style: "Modern",
      interior_theme: "terracotta_cane",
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
      rainwater_harvesting: true,
      solar_pv: true,
      materials: {
        blocks: "aac_block",
        roofing: "green_roof_system",
        glass: "double_glazed",
      },
    };

    this.initRenderer();
    this.initCameraAndControls();
    this.initLighting();
    this.materials = this.createProceduralPBRMaterials();
    this.interiorThemes = this._createInteriorThemes(this.materials);
    const initTheme = this.interiorThemes.terracotta_cane;
    this.interiorMaterials = {
      floor: new THREE.MeshStandardMaterial({ map: initTheme.floorTex, color: 0xffffff, roughness: 0.52, metalness: 0.05 }),
      wall: new THREE.MeshStandardMaterial({ color: initTheme.wallHex, bumpMap: this.materials.stucco.bumpMap, bumpScale: 0.012, roughness: 0.88 }),
      cabinet: new THREE.MeshStandardMaterial({ map: initTheme.cabinetTex, color: 0xffffff, roughness: 0.56, metalness: 0.04 }),
      accent: new THREE.MeshStandardMaterial({ color: initTheme.accentHex, roughness: 0.84 }),
      bathTile: new THREE.MeshStandardMaterial({ color: 0xd6ddd7, roughness: 0.72 }),
      counter: new THREE.MeshStandardMaterial({ color: 0x262b2a, roughness: 0.34, metalness: 0.14 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.25 }),
      foliage: new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.78 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xd0d5d8, roughness: 0.22, metalness: 0.85 }),
    };
    this.buildEnvironment(this.currentSpec);

    this.scene.add(this.envGroup);
    this.scene.add(this.houseGroup);

    this._floorHighlightBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x2f6f4e, transparent: true, opacity: 0.92 })
    );
    this._floorHighlightBox.visible = false;
    this.scene.add(this._floorHighlightBox);

    this._breezeArrows = [];
    this.breezeGroup = this._buildBreezeGroup();
    this.breezeGroup.visible = false;
    this.scene.add(this.breezeGroup);

    this.buildHouse(this.currentSpec);
    this._initRaycaster();
    this._initKeyboardWalk();

    if (typeof ResizeObserver !== "undefined" && this.container) {
      this._ro = new ResizeObserver(() => this.onResize());
      this._ro.observe(this.container);
    }
    window.addEventListener("resize", () => this.onResize());
    this.animate();
  }

  // =========================================================================
  // 1. RENDERER, CAMERA & CONTROLS
  // =========================================================================

  initRenderer() {
    const w = this.container.clientWidth || 720;
    const h = this.container.clientHeight || 520;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.renderer.domElement.setAttribute("tabindex", "0");
    this.renderer.domElement.setAttribute("aria-label", "Interactive 3D building model canvas");

    this.container.innerHTML = "";
    this.container.appendChild(this.renderer.domElement);
  }

  initCameraAndControls() {
    const w = this.container.clientWidth || 720;
    const h = this.container.clientHeight || 520;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 280);
    this.camera.position.set(17.5, 12.5, 19.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 65;
    this.controls.target.set(0, 3.2, 0);
    this.controls.update();
  }

  // =========================================================================
  // 2. ARCHITECTURAL THREE-POINT & GOLDEN-HOUR LIGHTING
  // =========================================================================

  initLighting() {
    this.scene.background = new THREE.Color(0xdce6ee);
    this.scene.fog = new THREE.FogExp2(0xdce6ee, 0.0095);

    this.hemiLight = new THREE.HemisphereLight(0xfff5e4, 0x4a5d42, 0.78);
    this.hemiLight.position.set(0, 35, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe6c2, 2.35);
    this.sunLight.position.set(18, 26, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 80;
    const d = 20;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xb8d4f0, 0.65);
    this.rimLight.position.set(-16, 14, -18);
    this.scene.add(this.rimLight);
  }

  setNightMode(isNight) {
    this.state.nightMode = Boolean(isNight);
    if (this.state.nightMode) {
      this.scene.background = new THREE.Color(0x111726);
      this.scene.fog.color.setHex(0x111726);
      this.sunLight.color.setHex(0x7a98cc);
      this.sunLight.intensity = 0.55;
      this.hemiLight.intensity = 0.3;
      this.interiorLights.forEach((l) => (l.intensity = 3.2));
    } else {
      this.scene.background = new THREE.Color(0xdce6ee);
      this.scene.fog.color.setHex(0xdce6ee);
      this.hemiLight.intensity = 0.78;
      this.interiorLights.forEach((l) => (l.intensity = 1.4));
      this.setSunHour(this.state.sunHour ?? 10.5);
    }
  }

  setSunHour(hour) {
    const h = Math.max(7, Math.min(18, Number(hour) || 10.5));
    this.state.sunHour = h;
    const progress = (h - 6) / 12; // 0 = 6 AM (East +X), 0.5 = Noon (South +Z), 1 = 6 PM (West -X)
    const elev = Math.max(0.18, Math.sin(progress * Math.PI) * (Math.PI * 0.40));
    const az = (1 - progress) * Math.PI;
    const dist = 34;
    const sx = dist * Math.cos(elev) * Math.cos(az);
    const sy = dist * Math.sin(elev);
    const sz = dist * Math.cos(elev) * Math.sin(az) * 0.65;
    this.sunLight.position.set(sx, sy, sz);

    if (!this.state.nightMode) {
      const goldenness = Math.max(0, 1 - Math.sin(progress * Math.PI));
      const warm = new THREE.Color(0xffbe7b);
      const noon = new THREE.Color(0xfff1da);
      this.sunLight.color.copy(noon).lerp(warm, goldenness * 0.85);
      this.sunLight.intensity = 1.65 + Math.sin(progress * Math.PI) * 0.85;
    }
    return h;
  }

  // =========================================================================
  // 3. PROCEDURAL PBR TEXTURES
  // =========================================================================

  createProceduralPBRMaterials() {
    const makeTexture = (drawFn, repeatX = 2, repeatY = 2) => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      drawFn(ctx, 512, 512);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const stuccoTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#ebe5d8";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 12000; i++) {
        const v = 220 + ((i * 19) % 26);
        ctx.fillStyle = `rgb(${v},${v - 5},${v - 14})`;
        ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
      }
    }, 3, 3);

    const brickTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#b86b4b";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        const off = (y / 32) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < w; x += 64) {
          const shade = 165 + ((x + y) % 30);
          ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.56)}, ${Math.floor(shade * 0.40)})`;
          ctx.fillRect(x + off + 2, y + 2, 60, 28);
        }
      }
    }, 3, 2);

    const flyashTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#c8b898";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        const off = (y / 32) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < w; x += 64) {
          ctx.fillStyle = "#cfc0a2";
          ctx.fillRect(x + off + 2, y + 2, 60, 28);
          ctx.strokeStyle = "#a8987c";
          ctx.strokeRect(x + off + 2, y + 2, 60, 28);
        }
      }
    }, 3, 2);

    const woodTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#7c4c2b";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? "#6e4123" : "#875431";
        ctx.fillRect(0, y, w, 30);
        ctx.fillStyle = "#3d2210";
        ctx.fillRect(0, y + 30, w, 2);
      }
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = "rgba(40,20,8,0.12)";
        ctx.fillRect((i * 89) % w, (i * 53) % h, 28, 1);
      }
    }, 2, 2);

    const tileTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#9e4328";
      ctx.fillRect(0, 0, w, h);
      const cols = 16;
      const rows = 8;
      const cw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const grad = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
          grad.addColorStop(0, "#782e19");
          grad.addColorStop(0.5, "#b85233");
          grad.addColorStop(1, "#6e2814");
          ctx.fillStyle = grad;
          ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        }
      }
    }, 4, 3);

    const stoneTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#6e6a63";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 64;
        for (let x = -64; x < w; x += 128) {
          const shade = 95 + ((x * 7 + y * 3) % 25);
          ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
          ctx.fillRect(x + offset + 3, y + 3, 122, 58);
        }
      }
    }, 4, 2);

    const grassTex = makeTexture((ctx, w, h) => {
      ctx.fillStyle = "#4c6e3b";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 16000; i++) {
        const g = 90 + ((i * 29) % 48);
        ctx.fillStyle = `rgb(${Math.floor(g * 0.65)},${g},${Math.floor(g * 0.52)})`;
        ctx.fillRect((i * 113) % w, (i * 197) % h, 2, 4);
      }
    }, 14, 14);

    return {
      stucco: new THREE.MeshStandardMaterial({
        map: stuccoTex,
        bumpMap: stuccoTex,
        bumpScale: 0.015,
        roughness: 0.85,
        metalness: 0.02,
      }),
      clayBrick: new THREE.MeshStandardMaterial({
        map: brickTex,
        bumpMap: brickTex,
        bumpScale: 0.025,
        roughness: 0.86,
      }),
      flyashBrick: new THREE.MeshStandardMaterial({
        map: flyashTex,
        bumpMap: flyashTex,
        bumpScale: 0.02,
        roughness: 0.85,
      }),
      mudPlaster: new THREE.MeshStandardMaterial({
        color: 0xa67c52,
        bumpMap: stuccoTex,
        bumpScale: 0.032,
        roughness: 0.94,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: woodTex,
        bumpMap: woodTex,
        bumpScale: 0.02,
        roughness: 0.58,
        metalness: 0.05,
      }),
      bamboo: new THREE.MeshStandardMaterial({
        color: 0x9c8248,
        bumpMap: woodTex,
        bumpScale: 0.015,
        roughness: 0.68,
      }),
      terracotta: new THREE.MeshStandardMaterial({
        map: tileTex,
        bumpMap: tileTex,
        bumpScale: 0.035,
        roughness: 0.65,
      }),
      thatch: new THREE.MeshStandardMaterial({
        color: 0xb89654,
        bumpMap: grassTex,
        bumpScale: 0.05,
        roughness: 0.95,
      }),
      stone: new THREE.MeshStandardMaterial({
        map: stoneTex,
        bumpMap: stoneTex,
        bumpScale: 0.03,
        roughness: 0.88,
      }),
      darkSteel: new THREE.MeshStandardMaterial({
        color: 0x24292e,
        roughness: 0.35,
        metalness: 0.75,
      }),
      concreteSlab: new THREE.MeshStandardMaterial({
        color: 0xc8c5bd,
        roughness: 0.78,
        metalness: 0.05,
      }),
      reflectiveRoof: new THREE.MeshStandardMaterial({
        color: 0xedf2ef,
        roughness: 0.35,
        metalness: 0.08,
      }),
      glassDouble: new THREE.MeshPhysicalMaterial({
        color: 0x8ec6de,
        transparent: true,
        opacity: 0.40,
        roughness: 0.06,
        metalness: 0.12,
        reflectivity: 0.92,
        clearcoat: 1.0,
        depthWrite: false,
      }),
      glassSingle: new THREE.MeshPhysicalMaterial({
        color: 0xb8e0ee,
        transparent: true,
        opacity: 0.32,
        roughness: 0.1,
        metalness: 0.08,
        reflectivity: 0.8,
        clearcoat: 0.8,
        depthWrite: false,
      }),
      solarCell: new THREE.MeshStandardMaterial({
        color: 0x162d4c,
        roughness: 0.22,
        metalness: 0.65,
      }),
      grass: new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: 0.92,
      }),
      redOxideFloor: new THREE.MeshStandardMaterial({
        color: 0x7d3527,
        roughness: 0.38,
        metalness: 0.08,
      }),
      warmGlow: new THREE.MeshStandardMaterial({
        color: 0xffd28a,
        emissive: 0xffa834,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      }),
    };
  }

  _createInteriorThemes(baseMats) {
    const makeTex = (drawFn, rx = 4, ry = 4) => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext("2d");
      drawFn(ctx, 256, 256);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const terracottaKotaTex = makeTex((ctx, w, h) => {
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 64) {
          const alt = ((x + y) / 64) % 2 === 0;
          ctx.fillStyle = alt ? "#b86a4b" : "#7e7868";
          ctx.fillRect(x, y, 64, 64);
          ctx.strokeStyle = "#dfd6c7";
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, 62, 62);
        }
      }
    }, 5, 5);

    const kotaCoolTex = makeTex((ctx, w, h) => {
      ctx.fillStyle = "#6e8276";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 64) {
          const s = 108 + ((x * 3 + y * 5) % 16);
          ctx.fillStyle = `rgb(${s - 4}, ${s + 14}, ${s + 4})`;
          ctx.fillRect(x + 1, y + 1, 62, 62);
        }
      }
    }, 4, 4);

    const athangudiTex = makeTex((ctx, w, h) => {
      ctx.fillStyle = "#f0e3cc";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 64) {
          ctx.fillStyle = "#9c4030";
          ctx.beginPath();
          ctx.moveTo(x + 32, y + 4);
          ctx.lineTo(x + 60, y + 32);
          ctx.lineTo(x + 32, y + 60);
          ctx.lineTo(x + 4, y + 32);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#2f4f3e";
          ctx.fillRect(x + 24, y + 24, 16, 16);
          ctx.strokeStyle = "#d9c3a3";
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, 64, 64);
        }
      }
    }, 5, 5);

    const terrazzoTex = makeTex((ctx, w, h) => {
      ctx.fillStyle = "#dfd9cd";
      ctx.fillRect(0, 0, w, h);
      const chips = ["#8f644d", "#5a6d5f", "#c69e63", "#707478", "#b9775b"];
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = chips[i % chips.length];
        const rx = (i * 53) % w;
        const ry = (i * 97) % h;
        ctx.fillRect(rx, ry, 3 + (i % 4), 2 + (i % 4));
      }
    }, 4, 4);

    const makeWoodWeaveTex = (baseHex, stripeHex, weave = false) =>
      makeTex((ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = stripeHex;
        for (let y = 0; y < h; y += 12) {
          ctx.fillRect(0, y, w, 2);
        }
        if (weave) {
          for (let x = 0; x < w; x += 16) {
            ctx.fillRect(x, 0, 2, h);
          }
        }
      }, 2, 2);

    return {
      terracotta_cane: {
        floorTex: terracottaKotaTex,
        wallHex: 0xf4efe4,
        cabinetTex: makeWoodWeaveTex("#c79e65", "#a77d46", true),
        accentHex: 0x8e4c36,
      },
      kota_lime: {
        floorTex: kotaCoolTex,
        wallHex: 0xfaf8f2,
        cabinetTex: makeWoodWeaveTex("#d3c1a2", "#b9a381", false),
        accentHex: 0x5d7863,
      },
      chettinad_athangudi: {
        floorTex: athangudiTex,
        wallHex: 0xf2e7d4,
        cabinetTex: makeWoodWeaveTex("#6b4229", "#4f2f1c", false),
        accentHex: 0xb58234,
      },
      bamboo_terrazzo: {
        floorTex: terrazzoTex,
        wallHex: 0xf5f2e9,
        cabinetTex: makeWoodWeaveTex("#be9455", "#9d7438", false),
        accentHex: 0x4b5e54,
      },
      _vitrifiedTex: makeTex((ctx, w, h) => {
        ctx.fillStyle = "#f2f0ea";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#dedad2";
        ctx.lineWidth = 2;
        for (let y = 0; y < h; y += 64) {
          for (let x = 0; x < w; x += 64) {
            ctx.strokeRect(x + 1, y + 1, 62, 62);
          }
        }
      }, 4, 4),
      _standardBoardTex: makeWoodWeaveTex("#d7d0c5", "#c8c0b4", false),
      _bambooReclaimedTex: makeWoodWeaveTex("#7c4e2d", "#5a361d", true),
    };
  }

  _buildBreezeGroup() {
    const grp = new THREE.Group();
    grp.name = "breeze_airflow_overlay";
    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0x2ec4b6,
      transparent: true,
      opacity: 0.48,
    });
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.88,
    });
    const paths = [
      [[-3.2, 1.35, 3.6], [-2.2, 1.42, 1.1], [-1.0, 1.38, -1.5], [-0.4, 1.45, -3.5]],
      [[0.4, 1.35, 3.6], [0.9, 1.44, 0.8], [1.8, 1.40, -1.6], [2.4, 1.46, -3.5]],
      [[3.2, 1.32, 2.8], [1.2, 1.40, 0.9], [-1.4, 1.36, -0.4], [-3.4, 1.42, -1.8]],
    ];
    this._breezeArrows = [];
    paths.forEach((pts, idx) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.032, 6, false), tubeMat);
      grp.add(tube);
      for (let k = 0; k < 2; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), arrowMat);
        cone.userData = { curve, phase: (idx * 0.27 + k * 0.5) % 1 };
        grp.add(cone);
        this._breezeArrows.push(cone);
      }
    });
    return grp;
  }

  setBreezeActive(active) {
    this.state.breezeActive = Boolean(active);
    this._applyFloorVisibility();
    notifyState();
    return this.state.breezeActive;
  }

  setInteriorSurfaceOverride(category, materialId) {
    if (!this.interiorMaterials || !this.interiorThemes) return;
    if (category === "floor") {
      if (materialId === "floor_vitrified_standard") {
        this.interiorMaterials.floor.map = this.interiorThemes._vitrifiedTex;
        this.interiorMaterials.floor.roughness = 0.22;
      } else if (materialId === "floor_kota_cool") {
        this.interiorMaterials.floor.map = this.interiorThemes.kota_lime.floorTex;
        this.interiorMaterials.floor.roughness = 0.52;
      } else if (materialId === "floor_athangudi") {
        this.interiorMaterials.floor.map = this.interiorThemes.chettinad_athangudi.floorTex;
        this.interiorMaterials.floor.roughness = 0.44;
      } else {
        const t = this.interiorThemes[this.state.interiorTheme] || this.interiorThemes.terracotta_cane;
        this.interiorMaterials.floor.map = t.floorTex;
      }
      this.interiorMaterials.floor.needsUpdate = true;
    } else if (category === "wall") {
      if (materialId === "wall_regular_paint") {
        this.interiorMaterials.wall.color.setHex(0xfbfaf7);
        this.interiorMaterials.wall.roughness = 0.42;
      } else if (materialId === "wall_zero_voc_mineral") {
        this.interiorMaterials.wall.color.setHex(0xf2ebd9);
        this.interiorMaterials.wall.roughness = 0.85;
      } else if (materialId === "wall_lime_plaster") {
        this.interiorMaterials.wall.color.setHex(0xfaf6ec);
        this.interiorMaterials.wall.roughness = 0.94;
      } else {
        this.interiorMaterials.wall.color.setHex(0xf4efe4);
        this.interiorMaterials.wall.roughness = 0.9;
      }
      this.interiorMaterials.wall.needsUpdate = true;
    } else if (category === "joinery") {
      if (materialId === "joinery_standard_board") {
        this.interiorMaterials.cabinet.map = this.interiorThemes._standardBoardTex;
        this.interiorMaterials.cabinet.roughness = 0.72;
      } else if (materialId === "joinery_safe_e0") {
        this.interiorMaterials.cabinet.map = this.interiorThemes.kota_lime.cabinetTex;
        this.interiorMaterials.cabinet.roughness = 0.54;
      } else {
        this.interiorMaterials.cabinet.map = this.interiorThemes._bambooReclaimedTex;
        this.interiorMaterials.cabinet.roughness = 0.45;
      }
      this.interiorMaterials.cabinet.needsUpdate = true;
    }
    notifyState();
  }

  setInteriorTheme(themeKey) {
    const key = this.interiorThemes?.[themeKey] ? themeKey : "terracotta_cane";
    const theme = this.interiorThemes[key];
    this.state.interiorTheme = key;
    if (this.currentSpec) this.currentSpec.interior_theme = key;
    if (!theme || !this.interiorMaterials) return key;

    this.interiorMaterials.floor.map = theme.floorTex;
    this.interiorMaterials.floor.needsUpdate = true;
    this.interiorMaterials.wall.color.setHex(theme.wallHex);
    this.interiorMaterials.wall.needsUpdate = true;
    this.interiorMaterials.cabinet.map = theme.cabinetTex;
    this.interiorMaterials.cabinet.needsUpdate = true;
    this.interiorMaterials.accent.color.setHex(theme.accentHex);
    this.interiorMaterials.accent.needsUpdate = true;
    notifyState();
    return key;
  }

  setInteriorPriority(priority) {
    const prio = ["budget", "balanced", "max_green"].includes(priority) ? priority : "balanced";
    if (!this.interiorMaterials) return prio;
    const floorRough = prio === "budget" ? 0.72 : prio === "max_green" ? 0.36 : 0.52;
    const cabRough = prio === "budget" ? 0.74 : prio === "max_green" ? 0.42 : 0.56;
    this.interiorMaterials.floor.roughness = floorRough;
    this.interiorMaterials.floor.needsUpdate = true;
    this.interiorMaterials.cabinet.roughness = cabRough;
    this.interiorMaterials.cabinet.needsUpdate = true;
    notifyState();
    return prio;
  }

  setFurnitureVisible(visible) {
    this.state.furnitureVisible = Boolean(visible);
    this._applyFloorVisibility();
    notifyState();
    return this.state.furnitureVisible;
  }

  // =========================================================================
  // 4. SITE ENVIRONMENT, LANDSCAPING & TREES
  // =========================================================================

  buildEnvironment(spec) {
    this.envGroup.clear();
    const isKatcha = (spec?.typology || "").toLowerCase() === "katcha";
    const W = Math.max(7, Math.min(30, spec?.length || 12));
    const D = Math.max(5, Math.min(24, spec?.width || 9));
    const halfPlotX = Math.max(13, W / 2 + 5.5);
    const halfPlotZ = Math.max(12, D / 2 + 5.5);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      this.materials.grass
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.envGroup.add(ground);

    // Subtle architectural N / S / E / W Vaastu Compass Rose ring around plot perimeter
    this._addVaastuCompassRing(Math.max(halfPlotX, halfPlotZ) + 2.2);

    // Stepping-stone pathway to main entrance
    for (let z = D / 2 + 1.2; z <= halfPlotZ + 0.5; z += 1.2) {
      const paver = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.08, 0.82),
        isKatcha ? this.materials.mudPlaster : this.materials.stone
      );
      paver.position.set(0, 0.04, z);
      paver.receiveShadow = true;
      paver.castShadow = true;
      this.envGroup.add(paver);
    }

    // Compound perimeter (bamboo fence for Katcha, stucco walls for Villa/Thotti)
    if (!isKatcha) {
      const wallMat = this.materials.stucco;
      const gateW = 3.2;
      const frontSeg = Math.max(2, halfPlotX - gateW / 2);
      const wallSpecs = [
        [0, -halfPlotZ, halfPlotX * 2, 0.32],
        [-halfPlotX, 0, 0.32, halfPlotZ * 2],
        [halfPlotX, 0, 0.32, halfPlotZ * 2],
        [-(gateW / 2 + frontSeg / 2), halfPlotZ, frontSeg, 0.32],
        [gateW / 2 + frontSeg / 2, halfPlotZ, frontSeg, 0.32],
      ];
      wallSpecs.forEach(([x, z, w, d]) => {
        const wm = new THREE.Mesh(new THREE.BoxGeometry(w, 1.05, d), wallMat);
        wm.position.set(x, 0.525, z);
        wm.castShadow = true;
        wm.receiveShadow = true;
        this.envGroup.add(wm);
      });
    } else {
      for (let x = -halfPlotX; x <= halfPlotX; x += 2.0) {
        if (Math.abs(x) < 1.8) continue;
        [-halfPlotZ, halfPlotZ].forEach((z) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.1, 8), this.materials.bamboo);
          post.position.set(x, 0.55, z);
          post.castShadow = true;
          this.envGroup.add(post);
        });
      }
    }

    // Front garden shrubs & planters
    if (spec?.front_garden !== false) {
      const gz = D / 2 + 2.6;
      [-W * 0.32, -W * 0.2, W * 0.2, W * 0.32].forEach((gx) => {
        this.envGroup.add(this.createGardenShrub(gx, gz, 0.52));
      });
    }

    // Trees placed along rear & far-left perimeter so front-right exterior/cutaway views stay clear
    [
      [-halfPlotX + 2.2, -halfPlotZ + 2.4, 1.12],
      [halfPlotX - 2.2, -halfPlotZ + 2.5, 1.02],
      [-halfPlotX + 2.2, halfPlotZ * 0.2, 0.9],
    ].forEach(([tx, tz, sc]) => {
      this.envGroup.add(this.createRealisticTree(tx, tz, sc));
    });
  }

  _addVaastuCompassRing(radius) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    const cx = 256;
    const cy = 256;
    const r = 216;

    ctx.strokeStyle = "rgba(247, 246, 241, 0.42)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = "rgba(247, 246, 241, 0.22)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const dirs = [
      { label: "N", angle: -Math.PI / 2, major: true },
      { label: "NE", angle: -Math.PI / 4, major: false },
      { label: "E", angle: 0, major: true },
      { label: "SE", angle: Math.PI / 4, major: false },
      { label: "S", angle: Math.PI / 2, major: true },
      { label: "SW", angle: (3 * Math.PI) / 4, major: false },
      { label: "W", angle: Math.PI, major: true },
      { label: "NW", angle: -(3 * Math.PI) / 4, major: false },
    ];
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    dirs.forEach(({ label, angle, major }) => {
      const tx = cx + Math.cos(angle) * (r + 18);
      const ty = cy + Math.sin(angle) * (r + 18);
      ctx.font = major ? "700 22px Inter, sans-serif" : "600 13px Inter, sans-serif";
      ctx.fillStyle = label === "N" ? "rgba(200, 214, 162, 0.95)" : major ? "rgba(247, 246, 241, 0.85)" : "rgba(247, 246, 241, 0.55)";
      ctx.fillText(label, tx, ty);

      const t1x = cx + Math.cos(angle) * (r - 6);
      const t1y = cy + Math.sin(angle) * (r - 6);
      const t2x = cx + Math.cos(angle) * (r + 4);
      const t2y = cy + Math.sin(angle) * (r + 4);
      ctx.strokeStyle = label === "N" ? "rgba(200, 214, 162, 0.95)" : "rgba(247, 246, 241, 0.55)";
      ctx.lineWidth = major ? 2.6 : 1.4;
      ctx.beginPath();
      ctx.moveTo(t1x, t1y);
      ctx.lineTo(t2x, t2y);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    const ringPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 2, radius * 2),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      })
    );
    ringPlane.rotation.x = -Math.PI / 2;
    ringPlane.position.y = 0.015;
    this.envGroup.add(ringPlane);
  }

  createGardenShrub(x, z, r = 0.5) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.75, 0.32, 12), this.materials.terracotta);
    pot.position.y = 0.16;
    pot.castShadow = true;
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.88 })
    );
    foliage.position.y = 0.32 + r * 0.65;
    foliage.castShadow = true;
    g.add(pot, foliage);
    return g;
  }

  createRealisticTree(x, z, scale = 1) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.36, 3.2, 10),
      this.materials.wood
    );
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    tree.add(trunk);

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x365e2c,
      roughness: 0.85,
    });
    [
      [0, 3.6, 0, 1.55],
      [-0.85, 3.1, 0.65, 1.15],
      [0.85, 3.2, -0.55, 1.2],
      [0.2, 4.3, 0.3, 1.1],
    ].forEach(([cx, cy, cz, r]) => {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
      crown.position.set(cx, cy, cz);
      crown.castShadow = true;
      crown.receiveShadow = true;
      tree.add(crown);
    });
    return tree;
  }

  // =========================================================================
  // 5. PARAMETRIC HYPER-REALISTIC HOUSE BUILDER (ALL TYPOLOGIES)
  // =========================================================================

  _resolveTypology(spec) {
    const t = (spec.typology || "").toLowerCase();
    if (["katcha", "courtyard", "aframe", "modern"].includes(t)) return t;
    if (spec.has_central_courtyard) return "courtyard";
    const text = [
      spec.architectural_style,
      spec.style,
      spec.roof_type,
      spec.prompt,
      spec.description,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (/\b(katcha|mud|thatch|earthen|cob|adobe)\b/.test(text)) return "katcha";
    if (/\b(a-frame|aframe|cabin|gable|pitched|loft)\b/.test(text)) return "aframe";
    if (/\b(thotti|nalukettu|courtyard|verandah|jagali)\b/.test(text)) return "courtyard";
    return "modern";
  }

  _resolveWallMaterial(spec, typology) {
    if (typology === "katcha") return this.materials.mudPlaster;
    if (typology === "aframe") return this.materials.wood;
    const blocks = spec.materials?.blocks || "aac_block";
    if (blocks === "clay_brick") return this.materials.clayBrick;
    if (blocks === "flyash_brick") return this.materials.flyashBrick;
    return this.materials.stucco;
  }

  _resolveGlassMaterial(spec) {
    return spec.materials?.glass === "single_glazed"
      ? this.materials.glassSingle
      : this.materials.glassDouble;
  }

  _resolveFootprintShape(spec) {
    const raw = (spec.footprintShape || "").trim();
    const text = [spec.description, spec.name, spec.architectural_style, spec.style]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (["L-shape", "U-shape", "T-shape"].includes(raw)) return raw;
    if (/\bl[- ]?shape|\bl[- ]?plan\b/.test(text)) return "L-shape";
    if (/\bu[- ]?shape|\bu[- ]?plan\b/.test(text)) return "U-shape";
    if (/\bt[- ]?shape|\bt[- ]?plan\b/.test(text)) return "T-shape";
    if (raw === "courtyard" || spec.has_central_courtyard) return "courtyard";
    return "rectangle";
  }

  _resolveWings(spec, shape) {
    const W = Math.max(6, Math.min(26, Number(spec.length) || 12));
    const D = Math.max(5, Math.min(22, Number(spec.width) || 9));
    const floors = Math.max(1, Math.min(3, Number(spec.floors) || 1));
    const roofType = spec.roof_type || "Flat Slab";

    if (Array.isArray(spec.wings) && spec.wings.length >= 2) {
      return spec.wings.map((w) => ({
        x: Number(w.x) || 0,
        z: Number(w.z) || 0,
        widthM: Math.max(3.5, Math.min(26, Number(w.widthM) || W * 0.5)),
        depthM: Math.max(3.5, Math.min(22, Number(w.depthM) || D * 0.5)),
        floors: Math.max(1, Math.min(3, Number(w.floors) || floors)),
        roofType: w.roofType || roofType,
      }));
    }

    if (shape === "L-shape") {
      const dMain = Math.max(4.4, D * 0.48);
      const wSide = Math.max(4.4, W * 0.45);
      const dSide = Math.max(4.0, D - dMain);
      return [
        { x: 0, z: -D / 2 + dMain / 2, widthM: W, depthM: dMain, floors, roofType },
        { x: -W / 2 + wSide / 2, z: -D / 2 + dMain + dSide / 2, widthM: wSide, depthM: dSide, floors, roofType },
      ];
    }
    if (shape === "U-shape") {
      const dSpine = Math.max(4.2, D * 0.40);
      const wArm = Math.max(3.6, W * 0.30);
      const dArm = Math.max(4.0, D - dSpine);
      const zArm = -D / 2 + dSpine + dArm / 2;
      return [
        { x: 0, z: -D / 2 + dSpine / 2, widthM: W, depthM: dSpine, floors, roofType },
        { x: -W / 2 + wArm / 2, z: zArm, widthM: wArm, depthM: dArm, floors, roofType },
        { x: W / 2 - wArm / 2, z: zArm, widthM: wArm, depthM: dArm, floors, roofType },
      ];
    }
    if (shape === "T-shape") {
      const dTop = Math.max(4.4, D * 0.45);
      const wStem = Math.max(4.4, W * 0.44);
      const dStem = Math.max(4.0, D - dTop);
      return [
        { x: 0, z: -D / 2 + dTop / 2, widthM: W, depthM: dTop, floors, roofType },
        { x: 0, z: -D / 2 + dTop + dStem / 2, widthM: wStem, depthM: dStem, floors, roofType },
      ];
    }
    return [{ x: 0, z: 0, widthM: W, depthM: D, floors, roofType }];
  }

  _buildOutdoorPatio(x, z, w, d) {
    if (w < 2.2 || d < 2.2) return;
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.22, d),
      this.materials.wood
    );
    deck.position.set(x, 0.11, z);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.houseGroup.add(deck);

    // Outdoor patio table + umbrella/seating accents
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 16), this.materials.stone);
    tbl.position.set(x, 0.78, z);
    tbl.castShadow = true;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.56, 10), this.materials.darkSteel);
    ped.position.set(x, 0.50, z);
    this.houseGroup.add(tbl, ped);

    [[-0.9, 0], [0.9, 0]].forEach(([dx, dz]) => {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), this.materials.wood);
      chair.position.set(x + dx, 0.43, z + dz);
      chair.castShadow = true;
      this.houseGroup.add(chair);
    });
    this.houseGroup.add(this.createGardenShrub(x + w * 0.35, z + d * 0.35, 0.45));
  }

  buildHouse(spec) {
    this.currentSpec = { ...this.currentSpec, ...spec };
    this.allocatedRooms = [];
    this.state.bedrooms = Math.max(1, Math.min(6, Number(this.currentSpec.bedrooms) || 3));
    this.state.bathrooms = Math.max(1, Math.min(6, Number(this.currentSpec.bathrooms) || 2));
    this.buildEnvironment(this.currentSpec);
    this.houseGroup.clear();
    this.interiorLights = [];

    const typology = this._resolveTypology(this.currentSpec);
    const shape = this._resolveFootprintShape(this.currentSpec);
    const isMultiWing = ["L-shape", "U-shape", "T-shape"].includes(shape);
    const isThotti = typology === "courtyard" && !isMultiWing;
    const isKatcha = typology === "katcha" && !isMultiWing;
    const isAframe = typology === "aframe" && !isMultiWing;

    if (isThotti) {
      buildThottiManeHouse(this, this.currentSpec);
      this._finalizeHouseBuild();
      return;
    }
    if (isKatcha) {
      buildKatchaHouse(this, this.currentSpec);
      this._finalizeHouseBuild();
      return;
    }
    if (isAframe) {
      buildAFrameHouse(this, this.currentSpec);
      this._finalizeHouseBuild();
      return;
    }

    const W = Math.max(6, Math.min(26, Number(this.currentSpec.length) || 12));
    const D = Math.max(5, Math.min(22, Number(this.currentSpec.width) || 9));
    const floors = Math.max(1, Math.min(3, Number(this.currentSpec.floors) || 1));
    const floorH = Math.max(2.7, Math.min(4.2, Number(this.currentSpec.floor_height) || 3.0));
    const wings = this._resolveWings(this.currentSpec, shape);
    this.state.floors = Math.max(floors, ...wings.map((w) => w.floors || floors));

    const wallMat = this._resolveWallMaterial(this.currentSpec, typology);
    const glassMat = this._resolveGlassMaterial(this.currentSpec);
    const floorMat = typology === "courtyard"
      ? (this.interiorMaterials?.floor || this.materials.redOxideFloor)
      : typology === "katcha"
        ? this.materials.mudPlaster
        : (this.interiorMaterials?.floor || this.materials.wood);
    const plinthH = typology === "katcha" ? 0.28 : 0.45;
    const isReflective = this.currentSpec.materials?.roofing === "reflective_membrane";
    const slopey = ["katcha", "courtyard", "aframe"].includes(typology);

    this.roofGroup = new THREE.Group();
    this.roofGroup.name = "roof_system";

    // Pick front-most wing for main entrance steps/door & cantilevered balconies
    let frontWingIdx = 0;
    let maxFrontZ = -Infinity;
    wings.forEach((w, idx) => {
      const fz = w.z + w.depthM / 2;
      if (fz > maxFrontZ) {
        maxFrontZ = fz;
        frontWingIdx = idx;
      }
    });

    wings.forEach((wing, wingIdx) => {
      const wW = wing.widthM;
      const wD = wing.depthM;
      const wFloors = wing.floors || floors;
      const wingGroup = new THREE.Group();
      wingGroup.name = `wing_${wingIdx}`;
      wingGroup.position.set(wing.x, 0, wing.z);

      // Wing Plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(wW + 0.55, plinthH, wD + 0.55),
        typology === "katcha" ? this.materials.mudPlaster : this.materials.stone
      );
      plinth.position.set(0, plinthH / 2, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      wingGroup.add(plinth);

      if (wingIdx === frontWingIdx && typology !== "katcha") {
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.4), this.materials.stone);
          step.position.set(0, 0.08 + s * 0.14, wD / 2 + 0.95 - s * 0.35);
          step.castShadow = true;
          step.receiveShadow = true;
          wingGroup.add(step);
        }
      }

      for (let f = 0; f < wFloors; f++) {
        const baseY = plinthH + f * floorH;
        const floorIdx = f + 1;
        const floorLabel =
          floorIdx === 1 ? "Ground Floor" : floorIdx === 2 ? "1st Floor" : floorIdx === 3 ? "2nd Floor" : `Floor ${floorIdx}`;
        const floorGroup = new THREE.Group();
        floorGroup.name = `floor_${floorIdx}`;
        floorGroup.userData.floorNumber = floorIdx;
        floorGroup.userData.floorIndex = floorIdx;
        floorGroup.userData.floorLabel = floorLabel;
        floorGroup.userData.floorBaseY = baseY + 0.14;
        floorGroup.userData.wingPos = { x: wing.x, z: wing.z, w: wW, d: wD };

        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(wW + 0.28, 0.22, wD + 0.28),
          typology === "katcha" ? this.materials.mudPlaster : this.materials.concreteSlab
        );
        slab.position.y = baseY;
        slab.castShadow = true;
        slab.receiveShadow = true;
        slab.userData.xrayCategory = "floor";
        floorGroup.add(slab);

        const innerFloor = new THREE.Mesh(
          new THREE.BoxGeometry(wW - 0.28, 0.04, wD - 0.28),
          floorMat
        );
        innerFloor.position.y = baseY + 0.12;
        innerFloor.receiveShadow = true;
        innerFloor.userData.xrayCategory = "flooring";
        floorGroup.add(innerFloor);

        this.buildHollowFloorWalls(
          floorGroup,
          wW,
          wD,
          floorH,
          baseY + 0.11,
          wallMat,
          glassMat,
          f === 0 && wingIdx === frontWingIdx,
          typology
        );
        this.buildFloorInterior(
          floorGroup,
          wW,
          wD,
          baseY + 0.14,
          f,
          typology,
          wingIdx === frontWingIdx,
          wing.x || 0,
          wing.z || 0
        );

        wingGroup.add(floorGroup);
      }

      if (this.currentSpec.balcony && typology !== "katcha" && wingIdx === frontWingIdx) {
        const count = Math.min(4, Number(this.currentSpec.balcony_count) || 1);
        for (let i = 0; i < count; i++) {
          const targetFloorIdx = wFloors === 1 ? 0 : 1 + (i % (wFloors - 1));
          const by = plinthH + targetFloorIdx * floorH;
          const bWidth = Math.min(3.0, wW * 0.42);
          const bx = count > 1 ? (i % 2 === 0 ? -wW * 0.22 : wW * 0.22) : 0;
          const targetGroup = wingGroup.children.find((c) => c.name === `floor_${targetFloorIdx + 1}`) || wingGroup;
          this.buildCantileverBalcony(targetGroup, bx, by, wD / 2 + 0.65, bWidth, glassMat);
        }
      }

      this.houseGroup.add(wingGroup);

      // Wing Roof inside shared toggleable roofGroup
      const wingTopY = plinthH + wFloors * floorH;
      const wingRoofGroup = new THREE.Group();
      wingRoofGroup.position.set(wing.x, 0, wing.z);
      if (typology === "katcha") {
        this.buildSlopedHeritageRoof(wingRoofGroup, wW + 0.5, wD + 0.5, wingTopY, this.materials.thatch, false, 1.85);
      } else if (typology === "aframe") {
        this.buildSlopedHeritageRoof(wingRoofGroup, wW + 0.4, wD + 0.4, wingTopY, this.materials.wood, false, 2.4);
      } else if (slopey && !this.currentSpec.rooftop_garden) {
        this.buildSlopedHeritageRoof(wingRoofGroup, wW + 0.5, wD + 0.5, wingTopY, this.materials.terracotta, false, 1.8);
      } else {
        this.buildModernGreenAndSolarRoof(
          wingRoofGroup,
          wW,
          wD,
          wingTopY,
          Boolean(this.currentSpec.rooftop_garden) && wingIdx === 0,
          Boolean(this.currentSpec.solar_pv) && (wingIdx === 0 || wings.length === 1),
          isReflective
        );
      }
      this.roofGroup.add(wingRoofGroup);
    });

    // Outdoor Patio Deck inside L / U / T inner pockets
    if (shape === "L-shape" && wings.length >= 2) {
      const wMain = wings[0];
      const wSide = wings[1];
      const patioW = Math.max(2.6, W - wSide.widthM - 0.5);
      const patioD = Math.max(2.6, wSide.depthM - 0.5);
      const px = wSide.x + wSide.widthM / 2 + patioW / 2 + 0.15;
      const pz = wSide.z;
      this._buildOutdoorPatio(px, pz, patioW, patioD);
    } else if (shape === "U-shape" && wings.length >= 3) {
      const wSpine = wings[0];
      const wLeft = wings[1];
      const patioW = Math.max(2.6, W - wLeft.widthM * 2 - 0.6);
      const patioD = Math.max(2.6, wLeft.depthM - 0.6);
      this._buildOutdoorPatio(0, wSpine.z + wSpine.depthM / 2 + patioD / 2 + 0.15, patioW, patioD);
    } else if (shape === "T-shape" && wings.length >= 2) {
      const wStem = wings[1];
      const patioW = Math.max(2.4, (W - wStem.widthM) / 2 - 0.5);
      const patioD = Math.max(2.4, wStem.depthM - 0.5);
      this._buildOutdoorPatio(W / 2 - patioW / 2 - 0.15, wStem.z, patioW, patioD);
    }

    this.roofGroup.visible = !this.state.roofHidden && this.state.viewMode !== "floorplan";
    this.houseGroup.add(this.roofGroup);

    // Rainwater Harvesting Sump
    if (this.currentSpec.rainwater_harvesting && typology !== "katcha") {
      this.buildRainwaterUnit(W / 2 + 0.9, -D * 0.25);
    }

    this._applyCutawayVisibility();
    this._finalizeHouseBuild();
  }

  _finalizeHouseBuild() {
    this._annotateSceneRoles();
    if (this.state.compareMode === "traditional") {
      this.setComparisonMode("traditional");
    }
    if (this.state.interiorActive) {
      if (this.state.activeInteriorFloor > this.state.floors) {
        this.state.activeInteriorFloor = Math.max(1, this.state.floors);
      }
      this._applyFloorVisibility();
    }
    if (this.state.nightMode) this.setNightMode(true);
  }

  _isInRoofGroup(obj) {
    let cur = obj;
    while (cur) {
      if (cur === this.roofGroup) return true;
      cur = cur.parent;
    }
    return false;
  }

  _annotateSceneRoles() {
    const wallMats = new Set([
      this.materials.stucco,
      this.materials.mudPlaster,
      this.materials.flyashBrick,
      this.materials.clayBrick,
    ]);
    const glassMats = new Set([
      this.materials.glassDouble,
      this.materials.glassSingle,
    ]);

    this.houseGroup.traverse((obj) => {
      if (!obj.isMesh) return;
      if (!obj.userData.origMaterial) {
        obj.userData.origMaterial = obj.material;
      }
      if (obj.userData.isRwhTank) {
        obj.userData.xrayCategory = "rwh";
        return;
      }
      if (obj.material === this.materials.solarCell) {
        obj.userData.isSolarElement = true;
        obj.userData.xrayCategory = "roof";
        return;
      }
      if (this._isInRoofGroup(obj)) {
        obj.userData.xrayCategory = "roof";
        return;
      }
      if (!this._findFloorGroupAncestor(obj)) {
        const box = new THREE.Box3().setFromObject(obj);
        const cy = box.isEmpty() ? obj.position.y : box.getCenter(new THREE.Vector3()).y;
        const fIdx = this.state.floors >= 2 && cy > 3.25 ? 2 : 1;
        obj.userData.floorIndex = fIdx;
        obj.userData.floorLabel = fIdx === 2 ? "1st Floor" : "Ground Floor";
        obj.userData.floorBaseY = fIdx === 2 ? 3.55 : 0.48;
      }
      if (["floor", "flooring", "interiorWalls", "cabinetry", "bathroomFixtures"].includes(obj.userData.xrayCategory)) {
        obj.userData.xray = { category: obj.userData.xrayCategory };
        return;
      }
      if (obj.material === this.materials.redOxideFloor || obj.material?.color?.getHex?.() === 0x8f4632) {
        obj.userData.xrayCategory = "flooring";
        obj.userData.xray = { category: "flooring" };
        return;
      }
      if (glassMats.has(obj.material)) {
        obj.userData.xrayCategory = "windows";
        obj.userData.xray = { category: "windows" };
        return;
      }
      if (wallMats.has(obj.material) || obj.material?.color?.getHex?.() === 0xb85d3b) {
        obj.userData.xrayCategory = "walls";
        obj.userData.xray = { category: "walls" };
      }
    });
  }

  _findFloorGroupAncestor(obj) {
    let cur = obj;
    while (cur && cur !== this.houseGroup) {
      if (cur.userData && cur.userData.floorIndex) return cur;
      cur = cur.parent;
    }
    return null;
  }

  _findFloorInfoFromObject(obj) {
    if (!obj || obj.userData?.isRwhTank || this._isInRoofGroup(obj)) return null;
    const grp = this._findFloorGroupAncestor(obj);
    if (grp) {
      return {
        targetObj: grp,
        floorIndex: grp.userData.floorIndex,
        floorLabel: grp.userData.floorLabel || `Floor ${grp.userData.floorIndex}`,
        baseY: grp.userData.floorBaseY ?? 0.55,
      };
    }
    if (obj.userData?.floorIndex) {
      return {
        targetObj: this.houseGroup,
        floorIndex: obj.userData.floorIndex,
        floorLabel: obj.userData.floorLabel || "Ground Floor",
        baseY: obj.userData.floorBaseY ?? 0.5,
      };
    }
    return null;
  }

  _getFloorMeta(floorIndex) {
    const idx = Math.max(1, Math.min(this.state.floors || 1, Number(floorIndex) || 1));
    const floorLabel = idx === 1 ? "Ground Floor" : idx === 2 ? "1st Floor" : idx === 3 ? "2nd Floor" : `Floor ${idx}`;
    const W = Math.max(6, Number(this.currentSpec.length) || 12);
    const D = Math.max(5, Number(this.currentSpec.width) || 9);
    const floorH = Math.max(2.7, Number(this.currentSpec.floor_height) || 3.0);
    const typology = this._resolveTypology(this.currentSpec);
    const plinthH = typology === "katcha" ? 0.28 : typology === "courtyard" ? 0.55 : 0.45;
    let found = null;
    this.houseGroup.traverse((obj) => {
      if (!found && obj.userData?.floorIndex === idx && obj.userData?.wingPos) {
        found = obj;
      }
    });
    if (found) {
      const wp = found.userData.wingPos;
      return {
        floorIndex: idx,
        floorLabel: found.userData.floorLabel || floorLabel,
        baseY: found.userData.floorBaseY ?? plinthH + (idx - 1) * floorH + 0.14,
        centerX: wp.x || 0,
        centerZ: wp.z || 0,
        spanW: wp.w || W,
        spanD: wp.d || D,
      };
    }
    return {
      floorIndex: idx,
      floorLabel,
      baseY: plinthH + (idx - 1) * floorH + 0.14,
      centerX: 0,
      centerZ: 0,
      spanW: W,
      spanD: D,
    };
  }

  _clearFloorHover() {
    if (this._floorHighlightBox) this._floorHighlightBox.visible = false;
    if (this._hoveredFloorIndex !== null) {
      this._hoveredFloorIndex = null;
      if (this.renderer?.domElement) this.renderer.domElement.style.cursor = "";
      window.onBuildingFloorHover?.(null);
    }
  }

  _applyFloorVisibility() {
    const active = this.state.interiorActive;
    const limitFloor = this.state.activeInteriorFloor || 1;
    if (this.roofGroup) {
      this.roofGroup.visible = active
        ? false
        : !this.state.roofHidden && this.state.viewMode !== "floorplan";
    }
    this.houseGroup.traverse((obj) => {
      if (obj === this.houseGroup || this._isInRoofGroup(obj)) return;
      if (obj.userData && typeof obj.userData.floorIndex === "number") {
        obj.visible = active ? obj.userData.floorIndex <= limitFloor : true;
      }
      if (obj.userData?.isFurnitureGroup) {
        obj.visible = active ? this.state.furnitureVisible : false;
      }
    });
    this.state.cutaway = active ? this.state.interiorCameraMode === "cutaway" : false;
    this._applyCutawayVisibility();
    if (this.breezeGroup) {
      const meta = this._getFloorMeta(limitFloor);
      this.breezeGroup.position.set(meta.centerX, meta.baseY, meta.centerZ);
      this.breezeGroup.visible = Boolean(active && this.state.breezeActive);
    }
    if (!active && this.state.compareMode === "traditional") {
      this.setComparisonMode("traditional");
    }
    if (this.controls) {
      if (active) {
        this.controls.minDistance = 0.25;
        this.controls.maxDistance = 35;
        this.controls.maxPolarAngle = Math.PI * 0.88;
      } else {
        this.controls.minDistance = 3;
        this.controls.maxDistance = 65;
        this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
      }
    }
  }

  _startCameraLerp(endPos, endTarget, duration = 600) {
    this._cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: endPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: endTarget.clone(),
      elapsed: 0,
      duration,
    };
  }

  enterFloorInterior(floorIndex, cameraMode) {
    const meta = this._getFloorMeta(floorIndex);
    if (cameraMode === "cutaway" || cameraMode === "eye") {
      this.state.interiorCameraMode = cameraMode;
    }
    this.state.interiorActive = true;
    this.state.activeInteriorFloor = meta.floorIndex;
    this.state.activeInteriorLabel = meta.floorLabel;
    this.state.activeFloor = meta.floorIndex;
    this.state.viewMode = "interior";
    this.state.roofHidden = true;
    this._clearFloorHover();
    this._applyFloorVisibility();

    if (this.state.interiorCameraMode === "cutaway") {
      const endPos = new THREE.Vector3(
        meta.centerX + meta.spanW * 0.72,
        meta.baseY + 5.8,
        meta.centerZ + meta.spanD * 0.86
      );
      const endTarget = new THREE.Vector3(meta.centerX, meta.baseY + 0.9, meta.centerZ);
      this._startCameraLerp(endPos, endTarget, 600);
    } else {
      const eyeY = meta.baseY + 1.65;
      const endPos = new THREE.Vector3(
        meta.centerX + Math.min(1.5, meta.spanW * 0.12),
        eyeY,
        meta.centerZ + Math.max(1.2, meta.spanD * 0.26)
      );
      const endTarget = new THREE.Vector3(
        meta.centerX - meta.spanW * 0.08,
        eyeY - 0.08,
        meta.centerZ - Math.max(0.9, meta.spanD * 0.16)
      );
      this._startCameraLerp(endPos, endTarget, 600);
    }
    notifyState();
  }

  setInteriorCameraMode(mode) {
    const next = mode === "eye" ? "eye" : "cutaway";
    this.enterFloorInterior(this.state.activeInteriorFloor || 1, next);
    return next;
  }

  focusInteriorRoom(roomKey) {
    const floors = this.state.floors || 1;
    const allocated = this.allocatedRooms || [];
    const matchedRoom =
      allocated.find((r) => r.id === roomKey) ||
      allocated.find((r) => r.type === roomKey && r.floor === (this.state.activeInteriorFloor || 1)) ||
      allocated.find((r) => r.type === roomKey);

    let targetFloor = matchedRoom ? matchedRoom.floor : (this.state.activeInteriorFloor || 1);
    if (!matchedRoom) {
      if (roomKey === "bedroom") targetFloor = floors >= 2 ? 2 : 1;
      else if (roomKey === "living" || roomKey === "kitchen") targetFloor = 1;
    }

    const meta = this._getFloorMeta(targetFloor);
    this.state.interiorActive = true;
    this.state.interiorCameraMode = "cutaway";
    this.state.activeInteriorFloor = meta.floorIndex;
    this.state.activeInteriorLabel = meta.floorLabel;
    this.state.activeFloor = meta.floorIndex;
    this.state.viewMode = "interior";
    this.state.roofHidden = true;
    this._clearFloorHover();
    this._applyFloorVisibility();

    const inW = Math.max(4.8, meta.spanW - 0.68);
    const inD = Math.max(4.0, meta.spanD - 0.68);
    const yBase = meta.baseY;
    const cx = meta.centerX;
    const cz = meta.centerZ;

    let endPos;
    let endTarget;
    if (matchedRoom) {
      endTarget = new THREE.Vector3(matchedRoom.x, yBase + 0.72, matchedRoom.z);
      endPos = new THREE.Vector3(matchedRoom.x + 2.6, yBase + 3.45, matchedRoom.z + 2.8);
    } else if (roomKey === "kitchen") {
      endTarget = new THREE.Vector3(cx + inW * 0.22, yBase + 0.85, cz + inD * 0.20);
      endPos = new THREE.Vector3(cx + inW * 0.22 + 2.8, yBase + 3.4, cz + 2.8);
    } else if (roomKey === "bedroom") {
      endTarget = new THREE.Vector3(cx - inW * 0.24, yBase + 0.75, cz + inD * 0.10);
      endPos = new THREE.Vector3(cx - inW * 0.10 + 3.0, yBase + 3.5, cz + inD * 0.22 + 3.0);
    } else if (roomKey === "bathroom") {
      endTarget = new THREE.Vector3(cx - inW * 0.34, yBase + 0.65, cz - inD * 0.30);
      endPos = new THREE.Vector3(cx - inW * 0.14 + 2.4, yBase + 3.2, cz + 2.4);
    } else {
      endTarget = new THREE.Vector3(cx - inW * 0.16, yBase + 0.70, cz + inD * 0.14);
      endPos = new THREE.Vector3(cx + 2.8, yBase + 3.4, cz + inD * 0.22 + 3.0);
    }
    this._startCameraLerp(endPos, endTarget, 600);
    notifyState();
  }

  exitFloorInterior() {
    if (!this.state.interiorActive) return;
    this.state.interiorActive = false;
    this.state.viewMode = "exterior";
    this.state.roofHidden = false;
    this.state.cutaway = false;
    this._applyFloorVisibility();
    window.onBuildingXRaySelect?.(null);

    const H = (this.state.floors || 1) * (Number(this.currentSpec.floor_height) || 3.0);
    const W = Math.max(7, Number(this.currentSpec.length) || 12);
    const D = Math.max(5, Number(this.currentSpec.width) || 9);
    const span = Math.max(W, D, 12);
    this._startCameraLerp(
      new THREE.Vector3(span * 1.35, 9.5 + H * 0.45, span * 1.5),
      new THREE.Vector3(0, H * 0.42, 0),
      600
    );
    notifyState();
  }

  _initKeyboardWalk() {
    window.addEventListener("keydown", (e) => {
      const active = document.activeElement;
      if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        this._keysDown.add(k);
        this._cameraAnim = null;
      }
    });
    window.addEventListener("keyup", (e) => {
      this._keysDown.delete(e.key.toLowerCase());
    });
    window.addEventListener("blur", () => this._keysDown.clear());
  }

  setComparisonMode(mode) {
    this.state.compareMode = mode === "traditional" ? "traditional" : "ecobuild";
    const isTrad = this.state.compareMode === "traditional";
    this.houseGroup.traverse((obj) => {
      if (obj.userData.isSolarElement || obj.userData.isRwhTank) {
        obj.visible = !isTrad;
      }
      if (obj.isMesh && obj.userData.xrayCategory === "walls" && obj.userData.origMaterial) {
        obj.material = isTrad ? this.materials.clayBrick : obj.userData.origMaterial;
        obj.material.needsUpdate = true;
      }
    });
    return this.state.compareMode;
  }

  _initRaycaster() {
    const dom = this.renderer?.domElement;
    if (!dom) return;
    this._raycaster = new THREE.Raycaster();
    this._pointerDown = null;

    dom.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      this._pointerDown = { x: e.clientX, y: e.clientY };
    }, { capture: true });

    dom.addEventListener("pointermove", (e) => {
      if (this._pointerDown && Math.hypot(e.clientX - this._pointerDown.x, e.clientY - this._pointerDown.y) > 4) {
        this._cameraAnim = null;
      }
      if (this.state.interiorActive || this.state.viewMode !== "exterior" || this._pointerDown) {
        this._clearFloorHover();
        return;
      }
      const rect = dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.camera.updateMatrixWorld();
      this._raycaster.setFromCamera(ndc, this.camera);
      const hits = this._raycaster.intersectObjects(this.houseGroup.children, true);
      const visHit = hits.find((h) => h.object.visible);
      const floorInfo = visHit ? this._findFloorInfoFromObject(visHit.object) : null;
      if (!floorInfo) {
        this._clearFloorHover();
        return;
      }
      this._hoveredFloorIndex = floorInfo.floorIndex;
      if (this._floorHighlightBox && floorInfo.targetObj) {
        const box = new THREE.Box3().setFromObject(floorInfo.targetObj);
        if (!box.isEmpty()) {
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          this._floorHighlightBox.position.copy(center);
          this._floorHighlightBox.scale.set(size.x + 0.08, size.y + 0.06, size.z + 0.08);
          this._floorHighlightBox.visible = true;
        }
      }
      dom.style.cursor = "pointer";
      window.onBuildingFloorHover?.({
        floorIndex: floorInfo.floorIndex,
        floorLabel: floorInfo.floorLabel,
        localX: e.clientX - rect.left,
        localY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
      });
    });

    dom.addEventListener("pointerleave", () => this._clearFloorHover());

    const triggerPick = (e) => {
      const rect = dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.camera.updateMatrixWorld();
      this._raycaster.setFromCamera(ndc, this.camera);
      const hits = this._raycaster.intersectObjects(this.houseGroup.children, true);

      if (!this.state.interiorActive && this.state.viewMode === "exterior") {
        const firstHit = hits.find((h) => h.object.visible);
        const floorInfo = firstHit ? this._findFloorInfoFromObject(firstHit.object) : null;
        if (floorInfo && firstHit.object.userData?.xrayCategory !== "roof" && firstHit.object.userData?.xrayCategory !== "rwh") {
          window.onBuildingXRaySelect?.(null);
          this.enterFloorInterior(floorInfo.floorIndex, "eye");
          return;
        }
      }

      const match = hits.find((h) => h.object.visible && h.object.userData?.xrayCategory);
      if (typeof window.onBuildingXRaySelect === "function") {
        window.onBuildingXRaySelect(
          match
            ? {
                category: match.object.userData.xrayCategory,
                interiorActive: this.state.interiorActive,
                compareMode: this.state.compareMode,
                localX: e.clientX - rect.left,
                localY: e.clientY - rect.top,
                width: rect.width,
                height: rect.height,
              }
            : null
        );
      }
    };

    dom.addEventListener("pointerup", (e) => {
      if (e.button !== 0 || !this._pointerDown) return;
      const down = this._pointerDown;
      this._pointerDown = null;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      triggerPick(e);
    }, { capture: true });
  }

  // =========================================================================
  // 6. HOLLOW WALLS, RECESSED WINDOWS & BALCONIES
  // =========================================================================

  buildHollowFloorWalls(group, W, D, H, baseY, wallMat, glassMat, isGround, typology) {
    const t = 0.24;
    const midY = baseY + H / 2;

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), wallMat);
    backWall.position.set(0, midY, -D / 2 + t / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    group.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, H, D), wallMat);
    leftWall.position.set(-W / 2 + t / 2, midY, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    group.add(leftWall);

    if (typology === "modern") {
      for (let lz = -D * 0.35; lz <= D * 0.35; lz += 0.5) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, H - 0.1, 0.14), this.materials.wood);
        fin.position.set(-W / 2 - 0.04, midY, lz);
        fin.castShadow = true;
        group.add(fin);
      }
    }

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, H, D), wallMat);
    rightWall.position.set(W / 2 - t / 2, midY, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    rightWall.userData.isCutawayTarget = true;
    group.add(rightWall);

    const frontWallGroup = new THREE.Group();
    frontWallGroup.userData.isCutawayTarget = true;

    const winW = Math.min(2.1, W * 0.2);
    const winH = Math.min(1.65, H * 0.55);
    const doorW = Math.min(1.35, W * 0.24);
    const doorH = Math.min(2.25, H * 0.75);
    const edgePierW = Math.max(0.42, Math.min(1.1, W * 0.095));
    const midPierW = Math.max(0.35, Math.min(0.95, W * 0.085));
    const midPierX = Math.max(doorW / 2 + midPierW / 2 + 0.05, W * 0.14);

    [-W / 2 + edgePierW / 2, W / 2 - edgePierW / 2].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(edgePierW, H, t), wallMat);
      pier.position.set(px, midY, D / 2 - t / 2);
      pier.castShadow = true;
      pier.receiveShadow = true;
      frontWallGroup.add(pier);
    });

    [-midPierX, midPierX].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(midPierW, H, t), wallMat);
      pier.position.set(px, midY, D / 2 - t / 2);
      pier.castShadow = true;
      frontWallGroup.add(pier);
    });

    [-W * 0.28, W * 0.28].forEach((wx) => {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.75, t), wallMat);
      sill.position.set(wx, baseY + 0.375, D / 2 - t / 2);
      sill.castShadow = true;
      frontWallGroup.add(sill);

      const headerH = Math.max(0.2, H - 0.75 - winH);
      const header = new THREE.Mesh(new THREE.BoxGeometry(winW, headerH, t), wallMat);
      header.position.set(wx, baseY + H - headerH / 2, D / 2 - t / 2);
      header.castShadow = true;
      frontWallGroup.add(header);

      const chajja = new THREE.Mesh(
        new THREE.BoxGeometry(winW + 0.3, 0.1, 0.45),
        typology === "katcha" ? this.materials.wood : this.materials.concreteSlab
      );
      chajja.position.set(wx, baseY + 0.75 + winH + 0.05, D / 2 + 0.15);
      chajja.castShadow = true;
      frontWallGroup.add(chajja);

      this.addRecessedWindow(frontWallGroup, wx, baseY + 0.75 + winH / 2, D / 2 - t / 2, winW, winH, glassMat);
    });

    const doorHeaderH = Math.max(0.2, H - doorH);
    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorHeaderH, t), wallMat);
    doorHeader.position.set(0, baseY + H - doorHeaderH / 2, D / 2 - t / 2);
    frontWallGroup.add(doorHeader);

    if (isGround) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.1, doorH - 0.05, 0.08), this.materials.wood);
      door.position.set(0, baseY + doorH / 2, D / 2 - t / 2);
      door.castShadow = true;
      frontWallGroup.add(door);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.3), this.materials.wood);
      canopy.position.set(0, baseY + doorH + 0.15, D / 2 + 0.55);
      canopy.castShadow = true;
      frontWallGroup.add(canopy);
    } else {
      this.addRecessedWindow(frontWallGroup, 0, baseY + doorH / 2, D / 2 - t / 2, doorW, doorH, glassMat);
    }

    group.add(frontWallGroup);
  }

  addRecessedWindow(parent, x, y, z, w, h, glassMat) {
    const winGroup = new THREE.Group();
    winGroup.position.set(x, y, z);

    const frameThick = 0.06;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, frameThick, 0.18), this.materials.darkSteel);
    topBar.position.y = h / 2 - frameThick / 2;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, frameThick, 0.22), this.materials.stone);
    botBar.position.y = -h / 2 + frameThick / 2;
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, 0.18), this.materials.darkSteel);
    leftBar.position.x = -w / 2 + frameThick / 2;
    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, 0.18), this.materials.darkSteel);
    rightBar.position.x = w / 2 - frameThick / 2;
    const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.14), this.materials.darkSteel);

    winGroup.add(topBar, botBar, leftBar, rightBar, centerMullion);

    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(0.2, w - frameThick * 2), Math.max(0.2, h - frameThick * 2)),
      glassMat
    );
    winGroup.add(pane);
    parent.add(winGroup);
  }

  buildCantileverBalcony(group, x, baseY, z, width, glassMat) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 1.3), this.materials.concreteSlab);
    slab.position.set(x, baseY, z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const glassRail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.95, 0.04), glassMat);
    glassRail.position.set(x, baseY + 0.55, z + 0.58);
    group.add(glassRail);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 0.09), this.materials.wood);
    topRail.position.set(x, baseY + 1.05, z + 0.58);
    topRail.castShadow = true;
    group.add(topRail);

    // Balcony Rattan Chair + Planter Sit-Out
    if (width >= 1.5) {
      const balcFurn = new THREE.Group();
      balcFurn.userData.isFurnitureGroup = true;
      balcFurn.visible = this.state.furnitureVisible;
      const cabMat = this.interiorMaterials?.cabinet || this.materials.wood;
      const accMat = this.interiorMaterials?.accent || this.materials.terracotta;
      const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.52), cabMat);
      chairSeat.position.set(x - width * 0.2, baseY + 0.27, z + 0.08);
      const chairCush = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.46), accMat);
      chairCush.position.set(x - width * 0.2, baseY + 0.48, z + 0.08);
      const planter = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.34), this.materials.terracotta);
      planter.position.set(x + width * 0.22, baseY + 0.26, z + 0.18);
      const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), this.interiorMaterials?.foliage || this.materials.grass);
      plant.position.set(x + width * 0.22, baseY + 0.54, z + 0.18);
      balcFurn.add(chairSeat, chairCush, planter, plant);
      group.add(balcFurn);
    }
  }

  // =========================================================================
  // 7. DETAILED INTERIORS & LIGHTING
  // =========================================================================

  buildFloorInterior(group, W, D, floorY, floorIdx, typology, isPrimaryWing = true, wingX = 0, wingZ = 0) {
    // Soft warm interior lighting + bounce fill
    const roomLight = new THREE.PointLight(0xffe1b0, this.state.nightMode ? 3.4 : 2.1, 22, 1.15);
    roomLight.position.set(0, floorY + 2.35, 0);
    group.add(roomLight);
    this.interiorLights.push(roomLight);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), this.materials.warmGlow);
    lamp.position.set(0, floorY + 2.65, 0);
    group.add(lamp);

    if (typology === "katcha") {
      const furn = new THREE.Group();
      furn.userData.isFurnitureGroup = true;
      furn.visible = this.state.furnitureVisible;
      const mat = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.03, 1.8),
        new THREE.MeshStandardMaterial({ color: 0xc2ab72, roughness: 0.96 })
      );
      mat.position.set(-W * 0.2, floorY + 0.02, 0.3);
      const charpai = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.25, 1.1), this.materials.wood);
      charpai.position.set(-W * 0.2, floorY + 0.2, -0.6);
      charpai.castShadow = true;
      const chulha = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.7), this.materials.mudPlaster);
      chulha.position.set(W * 0.22, floorY + 0.225, -D / 2 + 0.7);
      chulha.castShadow = true;
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), this.materials.terracotta);
      pot.position.set(W * 0.22, floorY + 0.56, -D / 2 + 0.7);
      furn.add(mat, charpai, chulha, pot);
      group.add(furn);
      if (isPrimaryWing) {
        this.allocatedRooms.push(
          { id: "living_hall", name: "Mud Verandah", type: "living", floor: 1, x: wingX - W * 0.2, z: wingZ + 0.3, widthM: W * 0.48, depthM: D * 0.5 },
          { id: "bedroom_1", name: "Bedroom 1", type: "bedroom", floor: 1, x: wingX - W * 0.2, z: wingZ - 0.6, widthM: W * 0.44, depthM: D * 0.44 }
        );
      }
      return;
    }

    const im = this.interiorMaterials || {};
    const wallMat = im.wall || this.materials.stucco;
    const cabMat = im.cabinet || this.materials.wood;
    const accMat = im.accent || this.materials.terracotta;
    const bathFloorMat = im.bathTile || this.materials.stone;
    const counterMat = im.counter || this.materials.stone;
    const ceramicMat = im.ceramic || this.materials.concreteSlab;
    const leafMat = im.foliage || this.materials.grass;
    const chromeMat = im.chrome || this.materials.darkSteel;

    const furn = new THREE.Group();
    furn.name = `floor_${floorIdx + 1}_furniture`;
    furn.userData.isFurnitureGroup = true;
    furn.visible = this.state.furnitureVisible;

    const inW = Math.max(4.8, W - 0.68);
    const inD = Math.max(4.0, D - 0.68);
    const totalFloors = Math.max(1, Math.min(3, Number(this.currentSpec?.floors) || 1));
    const totalBeds = Math.max(1, Math.min(6, Number(this.currentSpec?.bedrooms) || 3));
    const totalBaths = Math.max(1, Math.min(6, Number(this.currentSpec?.bathrooms) || 2));
    const floorNum = floorIdx + 1;
    const partH = 2.6;

    const addArchMesh = (geo, mat, x, y, z, xrayCat, parent = group) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      if (xrayCat) m.userData.xrayCategory = xrayCat;
      parent.add(m);
      return m;
    };

    // Stairwell tucked along East center strip when multi-storey
    if (totalFloors > 1 && inW >= 5.5) {
      const stairX = inW / 2 - 0.48;
      for (let st = 0; st < 7; st++) {
        addArchMesh(
          new THREE.BoxGeometry(0.84, 0.18, 0.30),
          this.materials.wood,
          stairX,
          floorY + 0.12 + st * 0.24,
          -inD * 0.04 + st * 0.30,
          "cabinetry",
          group
        );
      }
    }

    // Determine exact bedrooms & bathrooms assigned to this floor
    const floorBeds = [];
    for (let b = 1; b <= totalBeds; b++) {
      const assigned = totalFloors === 1 || b === 1 ? 1 : 2 + ((b - 2) % (totalFloors - 1));
      if (assigned === floorNum) floorBeds.push(b);
    }
    const floorBaths = [];
    for (let t = 1; t <= totalBaths; t++) {
      const assigned = totalFloors === 1 || t === 1 ? 1 : 2 + ((t - 2) % (totalFloors - 1));
      if (assigned === floorNum) floorBaths.push(t);
    }
    const renderBeds = isPrimaryWing ? floorBeds : [];
    const renderBaths = isPrimaryWing ? floorBaths : (floorIdx > 0 ? [floorIdx + 1] : []);

    // Helper: Build a Partitioned Bathroom with anti-skid tiles, WC + basin
    const bathW = Math.min(1.85, inW * 0.24);
    const bathD = Math.min(1.62, inD * 0.26);
    const placeBathroom = (bx, bz, bathNum, wallEast = true, wallSouth = true) => {
      addArchMesh(new THREE.BoxGeometry(bathW, 0.025, bathD), bathFloorMat, bx, floorY + 0.014, bz, "flooring", group);
      if (wallEast) {
        addArchMesh(
          new THREE.BoxGeometry(0.10, partH, bathD),
          wallMat,
          bx + (bx < 0 ? bathW / 2 : -bathW / 2),
          floorY + partH / 2,
          bz,
          "interiorWalls",
          group
        );
      }
      if (wallSouth && bathW > 1.05) {
        const doorClear = Math.max(0.45, bathW - 0.72);
        const zFace = bz + (bz < 0 ? bathD / 2 : -bathD / 2);
        addArchMesh(
          new THREE.BoxGeometry(doorClear, partH, 0.10),
          wallMat,
          bx - (bx < 0 ? (bathW - doorClear) / 2 : -(bathW - doorClear) / 2),
          floorY + partH / 2,
          zFace,
          "interiorWalls",
          group
        );
      }
      // WC + Cistern + Vanity + Washbasin
      addArchMesh(new THREE.BoxGeometry(0.38, 0.38, 0.52), ceramicMat, bx - bathW * 0.22, floorY + 0.21, bz - bathD * 0.18, "bathroomFixtures", furn);
      addArchMesh(new THREE.BoxGeometry(0.36, 0.34, 0.16), ceramicMat, bx - bathW * 0.22, floorY + 0.55, bz - bathD * 0.36, "bathroomFixtures", furn);
      addArchMesh(new THREE.BoxGeometry(0.50, 0.72, 0.38), cabMat, bx + bathW * 0.22, floorY + 0.36, bz - bathD * 0.22, "cabinetry", furn);
      addArchMesh(new THREE.BoxGeometry(0.40, 0.10, 0.30), ceramicMat, bx + bathW * 0.22, floorY + 0.77, bz - bathD * 0.22, "bathroomFixtures", furn);
      if (isPrimaryWing) {
        this.allocatedRooms.push({
          id: `bathroom_${bathNum}`,
          name: `Bath ${bathNum}`,
          type: "bathroom",
          floor: floorNum,
          x: wingX + bx,
          z: wingZ + bz,
          widthM: bathW,
          depthM: bathD,
        });
      }
    };

    // Helper: Build a Furnished Bedroom with partition, bed, cane headboard, wardrobe & bedside lamp
    const placeBedroom = (rx, rz, rw, rd, bedNum, dividerAxis = "x", dividerOffset = null) => {
      if (dividerAxis === "x") {
        const px = dividerOffset !== null ? dividerOffset : (rx < 0 ? rx + rw / 2 : rx - rw / 2);
        const segD = Math.max(0.8, rd - 0.85);
        addArchMesh(new THREE.BoxGeometry(0.11, partH, segD), wallMat, px, floorY + partH / 2, rz - 0.2, "interiorWalls", group);
      } else if (dividerAxis === "z") {
        const pz = dividerOffset !== null ? dividerOffset : (rz < 0 ? rz + rd / 2 : rz - rd / 2);
        const segW = Math.max(0.9, rw - 0.9);
        addArchMesh(new THREE.BoxGeometry(segW, partH, 0.11), wallMat, rx, floorY + partH / 2, pz, "interiorWalls", group);
      }
      const bedW = Math.min(1.75, rw * 0.54);
      const bedD = Math.min(1.55, rd * 0.54);
      addArchMesh(new THREE.BoxGeometry(bedW, 0.32, bedD), this.materials.wood, rx, floorY + 0.16, rz, null, furn);
      addArchMesh(new THREE.BoxGeometry(bedW + 0.08, 0.90, 0.10), cabMat, rx, floorY + 0.48, rz + bedD / 2, "cabinetry", furn);
      addArchMesh(new THREE.BoxGeometry(bedW - 0.10, 0.18, bedD - 0.10), ceramicMat, rx, floorY + 0.40, rz, null, furn);
      addArchMesh(new THREE.BoxGeometry(bedW - 0.14, 0.20, bedD * 0.62), accMat, rx, floorY + 0.42, rz - bedD * 0.15, null, furn);
      // Side table + lamp
      const lampOx = Math.min(bedW / 2 + 0.28, rw * 0.38);
      addArchMesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), cabMat, rx + lampOx, floorY + 0.22, rz + bedD * 0.32, "cabinetry", furn);
      addArchMesh(new THREE.SphereGeometry(0.10, 10, 10), this.materials.warmGlow, rx + lampOx, floorY + 0.54, rz + bedD * 0.32, null, furn);
      // Sliding wardrobe
      const wardX = rx < 0 ? rx - rw * 0.42 : rx + rw * 0.42;
      addArchMesh(new THREE.BoxGeometry(0.46, 2.15, Math.min(1.55, rd * 0.52)), cabMat, wardX, floorY + 1.075, rz - rd * 0.12, "cabinetry", furn);

      if (isPrimaryWing) {
        this.allocatedRooms.push({
          id: `bedroom_${bedNum}`,
          name: `Bedroom ${bedNum}`,
          type: "bedroom",
          floor: floorNum,
          x: wingX + rx,
          z: wingZ + rz,
          widthM: rw,
          depthM: rd,
        });
      }
    };

    // Place Bathrooms assigned to this floor
    const bathSlotsF1 = [
      [-inW / 2 + bathW / 2 + 0.06, -inD / 2 + bathD / 2 + 0.06],
      [-inW / 2 + bathW * 1.56 + 0.12, -inD / 2 + bathD / 2 + 0.06],
      [inW / 2 - bathW / 2 - 0.06, -inD / 2 + bathD / 2 + 0.06],
      [-inW / 2 + bathW / 2 + 0.06, 0],
      [inW / 2 - bathW / 2 - 0.06, 0],
      [0, -inD / 2 + bathD / 2 + 0.06],
    ];
    const bathSlotsUpper = [
      [-inW / 2 + bathW / 2 + 0.06, -inD / 2 + bathD / 2 + 0.06],
      [inW / 2 - bathW / 2 - 0.06, -inD / 2 + bathD / 2 + 0.06],
      [-inW * 0.02, -inD / 2 + bathD / 2 + 0.06],
      [-inW / 2 + bathW / 2 + 0.06, inD / 2 - bathD / 2 - 0.06],
      [inW / 2 - bathW / 2 - 0.06, inD / 2 - bathD / 2 - 0.06],
      [0, inD / 2 - bathD / 2 - 0.06],
    ];
    const bSlots = floorIdx === 0 ? bathSlotsF1 : bathSlotsUpper;
    renderBaths.forEach((bathNum, idx) => {
      const [bx, bz] = bSlots[idx % bSlots.length];
      placeBathroom(bx, bz, bathNum, true, true);
    });

    if (floorIdx === 0) {
      // Mid-room partition dividing Front (Living/Kitchen) from Rear (Bedroom/Bath)
      const divZ = -inD * 0.02;
      addArchMesh(
        new THREE.BoxGeometry(Math.max(1.2, inW * 0.42), partH, 0.11),
        wallMat,
        inW * 0.24,
        floorY + partH / 2,
        divZ,
        "interiorWalls",
        group
      );

      // ---- MODULAR KITCHEN & DINING (SE / Front-Right) ----
      const kLen = Math.min(2.6, inW * 0.35);
      const kRet = Math.min(1.65, inD * 0.26);
      const kBackZ = inD * 0.10;
      const kRightX = inW / 2 - 0.36;
      addArchMesh(new THREE.BoxGeometry(kLen, 0.84, 0.58), counterMat, kRightX - kLen / 2 + 0.26, floorY + 0.42, kBackZ, null, furn);
      addArchMesh(new THREE.BoxGeometry(kLen - 0.06, 0.76, 0.52), cabMat, kRightX - kLen / 2 + 0.26, floorY + 0.38, kBackZ + 0.04, "cabinetry", furn);
      addArchMesh(new THREE.BoxGeometry(0.58, 0.84, kRet), counterMat, kRightX - 0.02, floorY + 0.42, kBackZ + kRet / 2, null, furn);
      addArchMesh(new THREE.BoxGeometry(0.52, 0.76, kRet - 0.06), cabMat, kRightX - 0.04, floorY + 0.38, kBackZ + kRet / 2, "cabinetry", furn);
      addArchMesh(new THREE.BoxGeometry(0.66, 0.03, 0.42), chromeMat, kRightX - kLen * 0.56, floorY + 0.86, kBackZ, "bathroomFixtures", furn);
      addArchMesh(new THREE.BoxGeometry(kLen * 0.84, 0.58, 0.34), cabMat, kRightX - kLen / 2 + 0.26, floorY + 2.0, kBackZ - 0.10, "cabinetry", furn);
      // Compact dining table
      const dinX = inW * 0.16;
      const dinZ = inD * 0.32;
      addArchMesh(new THREE.BoxGeometry(1.35, 0.07, 0.82), this.materials.wood, dinX, floorY + 0.74, dinZ, null, furn);
      [[-0.36, -0.52], [0.36, -0.52], [-0.36, 0.52], [0.36, 0.52]].forEach(([cx, cz]) => {
        addArchMesh(new THREE.BoxGeometry(0.38, 0.42, 0.38), cabMat, dinX + cx, floorY + 0.21, dinZ + cz, "cabinetry", furn);
      });

      // ---- LIVING HALL (Front-Left) ----
      const livX = -inW * 0.24;
      const livZ = inD * 0.24;
      addArchMesh(new THREE.BoxGeometry(Math.min(2.7, inW * 0.38), 0.02, Math.min(2.0, inD * 0.32)), accMat, livX, floorY + 0.015, livZ - 0.10, null, furn);
      addArchMesh(new THREE.BoxGeometry(Math.min(2.2, inW * 0.32), 0.34, 0.76), this.materials.wood, livX, floorY + 0.17, livZ + 0.48, null, furn);
      addArchMesh(new THREE.BoxGeometry(Math.min(2.05, inW * 0.30), 0.14, 0.66), accMat, livX, floorY + 0.41, livZ + 0.46, null, furn);
      addArchMesh(new THREE.BoxGeometry(0.95, 0.07, 0.52), this.materials.wood, livX + 0.10, floorY + 0.36, livZ - 0.18, null, furn);
      addArchMesh(new THREE.BoxGeometry(0.38, 0.56, 1.55), cabMat, -inW / 2 + 0.24, floorY + 0.28, livZ + 0.10, "cabinetry", furn);
      addArchMesh(new THREE.BoxGeometry(0.06, 0.64, 1.15), this.materials.darkSteel, -inW / 2 + 0.22, floorY + 1.04, livZ + 0.10, null, furn);
      const plantX = -inW * 0.02;
      const plantZ = inD * 0.40;
      addArchMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.32, 12), this.materials.terracotta, plantX, floorY + 0.16, plantZ, null, furn);
      addArchMesh(new THREE.DodecahedronGeometry(0.28, 1), leafMat, plantX, floorY + 0.58, plantZ, null, furn);

      if (isPrimaryWing) {
        this.allocatedRooms.push(
          { id: "living_hall", name: "Living Hall", type: "living", floor: 1, x: wingX + livX, z: wingZ + livZ, widthM: inW * 0.44, depthM: inD * 0.44 },
          { id: "kitchen_dining", name: "Kitchen & Dining", type: "kitchen", floor: 1, x: wingX + inW * 0.24, z: wingZ + inD * 0.22, widthM: inW * 0.44, depthM: inD * 0.44 }
        );
      }

      // ---- BEDROOMS ON F1 (Guest Bed 1 or all beds if single-storey) ----
      const f1BedSlots = [
        [inW * 0.20, -inD * 0.24, inW * 0.42, inD * 0.38, "x"],
        [0.0, -inD * 0.24, inW * 0.34, inD * 0.36, "x"],
        [-inW * 0.24, -inD * 0.02, inW * 0.36, inD * 0.34, "z"],
        [inW * 0.26, -inD * 0.02, inW * 0.36, inD * 0.34, "z"],
        [-inW * 0.22, -inD * 0.24, inW * 0.34, inD * 0.34, "x"],
        [0.0, inD * 0.10, inW * 0.34, inD * 0.34, "z"],
      ];
      renderBeds.forEach((bedNum, bIdx) => {
        const [rx, rz, rw, rd, axis] = f1BedSlots[bIdx % f1BedSlots.length];
        placeBedroom(rx, rz, rw, rd, bedNum, axis);
      });
    } else {
      // ---- UPPER FLOORS (F2 / F3): Dynamically Partitioned Bedrooms + Study Lounge ----
      const count = renderBeds.length;
      if (count === 0) {
        // Cozy upper study/reading terrace room when only bath sits on upper floor
        const sX = 0.0;
        const sZ = inD * 0.14;
        addArchMesh(new THREE.BoxGeometry(1.75, 0.40, 0.85), accMat, sX, floorY + 0.20, sZ, null, furn);
        addArchMesh(new THREE.BoxGeometry(1.40, 0.06, 0.60), this.materials.wood, sX + 1.1, floorY + 0.74, sZ, null, furn);
      } else if (count === 1) {
        placeBedroom(-inW * 0.24, inD * 0.14, inW * 0.44, inD * 0.46, renderBeds[0], "x", 0);
        const sX = inW * 0.22;
        const deskZ = inD * 0.22;
        addArchMesh(new THREE.BoxGeometry(1.65, 0.38, 0.82), accMat, sX - 0.1, floorY + 0.19, -inD * 0.04, null, furn);
        addArchMesh(new THREE.BoxGeometry(1.40, 0.06, 0.58), this.materials.wood, sX, floorY + 0.74, deskZ, null, furn);
        addArchMesh(new THREE.BoxGeometry(0.44, 0.42, 0.44), cabMat, sX, floorY + 0.21, deskZ - 0.52, "cabinetry", furn);
      } else {
        const upperSlots = [
          [-inW * 0.25, inD * 0.18, inW * 0.42, inD * 0.42, "x", 0],
          [inW * 0.23, inD * 0.18, inW * 0.40, inD * 0.42, "z", -inD * 0.04],
          [0.0, -inD * 0.20, inW * 0.38, inD * 0.36, "z", null],
          [-inW * 0.25, -inD * 0.16, inW * 0.38, inD * 0.36, "x", 0],
          [inW * 0.23, -inD * 0.16, inW * 0.38, inD * 0.36, "z", null],
          [0.0, inD * 0.22, inW * 0.36, inD * 0.36, "x", null],
        ];
        renderBeds.forEach((bedNum, idx) => {
          const [rx, rz, rw, rd, axis, divOff] = upperSlots[idx % upperSlots.length];
          placeBedroom(rx, rz, rw, rd, bedNum, axis, divOff);
        });
      }
    }

    group.add(furn);
  }

  buildCourtyardColumnsAndTulsi(floorY, H) {
    const katte = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), this.materials.terracotta);
    katte.position.set(0, floorY + 0.375, 0);
    katte.castShadow = true;
    const tulsiBush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.32, 1),
      new THREE.MeshStandardMaterial({ color: 0x35692c, roughness: 0.85 })
    );
    tulsiBush.position.set(0, floorY + 0.95, 0);
    this.houseGroup.add(katte, tulsiBush);

    [
      [-1.6, -1.6],
      [1.6, -1.6],
      [-1.6, 1.6],
      [1.6, 1.6],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, H, 12), this.materials.wood);
      col.position.set(px, floorY + H / 2, pz);
      col.castShadow = true;
      this.houseGroup.add(col);
    });
  }

  // =========================================================================
  // 8. ROOFTOP GREEN GARDEN, SOLAR ARRAYS & SLOPED ROOFS
  // =========================================================================

  buildModernGreenAndSolarRoof(group, W, D, topY, hasGarden, hasSolar, isReflective) {
    const roofSlab = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.6, 0.26, D + 0.6),
      isReflective ? this.materials.reflectiveRoof : this.materials.concreteSlab
    );
    roofSlab.position.y = topY;
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    group.add(roofSlab);

    const parapetH = 0.65;
    [
      [0, -D / 2 - 0.15, W + 0.6, 0.2],
      [0, D / 2 + 0.15, W + 0.6, 0.2],
      [-W / 2 - 0.15, 0, 0.2, D + 0.6],
      [W / 2 + 0.15, 0, 0.2, D + 0.6],
    ].forEach(([px, pz, pw, pd]) => {
      const pwMesh = new THREE.Mesh(new THREE.BoxGeometry(pw, parapetH, pd), this.materials.stucco);
      pwMesh.position.set(px, topY + parapetH / 2, pz);
      pwMesh.castShadow = true;
      group.add(pwMesh);
    });

    if (hasGarden) {
      const turf = new THREE.Mesh(new THREE.BoxGeometry(W * 0.48, 0.14, D * 0.72), this.materials.grass);
      turf.position.set(-W * 0.2, topY + 0.17, 0);
      turf.receiveShadow = true;
      group.add(turf);

      for (let pz = -D * 0.28; pz <= D * 0.28; pz += 0.55) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.1, 0.12), this.materials.wood);
        beam.position.set(-W * 0.2, topY + 2.0, pz);
        beam.castShadow = true;
        group.add(beam);
      }

      // Rooftop shrubs
      [
        [-W * 0.34, -D * 0.22],
        [-W * 0.1, D * 0.2],
      ].forEach(([sx, sz]) => {
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42, 1),
          new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.88 })
        );
        bush.position.set(sx, topY + 0.55, sz);
        bush.castShadow = true;
        group.add(bush);
      });
    }

    if (hasSolar) {
      const pDepth = Math.min(1.55, D * 0.34);
      const pSpan = D * 0.24;
      for (let row = 0; row < 2; row++) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(W * 0.36, 0.08, pDepth),
          this.materials.solarCell
        );
        panel.position.set(W * 0.22, topY + 0.48, -pSpan + row * (pSpan * 2));
        panel.rotation.x = 0.34;
        panel.castShadow = true;
        group.add(panel);
      }
    }
  }

  buildSlopedHeritageRoof(group, W, D, topY, roofMat, hasCourtyardOpenWell, pitchH = 2.1) {
    const roofMesh = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(W, D) * 0.78, pitchH, 4),
      roofMat
    );
    roofMesh.position.y = topY + pitchH / 2 - 0.1;
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.scale.set(W / Math.max(W, D), 1, D / Math.max(W, D));
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    group.add(roofMesh);

    if (hasCourtyardOpenWell) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 2.8), this.materials.wood);
      rim.position.y = topY + pitchH * 0.72;
      group.add(rim);
    }
  }

  buildRainwaterUnit(x, z) {
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 1.75, 20),
      new THREE.MeshStandardMaterial({ color: 0x3b5946, roughness: 0.45 })
    );
    tank.position.set(x, 0.88, z);
    tank.castShadow = true;
    tank.userData.isRwhTank = true;
    tank.userData.xrayCategory = "rwh";
    this.houseGroup.add(tank);
  }

  // =========================================================================
  // 9. VIEW MODES, CUTAWAY & SNAPSHOT EXPORT
  // =========================================================================

  _applyCutawayVisibility() {
    this.houseGroup.traverse((obj) => {
      if (obj.userData && obj.userData.isCutawayTarget) {
        obj.visible = !this.state.cutaway;
      }
    });
  }

  toggleRoof() {
    this.state.roofHidden = !this.state.roofHidden;
    if (this.roofGroup) this.roofGroup.visible = !this.state.roofHidden;
    return this.state.roofHidden;
  }

  toggleCutaway() {
    this.state.cutaway = !this.state.cutaway;
    this._applyCutawayVisibility();
    return this.state.cutaway;
  }

  setCameraPreset(preset) {
    const H = this.state.floors * (Number(this.currentSpec.floor_height) || 3.0);
    const W = Math.max(7, Number(this.currentSpec.length) || 12);
    const D = Math.max(5, Number(this.currentSpec.width) || 9);
    const span = Math.max(W, D, 12);
    const presets = {
      exterior: { pos: [span * 1.35, 9.5 + H * 0.45, span * 1.5], target: [0, H * 0.42, 0], roof: true, cut: false, mode: "exterior" },
      interior: { pos: [span * 0.72, H + 5.8, span * 0.85], target: [0, Math.min(2.2, H * 0.45), 0], roof: false, cut: true, mode: "interior" },
      living: { pos: [-7, 4.4, 9.5], target: [-2.5, 1.5, 0.8], roof: false, cut: true, mode: "interior" },
      kitchen: { pos: [7.5, 4.4, 9.5], target: [2.5, 1.5, -0.5], roof: false, cut: true, mode: "interior" },
      bedrooms: { pos: [10.5, H * 0.75 + 2.8, 10.5], target: [-2, H * 0.55, -0.5], roof: false, cut: true, mode: "interior" },
      floorplan: { pos: [0, 24 + H * 0.6, 0.4], target: [0, 0, 0], roof: false, cut: false, mode: "floorplan" },
      topPlan: { pos: [0, 24 + H * 0.6, 0.4], target: [0, 0, 0], roof: false, cut: false, mode: "floorplan" },
      courtyard: { pos: [1.7, 2.35, 2.25], target: [-0.35, 1.4, -0.35], roof: true, cut: false, mode: "interior" },
    };
    const p = presets[preset] || presets.exterior;
    this._cameraAnim = null;
    this.state.interiorActive = false;
    this.camera.position.set(...p.pos);
    this.controls.target.set(...p.target);
    this.controls.update();

    this.state.viewMode = p.mode;
    this.state.roofHidden = !p.roof;
    this.state.cutaway = p.cut;
    this._applyFloorVisibility();
  }

  getSnapshotDataURL() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }

  onResize() {
    if (!this.container) return;
    const w = this.container.clientWidth || 720;
    const h = this.container.clientHeight || 520;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastFrameTime) / 1000));
    this._lastFrameTime = now;

    if (this._cameraAnim) {
      this._cameraAnim.elapsed += dt * 1000;
      const t = Math.min(1, this._cameraAnim.elapsed / this._cameraAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this._cameraAnim.startPos, this._cameraAnim.endPos, ease);
      this.controls.target.lerpVectors(this._cameraAnim.startTarget, this._cameraAnim.endTarget, ease);
      if (t >= 1) this._cameraAnim = null;
    }

    if (this._keysDown.size > 0) {
      const speed = (this.state.interiorActive ? 4.0 : 8.5) * dt;
      const fwd = new THREE.Vector3();
      this.camera.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() > 0.0001) fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const delta = new THREE.Vector3();
      if (this._keysDown.has("w") || this._keysDown.has("arrowup")) delta.addScaledVector(fwd, speed);
      if (this._keysDown.has("s") || this._keysDown.has("arrowdown")) delta.addScaledVector(fwd, -speed);
      if (this._keysDown.has("d") || this._keysDown.has("arrowright")) delta.addScaledVector(right, speed);
      if (this._keysDown.has("a") || this._keysDown.has("arrowleft")) delta.addScaledVector(right, -speed);
      if (this._keysDown.has("e")) delta.y += speed * 0.7;
      if (this._keysDown.has("q")) delta.y -= speed * 0.7;
      if (delta.lengthSq() > 0) {
        this.camera.position.add(delta);
        this.controls.target.add(delta);
      }
    }

    if (this.breezeGroup?.visible && this._breezeArrows?.length) {
      const up = new THREE.Vector3(0, 1, 0);
      this._breezeArrows.forEach((cone) => {
        cone.userData.phase = (cone.userData.phase + dt * 0.42) % 1;
        const t = cone.userData.phase;
        const pos = cone.userData.curve.getPointAt(t);
        const tangent = cone.userData.curve.getTangentAt(t);
        cone.position.copy(pos);
        cone.quaternion.setFromUnitVectors(up, tangent);
      });
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

// ============================================================================
// STUDIO INTEGRATION BRIDGE (Preserves all window.* hooks for studio/pdf/board)
// ============================================================================

let viewer = null;

function ensureViewer() {
  if (viewer) return viewer;
  const el = document.getElementById("viewer-container");
  if (!el) return null;
  viewer = new EcoBuild3DViewer(el);
  window.ecoBuild3DViewer = viewer;
  return viewer;
}

function notifyState() {
  if (typeof window.onBuildingViewerStateChange === "function" && viewer) {
    window.onBuildingViewerStateChange(window.getBuildingViewerState());
  }
}

window.updateBuildingModel = function updateBuildingModel(spec, analysis) {
  const v = ensureViewer();
  if (!v || !spec) return;
  if (analysis) v.currentAnalysis = analysis;
  const key = JSON.stringify({
    typology: spec.typology,
    architectural_style: spec.architectural_style,
    style: spec.style,
    roof_type: spec.roof_type,
    footprintShape: spec.footprintShape,
    wings: spec.wings,
    floors: spec.floors,
    bedrooms: Number(spec.bedrooms) || 1,
    bathrooms: Number(spec.bathrooms) || 1,
    length: spec.length,
    width: spec.width,
    floor_height: spec.floor_height,
    balcony: spec.balcony,
    balcony_count: spec.balcony_count,
    rooftop_garden: spec.rooftop_garden,
    front_garden: spec.front_garden,
    has_central_courtyard: spec.has_central_courtyard,
    rainwater_harvesting: spec.rainwater_harvesting,
    solar_pv: spec.solar_pv,
    materials: spec.materials,
  });
  if (key !== v.lastSpecHash) {
    v.lastSpecHash = key;
    v.buildHouse(spec);
  }
  if (spec.interior_theme) {
    v.setInteriorTheme(spec.interior_theme);
  }
  if (spec.interior_floor_override) v.setInteriorSurfaceOverride("floor", spec.interior_floor_override);
  if (spec.interior_wall_override) v.setInteriorSurfaceOverride("wall", spec.interior_wall_override);
  if (spec.interior_joinery_override) v.setInteriorSurfaceOverride("joinery", spec.interior_joinery_override);
  notifyState();
};

window.setBuildingComparisonMode = function setBuildingComparisonMode(mode) {
  const v = ensureViewer();
  if (!v) return "ecobuild";
  const next = v.setComparisonMode(mode);
  notifyState();
  return next;
};

window.setBuildingViewMode = function setBuildingViewMode(mode) {
  const v = ensureViewer();
  if (!v) return;
  v.setCameraPreset(mode === "floorplan" ? "floorplan" : mode === "interior" ? "interior" : "exterior");
  notifyState();
};

window.setBuildingActiveFloor = function setBuildingActiveFloor(floorNum) {
  const v = ensureViewer();
  if (!v) return;
  v.state.activeFloor = Number(floorNum) || 0;
  notifyState();
};

window.getBuildingAllocatedRooms = function getBuildingAllocatedRooms() {
  const v = viewer;
  return v && Array.isArray(v.allocatedRooms) ? v.allocatedRooms.map((r) => ({ ...r })) : [];
};

window.enterBuildingFloorInterior = function enterBuildingFloorInterior(floorIndex, cameraMode) {
  const v = ensureViewer();
  if (!v) return;
  v.enterFloorInterior(floorIndex, cameraMode);
};

window.setBuildingInteriorCameraMode = function setBuildingInteriorCameraMode(mode) {
  const v = ensureViewer();
  if (!v) return "cutaway";
  return v.setInteriorCameraMode(mode);
};

window.focusBuildingInteriorRoom = function focusBuildingInteriorRoom(roomKey) {
  const v = ensureViewer();
  if (!v) return;
  v.focusInteriorRoom(roomKey);
};

window.exitBuildingFloorInterior = function exitBuildingFloorInterior() {
  const v = ensureViewer();
  if (!v) return;
  v.exitFloorInterior();
};

window.setBuildingInteriorTheme = function setBuildingInteriorTheme(themeKey) {
  const v = ensureViewer();
  if (!v) return "terracotta_cane";
  return v.setInteriorTheme(themeKey);
};

window.setBuildingInteriorPriority = function setBuildingInteriorPriority(priority) {
  const v = ensureViewer();
  if (!v) return "balanced";
  return v.setInteriorPriority(priority);
};

window.toggleBuildingFurniture = function toggleBuildingFurniture() {
  const v = ensureViewer();
  if (!v) return true;
  return v.setFurnitureVisible(!v.state.furnitureVisible);
};

window.toggleBuildingBreeze = function toggleBuildingBreeze() {
  const v = ensureViewer();
  if (!v) return false;
  return v.setBreezeActive(!v.state.breezeActive);
};

window.setBuildingInteriorSurfaceOverride = function setBuildingInteriorSurfaceOverride(category, materialId) {
  const v = ensureViewer();
  if (!v) return;
  v.setInteriorSurfaceOverride(category, materialId);
};

window.toggleBuildingRoof = function toggleBuildingRoof() {
  const v = ensureViewer();
  if (!v) return false;
  const res = v.toggleRoof();
  notifyState();
  return res;
};

window.toggleBuildingCutaway = function toggleBuildingCutaway() {
  const v = ensureViewer();
  if (!v) return false;
  const res = v.toggleCutaway();
  notifyState();
  return res;
};

window.toggleBuildingNight = function toggleBuildingNight() {
  const v = ensureViewer();
  if (!v) return false;
  v.setNightMode(!v.state.nightMode);
  notifyState();
  return v.state.nightMode;
};

window.setBuildingCameraPreset = function setBuildingCameraPreset(preset) {
  const v = ensureViewer();
  if (!v) return;
  v.setCameraPreset(preset);
  notifyState();
};

window.setBuildingSunHour = function setBuildingSunHour(hour) {
  const v = ensureViewer();
  if (!v) return 10.5;
  const h = v.setSunHour(hour);
  notifyState();
  return h;
};

window.getBuildingViewerState = function getBuildingViewerState() {
  if (!viewer) {
    return {
      viewMode: "exterior",
      hideRoof: false,
      cutawayMode: false,
      nightMode: false,
      interiorActive: false,
      activeInteriorFloor: 1,
      activeInteriorLabel: "Ground Floor",
      interiorCameraMode: "cutaway",
      interiorTheme: "terracotta_cane",
      furnitureVisible: true,
      breezeActive: false,
      activeFloor: 0,
      floors: 3,
    };
  }
  return {
    viewMode: viewer.state.viewMode,
    hideRoof: viewer.state.roofHidden,
    cutawayMode: viewer.state.cutaway,
    nightMode: viewer.state.nightMode,
    interiorActive: viewer.state.interiorActive,
    activeInteriorFloor: viewer.state.activeInteriorFloor,
    activeInteriorLabel: viewer.state.activeInteriorLabel,
    interiorCameraMode: viewer.state.interiorCameraMode,
    interiorTheme: viewer.state.interiorTheme,
    furnitureVisible: viewer.state.furnitureVisible,
    breezeActive: viewer.state.breezeActive,
    activeFloor: viewer.state.activeFloor,
    floors: viewer.state.floors,
  };
};

window.windowResized = function windowResized() {
  viewer?.onResize();
};

window.captureBuildingSnapshots = function captureBuildingSnapshots() {
  const v = ensureViewer();
  if (!v) return { exterior: null, floorplan: null };
  const savedPos = v.camera.position.clone();
  const savedTarget = v.controls.target.clone();
  const savedState = { ...v.state };
  try {
    v.setCameraPreset("exterior");
    const exterior = v.getSnapshotDataURL();
    v.setCameraPreset("topPlan");
    const floorplan = v.getSnapshotDataURL();
    return { exterior, floorplan };
  } finally {
    v.camera.position.copy(savedPos);
    v.controls.target.copy(savedTarget);
    v.controls.update();
    v.state = savedState;
    if (v.roofGroup) v.roofGroup.visible = !v.state.roofHidden;
    v._applyCutawayVisibility();
    v.renderer.render(v.scene, v.camera);
    notifyState();
  }
};

window.captureIsometricBoardSnapshot = function captureIsometricBoardSnapshot() {
  const v = ensureViewer();
  if (!v) return null;
  const savedPos = v.camera.position.clone();
  const savedTarget = v.controls.target.clone();
  const savedState = { ...v.state };
  try {
    v.setNightMode(false);
    v.setCameraPreset("exterior");
    return v.getSnapshotDataURL();
  } finally {
    v.camera.position.copy(savedPos);
    v.controls.target.copy(savedTarget);
    v.controls.update();
    v.state = savedState;
    v.setNightMode(savedState.nightMode);
    if (v.roofGroup) v.roofGroup.visible = !v.state.roofHidden;
    v._applyCutawayVisibility();
    v.renderer.render(v.scene, v.camera);
    notifyState();
  }
};

document.addEventListener("DOMContentLoaded", () => {
  ensureViewer();
});

document.addEventListener("keydown", (e) => {
  const active = document.activeElement;
  if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
  if (e.key === "Escape" && viewer?.state?.interiorActive) {
    window.exitBuildingFloorInterior();
    return;
  }
  if (e.key === "r" || e.key === "R") window.toggleBuildingRoof();
  else if (e.key === "x" || e.key === "X") window.toggleBuildingCutaway();
  else if (e.key === "l" || e.key === "L") window.toggleBuildingNight();
  else if (e.key === "1") window.setBuildingCameraPreset("exterior");
  else if (e.key === "2") window.setBuildingCameraPreset("courtyard");
  else if (e.key === "3") window.setBuildingCameraPreset("living");
  else if (e.key === "4") window.setBuildingCameraPreset("kitchen");
  else if (e.key === "5") window.setBuildingCameraPreset("bedrooms");
  else if (e.key === "6") window.setBuildingCameraPreset("floorplan");
});
