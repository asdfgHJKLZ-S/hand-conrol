function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function createVideoControllerMode() {
  let card = null;
  let videoEl = null;
  let demoCanvas = null;
  let demoCtx = null;
  let badgeEl = null;
  let stateTextEl = null;
  let timeTextEl = null;
  let volTextEl = null;
  let progressFill = null;
  let objectUrl = null;

  let usingRealVideo = false;
  let demoPlaying = true;
  let demoTime = 0;
  const DEMO_DURATION = 60;
  let demoVolume = 0.7;

  let lastPalmToggleAt = 0;
  let pinchAnchorX = null;
  let pinchStartTime = 0;
  let thumbsAnchorY = null;
  let thumbsStartVol = 0.7;
  let badgeTimer = null;

  function showBadge(text) {
    if (!badgeEl) return;
    badgeEl.textContent = text;
    badgeEl.classList.add("show");
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => {
      badgeEl?.classList.remove("show");
    }, 850);
  }

  function loadVideoFile(file, notify) {
    if (!file || !file.type.startsWith("video/")) {
      notify?.("يرجى اختيار ملف فيديو صالح (MP4 / WebM)");
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    videoEl.src = objectUrl;
    videoEl.classList.remove("hidden");
    demoCanvas.classList.add("hidden");
    usingRealVideo = true;
    videoEl.play().catch(() => {});
    notify?.(`تم تشغيل: ${file.name}`);
  }

  function renderDemoFrame(dt) {
    if (!demoCtx || !demoCanvas) return;
    if (demoPlaying) {
      demoTime = (demoTime + dt) % DEMO_DURATION;
    }

    const w = demoCanvas.width;
    const h = demoCanvas.height;
    const hue = (demoTime * 18) % 360;

    const bg = demoCtx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, `hsl(${hue}, 65%, 16%)`);
    bg.addColorStop(1, `hsl(${(hue + 60) % 360}, 70%, 10%)`);
    demoCtx.fillStyle = bg;
    demoCtx.fillRect(0, 0, w, h);

    // Animated equalizer bars scaled by volume
    const bars = 24;
    const barW = (w - 120) / bars;
    for (let i = 0; i < bars; i++) {
      const wave =
        Math.abs(Math.sin(demoTime * 3.5 + i * 0.45)) *
        (0.25 + demoVolume * 0.75);
      const bh = 24 + wave * (h * 0.42);
      demoCtx.fillStyle = `hsla(${(hue + i * 10) % 360}, 92%, 62%, 0.85)`;
      demoCtx.beginPath();
      demoCtx.roundRect(60 + i * barW + 4, h - 56 - bh, barW - 8, bh, 6);
      demoCtx.fill();
    }

    demoCtx.textAlign = "center";
    demoCtx.fillStyle = "#f8fafc";
    demoCtx.font = '700 28px "Cairo", sans-serif';
    demoCtx.fillText(
      demoPlaying ? "فيديو تجريبي تفاعلي ▶" : "إيقاف مؤقت ⏸",
      w / 2,
      78
    );
    demoCtx.fillStyle = "rgba(226, 232, 240, 0.82)";
    demoCtx.font = '600 15px "Cairo", sans-serif';
    demoCtx.fillText(
      "اسحب وأفلت أي فيديو MP4 هنا أو اضغط زر «اختر فيديو من جهازك»",
      w / 2,
      114
    );
  }

  function updateUI() {
    if (!stateTextEl) return;
    if (usingRealVideo && videoEl) {
      const dur = videoEl.duration || 0;
      const cur = videoEl.currentTime || 0;
      const pct = dur > 0 ? (cur / dur) * 100 : 0;
      stateTextEl.textContent = videoEl.paused ? "⏸ متوقف" : "▶ يعمل";
      timeTextEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
      volTextEl.textContent = `🔊 ${Math.round(videoEl.volume * 100)}%`;
      progressFill.style.width = `${pct}%`;
    } else {
      stateTextEl.textContent = demoPlaying ? "▶ يعمل (تجريبي)" : "⏸ متوقف (تجريبي)";
      timeTextEl.textContent = `${formatTime(demoTime)} / ${formatTime(DEMO_DURATION)}`;
      volTextEl.textContent = `🔊 ${Math.round(demoVolume * 100)}%`;
      progressFill.style.width = `${(demoTime / DEMO_DURATION) * 100}%`;
    }
  }

  function togglePlayPause() {
    if (usingRealVideo && videoEl) {
      if (videoEl.paused) {
        videoEl.play().catch(() => {});
        showBadge("▶ تشغيل");
      } else {
        videoEl.pause();
        showBadge("⏸ إيقاف مؤقت");
      }
    } else {
      demoPlaying = !demoPlaying;
      showBadge(demoPlaying ? "▶ تشغيل" : "⏸ إيقاف مؤقت");
    }
    updateUI();
  }

  function getCurrentTime() {
    return usingRealVideo && videoEl ? videoEl.currentTime : demoTime;
  }
  function getDuration() {
    return usingRealVideo && videoEl ? videoEl.duration || 0 : DEMO_DURATION;
  }
  function setCurrentTime(t) {
    const dur = getDuration();
    const clamped = Math.max(0, Math.min(dur || 0, t));
    if (usingRealVideo && videoEl) videoEl.currentTime = clamped;
    else demoTime = clamped;
  }
  function getVolume() {
    return usingRealVideo && videoEl ? videoEl.volume : demoVolume;
  }
  function setVolume(v) {
    const clamped = Math.max(0, Math.min(1, v));
    if (usingRealVideo && videoEl) videoEl.volume = clamped;
    else demoVolume = clamped;
  }

  return {
    id: "videoController",
    name: "مشغّل الفيديو",
    icon: "🎬",
    hint: "اسحب وأفلت MP4 أو اختر من جهازك • ✋ تشغيل/إيقاف • pinch سحب للتقديم • 👍 أعلى/أسفل للصوت",

    activate(ctx) {
      usingRealVideo = false;
      demoPlaying = true;
      demoTime = 0;

      card = document.createElement("div");
      card.className = "video-float-card";

      demoCanvas = document.createElement("canvas");
      demoCanvas.width = 680;
      demoCanvas.height = 382;
      demoCtx = demoCanvas.getContext("2d");

      videoEl = document.createElement("video");
      videoEl.className = "hidden";
      videoEl.playsInline = true;
      videoEl.loop = true;
      videoEl.volume = demoVolume;

      badgeEl = document.createElement("div");
      badgeEl.className = "video-badge-center";

      const dropHint = document.createElement("div");
      dropHint.className = "video-drop-hint";
      dropHint.textContent = "📥 أفلت الفيديو هنا للتشغيل";

      const hud = document.createElement("div");
      hud.className = "video-hud-overlay";

      const row = document.createElement("div");
      row.className = "video-status-row";
      stateTextEl = document.createElement("span");
      timeTextEl = document.createElement("span");
      timeTextEl.className = "mono";
      volTextEl = document.createElement("span");
      volTextEl.className = "mono";
      row.append(stateTextEl, timeTextEl, volTextEl);

      const track = document.createElement("div");
      track.className = "video-progress-track";
      progressFill = document.createElement("div");
      progressFill.className = "video-progress-fill";
      track.appendChild(progressFill);

      // Clear hand control legend directly on the video player
      const chips = document.createElement("div");
      chips.className = "video-gesture-chips";
      chips.innerHTML = `
        <span class="v-chip">✋ كف مفتوح = تشغيل / إيقاف</span>
        <span class="v-chip">🤏 قرصة وسحب = تقديم / ترجيع</span>
        <span class="v-chip">👍 رفع / خفض = الصوت</span>
      `;

      hud.append(row, track, chips);
      card.append(demoCanvas, videoEl, badgeEl, dropHint, hud);
      ctx.container.appendChild(card);

      // Drag & Drop support
      ["dragenter", "dragover"].forEach((ev) => {
        card.addEventListener(ev, (e) => {
          e.preventDefault();
          card.classList.add("drag-over");
        });
      });
      ["dragleave", "drop"].forEach((ev) => {
        card.addEventListener(ev, (e) => {
          e.preventDefault();
          card.classList.remove("drag-over");
        });
      });
      card.addEventListener("drop", (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (file) loadVideoFile(file, ctx.notify);
      });

      // Prominent file chooser button
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "video/*";
      fileInput.className = "file-input-hidden";

      const uploadBtn = document.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "hud-btn primary";
      uploadBtn.textContent = "📁 اختر فيديو من جهازك";
      uploadBtn.addEventListener("click", () => fileInput.click());

      fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (file) loadVideoFile(file, ctx.notify);
      });

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "hud-btn";
      playBtn.textContent = "تشغيل / إيقاف";
      playBtn.addEventListener("click", togglePlayPause);

      ctx.extras.append(fileInput, uploadBtn, playBtn);
      updateUI();
    },

    deactivate() {
      if (videoEl) {
        videoEl.pause();
        videoEl.src = "";
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
      clearTimeout(badgeTimer);
      card = null;
      videoEl = null;
      demoCanvas = null;
      demoCtx = null;
    },

    onFrame(state) {
      const { hands, dt, timestamp, width, height } = state;

      // 1) Open palm -> Play / Pause toggle
      if (hands.some((h) => h.openPalm)) {
        if (timestamp - lastPalmToggleAt > 1100) {
          lastPalmToggleAt = timestamp;
          togglePlayPause();
        }
      }

      // 2) Pinch + horizontal drag -> Seek forward / backward
      const pinching = hands.find((h) => h.pinch.active);
      if (pinching) {
        if (pinchAnchorX === null) {
          pinchAnchorX = pinching.pinch.x;
          pinchStartTime = getCurrentTime();
        } else {
          const deltaNorm = (pinching.pinch.x - pinchAnchorX) / Math.max(width, 1);
          const seekOffset = deltaNorm * Math.max(20, getDuration() * 0.55);
          const nextTime = pinchStartTime + seekOffset;
          setCurrentTime(nextTime);
          showBadge(`⏩ ${formatTime(nextTime)}`);
        }
      } else {
        pinchAnchorX = null;
      }

      // 3) Thumbs up + vertical move -> Volume
      const thumbHand = hands.find((h) => h.thumbsUp);
      if (thumbHand) {
        if (thumbsAnchorY === null) {
          thumbsAnchorY = thumbHand.center.y;
          thumbsStartVol = getVolume();
        } else {
          const deltaY = (thumbsAnchorY - thumbHand.center.y) / Math.max(height * 0.45, 1);
          const nextVol = Math.max(0, Math.min(1, thumbsStartVol + deltaY));
          setVolume(nextVol);
          showBadge(`🔊 ${Math.round(nextVol * 100)}%`);
        }
      } else {
        thumbsAnchorY = null;
      }

      if (!usingRealVideo) {
        renderDemoFrame(Math.min(dt || 0.016, 0.05));
      }
      updateUI();
    },
  };
}
