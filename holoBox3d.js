import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const SPECIMEN_NAMES = [
  "الكوكب الأزرق (Earth)",
  "كوكب زحل بحلقاته (Saturn)",
  "كريستال زجاجي (Torus Knot)",
  "ماسة نيون (Diamond)",
  "حمض نووي (DNA Helix)",
];

const TEX_BASE = "https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/textures/planets";

function createSpecimen(idx) {
  const g = new THREE.Group();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");

  if (idx === 0) {
    const mat = new THREE.MeshPhongMaterial({ color: 0x38bdf8, shininess: 22 });
    loader.load(`${TEX_BASE}/earth_atmos_2048.jpg`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      mat.map = t;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.76, 48, 48), mat));
  } else if (idx === 1) {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 40, 40),
      new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.15, roughness: 0.55 })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1.08, 64),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = Math.PI * 0.42;
    g.add(planet, ring);
  } else if (idx === 2) {
    g.add(
      new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.52, 0.15, 110, 18),
        new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          metalness: 0.25,
          roughness: 0.12,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      )
    );
  } else if (idx === 3) {
    g.add(
      new THREE.Mesh(
        new THREE.OctahedronGeometry(0.78, 0),
        new THREE.MeshPhysicalMaterial({
          color: 0xe879f9,
          metalness: 0.4,
          roughness: 0.05,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.9,
        })
      )
    );
  } else {
    // DNA Double Helix
    const matA = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.4 });
    const matB = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.4 });
    const barMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 });
    for (let i = -8; i <= 8; i++) {
      const y = i * 0.1;
      const a = i * 0.45;
      const x1 = Math.cos(a) * 0.36;
      const z1 = Math.sin(a) * 0.36;
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), matA);
      s1.position.set(x1, y, z1);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), matB);
      s2.position.set(-x1, y, -z1);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6), barMat);
      bar.position.set(0, y, 0);
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = -a;
      g.add(s1, s2, bar);
    }
  }
  return g;
}

export function createHoloBox3DMode() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let boxGroup = null;
  let activeSpecimen = null;
  let activeIndex = 0;

  // Particle disperse / reform transition state
  let burstPoints = null;
  let burstVels = null;
  let burstBase = null;
  let transitionState = "idle"; // idle | dispersing | reforming
  let transitionT = 0;
  let pendingIndex = 0;
  let lastFistAt = 0;
  let isActive = false;

  function createBurstCloud() {
    const count = 260;
    const pos = new Float32Array(count * 3);
    burstVels = [];
    burstBase = [];
    for (let i = 0; i < count; i++) {
      const r = 0.25 + Math.random() * 0.6;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const x = r * Math.sin(ph) * Math.cos(th);
      const y = r * Math.sin(ph) * Math.sin(th);
      const z = r * Math.cos(ph);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      burstBase.push({ x, y, z });
      burstVels.push({ x: x * 2.4, y: y * 2.4, z: z * 2.4 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    burstPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.055, transparent: true, opacity: 0 })
    );
    boxGroup.add(burstPoints);
  }

  function buildScene(container, width, height) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.z = 5.2;

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x22d3ee, 0.9);
    rim.position.set(-4, -2, -3);
    scene.add(rim);

    boxGroup = new THREE.Group();
    scene.add(boxGroup);

    const cubeLine = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.15, 2.15, 2.15)),
      new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 })
    );
    boxGroup.add(cubeLine);

    // Subtle holographic floor grid inside bottom of cube for depth & realism
    const floorGrid = new THREE.GridHelper(2.05, 10, 0x38bdf8, 0x0ea5e9);
    floorGrid.position.y = -1.07;
    floorGrid.material.transparent = true;
    floorGrid.material.opacity = 0.28;
    boxGroup.add(floorGrid);

    // Soft orbiting inner energy halo
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 0.99, 64),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -1.02;
    boxGroup.add(halo);

    const cornerGeo = new THREE.SphereGeometry(0.05, 10, 10);
    const cornerMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    for (const sx of [-1.075, 1.075]) {
      for (const sy of [-1.075, 1.075]) {
        for (const sz of [-1.075, 1.075]) {
          const d = new THREE.Mesh(cornerGeo, cornerMat);
          d.position.set(sx, sy, sz);
          boxGroup.add(d);
        }
      }
    }

    activeSpecimen = createSpecimen(activeIndex);
    boxGroup.add(activeSpecimen);
    createBurstCloud();
  }

  function triggerDisperseSwap(notify) {
    if (transitionState !== "idle") return;
    pendingIndex = (activeIndex + 1) % SPECIMEN_NAMES.length;
    transitionState = "dispersing";
    transitionT = 0;
    if (notify) notify(`جاري التبديل إلى: ${SPECIMEN_NAMES[pendingIndex]}`);
  }

  return {
    id: "holoBox3d",
    name: "مكعب الهولوجرام",
    icon: "🧊",
    hint: "اقبض يدك (fist) لتشتيت المجسم وتبديله بمجسم 3D واقعي جديد!",

    activate(ctx) {
      isActive = true;
      transitionState = "idle";
      buildScene(ctx.container, ctx.width, ctx.height);

      const swapBtn = document.createElement("button");
      swapBtn.type = "button";
      swapBtn.className = "hud-btn primary";
      swapBtn.textContent = "تبديل المجسم (fist)";
      swapBtn.addEventListener("click", () => triggerDisperseSwap(ctx.notify));
      ctx.extras.appendChild(swapBtn);
    },

    deactivate() {
      isActive = false;
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      scene = null;
      camera = null;
      boxGroup = null;
    },

    onResize(width, height) {
      if (!renderer || !camera) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    },

    onFrame(state, ctx) {
      if (!isActive || !renderer || !scene || !camera || !boxGroup) return;
      const { hands, dt, width, height, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);

      // Follow hand gently
      if (hands.length > 0) {
        const h = hands[0];
        const tx = (h.center.x / width - 0.5) * 3.5;
        const ty = -(h.center.y / height - 0.5) * 2.2;
        boxGroup.position.x += (tx - boxGroup.position.x) * 0.12;
        boxGroup.position.y += (ty - boxGroup.position.y) * 0.12;
        boxGroup.rotation.y += 0.006 + h.velocity.vx * 0.00003;
      } else {
        boxGroup.rotation.y += 0.006;
      }

      // Fist triggers shatter / disperse -> swap -> reform!
      if (hands.some((h) => h.fist) && timestamp - lastFistAt > 1200) {
        lastFistAt = timestamp;
        triggerDisperseSwap(ctx.notify);
      }

      // Update particle disperse & reform animation
      if (transitionState !== "idle" && burstPoints) {
        transitionT += step * 2.6;
        const arr = burstPoints.geometry.attributes.position.array;
        if (transitionState === "dispersing") {
          const p = Math.min(1, transitionT);
          burstPoints.material.opacity = p * 0.95;
          if (activeSpecimen) activeSpecimen.scale.setScalar(Math.max(0.01, 1 - p));
          for (let i = 0; i < burstBase.length; i++) {
            arr[i * 3] = burstBase[i].x + burstVels[i].x * p;
            arr[i * 3 + 1] = burstBase[i].y + burstVels[i].y * p;
            arr[i * 3 + 2] = burstBase[i].z + burstVels[i].z * p;
          }
          burstPoints.geometry.attributes.position.needsUpdate = true;
          if (p >= 1) {
            boxGroup.remove(activeSpecimen);
            activeIndex = pendingIndex;
            activeSpecimen = createSpecimen(activeIndex);
            activeSpecimen.scale.setScalar(0.01);
            boxGroup.add(activeSpecimen);
            transitionState = "reforming";
            transitionT = 0;
          }
        } else if (transitionState === "reforming") {
          const p = Math.min(1, transitionT);
          burstPoints.material.opacity = (1 - p) * 0.95;
          if (activeSpecimen) activeSpecimen.scale.setScalar(Math.max(0.01, p));
          for (let i = 0; i < burstBase.length; i++) {
            const inv = 1 - p;
            arr[i * 3] = burstBase[i].x + burstVels[i].x * inv;
            arr[i * 3 + 1] = burstBase[i].y + burstVels[i].y * inv;
            arr[i * 3 + 2] = burstBase[i].z + burstVels[i].z * inv;
          }
          burstPoints.geometry.attributes.position.needsUpdate = true;
          if (p >= 1) {
            burstPoints.material.opacity = 0;
            transitionState = "idle";
          }
        }
      } else if (activeSpecimen) {
        activeSpecimen.rotation.y += 0.016;
        activeSpecimen.rotation.x += 0.006;
      }

      renderer.render(scene, camera);
    },
  };
}
