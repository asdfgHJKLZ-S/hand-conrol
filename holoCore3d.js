import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

export function createHoloCore3DMode() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let coreGroup = null;
  let rings = [];
  let starField = null;

  let targetScale = 1.0;
  let currentScale = 0.2;
  let prevPinchSpan = null;
  let baseScale = 1.0;
  let isActive = false;

  function buildScene(container, width, height) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.z = 5.4;

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    coreGroup = new THREE.Group();
    scene.add(coreGroup);

    // Central wireframe icosahedron energy core
    const icosa = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.75, 1),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.75 })
    );
    coreGroup.add(icosa);

    // Glowing inner core
    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 })
    );
    coreGroup.add(inner);

    // Gyroscope orbital rings
    rings = [];
    const ringSpecs = [
      { r: 1.25, tube: 0.018, color: 0x38bdf8 },
      { r: 1.55, tube: 0.014, color: 0xa855f7 },
      { r: 1.85, tube: 0.012, color: 0x22d3ee },
    ];
    ringSpecs.forEach((sp, i) => {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(sp.r, sp.tube, 12, 96),
        new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.78 })
      );
      m.rotation.x = Math.PI * 0.3 * (i + 1);
      m.rotation.y = Math.PI * 0.25 * i;
      coreGroup.add(m);
      rings.push(m);
    });

    // Surrounding floating constellation star cloud WITH connecting network lines (v02_cs_julio.jpg)
    const count = 160;
    const pos = new Float32Array(count * 3);
    const pts = [];
    for (let i = 0; i < count; i++) {
      const rad = 1.9 + Math.random() * 1.9;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const x = rad * Math.sin(phi) * Math.cos(theta);
      const y = rad * Math.sin(phi) * Math.sin(theta);
      const z = rad * Math.cos(phi);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.055, transparent: true, opacity: 0.9 })
    );
    coreGroup.add(starField);

    // Constellation connection lines between nearby nodes
    const lineVerts = [];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if (pts[i].distanceTo(pts[j]) < 1.15) {
          lineVerts.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z);
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
    coreGroup.add(
      new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 })
      )
    );

    // Live floating digital clock HUD beneath the orbital core (exact v02_cs_julio detail!)
    const clockCanvas = document.createElement("canvas");
    clockCanvas.width = 256;
    clockCanvas.height = 80;
    const cctx = clockCanvas.getContext("2d");
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    cctx.fillStyle = "rgba(224, 242, 254, 0.92)";
    cctx.font = '700 44px "JetBrains Mono", monospace';
    cctx.textAlign = "center";
    cctx.textBaseline = "middle";
    cctx.fillText(timeStr, 128, 40);
    const clockTex = new THREE.CanvasTexture(clockCanvas);
    const clockSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: clockTex, transparent: true }));
    clockSprite.position.set(0, -1.65, 0);
    clockSprite.scale.set(1.4, 0.44, 1);
    coreGroup.add(clockSprite);
  }

  return {
    id: "holoCore3d",
    name: "نواة هولوجرام 3D",
    icon: "⚛️",
    hint: "قرصة (pinch) باليدين للتكبير وتدوير النواة • تحكم مباشر بحركة يديك",

    activate(ctx) {
      isActive = true;
      targetScale = 1.0;
      currentScale = 0.2;
      buildScene(ctx.container, ctx.width, ctx.height);
    },

    deactivate() {
      isActive = false;
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      scene = null;
      camera = null;
      coreGroup = null;
    },

    onResize(width, height) {
      if (!renderer || !camera) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    },

    onFrame(state) {
      if (!isActive || !renderer || !scene || !camera || !coreGroup) return;
      const { hands, width, height } = state;
      const pinching = hands.filter((h) => h.pinch.active);

      if (pinching.length >= 2) {
        const span = Math.hypot(
          pinching[0].pinch.x - pinching[1].pinch.x,
          pinching[0].pinch.y - pinching[1].pinch.y
        );
        if (prevPinchSpan === null) {
          prevPinchSpan = Math.max(20, span);
          baseScale = targetScale;
        } else {
          targetScale = Math.max(0.45, Math.min(2.2, baseScale * (span / prevPinchSpan)));
        }
        coreGroup.rotation.y += (pinching[0].velocity.vx + pinching[1].velocity.vx) * 0.00004;
      } else {
        prevPinchSpan = null;
        if (hands.length > 0) {
          const nx = hands[0].center.x / width - 0.5;
          const ny = hands[0].center.y / height - 0.5;
          coreGroup.rotation.y += (nx * 1.4 - coreGroup.rotation.y) * 0.06;
          coreGroup.rotation.x += (ny * 1.1 - coreGroup.rotation.x) * 0.06;
        }
      }

      rings.forEach((r, i) => {
        r.rotation.z += 0.012 * (i % 2 === 0 ? 1 : -1.2);
        r.rotation.x += 0.005 * (i + 1);
      });
      if (starField) starField.rotation.y -= 0.002;

      currentScale += (targetScale - currentScale) * 0.1;
      coreGroup.scale.setScalar(currentScale);
      renderer.render(scene, camera);
    },
  };
}
