import { api } from "../api.js";
import { esc, normalizeList, proxyImg, setActiveNav } from "../utils.js";

const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

export async function renderLibrary3DView(appEl, footerEl) {
  appEl.classList.add("app-main--reader");
  footerEl.hidden = true;
  setActiveNav("rak-3d");

  appEl.innerHTML = `
    <div class="lib3d-wrap">
      <div class="lib3d-canvas-host" id="lib3d-host">
        <div class="lib3d-loading" id="lib3d-loading">
          <div class="spinner"></div>
          <p>Menyiapkan Rak 3D Komik, Anime &amp; Novel...</p>
        </div>
      </div>

      <div class="lib3d-hud-top">
        <div class="lib3d-title-pill">
          <span class="badge-pill">RAK 3D</span>
          <span>Jalan-jalan di rak <strong>Komik</strong>, <strong>Anime</strong>, dan <strong>Novel</strong></span>
        </div>
        <div class="lib3d-jumps">
          <button type="button" class="btn-ghost" data-jump="center">Tengah</button>
          <button type="button" class="btn-ghost" data-jump="komik">Rak Komik</button>
          <button type="button" class="btn-ghost" data-jump="anime">Rak Anime</button>
          <button type="button" class="btn-ghost" data-jump="novel">Rak Novel</button>
          <a href="#/" class="btn-secondary" style="padding:8px 14px;font-size:0.82rem;">Keluar</a>
        </div>
      </div>

      <div class="lib3d-hud-bottom">
        <span><strong>WASD / Panah</strong> berjalan &bull; <strong>Drag Mouse</strong> menoleh &bull; <strong>Klik Sampul</strong> lihat detail</span>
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

  try {
    const [THREE, komikRes, animeRes, novelRes] = await Promise.all([
      import(THREE_CDN),
      api.popular(1).catch(() => ({ data: [] })),
      api.anime({ sort: "trending", page: 1 }).catch(() => ({ data: [] })),
      api.novels({ sort: "popular", page: 1 }).catch(() => ({ data: [] })),
    ]);

    const komikItems = normalizeList(komikRes.data).slice(0, 10).map((k) => ({
      kind: "KOMIK",
      title: k.title || k.judul,
      cover: proxyImg(k.thumbnail || k.sampul),
      meta: k.chapter || k.type || "Komik",
      href: `#/komik/${encodeURIComponent(k.slug)}`,
    }));

    const animeItems = (animeRes.data || []).slice(0, 10).map((a) => ({
      kind: "ANIME",
      title: a.title,
      cover: a.cover,
      meta: a.score ? `Skor ${a.score} / 10` : "Anime",
      href: `#/anime/${a.id}`,
    }));

    const novelItems = (novelRes.data || []).slice(0, 10).map((n) => ({
      kind: "NOVEL",
      title: n.title,
      cover: n.cover,
      meta: n.volumes ? `${n.volumes} Volume` : "Light Novel",
      href: `#/novel/${n.id}`,
    }));

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.042);

    const camera = new THREE.PerspectiveCamera(62, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 80);
    camera.position.set(0, 2.2, 10.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.78));
    const dirLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    dirLight.position.set(5, 10, 7);
    scene.add(dirLight);

    const addPoint = (color, x, y, z, intensity = 14) => {
      const l = new THREE.PointLight(color, intensity, 18);
      l.position.set(x, y, z);
      scene.add(l);
    };
    addPoint(0x06b6d4, 0, 5.2, -5.5, 16);
    addPoint(0x6366f1, -7.2, 4.8, 0, 14);
    addPoint(0x34d399, 7.2, 4.8, 0, 14);

    // Floor with subtle reflective sheen
    const floorGeo = new THREE.PlaneGeometry(46, 46);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.45,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(36, 36, 0x155e75, 0x172554);
    grid.position.y = 0.01;
    scene.add(grid);

    // Texture loader
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const bookMeshes = [];

    function makeSignTexture(label, accent) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 110;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "rgba(18, 13, 10, 0.92)";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
      ctx.fillStyle = accent;
      ctx.font = "800 44px Plus Jakarta Sans, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, c.width / 2, c.height / 2 + 2);
      return new THREE.CanvasTexture(c);
    }

    function buildShelf(items, label, accentHex, posX, posZ, rotY) {
      const group = new THREE.Group();
      group.position.set(posX, 0, posZ);
      group.rotation.y = rotY;

      const woodMat = new THREE.MeshStandardMaterial({ color: 0x251912, roughness: 0.72, metalness: 0.1 });
      const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });

      // Back panel
      const back = new THREE.Mesh(new THREE.BoxGeometry(10.8, 5.2, 0.25), woodMat);
      back.position.set(0, 2.6, -0.45);
      group.add(back);

      // Two shelf planks
      [1.1, 3.2].forEach((y) => {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.18, 1.0), woodMat);
        plank.position.set(0, y, 0);
        group.add(plank);

        const led = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.04, 0.05), glowMat);
        led.position.set(0, y - 0.11, 0.44);
        group.add(led);
      });

      // Signboard above shelf
      const accentCSS = `#${accentHex.toString(16).padStart(6, "0")}`;
      const signTex = makeSignTexture(label, accentCSS);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 0.92),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(0, 5.9, 0.05);
      group.add(sign);

      // Populate 10 real covers (5 bottom shelf, 5 top shelf)
      items.forEach((item, idx) => {
        const row = idx < 5 ? 0 : 1;
        const col = idx % 5;
        const bx = -4.0 + col * 2.0;
        const by = row === 0 ? 2.08 : 4.18;

        const bookGeo = new THREE.BoxGeometry(1.18, 1.72, 0.16);
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x2b1e16, roughness: 0.6 });
        const frontMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.45 });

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
        mesh.userData = { item, baseZ: 0.08 };
        group.add(mesh);
        bookMeshes.push(mesh);
      });

      scene.add(group);
    }

    buildShelf(komikItems, "RAK KOMIK", 0x06b6d4, 0, -6.2, 0);
    buildShelf(animeItems, "RAK ANIME", 0x6366f1, -7.8, 0.2, Math.PI / 2.6);
    buildShelf(novelItems, "RAK NOVEL", 0x34d399, 7.8, 0.2, -Math.PI / 2.6);

    // Ambient floating dust particles
    const pCount = 260;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 28;
      pPos[i * 3 + 1] = Math.random() * 8 + 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.075, transparent: true, opacity: 0.55 })
    );
    scene.add(particles);

    if (loading) loading.remove();

    // Camera controls (WASD + drag look)
    let yaw = 0;
    let pitch = -0.02;
    let targetPos = null;
    const keys = new Set();
    let dragging = false;
    let dragMoved = false;
    let lastX = 0;
    let lastY = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hoveredMesh = null;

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
        yaw -= dx * 0.0048;
        pitch = Math.max(-0.55, Math.min(0.45, pitch - dy * 0.0038));
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };

    const onUp = () => {
      if (!dragMoved && hoveredMesh?.userData?.item) {
        const item = hoveredMesh.userData.item;
        const p = document.getElementById("lib3d-preview");
        document.getElementById("lib3d-p-img").src = item.cover || "";
        document.getElementById("lib3d-p-badge").textContent = item.kind;
        document.getElementById("lib3d-p-title").textContent = item.title;
        document.getElementById("lib3d-p-meta").textContent = item.meta;
        document.getElementById("lib3d-p-link").href = item.href;
        p.hidden = false;
      }
      dragging = false;
    };

    const onKeyDown = (e) => {
      keys.add(e.key.toLowerCase());
      targetPos = null;
    };
    const onKeyUp = (e) => keys.delete(e.key.toLowerCase());

    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    document.getElementById("lib3d-preview-close").addEventListener("click", () => {
      document.getElementById("lib3d-preview").hidden = true;
    });

    const JUMPS = {
      center: { pos: new THREE.Vector3(0, 2.2, 10.5), yaw: 0, pitch: -0.02 },
      komik: { pos: new THREE.Vector3(0, 2.4, 1.2), yaw: 0, pitch: 0.04 },
      anime: { pos: new THREE.Vector3(-2.4, 2.4, 4.4), yaw: 1.15, pitch: 0.04 },
      novel: { pos: new THREE.Vector3(2.4, 2.4, 4.4), yaw: -1.15, pitch: 0.04 },
    };

    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const j = JUMPS[btn.dataset.jump];
        if (j) targetPos = { pos: j.pos.clone(), yaw: j.yaw, pitch: j.pitch };
      });
    });

    const onResize = () => {
      if (!host.isConnected) return;
      camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    window.addEventListener("resize", onResize);

    // Cleanup hook when leaving #/rak-3d
    let rafId = 0;
    const cleanup = () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    };
    window.__cleanup3D = cleanup;

    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const clock = new THREE.Clock();

    function animate() {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);

      if (targetPos) {
        camera.position.lerp(targetPos.pos, 0.08);
        yaw += (targetPos.yaw - yaw) * 0.08;
        pitch += (targetPos.pitch - pitch) * 0.08;
        if (camera.position.distanceTo(targetPos.pos) < 0.08) targetPos = null;
      }

      const speed = 6.2 * dt;
      forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      right.set(Math.cos(yaw), 0, -Math.sin(yaw));
      if (keys.has("w") || keys.has("arrowup")) camera.position.addScaledVector(forward, speed);
      if (keys.has("s") || keys.has("arrowdown")) camera.position.addScaledVector(forward, -speed);
      if (keys.has("d") || keys.has("arrowright")) camera.position.addScaledVector(right, speed);
      if (keys.has("a") || keys.has("arrowleft")) camera.position.addScaledVector(right, -speed);

      camera.position.x = Math.max(-12, Math.min(12, camera.position.x));
      camera.position.z = Math.max(-4.2, Math.min(13.5, camera.position.z));

      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      // Hover raycast
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(bookMeshes, false);
      hoveredMesh = hits[0]?.object || null;
      dom.style.cursor = hoveredMesh ? "pointer" : dragging ? "grabbing" : "grab";

      bookMeshes.forEach((m) => {
        const wantZ = m === hoveredMesh ? m.userData.baseZ + 0.42 : m.userData.baseZ;
        m.position.z += (wantZ - m.position.z) * 0.14;
      });

      particles.rotation.y += dt * 0.03;
      renderer.render(scene, camera);
    }
    animate();
  } catch (err) {
    if (loading) {
      loading.innerHTML = `<p style="color:#fca5a5;">Gagal memuat ruang 3D: ${esc(err.message)}</p><a href="#/" class="btn-primary">Kembali</a>`;
    }
  }
}
