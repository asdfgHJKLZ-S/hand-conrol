import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const TINTS = [
  { id: "natural", label: "طبيعي", color: null },
  { id: "crimson", label: "قرمزي", color: [255, 65, 95] },
  { id: "cyan", label: "سماوي", color: [34, 211, 238] },
  { id: "sage", label: "زمردي", color: [110, 231, 183] },
];

/**
 * Generate a rich high-resolution pink lily bouquet procedural sprite so Slot 16
 * works 100% instantaneously offline (and users can also upload ANY real PNG/JPG!).
 */
function createLilyBouquetCanvas() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  // Green stems & leaves
  ctx.strokeStyle = "#15803d";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 240);
  ctx.quadraticCurveTo(118, 175, 96, 128);
  ctx.moveTo(128, 240);
  ctx.quadraticCurveTo(140, 175, 162, 122);
  ctx.moveTo(128, 240);
  ctx.lineTo(128, 108);
  ctx.stroke();

  // Vibrant pink lily blossoms (6 overlapping petals per flower)
  const blooms = [
    { x: 128, y: 88, s: 1.0 },
    { x: 84, y: 122, s: 0.78 },
    { x: 170, y: 118, s: 0.8 },
  ];
  blooms.forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.s, b.s);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      const pg = ctx.createLinearGradient(0, 0, 0, -54);
      pg.addColorStop(0, "#fdf2f8");
      pg.addColorStop(0.35, "#f472b6");
      pg.addColorStop(1, "#be185d");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-20, -28, 0, -54);
      ctx.quadraticCurveTo(20, -28, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  return c;
}

export function createPointCloudBoxMode() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let boxGroup = null;
  let pointsMesh = null;

  let basePos = null;
  let baseColors = null;
  let curPos = null;
  let velocities = null;
  let scatterAmount = 0;
  let activeTint = TINTS[0];
  let isActive = false;

  function sampleImageToPointCloud(sourceCanvasOrImg) {
    const off = document.createElement("canvas");
    const size = 148; // ~21,900 ultra-sharp volumetric 3D colored particles!
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d", { willReadFrequently: true });
    octx.clearRect(0, 0, size, size);
    octx.drawImage(sourceCanvasOrImg, 0, 0, size, size);
    const data = octx.getImageData(0, 0, size, size).data;

    const pArr = [];
    const cArr = [];
    const vArr = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const alpha = data[i + 3];
        if (alpha < 50) continue;
        const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
        const px = ((x / size) - 0.5) * 1.95;
        const py = -((y / size) - 0.5) * 1.95;
        // Relief depth sculpted by pixel brightness for genuine 3D volume!
        const pz = (lum - 0.5) * 0.62 + (Math.random() - 0.5) * 0.08;
        pArr.push(px, py, pz);
        cArr.push(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
        vArr.push(
          (Math.random() - 0.5) * 4.2,
          (Math.random() - 0.5) * 4.2,
          (Math.random() - 0.5) * 4.2
        );
      }
    }

    basePos = new Float32Array(pArr);
    curPos = new Float32Array(pArr);
    baseColors = new Float32Array(cArr);
    velocities = new Float32Array(vArr);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(curPos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(baseColors), 3));
    const mat = new THREE.PointsMaterial({
      size: 0.025,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
    });

    if (pointsMesh) {
      boxGroup.remove(pointsMesh);
      pointsMesh.geometry.dispose();
    }
    pointsMesh = new THREE.Points(geo, mat);
    boxGroup.add(pointsMesh);
    applyTint(activeTint);
  }

  function applyTint(tint) {
    activeTint = tint;
    if (!pointsMesh || !baseColors) return;
    const arr = pointsMesh.geometry.attributes.color.array;
    if (!tint.color) {
      arr.set(baseColors);
    } else {
      const [tr, tg, tb] = tint.color;
      for (let i = 0; i < arr.length; i += 3) {
        const lum = baseColors[i] * 0.3 + baseColors[i + 1] * 0.59 + baseColors[i + 2] * 0.11;
        arr[i] = (tr / 255) * (0.4 + lum * 0.8);
        arr[i + 1] = (tg / 255) * (0.4 + lum * 0.8);
        arr[i + 2] = (tb / 255) * (0.4 + lum * 0.8);
      }
    }
    pointsMesh.geometry.attributes.color.needsUpdate = true;
  }

  function buildScene(container, width, height) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.z = 4.9;

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    boxGroup = new THREE.Group();
    scene.add(boxGroup);

    // Crisp white 3D wireframe bounding cube
    const cubeEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(2.2, 2.2, 2.2));
    boxGroup.add(
      new THREE.LineSegments(
        cubeEdges,
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 })
      )
    );

    sampleImageToPointCloud(createLilyBouquetCanvas());
  }

  return {
    id: "pointCloudBox",
    name: "سحابة نقاط 3D (S16)",
    icon: "🌸",
    hint: "اليمنى تحرك وتدوّر المكعب • اليسرى المفتوحة تفجّر الوردة لغبار ملون • القبضتين تجمعها فوراً!",

    activate(ctx) {
      isActive = true;
      scatterAmount = 0;
      buildScene(ctx.container, ctx.width, ctx.height);

      const row = document.createElement("div");
      row.className = "extras-row";

      const strip = document.createElement("div");
      strip.className = "control-strip";
      TINTS.forEach((t) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `mini-btn${t.id === activeTint.id ? " active" : ""}`;
        b.textContent = t.label;
        b.addEventListener("click", () => {
          applyTint(t);
          strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          b.classList.add("active");
        });
        strip.appendChild(b);
      });

      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";
      fileInput.className = "file-input-hidden";
      const uploadBtn = document.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "hud-btn primary";
      uploadBtn.textContent = "📁 رفع صورة 3D";
      uploadBtn.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", () => {
        const f = fileInput.files?.[0];
        if (!f) return;
        const img = new Image();
        img.onload = () => sampleImageToPointCloud(img);
        img.src = URL.createObjectURL(f);
      });

      row.append(strip, fileInput, uploadBtn);
      ctx.extras.appendChild(row);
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
      pointsMesh = null;
    },

    onResize(width, height) {
      if (!renderer || !camera) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    },

    onFrame(state) {
      if (!isActive || !renderer || !scene || !camera || !boxGroup) return;
      const { hands, width, height } = state;

      const right = hands.find((h) => h.handedness === "Right");
      const left = hands.find((h) => h.handedness === "Left");

      // Right hand moves & rotates the 3D wireframe cube
      if (right) {
        const tx = (right.center.x / width - 0.5) * 3.8;
        const ty = -(right.center.y / height - 0.5) * 2.4;
        boxGroup.position.x += (tx - boxGroup.position.x) * 0.14;
        boxGroup.position.y += (ty - boxGroup.position.y) * 0.14;
        boxGroup.rotation.y += right.velocity.vx * 0.000045 + 0.006;
      } else {
        boxGroup.rotation.y += 0.008;
      }

      // Left open palm explodes into swirling colored dust; closing both fists reforms cleanly!
      const bothFists = hands.length >= 2 && hands.every((h) => h.fist);
      const targetScatter = bothFists ? 0 : left?.openPalm ? 1.0 : 0.0;
      scatterAmount += (targetScatter - scatterAmount) * 0.09;

      if (pointsMesh && basePos && curPos && velocities) {
        for (let i = 0; i < basePos.length; i += 3) {
          curPos[i] = basePos[i] + velocities[i] * scatterAmount;
          curPos[i + 1] = basePos[i + 1] + velocities[i + 1] * scatterAmount;
          curPos[i + 2] = basePos[i + 2] + velocities[i + 2] * scatterAmount;
        }
        pointsMesh.geometry.attributes.position.needsUpdate = true;
      }

      renderer.render(scene, camera);
    },
  };
}
