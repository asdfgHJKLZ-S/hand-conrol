import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const TEX_BASE =
  "https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/textures/planets";
const EARTH_COLOR_URL = `${TEX_BASE}/earth_atmos_2048.jpg`;
const EARTH_SPEC_URL = `${TEX_BASE}/earth_specular_2048.jpg`;
const EARTH_CLOUDS_URL = `${TEX_BASE}/earth_clouds_1024.png`;

// Jeddah, Saudi Arabia coordinates
const JEDDAH = { lat: 21.4858, lon: 39.1925, label: "Jeddah" };
const EARTH_RADIUS = 1.38;

function latLonToVector3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function createFallbackEarthTexture() {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const ocean = ctx.createLinearGradient(0, 0, 0, height);
  ocean.addColorStop(0, "#0b2545");
  ocean.addColorStop(0.5, "#061a36");
  ocean.addColorStop(1, "#0b2545");
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(56, 189, 248, 0.2)";
  for (let x = 0; x <= width; x += width / 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += height / 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJeddahMarker() {
  const markerGroup = new THREE.Group();
  const pos = latLonToVector3(JEDDAH.lat, JEDDAH.lon, EARTH_RADIUS + 0.01);
  const normal = pos.clone().normalize();
  markerGroup.position.copy(pos);
  markerGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

  // Glowing pin stem
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.014, 0.16, 12),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  stem.position.y = 0.08;
  markerGroup.add(stem);

  // Glowing beacon head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x6ee7b7 })
  );
  head.position.y = 0.17;
  markerGroup.add(head);

  // Pulsing surface halo ring
  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.045, 0.075, 32),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  pulseRing.rotation.x = Math.PI / 2;
  pulseRing.position.y = 0.012;
  markerGroup.add(pulseRing);

  // Floating text sprite ("Jeddah, KSA")
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 256;
  labelCanvas.height = 64;
  const lctx = labelCanvas.getContext("2d");
  lctx.fillStyle = "rgba(6, 15, 28, 0.85)";
  lctx.strokeStyle = "#34d399";
  lctx.lineWidth = 3;
  lctx.beginPath();
  lctx.roundRect(10, 10, 236, 44, 14);
  lctx.fill();
  lctx.stroke();
  lctx.fillStyle = "#ecfdf5";
  lctx.font = 'bold 22px "Cairo", system-ui, sans-serif';
  lctx.textAlign = "center";
  lctx.textBaseline = "middle";
  lctx.fillText("جدة • Jeddah 📍", 128, 32);

  const labelTex = new THREE.CanvasTexture(labelCanvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: labelTex, transparent: true })
  );
  sprite.position.set(0, 0.3, 0);
  sprite.scale.set(0.75, 0.19, 1);
  markerGroup.add(sprite);

  return { markerGroup, pulseRing, head };
}

export function createGlobe3DMode() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let globeGroup = null;
  let earthPivot = null;
  let cloudsMesh = null;
  let ringMesh = null;
  let jeddahMarker = null;

  // Target rotation to center Jeddah facing the camera
  const jeddahTargetRotY = -((JEDDAH.lon + 90) * (Math.PI / 180));
  const jeddahTargetRotX = JEDDAH.lat * (Math.PI / 180) * 0.55;

  // Physics & transform state
  let targetScale = 1.15;
  let currentScale = 0.2;
  let targetPos = { x: 0, y: 0 };
  let currentPos = { x: 0, y: 0 };

  let velRotY = 0;
  let velRotX = 0;
  let autoFocusActive = true;
  // Stronger damping so globe slows and stops smoothly within ~1s
  const FRICTION = 0.89;
  const MAX_VEL_Y = 0.055;
  const MAX_VEL_X = 0.032;

  let prevPinchSpan = null;
  let baseScaleOnPinch = 1.0;
  // 1:1 precision single-hand pinch rotation state
  let prevSinglePinch = null;
  let isActive = false;

  function buildScene(container, width, height) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 5.2;

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Realistic sunlight + cool atmosphere fill
    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.65));
    const sun = new THREE.DirectionalLight(0xffffff, 1.55);
    sun.position.set(5, 2.8, 5);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rim.position.set(-5, -2, -3);
    scene.add(rim);

    globeGroup = new THREE.Group();
    scene.add(globeGroup);

    earthPivot = new THREE.Group();
    // Start slightly rotated so it smoothly spins into Jeddah
    earthPivot.rotation.y = jeddahTargetRotY - 1.5;
    earthPivot.rotation.x = 0.1;
    globeGroup.add(earthPivot);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const earthMat = new THREE.MeshPhongMaterial({
      map: createFallbackEarthTexture(),
      specular: new THREE.Color(0x334155),
      shininess: 18,
    });

    loader.load(EARTH_COLOR_URL, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      earthMat.map = tex;
      earthMat.needsUpdate = true;
    });

    loader.load(EARTH_SPEC_URL, (tex) => {
      earthMat.specularMap = tex;
      earthMat.needsUpdate = true;
    });

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS, 64, 64),
      earthMat
    );
    earthPivot.add(earthMesh);

    // Realistic cloud layer
    const cloudsMat = new THREE.MeshPhongMaterial({
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    loader.load(EARTH_CLOUDS_URL, (tex) => {
      cloudsMat.map = tex;
      cloudsMat.needsUpdate = true;
    });
    cloudsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS + 0.025, 48, 48),
      cloudsMat
    );
    earthPivot.add(cloudsMesh);

    // Jeddah Pin / Marker attached directly to Earth pivot
    jeddahMarker = createJeddahMarker();
    earthPivot.add(jeddahMarker.markerGroup);

    // Soft blue atmospheric halo
    const glowMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS + 0.14, 36, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.11,
        side: THREE.BackSide,
      })
    );
    globeGroup.add(glowMesh);

    // Subtle orbital ring
    ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.009, 12, 100),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
      })
    );
    ringMesh.rotation.x = Math.PI * 0.46;
    globeGroup.add(ringMesh);
  }

  function focusJeddah() {
    targetScale = 1.18;
    targetPos = { x: 0, y: 0 };
    velRotY = 0;
    velRotX = 0;
    autoFocusActive = true;
  }

  return {
    id: "globe3d",
    name: "مجسم 3D",
    icon: "🌍",
    hint: "قرصة بيد واحدة لتدوير دقيق 1:1 • قرصة باليدين للتكبير • two_fingers للف خفيف",

    activate(ctx) {
      isActive = true;
      currentScale = 0.2;
      focusJeddah();
      prevPinchSpan = null;
      buildScene(ctx.container, ctx.width, ctx.height);

      const jeddahBtn = document.createElement("button");
      jeddahBtn.className = "hud-btn active";
      jeddahBtn.type = "button";
      jeddahBtn.textContent = "📍 التركيز على جدة";
      jeddahBtn.addEventListener("click", () => {
        focusJeddah();
        ctx.notify("التوجه إلى موقع جدة، السعودية");
      });
      ctx.extras.appendChild(jeddahBtn);
    },

    deactivate() {
      isActive = false;
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      scene = null;
      camera = null;
      globeGroup = null;
      earthPivot = null;
      jeddahMarker = null;
    },

    onResize(width, height) {
      if (!renderer || !camera) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    },

    onFrame(state) {
      if (!isActive || !renderer || !scene || !camera || !globeGroup || !earthPivot) {
        return;
      }

      const { hands, width, height, timestamp } = state;
      const pinchingHands = hands.filter((h) => h.pinch.active);

      if (pinchingHands.length >= 2) {
        prevSinglePinch = null;
        const [a, b] = pinchingHands;
        const span = Math.hypot(a.pinch.x - b.pinch.x, a.pinch.y - b.pinch.y);
        const midX = (a.pinch.x + b.pinch.x) / 2;
        const midY = (a.pinch.y + b.pinch.y) / 2;

        if (prevPinchSpan === null) {
          prevPinchSpan = Math.max(span, 20);
          baseScaleOnPinch = targetScale;
        } else {
          const ratio = span / prevPinchSpan;
          targetScale = Math.max(0.4, Math.min(2.5, baseScaleOnPinch * ratio));
        }

        targetPos.x = ((midX / width) - 0.5) * 4.2;
        targetPos.y = -((midY / height) - 0.5) * 2.6;
      } else {
        prevPinchSpan = null;
        // Single-hand pinch: crisp 1:1 direct rotation with ZERO residual momentum!
        if (pinchingHands.length === 1) {
          autoFocusActive = false;
          const p = pinchingHands[0].pinch;
          if (!prevSinglePinch) {
            prevSinglePinch = { x: p.x, y: p.y };
          } else {
            const dx = p.x - prevSinglePinch.x;
            const dy = p.y - prevSinglePinch.y;
            earthPivot.rotation.y += dx * 0.0065;
            earthPivot.rotation.x = Math.max(
              -0.95,
              Math.min(0.95, earthPivot.rotation.x + dy * 0.0055)
            );
            prevSinglePinch = { x: p.x, y: p.y };
          }
          velRotY = 0;
          velRotX = 0;
        } else {
          prevSinglePinch = null;
        }
      }

      // Spin gently with two_fingers using low sensitivity + tight velocity clamp
      const twoFingerHands = hands.filter((h) => h.twoFingers.active);
      if (twoFingerHands.length > 0 && pinchingHands.length === 0) {
        autoFocusActive = false;
        const driver = twoFingerHands[0];
        const vScale = 0.000038;
        velRotY += driver.velocity.vx * vScale;
        velRotX += driver.velocity.vy * vScale * 0.65;
        velRotY = Math.max(-MAX_VEL_Y, Math.min(MAX_VEL_Y, velRotY));
        velRotX = Math.max(-MAX_VEL_X, Math.min(MAX_VEL_X, velRotX));
      }

      // Smoothly auto-focus Jeddah on load or button press
      if (autoFocusActive) {
        const dy = jeddahTargetRotY - earthPivot.rotation.y;
        const dx = jeddahTargetRotX - earthPivot.rotation.x;
        earthPivot.rotation.y += dy * 0.045;
        earthPivot.rotation.x += dx * 0.045;
        if (Math.abs(dy) < 0.004 && Math.abs(dx) < 0.004) {
          autoFocusActive = false;
        }
      } else if (pinchingHands.length !== 1) {
        earthPivot.rotation.y += velRotY;
        earthPivot.rotation.x = Math.max(
          -0.95,
          Math.min(0.95, earthPivot.rotation.x + velRotX)
        );
        velRotY *= FRICTION;
        velRotX *= FRICTION;
        if (Math.abs(velRotY) < 0.0004) velRotY = 0;
        if (Math.abs(velRotX) < 0.0004) velRotX = 0;
      }

      if (cloudsMesh) {
        cloudsMesh.rotation.y += 0.0007;
      }
      if (ringMesh) {
        ringMesh.rotation.z += 0.0022;
      }

      // Pulse Jeddah beacon ring
      if (jeddahMarker) {
        const pulse = 1 + Math.sin(timestamp * 0.006) * 0.35;
        jeddahMarker.pulseRing.scale.setScalar(pulse);
        jeddahMarker.pulseRing.material.opacity =
          0.95 - (pulse - 0.65) * 0.9;
      }

      currentScale += (targetScale - currentScale) * 0.1;
      currentPos.x += (targetPos.x - currentPos.x) * 0.12;
      currentPos.y += (targetPos.y - currentPos.y) * 0.12;

      globeGroup.scale.setScalar(currentScale);
      globeGroup.position.set(currentPos.x, currentPos.y, 0);

      renderer.render(scene, camera);
    },
  };
}
