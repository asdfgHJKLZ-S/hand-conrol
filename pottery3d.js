import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const MATERIALS = [
  { id: "clay", label: "طين طبيعي", color: 0xc26d47, metal: 0.08, rough: 0.72 },
  { id: "ceramic", label: "خزف أزرق", color: 0x0ea5e9, metal: 0.25, rough: 0.28 },
  { id: "gold", label: "ذهب لامع", color: 0xfacc15, metal: 0.88, rough: 0.2 },
  { id: "neon", label: "نيون", color: 0xe879f9, metal: 0.45, rough: 0.25 },
];

const RINGS = 22;

export function createPottery3DMode() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let vaseMesh = null;
  let vaseMat = null;
  let radii = [];
  let activeMat = MATERIALS[0];
  let isActive = false;

  function resetRadii() {
    radii = [];
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1);
      // Classic vase starting silhouette
      const r = 0.55 + Math.sin(t * Math.PI * 1.15) * 0.42 + (t > 0.82 ? 0.14 : 0);
      radii.push(Math.max(0.28, Math.min(1.45, r)));
    }
    rebuildGeometry();
  }

  function rebuildGeometry() {
    if (!vaseMesh) return;
    const pts = radii.map((r, i) => {
      const y = (i / (RINGS - 1)) * 2.8 - 1.4;
      return new THREE.Vector2(r, y);
    });
    // Close bottom base slightly
    pts.unshift(new THREE.Vector2(0.02, -1.42));
    const nextGeo = new THREE.LatheGeometry(pts, 44);
    vaseMesh.geometry.dispose();
    vaseMesh.geometry = nextGeo;
  }

  function buildScene(container, width, height) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 5.1);

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffe4e6, 0.72));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 5, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rim.position.set(-4, -1, -3);
    scene.add(rim);

    // Subtle pottery wheel base
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.5, 0.16, 40),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.5 })
    );
    base.position.y = -1.5;
    scene.add(base);

    vaseMat = new THREE.MeshStandardMaterial({
      color: activeMat.color,
      metalness: activeMat.metal,
      roughness: activeMat.rough,
      side: THREE.DoubleSide,
    });
    vaseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.8, 32), vaseMat);
    scene.add(vaseMesh);
    resetRadii();
  }

  return {
    id: "pottery3d",
    name: "نحت 3D",
    icon: "🏺",
    hint: "قرّب يديك من جوانب الفخار وأنت تحركهما أعلى/أسفل لتشكيل الإناء ثلاثي الأبعاد",

    activate(ctx) {
      isActive = true;
      buildScene(ctx.container, ctx.width, ctx.height);

      const strip = document.createElement("div");
      strip.className = "control-strip";
      for (const m of MATERIALS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `mini-btn${m.id === activeMat.id ? " active" : ""}`;
        btn.textContent = m.label;
        btn.addEventListener("click", () => {
          activeMat = m;
          if (vaseMat) {
            vaseMat.color.setHex(m.color);
            vaseMat.metalness = m.metal;
            vaseMat.roughness = m.rough;
          }
          strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          btn.classList.add("active");
        });
        strip.appendChild(btn);
      }

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "hud-btn";
      resetBtn.textContent = "إعادة التشكيل";
      resetBtn.addEventListener("click", resetRadii);

      ctx.extras.append(strip, resetBtn);
    },

    deactivate() {
      isActive = false;
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      scene = null;
      camera = null;
      vaseMesh = null;
    },

    onResize(width, height) {
      if (!renderer || !camera) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    },

    onFrame(state) {
      if (!isActive || !renderer || !scene || !camera || !vaseMesh) return;
      const { hands, width, height } = state;

      // Sculpt clay radius with hand distance from vertical centerline
      let dirty = false;
      for (const h of hands) {
        const ny = (h.center.y - height * 0.22) / (height * 0.56);
        if (ny < -0.1 || ny > 1.1) continue;
        const ringIdx = Math.max(
          0,
          Math.min(RINGS - 1, Math.round((1 - ny) * (RINGS - 1)))
        );
        const distFromCenter = Math.abs(h.center.x - width / 2) / (width * 0.26);
        const targetR = Math.max(0.28, Math.min(1.48, distFromCenter * 1.15));

        if (distFromCenter < 1.35) {
          for (let offset = -2; offset <= 2; offset++) {
            const idx = ringIdx + offset;
            if (idx >= 0 && idx < RINGS) {
              const weight = 1 - Math.abs(offset) * 0.28;
              radii[idx] += (targetR - radii[idx]) * 0.09 * weight;
              dirty = true;
            }
          }
        }
      }

      if (dirty) rebuildGeometry();
      vaseMesh.rotation.y += 0.025;
      renderer.render(scene, camera);
    },
  };
}
