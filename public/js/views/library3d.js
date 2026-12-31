import { api } from "../api.js";
import { esc, normalizeList, proxyImg, setActiveNav } from "../utils.js";

const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
const GLTF_LOADER_CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";
const XBOT_GLB_URL = "https://threejs.org/examples/models/gltf/Xbot.glb";

function makeWoodFloorTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#182132";
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col++) {
      const x = col * 256 + offset;
      const y = row * plankH;
      const shade = 22 + ((row * 7 + col * 13) % 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 9}, ${shade + 24})`;
      ctx.fillRect(x + 2, y + 2, 252, plankH - 4);
      ctx.strokeStyle = "rgba(255,255,255,0.04)";
      ctx.lineWidth = 1;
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

function buildCharacter(THREE) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.55, metalness: 0.1 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), hoodieMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  root.add(torso);

  // Glowing hoodie chest stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.34), trimMat);
  stripe.position.set(0, 1.18, 0);
  root.add(stripe);

  // Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.18), packMat);
  pack.position.set(0, 1.2, 0.22);
  pack.castShadow = true;
  root.add(pack);

  // Head pivot
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.42), skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.46), hairMat);
  hair.position.set(0, 0.19, 0.01);
  head.add(hair);

  // Headphones (cyan LED rings)
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 18, Math.PI), trimMat);
  band.position.set(0, 0.1, 0);
  head.add(band);

  // Eyes facing -Z
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.02), eyeMat);
  eyeL.position.set(-0.09, 0.01, -0.215);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  head.add(eyeL, eyeR);
  root.add(head);

  // Arms
  const makeArm = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.44, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), hoodieMat);
    arm.position.y = -0.24;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), skinMat);
    hand.position.y = -0.54;
    pivot.add(hand);
    root.add(pivot);
    return pivot;
  };
  const armL = makeArm(-0.39);
  const armR = makeArm(0.39);

  // Legs
  const makeLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.84, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.68, 0.21), pantsMat);
    leg.position.y = -0.34;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), shoeMat);
    shoe.position.set(0, -0.74, -0.04);
    shoe.castShadow = true;
    pivot.add(shoe);
    root.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-0.15);
  const legR = makeLeg(0.15);

  return { root, head, torso, armL, armR, legL, legR };
}

export async function renderLibrary3DView(appEl, footerEl) {
  appEl.classList.add("app-main--reader");
  footerEl.hidden = true;
  setActiveNav("rak-3d");

  appEl.innerHTML = `
    <div class="lib3d-wrap">
      <div class="lib3d-canvas-host" id="lib3d-host">
        <div class="lib3d-loading" id="lib3d-loading">
          <div class="spinner"></div>
          <p>Membangun Perpustakaan 3D SoraShelf...</p>
        </div>
      </div>

      <div class="lib3d-hud-top">
        <div class="lib3d-title-pill">
          <span class="badge-pill">GEDUNG 3D</span>
          <span>Perpustakaan Interaktif <strong>Komik</strong>, <strong>Anime</strong> &amp; <strong>Novel</strong></span>
        </div>
        <div class="lib3d-jumps">
          <button type="button" class="btn-ghost" data-jump="center">Lobi</button>
          <button type="button" class="btn-ghost" data-jump="komik">Rak Komik</button>
          <button type="button" class="btn-ghost" data-jump="anime">Rak Anime</button>
          <button type="button" class="btn-ghost" data-jump="novel">Rak Novel</button>
          <button type="button" class="btn-ghost" id="lib3d-cam-toggle">Kamera: 3rd Person</button>
          <a href="#/" class="btn-secondary" style="padding:8px 14px;font-size:0.82rem;">Keluar</a>
        </div>
      </div>

      <div class="lib3d-prompt" id="lib3d-prompt" hidden></div>

      <div class="lib3d-hud-bottom">
        <span><strong>WASD / Panah</strong> berjalan &bull; <strong>Drag Mouse</strong> putar kamera &bull; <strong>Scroll</strong> zoom &bull; <strong>Klik Sampul / E</strong> buka detail</span>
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
      cover: a.cover,
      meta: a.score ? `Skor ${a.score} / 10` : "Anime",
      href: `#/anime/${a.id}`,
    }));

    const novelItems = (novelRes.data || []).slice(0, 15).map((n) => ({
      kind: "NOVEL",
      title: n.title,
      cover: n.cover,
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

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.022);

    const camera = new THREE.PerspectiveCamera(60, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);

    // Lighting (realistic warm lamps + cool skylight ambience)
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72));

    const sun = new THREE.DirectionalLight(0xe0f2fe, 0.85);
    sun.position.set(8, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    scene.add(sun);

    const addLight = (color, x, y, z, intensity = 16, dist = 18) => {
      const p = new THREE.PointLight(color, intensity, dist, 1.4);
      p.position.set(x, y, z);
      scene.add(p);
    };
    addLight(0x06b6d4, 0, 5.4, -7.2, 20, 18);   // North Komik wing
    addLight(0x6366f1, -9.2, 5.4, -0.5, 20, 18); // West Anime wing
    addLight(0x34d399, 9.2, 5.4, -0.5, 20, 18);  // East Novel wing
    addLight(0xfbbf24, 0, 2.8, 0.5, 14, 14);     // Warm central reading table lamp

    // Building dimensions
    const ROOM_W = 26;
    const ROOM_D = 22;
    const ROOM_H = 8.4;

    const floorTex = makeWoodFloorTexture(THREE);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_W, ROOM_D),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.14 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({
      map: makeWallTexture(THREE),
      roughness: 0.85,
      metalness: 0.08,
    });
    const addWall = (w, h, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), wallMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      scene.add(m);
    };
    addWall(ROOM_W, ROOM_H, 0, ROOM_H / 2, -ROOM_D / 2, 0);               // North
    addWall(ROOM_W, ROOM_H, 0, ROOM_H / 2, ROOM_D / 2, 0);                // South
    addWall(ROOM_D, ROOM_H, -ROOM_W / 2, ROOM_H / 2, 0, Math.PI / 2);     // West
    addWall(ROOM_D, ROOM_H, ROOM_W / 2, ROOM_H / 2, 0, Math.PI / 2);      // East

    // Glass Entrance Doors on South Wall
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      roughness: 0.12,
      metalness: 0.1,
    });
    const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.4, 0.5), glassMat);
    door.position.set(0, 2.2, ROOM_D / 2 - 0.1);
    scene.add(door);

    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.25, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.6 })
    );
    doorFrame.position.set(0, 4.5, ROOM_D / 2 - 0.1);
    scene.add(doorFrame);

    // Ceiling & Skylight Beams
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.9 });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = ROOM_H;
    scene.add(ceiling);

    const skylight = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 6),
      new THREE.MeshBasicMaterial({ color: 0x1e3a5f })
    );
    skylight.rotation.x = Math.PI / 2;
    skylight.position.set(0, ROOM_H - 0.05, 0);
    scene.add(skylight);

    const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 });
    for (let z = -8; z <= 8; z += 4) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.38, 0.42), beamMat);
      beam.position.set(0, ROOM_H - 0.2, z);
      scene.add(beam);
    }

    // 4 Architectural Pillars
    const pillarGeo = new THREE.BoxGeometry(0.95, ROOM_H, 0.95);
    const pillarBaseGeo = new THREE.BoxGeometry(1.3, 0.4, 1.3);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.6, metalness: 0.2 });
    [
      [-6.5, -5.0],
      [6.5, -5.0],
      [-6.5, 5.0],
      [6.5, 5.0],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(px, ROOM_H / 2, pz);
      p.castShadow = true;
      p.receiveShadow = true;
      scene.add(p);
      const b = new THREE.Mesh(pillarBaseGeo, beamMat);
      b.position.set(px, 0.2, pz);
      scene.add(b);
    });

    // Central Reading Tables & Warm Lamps
    const tableWood = new THREE.MeshStandardMaterial({ color: 0x263248, roughness: 0.5, metalness: 0.15 });
    const lampGlow = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const addReadingTable = (tx, tz) => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 1.8), tableWood);
      top.position.set(tx, 1.05, tz);
      top.castShadow = true;
      top.receiveShadow = true;
      scene.add(top);

      [[-1.6, -0.7], [1.6, -0.7], [-1.6, 0.7], [1.6, 0.7]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), beamMat);
        leg.position.set(tx + lx, 0.525, tz + lz);
        scene.add(leg);
      });

      // Banker Lamp
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.52, 8), beamMat);
      stem.position.set(tx, 1.35, tz);
      scene.add(stem);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 12), lampGlow);
      shade.position.set(tx, 1.62, tz);
      scene.add(shade);

      // Chairs
      [-1.1, 1.1].forEach((cx) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), tableWood);
        seat.position.set(tx + cx, 0.56, tz + 1.15);
        scene.add(seat);
        const seat2 = seat.clone();
        seat2.position.z = tz - 1.15;
        scene.add(seat2);
      });
    };
    addReadingTable(0, 0.6);

    // Reception / Info Desk near Entrance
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

    // Texture loader for REAL live covers
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const bookMeshes = [];

    function buildTallShelf(items, label, accentHex, posX, posZ, rotY) {
      const group = new THREE.Group();
      group.position.set(posX, 0, posZ);
      group.rotation.y = rotY;

      const woodMat = new THREE.MeshStandardMaterial({ color: 0x1a2438, roughness: 0.68, metalness: 0.18 });
      const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });

      // Tall 3-tier cabinet
      const back = new THREE.Mesh(new THREE.BoxGeometry(10.6, 6.4, 0.28), woodMat);
      back.position.set(0, 3.2, -0.46);
      back.castShadow = true;
      back.receiveShadow = true;
      group.add(back);

      // Side walls
      [-5.25, 5.25].forEach((sx) => {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.4, 1.1), woodMat);
        side.position.set(sx, 3.2, 0);
        group.add(side);
      });

      // 3 shelf levels + LED strips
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

      // Overhead Signboard
      const accentCSS = `#${accentHex.toString(16).padStart(6, "0")}`;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 0.94),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(THREE, label, accentCSS) })
      );
      sign.position.set(0, 6.85, 0.08);
      group.add(sign);

      // 15 books (3 tiers x 5 books)
      items.forEach((item, idx) => {
        const tier = Math.floor(idx / 5);
        const col = idx % 5;
        const bx = -3.8 + col * 1.9;
        const by = 1.28 + tier * 1.9;

        const bookGeo = new THREE.BoxGeometry(1.06, 1.54, 0.16);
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

        const mesh = new THREE.Mesh(bookGeo, [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]);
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

    // Floating dust motes
    const pCount = 260;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 24;
      pPos[i * 3 + 1] = Math.random() * 7.2 + 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.065, transparent: true, opacity: 0.5 })
    );
    scene.add(particles);

    // Playable Character: try official rigged Xbot.glb with AnimationMixer (idle / walk / run)
    const char = buildCharacter(THREE);
    char.root.position.set(0, 0, 4.6);
    scene.add(char.root);

    let mixer = null;
    let glbActions = {};
    let activeAction = null;
    let usingGLB = false;

    const fadeToAction = (name) => {
      const next = glbActions[name];
      if (!next || next === activeAction) return;
      if (activeAction) activeAction.fadeOut(0.22);
      next.reset().fadeIn(0.22).play();
      activeAction = next;
    };

    const gltfLoader = new GLTFLoader();
    gltfLoader.setCrossOrigin("anonymous");
    gltfLoader.load(
      XBOT_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(1.0);
        model.rotation.y = Math.PI; // face -Z matching movement vector
        model.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
          }
        });
        // Replace procedural placeholder meshes cleanly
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
      () => {
        // Keep procedural character silently if CDN blocked
      }
    );

    if (loading) loading.remove();

    // Camera & Input state
    let firstPerson = false;
    let orbitYaw = 0;
    let orbitPitch = 0.24;
    let orbitDist = 5.4;
    let dragging = false;
    let dragMoved = false;
    let lastX = 0;
    let lastY = 0;
    let targetMove = null;
    const keys = new Set();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredMesh = null;
    let nearestMesh = null;

    const openPreview = (item) => {
      const p = document.getElementById("lib3d-preview");
      document.getElementById("lib3d-p-img").src = item.cover || "";
      document.getElementById("lib3d-p-badge").textContent = item.kind;
      document.getElementById("lib3d-p-title").textContent = item.title;
      document.getElementById("lib3d-p-meta").textContent = item.meta;
      document.getElementById("lib3d-p-link").href = item.href;
      p.hidden = false;
    };

    const dom = renderer.domElement;

    const onDown = (e) => {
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
      if (!dragMoved && hoveredMesh?.userData?.item) {
        openPreview(hoveredMesh.userData.item);
      }
      dragging = false;
    };

    const onWheel = (e) => {
      if (firstPerson) return;
      orbitDist = Math.max(2.6, Math.min(9.5, orbitDist + e.deltaY * 0.006));
    };

    const onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      keys.add(k);
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        targetMove = null;
      }
      if (k === "e" && (hoveredMesh || nearestMesh)) {
        openPreview((hoveredMesh || nearestMesh).userData.item);
      }
      if (k === "v") {
        toggleCam();
      }
    };
    const onKeyUp = (e) => keys.delete(e.key.toLowerCase());

    const camToggleBtn = document.getElementById("lib3d-cam-toggle");
    const toggleCam = () => {
      firstPerson = !firstPerson;
      char.root.visible = !firstPerson;
      camToggleBtn.textContent = firstPerson ? "Kamera: 1st Person" : "Kamera: 3rd Person";
    };
    camToggleBtn.addEventListener("click", toggleCam);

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
        const j = JUMPS[btn.dataset.jump];
        if (j) targetMove = { pos: new THREE.Vector3(j.x, 0, j.z), yaw: j.yaw };
      });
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
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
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

      let moving = false;

      if (targetMove) {
        const dist = char.root.position.distanceTo(targetMove.pos);
        if (dist > 0.14) {
          char.root.position.lerp(targetMove.pos, 0.08);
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

      const isRunning = moving && keys.has("shift");

      if (moveDir.lengthSq() > 0) {
        moving = true;
        moveDir.normalize();
        const speed = (keys.has("shift") ? 8.8 : 5.4) * dt;
        char.root.position.addScaledVector(moveDir, speed);
        const faceYaw = Math.atan2(-moveDir.x, -moveDir.z);
        char.root.rotation.y += Math.atan2(Math.sin(faceYaw - char.root.rotation.y), Math.cos(faceYaw - char.root.rotation.y)) * 0.18;
      }

      // Keep inside building bounds
      char.root.position.x = Math.max(-10.2, Math.min(10.2, char.root.position.x));
      char.root.position.z = Math.max(-8.2, Math.min(9.2, char.root.position.z));

      // Character animation (real skeletal GLB mixer or fallback)
      if (usingGLB && mixer) {
        mixer.update(dt);
        fadeToAction(moving ? (isRunning ? "run" : "walk") : "idle");
        char.root.position.y = 0;
      } else if (moving) {
        walkPhase += dt * 11;
        const swing = Math.sin(walkPhase) * 0.62;
        char.legL.rotation.x = swing;
        char.legR.rotation.x = -swing;
        char.armL.rotation.x = -swing * 0.7;
        char.armR.rotation.x = swing * 0.7;
        char.root.position.y = Math.abs(Math.sin(walkPhase)) * 0.06;
      } else {
        char.legL.rotation.x *= 0.84;
        char.legR.rotation.x *= 0.84;
        char.armL.rotation.x *= 0.84;
        char.armR.rotation.x *= 0.84;
        char.root.position.y = 0;
        char.torso.position.y = 1.18 + Math.sin(t * 2.2) * 0.015;
      }

      // Camera follow
      if (firstPerson) {
        camera.position.set(char.root.position.x, 1.85, char.root.position.z);
        camera.rotation.order = "YXZ";
        camera.rotation.y = orbitYaw;
        camera.rotation.x = -orbitPitch;
      } else {
        const cx = char.root.position.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * orbitDist;
        const cy = Math.max(1.2, 2.0 + Math.sin(orbitPitch) * orbitDist);
        const cz = char.root.position.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * orbitDist;
        camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.14);
        camera.lookAt(char.root.position.x, 1.55, char.root.position.z);
      }

      // Hover & proximity detection
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(bookMeshes, false);
      hoveredMesh = hits[0]?.object || null;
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
        promptEl.innerHTML = `Tekan <strong>E</strong> / Klik untuk membuka: <strong>${esc(active.userData.item.title)}</strong>`;
      } else {
        promptEl.hidden = true;
      }

      particles.rotation.y += dt * 0.025;
      renderer.render(scene, camera);
    }

    animate();
  } catch (err) {
    if (loading) {
      loading.innerHTML = `<p style="color:#fca5a5;">Gagal memuat ruang 3D: ${esc(err.message)}</p><a href="#/" class="btn-primary">Kembali</a>`;
    }
  }
}
