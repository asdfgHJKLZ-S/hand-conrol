export function createVirtualDJMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  // Touchless faders
  const sliders = [
    { id: "bass", label: "Bass", value: 0.6, color: "#fb7185" },
    { id: "filter", label: "Filter", value: 0.72, color: "#22d3ee" },
    { id: "tempo", label: "BPM", value: 0.5, color: "#fde047" },
    { id: "volume", label: "Vol", value: 0.65, color: "#4ade80" },
  ];

  let discAngle = 0;
  let beatRunning = false;
  let beatTimer = null;
  let beatStep = 0;
  let audioCtx = null;
  let masterGain = null;
  let lowShelf = null;
  let lowPass = null;

  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    lowShelf = audioCtx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 180;
    lowPass = audioCtx.createBiquadFilter();
    lowPass.type = "lowpass";
    lowPass.frequency.value = 2400;
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
    lowShelf.connect(lowPass).connect(masterGain).connect(audioCtx.destination);
  }

  function playStep() {
    if (!audioCtx || !beatRunning) return;
    const now = audioCtx.currentTime;
    const step = beatStep % 8;

    // Kick on 0, 2, 4, 6
    if (step % 2 === 0) {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(140, now);
      o.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      o.connect(g).connect(lowShelf);
      o.start(now);
      o.stop(now + 0.19);
    }

    // Bassline synth
    const notes = [110, 110, 130.8, 110, 146.8, 130.8, 110, 98];
    const b = audioCtx.createOscillator();
    const bg = audioCtx.createGain();
    b.type = "sawtooth";
    b.frequency.value = notes[step];
    bg.gain.setValueAtTime(0.1, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    b.connect(bg).connect(lowShelf);
    b.start(now);
    b.stop(now + 0.17);

    beatStep += 1;
    const bpm = 90 + sliders[2].value * 70;
    beatTimer = setTimeout(playStep, (60000 / bpm) / 2);
  }

  function toggleBeat(btn) {
    ensureAudio();
    beatRunning = !beatRunning;
    if (btn) {
      btn.textContent = beatRunning ? "⏸ إيقاف الإيقاع" : "▶ تشغيل الإيقاع";
      btn.classList.toggle("active", beatRunning);
    }
    if (beatRunning) playStep();
    else clearTimeout(beatTimer);
  }

  function resizeCanvas(width, height) {
    viewW = width;
    viewH = height;
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return {
    id: "virtualDJ",
    name: "DJ ميكسر",
    icon: "🎧",
    hint: "مرّر يدك فوق الأعمدة للتحكم في الصوت والفلاتر • اضغط «تشغيل الإيقاع» بالأسفل",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "hud-btn primary";
      playBtn.textContent = "▶ تشغيل الإيقاع";
      playBtn.addEventListener("click", () => toggleBeat(playBtn));
      ctx.extras.appendChild(playBtn);
    },

    deactivate() {
      beatRunning = false;
      clearTimeout(beatTimer);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt } = state;
      const step = Math.min(dt || 0.016, 0.05);

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Slider rack layout on center-bottom above dock
      const rackW = Math.min(540, viewW - 80);
      const rackH = 260;
      const rackX = (viewW - rackW) / 2;
      const rackY = viewH * 0.32;
      const colW = rackW / sliders.length;

      // Update sliders from hovering hand index/palm
      for (const h of hands) {
        const pt = h.landmarks[8];
        if (pt.x > rackX && pt.x < rackX + rackW && pt.y > rackY - 30 && pt.y < rackY + rackH + 30) {
          const idx = Math.min(sliders.length - 1, Math.max(0, Math.floor((pt.x - rackX) / colW)));
          const val = Math.max(0, Math.min(1, 1 - (pt.y - rackY) / rackH));
          sliders[idx].value += (val - sliders[idx].value) * 0.35;
        }
        if (h.twoFingers.active) {
          discAngle += h.velocity.vx * 0.0005;
        }
      }

      // Apply live audio filters
      if (audioCtx && masterGain && lowShelf && lowPass) {
        lowShelf.gain.setTargetAtTime((sliders[0].value - 0.3) * 18, audioCtx.currentTime, 0.05);
        lowPass.frequency.setTargetAtTime(250 + sliders[1].value * 5500, audioCtx.currentTime, 0.05);
        masterGain.gain.setTargetAtTime(sliders[3].value * 0.8, audioCtx.currentTime, 0.05);
      }

      // Draw translucent mixer background
      ctx2d.save();
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.62)";
      ctx2d.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(rackX - 24, rackY - 32, rackW + 48, rackH + 74, 24);
      ctx2d.fill();
      ctx2d.stroke();

      // Draw spinning mini vinyl disc indicator
      discAngle += step * (beatRunning ? 2.4 : 0.4);
      ctx2d.save();
      ctx2d.translate(rackX + rackW / 2, rackY - 72);
      ctx2d.rotate(discAngle);
      ctx2d.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx2d.strokeStyle = beatRunning ? "#22d3ee" : "rgba(255,255,255,0.28)";
      ctx2d.lineWidth = 3;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, 30, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#e879f9";
      ctx2d.beginPath();
      ctx2d.arc(0, 0, 10, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.strokeStyle = "#ffffff";
      ctx2d.beginPath();
      ctx2d.moveTo(0, -14);
      ctx2d.lineTo(0, -26);
      ctx2d.stroke();
      ctx2d.restore();

      // Draw each touchless fader
      sliders.forEach((sl, i) => {
        const cx = rackX + i * colW + colW / 2;
        const top = rackY;
        const h = rackH;
        const fillH = h * sl.value;

        ctx2d.fillStyle = "rgba(255, 255, 255, 0.1)";
        ctx2d.beginPath();
        ctx2d.roundRect(cx - 12, top, 24, h, 12);
        ctx2d.fill();

        ctx2d.fillStyle = sl.color;
        ctx2d.shadowColor = sl.color;
        ctx2d.shadowBlur = 16;
        ctx2d.beginPath();
        ctx2d.roundRect(cx - 12, top + h - fillH, 24, fillH, 12);
        ctx2d.fill();

        // Fader knob
        ctx2d.shadowBlur = 0;
        ctx2d.fillStyle = "#ffffff";
        ctx2d.beginPath();
        ctx2d.roundRect(cx - 26, top + h - fillH - 10, 52, 20, 8);
        ctx2d.fill();

        ctx2d.fillStyle = "#f8fafc";
        ctx2d.font = '700 13px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.fillText(`${sl.label} ${Math.round(sl.value * 100)}%`, cx, top + h + 26);
      });

      ctx2d.restore();
    },
  };
}
