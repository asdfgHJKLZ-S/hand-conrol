import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const SKULL_GLB_URL =
  "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ScatteringSkull/glTF-Binary/ScatteringSkull.glb";

export function createSkullXray3DMode() {
  let hudCanvas = null;
  let hudCtx = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let skullGroup = null;
  let skullStatus = "LOADING 3D SKULL...";
  let waveHistory = new Array(60).fill(0);
  let zoomBox = { x: 420, y: 120, size: 280 };
  let isActive = false;

  function buildScene(container, width, height) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 4.6;

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    container.appendChild(renderer.domElement);

    // 2D Sci-Fi HUD overlay layered right over Three.js skull
    hudCanvas = document.createElement("canvas");
    hudCanvas.style.position = "absolute";
    hudCanvas.style.inset = "0";
    hudCanvas.style.pointerEvents = "none";
    container.appendChild(hudCanvas);
    hudCtx = hudCanvas.getContext("2d");
    resize(width, height);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const key = new THREE.DirectionalLight(0x67e8f9, 2.0);
    key.position.set(3, 4, 5);
    scene.add(key);

    skullGroup = new THREE.Group();
    scene.add(skullGroup);

    const loader = new GLTFLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      SKULL_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        // Normalize skull size & center
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const scale = 1.65 / Math.max(size.x, size.y, size.z);
        model.scale.setScalar(scale);
        model.position.sub(center.multiplyScalar(scale));

        // Translucent glowing cyan/white holographic wireframe shader look
        model.traverse((child) => {
          if (child.isMesh) {
            child.material = new THREE.MeshBasicMaterial({
              color: 0xe0f2fe,
              wireframe: true,
              transparent: true,
              opacity: 0.65,
            });
          }
        });
        skullGroup.add(model);

        // Full upper-body translucent 3D Spine + Clavicles + Ribcage attached cleanly below skull!
        const boneMat = new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          wireframe: true,
          transparent: true,
          opacity: 0.48,
        });
        const spineGroup = new THREE.Group();
        spineGroup.position.y = -0.95;

        // Spine vertebrae
        for (let v = 0; v < 9; v++) {
          const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.13, 8), boneMat);
          vert.position.y = -v * 0.22;
          spineGroup.add(vert);
        }

        // Clavicles (collarbones)
        const clavL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 8), boneMat);
        clavL.rotation.z = Math.PI / 2 - 0.12;
        clavL.position.set(-0.48, -0.58, 0.08);
        const clavR = clavL.clone();
        clavR.rotation.z = -(Math.PI / 2 - 0.12);
        clavR.position.x = 0.48;
        spineGroup.add(clavL, clavR);

        // Curved Ribcage hoops
        for (let r = 0; r < 6; r++) {
          const rad = 0.62 + Math.sin((r / 5) * Math.PI) * 0.22;
          const rib = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.032, 6, 28, Math.PI * 1.45), boneMat);
          rib.rotation.x = Math.PI / 2;
          rib.rotation.z = -Math.PI * 0.22;
          rib.position.set(0, -0.78 - r * 0.22, -0.08);
          spineGroup.add(rib);
        }
        skullGroup.add(spineGroup);

        skullStatus = "FULL SKELETON: LOCKED ✓";
      },
      undefined,
      () => {
        skullStatus = "GLB FALLBACK (OFFLINE)";
      }
    );
  }

  function resize(width, height) {
    if (renderer && camera) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    }
    if (hudCanvas && hudCtx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      hudCanvas.width = Math.round(width * dpr);
      hudCanvas.height = Math.round(height * dpr);
      hudCanvas.style.width = `${width}px`;
      hudCanvas.style.height = `${height}px`;
      hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  return {
    id: "skullXray3d",
    name: "جمجمة 3D (S12)",
    icon: "💀",
    hint: "نموذج جمجمة .glb حقيقي مربوط بدوران رأسك 4x4 • اسحب مربع الفحص بـ pinch اليمنى!",

    activate(ctx) {
      isActive = true;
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
      skullGroup = null;
      hudCanvas = null;
      hudCtx = null;
    },

    onResize(width, height) {
      resize(width, height);
    },

    onFrame(state) {
      if (!isActive || !renderer || !scene || !camera || !skullGroup || !hudCtx) return;
      const { hands, face, width, height, timestamp } = state;

      let yaw = 0;
      let pitch = 0;
      let roll = 0;

      if (face) {
        const { bbox, landmarks } = face;
        const fx = bbox.x + bbox.width / 2;
        const fy = bbox.y + bbox.height / 2;
        skullGroup.position.x = (fx / width - 0.5) * 3.8;
        skullGroup.position.y = -(fy / height - 0.5) * 2.4;
        const s = Math.max(0.55, Math.min(2.1, bbox.width / 235));
        skullGroup.scale.setScalar(s);

        // Robust mirrored orientation computed directly from eye & nose landmarks (zero flip!)
        if (landmarks[159] && landmarks[386] && landmarks[1]) {
          const eyeL = landmarks[159];
          const eyeR = landmarks[386];
          const nose = landmarks[1];
          const midX = (eyeL.x + eyeR.x) / 2;
          const midY = (eyeL.y + eyeR.y) / 2;
          yaw = ((nose.x - midX) / Math.max(bbox.width, 1)) * 2.6;
          pitch = ((nose.y - midY) / Math.max(bbox.height, 1) - 0.12) * 1.9;
          roll = -Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x);
          skullGroup.rotation.set(pitch, yaw, roll);
        }
      } else {
        skullGroup.rotation.y += 0.01;
      }

      renderer.render(scene, camera);

      // Right-hand pinch resizes/moves floating inspector targeting box
      const rh = hands.find((h) => h.handedness === "Right" && h.pinch.active);
      if (rh) {
        const targetSize = Math.max(180, Math.min(380, rh.palmSize * width * 1.15));
        zoomBox.size += (targetSize - zoomBox.size) * 0.2;
        zoomBox.x += (rh.pinch.x - zoomBox.size / 2 - zoomBox.x) * 0.24;
        zoomBox.y += (rh.pinch.y - zoomBox.size / 2 - zoomBox.y) * 0.24;
      } else if (face) {
        zoomBox.x += (face.bbox.x - 16 - zoomBox.x) * 0.2;
        zoomBox.y += (face.bbox.y - 16 - zoomBox.y) * 0.2;
        zoomBox.size += (Math.max(face.bbox.width, face.bbox.height) + 32 - zoomBox.size) * 0.2;
      }

      // Draw crisp Sci-Fi targeting HUD & side telemetry panel
      hudCtx.clearRect(0, 0, width, height);
      const { x, y, size } = zoomBox;
      hudCtx.save();
      hudCtx.strokeStyle = "rgba(103, 232, 249, 0.72)";
      hudCtx.lineWidth = 1.4;
      hudCtx.strokeRect(x, y, size, size);

      // Corner L-brackets
      const bl = 22;
      hudCtx.strokeStyle = "#ffffff";
      hudCtx.lineWidth = 3;
      [
        [x, y, 1, 1],
        [x + size, y, -1, 1],
        [x, y + size, 1, -1],
        [x + size, y + size, -1, -1],
      ].forEach(([cx, cy, dx, dy]) => {
        hudCtx.beginPath();
        hudCtx.moveTo(cx + dx * bl, cy);
        hudCtx.lineTo(cx, cy);
        hudCtx.lineTo(cx, cy + dy * bl);
        hudCtx.stroke();
      });

      // Side telemetry panel
      waveHistory.shift();
      waveHistory.push(Math.sin(timestamp * 0.014) * 0.4 + Math.abs(yaw) * 0.6);

      const px = width - 256;
      const py = 86;
      hudCtx.fillStyle = "rgba(6, 12, 24, 0.78)";
      hudCtx.strokeStyle = "rgba(103, 232, 249, 0.48)";
      hudCtx.lineWidth = 1.4;
      hudCtx.beginPath();
      hudCtx.roundRect(px, py, 236, 152, 14);
      hudCtx.fill();
      hudCtx.stroke();

      hudCtx.fillStyle = "#67e8f9";
      hudCtx.font = '700 11px "JetBrains Mono", monospace';
      hudCtx.fillText(skullStatus, px + 14, py + 24);
      hudCtx.fillStyle = "#e2e8f0";
      hudCtx.fillText(`YAW  : ${(yaw * 57.3).toFixed(1)} deg`, px + 14, py + 48);
      hudCtx.fillText(`PITCH: ${(pitch * 57.3).toFixed(1)} deg`, px + 14, py + 66);
      hudCtx.fillText(`ROLL : ${(roll * 57.3).toFixed(1)} deg`, px + 14, py + 84);

      hudCtx.strokeStyle = "#22d3ee";
      hudCtx.lineWidth = 2;
      hudCtx.beginPath();
      waveHistory.forEach((v, i) => {
        const wx = px + 14 + (i / (waveHistory.length - 1)) * 208;
        const wy = py + 122 - v * 20;
        if (i === 0) hudCtx.moveTo(wx, wy);
        else hudCtx.lineTo(wx, wy);
      });
      hudCtx.stroke();
      hudCtx.restore();
    },
  };
}
