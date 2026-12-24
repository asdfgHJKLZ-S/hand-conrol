import { HandTracker } from "./handTracker.js";
import { ModeRegistry } from "./actions.js";
import { createGlobe3DMode } from "./modes/globe3d.js";
import { createAirDrawMode } from "./modes/airDraw.js";
import { createPortalShapesMode } from "./modes/portalShapes.js";
import { createAngryHandMode } from "./modes/angryHand.js";
import { createFlappyHandMode } from "./modes/flappyHand.js";
import { createGestureReactionsMode } from "./modes/gestureReactions.js";
import { createVideoControllerMode } from "./modes/videoController.js";
import { createAirThereminMode } from "./modes/airTheremin.js";
import { createFruitNinjaMode } from "./modes/fruitNinja.js";
import { createVirtualDJMode } from "./modes/virtualDJ.js";
import { createGravityParticlesMode } from "./modes/gravityParticles.js";
import { createPottery3DMode } from "./modes/pottery3d.js";
import { createIronManSlidesMode } from "./modes/ironManSlides.js";
import { createNeonPianoMode } from "./modes/neonPiano.js";
import { createLaserDeflectMode } from "./modes/laserDeflect.js";
import { createColorSplashMode } from "./modes/colorSplash.js";
import { createBalloonPopMode } from "./modes/balloonPop.js";
import { createMemoryCardsMode } from "./modes/memoryCards.js";
import { createMemeMirrorMode } from "./modes/memeMirror.js";
import { createAirGuitarMode } from "./modes/airGuitar.js";
import { createSpeedHussMode } from "./modes/speedHuss.js";
import { createHoloCore3DMode } from "./modes/holoCore3d.js";
import { createLedCounterMode } from "./modes/ledCounter.js";
import { createNinjaSmokeMode } from "./modes/ninjaSmoke.js";
import { createNeonTubeSynthMode } from "./modes/neonTubeSynth.js";
import { createXrayScannerMode } from "./modes/xrayScanner.js";
import { createBeachPortalMode } from "./modes/beachPortal.js";
import { createHoloBox3DMode } from "./modes/holoBox3d.js";
import { createStringArtCircleMode } from "./modes/stringArtCircle.js";
import { createFaceExpressionsMode } from "./modes/faceExpressions.js";
import { createFaceBlurMode } from "./modes/faceBlur.js";
import { createMainCharacterMode } from "./modes/mainCharacter.js";
import { createSkullXray3DMode } from "./modes/skullXray3d.js";
import { createFlashlightMaskMode } from "./modes/flashlightMask.js";
import { createPointCloudBoxMode } from "./modes/pointCloudBox.js";
import { createVoiceCad3DMode } from "./modes/voiceCad3d.js";

// DOM references
const cameraVideo = document.getElementById("cameraVideo");
const skeletonCanvas = document.getElementById("skeletonCanvas");
const modeLayer = document.getElementById("modeLayer");
const modeExtras = document.getElementById("modeExtras");
const modeListEl = document.getElementById("modeList");
const modeHintEl = document.getElementById("modeHint");

const cameraSelect = document.getElementById("cameraSelect");
const flipCameraBtn = document.getElementById("flipCameraBtn");
const toggleSkeletonBtn = document.getElementById("toggleSkeletonBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");

const engineStatusDot = document.getElementById("engineStatusDot");
const gestureDisplay = document.getElementById("gestureDisplay");
const leftHandBadge = document.getElementById("leftHandBadge");
const rightHandBadge = document.getElementById("rightHandBadge");
const fpsDisplay = document.getElementById("fpsDisplay");

const overlayBanner = document.getElementById("overlayBanner");
const bannerSpinner = document.getElementById("bannerSpinner");
const bannerTitle = document.getElementById("bannerTitle");
const bannerMessage = document.getElementById("bannerMessage");
const bannerRetryBtn = document.getElementById("bannerRetryBtn");
const toastEl = document.getElementById("toast");

let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 1900);
}

// Initialize Hand Tracking Core Engine
const tracker = new HandTracker({
  videoEl: cameraVideo,
  canvasEl: skeletonCanvas,
});

// Initialize Plugin / Mode Registry
const registry = new ModeRegistry({
  containerEl: modeLayer,
  extrasEl: modeExtras,
  videoEl: cameraVideo,
  notify: showToast,
});

// Register built-in modes (add future plugins right here!)
registry.register(createGlobe3DMode());
registry.register(createAirDrawMode());
registry.register(createPortalShapesMode());
registry.register(createAngryHandMode());
registry.register(createFlappyHandMode());
registry.register(createGestureReactionsMode());
registry.register(createVideoControllerMode());
registry.register(createAirThereminMode());
registry.register(createFruitNinjaMode());
registry.register(createVirtualDJMode());
registry.register(createGravityParticlesMode());
registry.register(createPottery3DMode());
registry.register(createIronManSlidesMode());
registry.register(createNeonPianoMode());
registry.register(createLaserDeflectMode());
registry.register(createColorSplashMode());
registry.register(createBalloonPopMode());
registry.register(createMemoryCardsMode());
registry.register(createMemeMirrorMode());
registry.register(createAirGuitarMode());
registry.register(createSpeedHussMode());
registry.register(createHoloCore3DMode());
registry.register(createLedCounterMode());
registry.register(createNinjaSmokeMode());
registry.register(createNeonTubeSynthMode());
registry.register(createXrayScannerMode());
registry.register(createBeachPortalMode());
registry.register(createHoloBox3DMode());
registry.register(createStringArtCircleMode());
registry.register(createFaceExpressionsMode());
registry.register(createFaceBlurMode());
registry.register(createMainCharacterMode());
registry.register(createSkullXray3DMode());
registry.register(createFlashlightMaskMode());
registry.register(createPointCloudBoxMode());
registry.register(createVoiceCad3DMode());

function renderModeMenu() {
  const activeId = registry.getActive()?.id;
  modeListEl.innerHTML = "";
  for (const mode of registry.getAll()) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mode-btn${mode.id === activeId ? " active" : ""}`;
    btn.innerHTML = `<span class="mode-icon">${mode.icon || "⚡"}</span><span>${mode.name}</span>`;
    btn.addEventListener("click", () => {
      registry.switchTo(mode.id);
    });
    modeListEl.appendChild(btn);
  }
}

registry.onChange((mode) => {
  renderModeMenu();
  modeHintEl.textContent = mode.hint || "";
  showToast(`تم التبديل إلى: ${mode.name}`);
});

// Forward Core Gesture Events to active mode
const GESTURE_EVENTS = [
  "pinch",
  "open_palm",
  "fist",
  "thumbs_up",
  "thumbs_down",
  "pinky_up",
  "rock_on",
  "ok_sign",
  "finger_gun",
  "two_fingers",
  "pointing",
  "hand_velocity",
];

for (const eventName of GESTURE_EVENTS) {
  tracker.addEventListener(eventName, (e) => {
    registry.handleGesture(eventName, e.detail);
  });
}

// Touchless Hand Cursor: lets you hover & pinch any mode button WITHOUT a mouse!
const handCursorEl = document.createElement("div");
handCursorEl.className = "hand-cursor hidden";
document.body.appendChild(handCursorEl);

let lastHandHoverBtn = null;
let handHoverStart = 0;
let lastHandClickAt = 0;

function updateTouchlessUI(hands, timestamp) {
  if (!hands.length) {
    handCursorEl.classList.add("hidden");
    if (lastHandHoverBtn) {
      lastHandHoverBtn.classList.remove("hand-hover");
      lastHandHoverBtn = null;
    }
    return;
  }

  const h = hands.find((x) => x.pinch.active) || hands[0];
  const cx = h.pinch.active ? h.pinch.x : h.landmarks[8].x;
  const cy = h.pinch.active ? h.pinch.y : h.landmarks[8].y;

  // Show cursor only near the top HUD bar or bottom Mode Dock so it never clutters gameplay
  const nearBar = cy < 90 || cy > window.innerHeight - 135;
  handCursorEl.classList.toggle("hidden", !nearBar);
  if (!nearBar) {
    if (lastHandHoverBtn) {
      lastHandHoverBtn.classList.remove("hand-hover");
      lastHandHoverBtn = null;
    }
    return;
  }

  handCursorEl.style.left = `${cx}px`;
  handCursorEl.style.top = `${cy}px`;
  handCursorEl.classList.toggle("clicking", h.pinch.active);

  const el = document.elementFromPoint(cx, cy);
  const btn = el?.closest?.(".mode-btn, .hud-btn");

  if (btn !== lastHandHoverBtn) {
    if (lastHandHoverBtn) lastHandHoverBtn.classList.remove("hand-hover");
    lastHandHoverBtn = btn || null;
    handHoverStart = timestamp;
    if (lastHandHoverBtn) lastHandHoverBtn.classList.add("hand-hover");
  }

  if (btn && timestamp - lastHandClickAt > 900) {
    const dwellReady = timestamp - handHoverStart > 650;
    if (h.pinch.active || dwellReady) {
      lastHandClickAt = timestamp;
      handHoverStart = timestamp + 1200;
      btn.click();
    }
  }
}

// Per-frame HUD + Mode update
tracker.addEventListener("frame", (e) => {
  const { hands, fps, timestamp } = e.detail;
  fpsDisplay.textContent = String(fps);

  const hasLeft = hands.some((h) => h.handedness === "Left");
  const hasRight = hands.some((h) => h.handedness === "Right");
  leftHandBadge.dataset.active = String(hasLeft);
  rightHandBadge.dataset.active = String(hasRight);

  if (hands.length === 0) {
    gestureDisplay.textContent = "—";
  } else {
    const labels = hands
      .map((h) =>
        h.primaryGesture !== "none"
          ? `${h.handedness[0]}:${h.primaryGesture}`
          : `${h.handedness[0]}:idle`
      )
      .join(" | ");
    gestureDisplay.textContent = labels;
  }

  updateTouchlessUI(hands, timestamp);
  registry.handleFrame(e.detail);
});

// Populate camera dropdown (supports Iriun Webcam and hot-swapping)
tracker.addEventListener("cameras", (e) => {
  const { cameras, activeDeviceId } = e.detail;
  cameraSelect.innerHTML = "";
  if (!cameras.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "لا توجد كاميرات متصلة";
    cameraSelect.appendChild(opt);
    return;
  }
  cameras.forEach((cam, idx) => {
    const opt = document.createElement("option");
    opt.value = cam.deviceId;
    opt.textContent = cam.label || `كاميرا ${idx + 1}`;
    if (cam.deviceId === activeDeviceId) opt.selected = true;
    cameraSelect.appendChild(opt);
  });
});

cameraSelect.addEventListener("change", async () => {
  const deviceId = cameraSelect.value;
  if (!deviceId) return;
  try {
    showToast("جاري تغيير الكاميرا...");
    await tracker.startCamera(deviceId);
    showToast("تم الاتصال بالكاميرا");
  } catch (err) {
    console.error("Camera switch error:", err);
    showToast("تعذر فتح هذه الكاميرا");
  }
});

// Flip front / rear camera (ideal for phones & tablets)
if (flipCameraBtn) {
  flipCameraBtn.addEventListener("click", async () => {
    try {
      const mode = await tracker.flipCamera();
      showToast(mode === "environment" ? "تم التبديل للكاميرا الخلفية" : "تم التبديل للكاميرا الأمامية");
    } catch (err) {
      console.error("Flip camera error:", err);
      showToast("تعذر قلب الكاميرا على هذا الجهاز");
    }
  });
}

// Skeleton toggle
toggleSkeletonBtn.addEventListener("click", () => {
  const next = !tracker.showSkeleton;
  tracker.setShowSkeleton(next);
  toggleSkeletonBtn.classList.toggle("active", next);
});

// Fullscreen toggle
fullscreenBtn.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      fullscreenBtn.querySelector("span").textContent = "خروج";
    } else {
      await document.exitFullscreen();
      fullscreenBtn.querySelector("span").textContent = "ملء الشاشة";
    }
  } catch {
    showToast("المتصفح لا يسمح بملء الشاشة هنا");
  }
});

document.addEventListener("fullscreenchange", () => {
  const label = fullscreenBtn.querySelector("span");
  if (label) {
    label.textContent = document.fullscreenElement ? "خروج" : "ملء الشاشة";
  }
});

window.addEventListener("resize", () => {
  tracker.resize();
  registry.handleResize(window.innerWidth, window.innerHeight);
});

// Boot sequence
async function boot() {
  overlayBanner.classList.remove("hidden");
  bannerSpinner.classList.remove("hidden");
  bannerRetryBtn.classList.add("hidden");
  bannerTitle.textContent = "جاري تشغيل محرك تتبع اليد...";
  bannerMessage.textContent = "يرجى السماح بالوصول إلى الكاميرا لتحميل MediaPipe HandLandmarker.";
  engineStatusDot.className = "status-dot";

  try {
    bannerMessage.textContent = "1/2 — جاري تحميل نموذج تتبع اليدين MediaPipe...";
    await tracker.init();
    engineStatusDot.className = "status-dot ready";
    overlayBanner.classList.add("hidden");
    // Activate the first registered mode by default
    registry.switchTo("globe3d");
    renderModeMenu();
  } catch (err) {
    console.error("Engine boot failed:", err);
    engineStatusDot.className = "status-dot error";
    bannerSpinner.classList.add("hidden");
    bannerTitle.textContent = "تعذر تشغيل الكاميرا أو النموذج";
    bannerMessage.textContent =
      `السبب: ${err?.name || ""} ${err?.message || err}\n` +
      "نصيحة: افتح الرابط في متصفح Chrome أو Edge خارج نافذة VS Code، واسمح بصلاحية الكاميرا.";
    bannerRetryBtn.classList.remove("hidden");
  }
}

bannerRetryBtn.addEventListener("click", boot);

// Expose for quick console debugging / future extensions
window.GestureCore = {
  tracker,
  registry,
};

// Surface any uncaught module/runtime error visibly instead of hanging silently
window.addEventListener("error", (e) => {
  bannerSpinner.classList.add("hidden");
  bannerTitle.textContent = "حدث خطأ في تحميل أحد الملفات";
  bannerMessage.textContent = e.message || String(e.error || "Unknown error");
  bannerRetryBtn.classList.remove("hidden");
});
window.addEventListener("unhandledrejection", (e) => {
  bannerSpinner.classList.add("hidden");
  bannerTitle.textContent = "تعذر إكمال التشغيل";
  bannerMessage.textContent = e.reason?.message || String(e.reason || "Promise rejected");
  bannerRetryBtn.classList.remove("hidden");
});

boot();
