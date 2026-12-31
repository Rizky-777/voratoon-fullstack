import { api } from "../api.js";
import { esc, normalizeList, proxyImg, setActiveNav } from "../utils.js";

const THREE_CDN = "three";
const GLTF_LOADER_CDN = "three/addons/loaders/GLTFLoader.js";
const XBOT_GLB_URL = "https://threejs.org/examples/models/gltf/Soldier.glb";

/* ================= PROCEDURAL WEB AUDIO ENGINE ================= */
function createSoundEngine() {
  let ctx = null;
  let muted = false;
  let ambientGain = null;
  let started = false;

  const ensureCtx = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  };

  const startAmbient = () => {
    if (started) return;
    const c = ensureCtx();
    if (!c) return;
    started = true;

    ambientGain = c.createGain();
    ambientGain.gain.value = muted ? 0 : 0.035;
    ambientGain.connect(c.destination);

    // Warm subtle chord drone
    [130.81, 196.0, 261.63, 329.63].forEach((freq, i) => {
      const osc = c.createOscillator();
      const filter = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      filter.type = "lowpass";
      filter.frequency.value = 340 + i * 70;
      g.gain.value = i === 0 ? 0.45 : 0.2;
      osc.connect(filter);
      filter.connect(g);
      g.connect(ambientGain);
      osc.start();
    });
  };

  const playFootstep = (running = false) => {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(running ? 118 : 94, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.07);
    g.gain.setValueAtTime(running ? 0.055 : 0.035, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  };

  const playHover = () => {
    if (muted || !ctx || ctx.state !== "running") return;
    const c = ctx;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.06);
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  };

  const playOpen = () => {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      g.gain.setValueAtTime(0.045, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.35);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.38);
    });
  };

  const playWhoosh = () => {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.3);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  };

  const toggleMute = () => {
    muted = !muted;
    if (ambientGain && ctx) {
      ambientGain.gain.setTargetAtTime(muted ? 0 : 0.035, ctx.currentTime, 0.1);
    }
    return muted;
  };

  const dispose = () => {
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  };

  return { ensureCtx, startAmbient, playFootstep, playHover, playOpen, playWhoosh, toggleMute, dispose };
}

/* ================= TEXTURES ================= */
function makeWoodFloorTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#182132";
  ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col++) {
      const x = col * 256 + offset;
      const y = row * 64;
      const shade = 22 + ((row * 7 + col * 13) % 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 9}, ${shade + 24})`;
      ctx.fillRect(x + 2, y + 2, 252, 60);
      ctx.strokeStyle = "rgba(255,255,255,0.04)";
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        ctx.moveTo(x + 4, y + 10 + g * 9);
        ctx.lineTo(x + 250, y + 10 + g * 9 + (g % 2 ? 2 : -2));
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWallTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0e1524";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(THREE, label, accent) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(9, 14, 26, 0.94)";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
  ctx.fillStyle = accent;
  ctx.font = "800 44px Plus Jakarta Sans, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFallbackCharacter(THREE) {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), hoodieMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  root.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.34), trimMat);
  stripe.position.y = 1.18;
  root.add(stripe);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.4), skinMat);
  head.position.y = 1.72;
  head.castShadow = true;
  root.add(head);
  const mkLimb = (x, y, h, mat) => {
    const p = new THREE.Group();
    p.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), mat);
    m.position.y = -h / 2;
    m.castShadow = true;
    p.add(m);
    root.add(p);
    return p;
  };
  return {
    root,
    torso,
    armL: mkLimb(-0.39, 1.44, 0.56, hoodieMat),
    armR: mkLimb(0.39, 1.44, 0.56, hoodieMat),
    legL: mkLimb(-0.15, 0.84, 0.76, pantsMat),
    legR: mkLimb(0.15, 0.84, 0.76, pantsMat),
  };
}

const LIGHTING_PRESETS = {
  night: {
    label: "Malam Neon",
    bg: 0x070b14,
    fog: 0x070b14,
    hemiSky: 0x93c5fd,
    hemiGround: 0x1e293b,
    hemiInt: 0.72,
    sunCol: 0xe0f2fe,
    sunInt: 0.82,
    skylightCol: 0x1e3a5f,
    exposure: 1.12,
  },
  sunset: {
    label: "Senja Hangat",
    bg: 0x1b1224,
    fog: 0x1b1224,
    hemiSky: 0xfdba74,
    hemiGround: 0x312e81,
    hemiInt: 0.86,
    sunCol: 0xffedd5,
    sunInt: 1.15,
    skylightCol: 0x7c2d12,
    exposure: 1.16,
  },
  day: {
    label: "Siang Cerah",
    bg: 0x1e293b,
    fog: 0x1e293b,
    hemiSky: 0xf8fafc,
    hemiGround: 0x475569,
    hemiInt: 1.25,
    sunCol: 0xffffff,
    sunInt: 1.45,
    skylightCol: 0x38bdf8,
    exposure: 1.22,
  },
};

export async function renderLibrary3DView(appEl, footerEl) {
  appEl.classList.add("app-main--reader");
  footerEl.hidden = true;
  setActiveNav("rak-3d");

  const sfx = createSoundEngine();

  appEl.innerHTML = `
    <div class="lib3d-wrap">
      <div class="lib3d-canvas-host" id="lib3d-host">
        <div class="lib3d-loading" id="lib3d-loading">
          <div class="spinner"></div>
          <p>Menyiapkan Gedung 3D, Audio &amp; Efek Interaktif SoraShelf...</p>
        </div>
      </div>

      <canvas id="lib3d-minimap" class="lib3d-minimap" width="136" height="118" aria-label="Peta mini ruangan 3D"></canvas>

      <div class="lib3d-hud-top">
        <div class="lib3d-title-pill">
          <span class="badge-pill">GEDUNG 3D</span>
          <span><strong>SoraShelf</strong> Interactive Hall</span>
        </div>
        <div class="lib3d-jumps">
          <button type="button" class="btn-ghost" data-jump="center">Lobi</button>
          <button type="button" class="btn-ghost" data-jump="komik">Rak Komik</button>
          <button type="button" class="btn-ghost" data-jump="anime">Rak Anime</button>
          <button type="button" class="btn-ghost" data-jump="novel">Rak Novel</button>
          <button type="button" class="btn-ghost" id="lib3d-theme-btn">Tema: Malam Neon</button>
          <button type="button" class="btn-ghost" id="lib3d-cam-toggle">3rd Person</button>
          <button type="button" class="btn-ghost" id="lib3d-audio-btn">Suara: ON</button>
          <a href="#/" class="btn-secondary" style="padding:8px 14px;font-size:0.82rem;">Keluar</a>
        </div>
      </div>

      <div class="lib3d-prompt" id="lib3d-prompt" hidden></div>

      <div class="lib3d-hud-bottom">
        <span><strong>WASD</strong> jalan &bull; <strong>Shift</strong> lari &bull; <strong>Space</strong> lompat &bull; <strong>Drag</strong> kamera &bull; <strong>V</strong> mode kamera &bull; <strong>E / Klik</strong> buka</span>
      </div>

      <!-- Mobile Touch Controls (auto-shown on mobile / narrow screens) -->
      <div class="lib3d-touch-dpad" aria-label="Kontrol jalan layar sentuh">
        <button type="button" class="touch-btn touch-up" data-key="w" aria-label="Maju">&#9650;</button>
        <button type="button" class="touch-btn touch-left" data-key="a" aria-label="Kiri">&#9664;</button>
        <button type="button" class="touch-btn touch-down" data-key="s" aria-label="Mundur">&#9660;</button>
        <button type="button" class="touch-btn touch-right" data-key="d" aria-label="Kanan">&#9654;</button>
      </div>
      <div class="lib3d-touch-actions" aria-label="Tombol aksi layar sentuh">
        <button type="button" class="touch-btn touch-action" id="touch-jump-btn">Lompat</button>
        <button type="button" class="touch-btn touch-action touch-action--primary" id="touch-open-btn">Buka</button>
      </div>

      <div class="lib3d-preview" id="lib3d-preview" hidden>
        <button type="button" class="dlg-close lib3d-preview-close" id="lib3d-preview-close" aria-label="Tutup">&times;</button>
        <img id="lib3d-p-img" alt="">
        <div class="lib3d-p-body">
          <span class="badge-pill" id="lib3d-p-badge"></span>
          <h3 id="lib3d-p-title"></h3>
          <p id="lib3d-p-meta"></p>
          <a id="lib3d-p-link" href="#/" class="btn-primary" style="padding:9px 16px;font-size:0.84rem;margin-top:8px;">Buka Detail &rarr;</a>
        </div>
      </div>
    </div>
  `;

  const host = document.getElementById("lib3d-host");
  const loading = document.getElementById("lib3d-loading");
  const promptEl = document.getElementById("lib3d-prompt");
  const miniCanvas = document.getElementById("lib3d-minimap");
  const miniCtx = miniCanvas.getContext("2d");

  try {
    const [THREE, { GLTFLoader }, komikRes, animeRes, novelRes] = await Promise.all([
      import(THREE_CDN),
      import(GLTF_LOADER_CDN),
      api.popular(1).catch(() => ({ data: [] })),
      api.anime({ sort: "trending", page: 1 }).catch(() => ({ data: [] })),
      api.novels({ sort: "popular", page: 1 }).catch(() => ({ data: [] })),
    ]);

    const komikItems = normalizeList(komikRes.data).slice(0, 15).map((k) => ({
      kind: "KOMIK",
      title: k.title || k.judul,
      cover: proxyImg(k.thumbnail || k.sampul),
      meta: k.chapter || k.type || "Komik",
      href: `#/komik/${encodeURIComponent(k.slug)}`,
    }));
    const animeItems = (animeRes.data || []).slice(0, 15).map((a) => ({
      kind: "ANIME",
      title: a.title,
      cover: proxyImg(a.cover),
      meta: a.score ? `Skor ${a.score} / 10` : "Anime",
      href: `#/anime/${a.id}`,
    }));
    const novelItems = (novelRes.data || []).slice(0, 15).map((n) => ({
      kind: "NOVEL",
      title: n.title,
      cover: proxyImg(n.cover),
      meta: n.volumes ? `${n.volumes} Volume` : "Light Novel",
      href: `#/novel/${n.id}`,
    }));

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    host.appendChild(renderer.domElement);

    // Scene & Lighting
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_PRESETS.night.bg);
    scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.night.fog, 0.021);

    const camera = new THREE.PerspectiveCamera(60, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xe0f2fe, 0.85);
    sun.position.set(8, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    scene.add(sun);

    const addWingLight = (color, x, y, z, intensity = 22) => {
      const p = new THREE.PointLight(color, intensity, 20, 1.35);
      p.position.set(x, y, z);
      scene.add(p);
      // Translucent volumetric light cone VFX
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(4.2, 7.6, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.055,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      cone.position.set(x, y - 2.0, z);
      scene.add(cone);
    };
    addWingLight(0x06b6d4, 0, 6.2, -7.8, 22);
    addWingLight(0x6366f1, -9.8, 6.2, -0.5, 22);
    addWingLight(0x34d399, 9.8, 6.2, -0.5, 22);

    const lampLight = new THREE.PointLight(0xfbbf24, 16, 14, 1.4);
    lampLight.position.set(0, 3.0, 0.6);
    scene.add(lampLight);

    // Building shell
    const ROOM_W = 26;
    const ROOM_D = 22;
    const ROOM_H = 8.4;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_W, ROOM_D),
      new THREE.MeshStandardMaterial({ map: makeWoodFloorTexture(THREE), roughness: 0.38, metalness: 0.16 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ map: makeWallTexture(THREE), roughness: 0.85, metalness: 0.08 });
    const addWall = (w, h, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), wallMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      scene.add(m);
    };
    addWall(ROOM_W, ROOM_H, 0, ROOM_H / 2, -ROOM_D / 2, 0);
    addWall(ROOM_W, ROOM_H, 0, ROOM_H / 2, ROOM_D / 2, 0);
    addWall(ROOM_D, ROOM_H, -ROOM_W / 2, ROOM_H / 2, 0, Math.PI / 2);
    addWall(ROOM_D, ROOM_H, ROOM_W / 2, ROOM_H / 2, 0, Math.PI / 2);

    // Glass entrance
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 4.4, 0.5),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, roughness: 0.12 })
    );
    door.position.set(0, 2.2, ROOM_D / 2 - 0.1);
    scene.add(door);

    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.25, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.8 })
    );
    doorFrame.position.set(0, 4.5, ROOM_D / 2 - 0.1);
    scene.add(doorFrame);

    // Ceiling & Skylight
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_W, ROOM_D),
      new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.9 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = ROOM_H;
    scene.add(ceiling);

    const skylightMat = new THREE.MeshBasicMaterial({ color: LIGHTING_PRESETS.night.skylightCol });
    const skylight = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), skylightMat);
    skylight.rotation.x = Math.PI / 2;
    skylight.position.set(0, ROOM_H - 0.05, 0);
    scene.add(skylight);

    const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.35 });
    for (let z = -8; z <= 8; z += 4) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.38, 0.42), beamMat);
      beam.position.set(0, ROOM_H - 0.2, z);
      scene.add(beam);
    }

    // 4 Pillars with glowing LED base rings
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.6, metalness: 0.2 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    [[-6.5, -5.0], [6.5, -5.0], [-6.5, 5.0], [6.5, 5.0]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, ROOM_H, 0.95), pillarMat);
      p.position.set(px, ROOM_H / 2, pz);
      p.castShadow = true;
      p.receiveShadow = true;
      scene.add(p);
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.4, 1.3), beamMat);
      b.position.set(px, 0.2, pz);
      scene.add(b);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 1.06), ringMat);
      strip.position.set(px, 0.44, pz);
      scene.add(strip);
    });

    // Central Lounge Table + Floating Hologram Crystal & Rings VFX
    const tableWood = new THREE.MeshStandardMaterial({ color: 0x263248, roughness: 0.48, metalness: 0.18 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 2.0), tableWood);
    top.position.set(0, 1.05, 0.6);
    top.castShadow = true;
    top.receiveShadow = true;
    scene.add(top);

    [[-1.7, -0.75], [1.7, -0.75], [-1.7, 0.75], [1.7, 0.75]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), beamMat);
      leg.position.set(lx, 0.525, 0.6 + lz);
      scene.add(leg);
    });

    const holoGroup = new THREE.Group();
    holoGroup.position.set(0, 2.25, 0.6);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.85,
        metalness: 0.6,
        roughness: 0.15,
      })
    );
    holoGroup.add(crystal);

    const holoRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.02, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.75 })
    );
    holoRing1.rotation.x = Math.PI / 2.2;
    holoGroup.add(holoRing1);

    const holoRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.018, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.65 })
    );
    holoRing2.rotation.y = Math.PI / 3;
    holoGroup.add(holoRing2);
    scene.add(holoGroup);

    // Reception desk
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.15, 0.9), tableWood);
    desk.position.set(0, 0.575, 7.6);
    desk.castShadow = true;
    scene.add(desk);
    const deskSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.56),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(THREE, "SORASHELF", "#22d3ee") })
    );
    deskSign.position.set(0, 1.85, 7.6);
    deskSign.rotation.y = Math.PI;
    scene.add(deskSign);

    // Tall 3-tier shelves with REAL covers
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const bookMeshes = [];

    function buildTallShelf(items, label, accentHex, posX, posZ, rotY) {
      const group = new THREE.Group();
      group.position.set(posX, 0, posZ);
      group.rotation.y = rotY;
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x1a2438, roughness: 0.68, metalness: 0.18 });
      const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });

      const back = new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 0.28), woodMat);
      back.position.set(0, 3.2, -0.46);
      back.castShadow = true;
      back.receiveShadow = true;
      group.add(back);

      [-5.25, 5.25].forEach((sx) => {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.4, 1.1), woodMat);
        side.position.set(sx, 3.2, 0);
        group.add(side);
      });

      [0.35, 2.25, 4.15, 6.05].forEach((y, i) => {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.16, 1.08), woodMat);
        plank.position.set(0, y, 0);
        group.add(plank);
        if (i < 3) {
          const led = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.045, 0.06), glowMat);
          led.position.set(0, y + 1.8, 0.44);
          group.add(led);
        }
      });

      const accentCSS = `#${accentHex.toString(16).padStart(6, "0")}`;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 0.94),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(THREE, label, accentCSS) })
      );
      sign.position.set(0, 6.85, 0.08);
      group.add(sign);

      items.forEach((item, idx) => {
        const tier = Math.floor(idx / 5);
        const col = idx % 5;
        const bx = -3.8 + col * 1.9;
        const by = 1.28 + tier * 1.9;
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x243047, roughness: 0.6 });
        const frontMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42 });

        if (item.cover) {
          loader.load(
            item.cover,
            (tex) => {
              tex.colorSpace = THREE.SRGBColorSpace;
              frontMat.map = tex;
              frontMat.color.setHex(0xffffff);
              frontMat.needsUpdate = true;
            },
            undefined,
            () => {}
          );
        }

        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.54, 0.16), [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]);
        mesh.position.set(bx, by, 0.08);
        mesh.castShadow = true;
        mesh.userData = { item, baseZ: 0.08 };
        group.add(mesh);
        bookMeshes.push(mesh);
      });

      scene.add(group);
    }

    buildTallShelf(komikItems, "RAK KOMIK", 0x06b6d4, 0, -9.8, 0);
    buildTallShelf(animeItems, "RAK ANIME", 0x6366f1, -11.6, -0.5, Math.PI / 2);
    buildTallShelf(novelItems, "RAK NOVEL", 0x34d399, 11.6, -0.5, -Math.PI / 2);

    // Floating dust + firefly particles
    const pCount = 320;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 24;
      pPos[i * 3 + 1] = Math.random() * 7.4 + 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.075, transparent: true, opacity: 0.6 })
    );
    scene.add(particles);

    // Playable Character (rigged Xbot.glb + procedural fallback)
    const char = buildFallbackCharacter(THREE);
    char.root.position.set(0, 0, 4.6);
    scene.add(char.root);

    let mixer = null;
    let glbActions = {};
    let activeAction = null;
    let usingGLB = false;

    const fadeToAction = (name) => {
      const next = glbActions[name];
      if (!next || next === activeAction) return;
      if (activeAction) activeAction.fadeOut(0.2);
      next.reset().fadeIn(0.2).play();
      activeAction = next;
    };

    const gltfLoader = new GLTFLoader();
    gltfLoader.setCrossOrigin("anonymous");
    gltfLoader.load(
      XBOT_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        model.rotation.y = 0; // Soldier.glb faces -Z natively
        model.traverse((n) => {
          if (n.isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
          }
        });
        while (char.root.children.length > 0) char.root.remove(char.root.children[0]);
        char.root.add(model);
        mixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach((clip) => {
          const k = clip.name.toLowerCase();
          if (k === "idle") glbActions.idle = mixer.clipAction(clip);
          if (k === "walk") glbActions.walk = mixer.clipAction(clip);
          if (k === "run") glbActions.run = mixer.clipAction(clip);
        });
        if (glbActions.idle) {
          activeAction = glbActions.idle;
          activeAction.play();
        }
        usingGLB = true;
      },
      undefined,
      () => {}
    );

    if (loading) loading.remove();

    // State & Controls
    const themeOrder = ["night", "sunset", "day"];
    let themeIdx = 0;
    let firstPerson = false;
    let orbitYaw = 0;
    let orbitPitch = 0.24;
    let orbitDist = 5.4;
    let dragging = false;
    let dragMoved = false;
    let lastX = 0;
    let lastY = 0;
    let velY = 0;
    let grounded = true;
    let targetMove = null;
    const keys = new Set();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredMesh = null;
    let lastHovered = null;
    let nearestMesh = null;
    let stepTimer = 0;

    const openPreview = (item) => {
      sfx.playOpen();
      const p = document.getElementById("lib3d-preview");
      document.getElementById("lib3d-p-img").src = item.cover || "";
      document.getElementById("lib3d-p-badge").textContent = item.kind;
      document.getElementById("lib3d-p-title").textContent = item.title;
      document.getElementById("lib3d-p-meta").textContent = item.meta;
      document.getElementById("lib3d-p-link").href = item.href;
      p.hidden = false;
    };

    const applyTheme = (key) => {
      const p = LIGHTING_PRESETS[key];
      scene.background.setHex(p.bg);
      scene.fog.color.setHex(p.fog);
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      hemi.intensity = p.hemiInt;
      sun.color.setHex(p.sunCol);
      sun.intensity = p.sunInt;
      skylightMat.color.setHex(p.skylightCol);
      renderer.toneMappingExposure = p.exposure;
      document.getElementById("lib3d-theme-btn").textContent = `Tema: ${p.label}`;
    };

    const dom = renderer.domElement;

    const onDown = (e) => {
      sfx.startAmbient();
      dragging = true;
      dragMoved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e) => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
        orbitYaw -= dx * 0.0055;
        orbitPitch = Math.max(firstPerson ? -0.5 : 0.06, Math.min(0.85, orbitPitch + dy * 0.0042));
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    const onUp = () => {
      if (!dragMoved && hoveredMesh?.userData?.item) openPreview(hoveredMesh.userData.item);
      dragging = false;
    };
    const onWheel = (e) => {
      if (firstPerson) return;
      orbitDist = Math.max(2.6, Math.min(9.5, orbitDist + e.deltaY * 0.006));
    };

    const camToggleBtn = document.getElementById("lib3d-cam-toggle");
    const toggleCam = () => {
      sfx.startAmbient();
      sfx.playHover();
      firstPerson = !firstPerson;
      char.root.visible = !firstPerson;
      camToggleBtn.textContent = firstPerson ? "1st Person" : "3rd Person";
    };
    camToggleBtn.addEventListener("click", toggleCam);

    document.getElementById("lib3d-theme-btn").addEventListener("click", () => {
      sfx.startAmbient();
      sfx.playWhoosh();
      themeIdx = (themeIdx + 1) % themeOrder.length;
      applyTheme(themeOrder[themeIdx]);
    });

    const audioBtn = document.getElementById("lib3d-audio-btn");
    audioBtn.addEventListener("click", () => {
      sfx.startAmbient();
      const isMuted = sfx.toggleMute();
      audioBtn.textContent = isMuted ? "Suara: OFF" : "Suara: ON";
    });

    const onKeyDown = (e) => {
      sfx.startAmbient();
      const k = e.key.toLowerCase();
      keys.add(k);
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        targetMove = null;
      }
      if (k === " " && grounded) {
        velY = 5.4;
        grounded = false;
        sfx.playWhoosh();
      }
      if (k === "e" && (hoveredMesh || nearestMesh)) openPreview((hoveredMesh || nearestMesh).userData.item);
      if (k === "v") toggleCam();
    };
    const onKeyUp = (e) => keys.delete(e.key.toLowerCase());

    dom.addEventListener("pointerdown", onDown);
    dom.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    document.getElementById("lib3d-preview-close").addEventListener("click", () => {
      document.getElementById("lib3d-preview").hidden = true;
    });

    const JUMPS = {
      center: { x: 0, z: 4.6, yaw: 0 },
      komik: { x: 0, z: -5.4, yaw: 0 },
      anime: { x: -7.2, z: -0.5, yaw: Math.PI / 2 },
      novel: { x: 7.2, z: -0.5, yaw: -Math.PI / 2 },
    };
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.startAmbient();
        sfx.playWhoosh();
        const j = JUMPS[btn.dataset.jump];
        if (j) targetMove = { pos: new THREE.Vector3(j.x, 0, j.z), yaw: j.yaw };
      });
    });

    // Mobile Touch D-Pad bindings
    document.querySelectorAll("[data-key]").forEach((btn) => {
      const k = btn.dataset.key;
      const press = (e) => {
        e.preventDefault();
        sfx.startAmbient();
        targetMove = null;
        keys.add(k);
        btn.classList.add("is-pressed");
      };
      const release = () => {
        keys.delete(k);
        btn.classList.remove("is-pressed");
      };
      btn.addEventListener("pointerdown", press);
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("pointerleave", release);
    });

    document.getElementById("touch-jump-btn")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      sfx.startAmbient();
      if (grounded) {
        velY = 5.4;
        grounded = false;
        sfx.playWhoosh();
      }
    });

    document.getElementById("touch-open-btn")?.addEventListener("click", () => {
      sfx.startAmbient();
      const target = hoveredMesh || nearestMesh;
      if (target?.userData?.item) openPreview(target.userData.item);
    });

    const onResize = () => {
      if (!host.isConnected) return;
      camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    window.__cleanup3D = () => {
      cancelAnimationFrame(rafId);
      sfx.dispose();
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    };

    const drawMinimap = () => {
      const w = miniCanvas.width;
      const h = miniCanvas.height;
      miniCtx.clearRect(0, 0, w, h);
      miniCtx.fillStyle = "rgba(7, 11, 20, 0.85)";
      miniCtx.fillRect(0, 0, w, h);
      miniCtx.strokeStyle = "rgba(6, 182, 212, 0.45)";
      miniCtx.lineWidth = 2;
      miniCtx.strokeRect(4, 4, w - 8, h - 8);

      const toX = (x) => ((x + ROOM_W / 2) / ROOM_W) * (w - 16) + 8;
      const toY = (z) => ((z + ROOM_D / 2) / ROOM_D) * (h - 16) + 8;

      // Shelves markers
      miniCtx.fillStyle = "#06b6d4";
      miniCtx.fillRect(toX(-5.2), toY(-10.2), 48, 6);
      miniCtx.fillStyle = "#6366f1";
      miniCtx.fillRect(toX(-12), toY(-5.2), 6, 48);
      miniCtx.fillStyle = "#34d399";
      miniCtx.fillRect(toX(11.2), toY(-5.2), 6, 48);

      // Reading table
      miniCtx.fillStyle = "rgba(251, 191, 36, 0.65)";
      miniCtx.fillRect(toX(-2), toY(-0.4), 18, 10);

      // Player dot + arrow
      const px = toX(char.root.position.x);
      const py = toY(char.root.position.z);
      miniCtx.fillStyle = "#f8fafc";
      miniCtx.beginPath();
      miniCtx.arc(px, py, 4.2, 0, Math.PI * 2);
      miniCtx.fill();
      miniCtx.strokeStyle = "#22d3ee";
      miniCtx.lineWidth = 2;
      miniCtx.beginPath();
      miniCtx.moveTo(px, py);
      miniCtx.lineTo(px - Math.sin(orbitYaw) * 10, py - Math.cos(orbitYaw) * 10);
      miniCtx.stroke();
    };

    const clock = new THREE.Clock();
    const moveDir = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const worldPos = new THREE.Vector3();
    let walkPhase = 0;

    function animate() {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // Animate central hologram
      holoGroup.position.y = 2.25 + Math.sin(t * 2.0) * 0.14;
      crystal.rotation.y += dt * 0.9;
      crystal.rotation.x += dt * 0.35;
      holoRing1.rotation.z -= dt * 0.7;
      holoRing2.rotation.x += dt * 0.6;

      let moving = false;
      if (targetMove) {
        const dist = Math.hypot(char.root.position.x - targetMove.pos.x, char.root.position.z - targetMove.pos.z);
        if (dist > 0.14) {
          char.root.position.x += (targetMove.pos.x - char.root.position.x) * 0.08;
          char.root.position.z += (targetMove.pos.z - char.root.position.z) * 0.08;
          orbitYaw += (targetMove.yaw - orbitYaw) * 0.08;
          moving = true;
        } else {
          targetMove = null;
        }
      }

      forward.set(-Math.sin(orbitYaw), 0, -Math.cos(orbitYaw));
      right.set(Math.cos(orbitYaw), 0, -Math.sin(orbitYaw));
      moveDir.set(0, 0, 0);
      if (keys.has("w") || keys.has("arrowup")) moveDir.add(forward);
      if (keys.has("s") || keys.has("arrowdown")) moveDir.sub(forward);
      if (keys.has("d") || keys.has("arrowright")) moveDir.add(right);
      if (keys.has("a") || keys.has("arrowleft")) moveDir.sub(right);

      const isRunning = moveDir.lengthSq() > 0 && keys.has("shift");
      if (moveDir.lengthSq() > 0) {
        moving = true;
        moveDir.normalize();
        const speed = (isRunning ? 8.8 : 5.4) * dt;
        char.root.position.addScaledVector(moveDir, speed);
        const faceYaw = Math.atan2(-moveDir.x, -moveDir.z);
        char.root.rotation.y += Math.atan2(Math.sin(faceYaw - char.root.rotation.y), Math.cos(faceYaw - char.root.rotation.y)) * 0.18;
      }

      // Gravity / jump physics
      if (!grounded) {
        velY -= 14.5 * dt;
        char.root.position.y += velY * dt;
        if (char.root.position.y <= 0) {
          char.root.position.y = 0;
          velY = 0;
          grounded = true;
          sfx.playFootstep(false);
        }
      }

      char.root.position.x = Math.max(-10.2, Math.min(10.2, char.root.position.x));
      char.root.position.z = Math.max(-8.2, Math.min(9.2, char.root.position.z));

      if (moving && grounded) {
        stepTimer -= dt;
        if (stepTimer <= 0) {
          sfx.playFootstep(isRunning);
          stepTimer = isRunning ? 0.27 : 0.42;
        }
      }

      if (usingGLB && mixer) {
        mixer.update(dt);
        fadeToAction(moving ? (isRunning ? "run" : "walk") : "idle");
      } else if (moving) {
        walkPhase += dt * (isRunning ? 15 : 10);
        const swing = Math.sin(walkPhase) * 0.6;
        char.legL.rotation.x = swing;
        char.legR.rotation.x = -swing;
        char.armL.rotation.x = -swing * 0.7;
        char.armR.rotation.x = swing * 0.7;
      } else {
        char.legL.rotation.x *= 0.84;
        char.legR.rotation.x *= 0.84;
        char.armL.rotation.x *= 0.84;
        char.armR.rotation.x *= 0.84;
      }

      // Camera
      if (firstPerson) {
        camera.position.set(char.root.position.x, char.root.position.y + 1.85, char.root.position.z);
        camera.rotation.order = "YXZ";
        camera.rotation.y = orbitYaw;
        camera.rotation.x = -orbitPitch;
      } else {
        const cx = char.root.position.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * orbitDist;
        const cy = Math.max(1.2, char.root.position.y + 2.0 + Math.sin(orbitPitch) * orbitDist);
        const cz = char.root.position.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * orbitDist;
        camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.14);
        camera.lookAt(char.root.position.x, char.root.position.y + 1.5, char.root.position.z);
      }

      // Hover & proximity
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(bookMeshes, false);
      hoveredMesh = hits[0]?.object || null;
      if (hoveredMesh !== lastHovered) {
        if (hoveredMesh) sfx.playHover();
        lastHovered = hoveredMesh;
      }
      dom.style.cursor = hoveredMesh ? "pointer" : dragging ? "grabbing" : "grab";

      let minD = 3.2;
      nearestMesh = null;
      bookMeshes.forEach((m) => {
        m.getWorldPosition(worldPos);
        const d = worldPos.distanceTo(char.root.position);
        if (d < minD) {
          minD = d;
          nearestMesh = m;
        }
        const wantZ = m === hoveredMesh || m === nearestMesh ? m.userData.baseZ + 0.36 : m.userData.baseZ;
        m.position.z += (wantZ - m.position.z) * 0.14;
      });

      const active = hoveredMesh || nearestMesh;
      if (active?.userData?.item) {
        promptEl.hidden = false;
        promptEl.innerHTML = `Tekan <strong>E</strong> / Klik: <strong>${esc(active.userData.item.title)}</strong>`;
      } else {
        promptEl.hidden = true;
      }

      particles.rotation.y += dt * 0.025;
      drawMinimap();
      renderer.render(scene, camera);
    }

    animate();
  } catch (err) {
    if (loading) {
      loading.innerHTML = `<p style="color:#fca5a5;">Gagal memuat ruang 3D: ${esc(err.message)}</p><a href="#/" class="btn-primary">Kembali</a>`;
    }
  }
}
