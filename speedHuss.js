const HUSS_COLORS = ["#facc15", "#ef4444", "#22d3ee", "#f8fafc", "#38bdf8"];

export function createSpeedHussMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let history = new Array(90).fill(0);
  let popups = [];
  let maxSpeed = 0;
  let lastTriggerAt = new Map();
  let audioCtx = null;

  /**
   * Play a crisp instant breathy "HUSS!" swoosh/whip sound effect using Web Audio API.
   * Zero latency — fires immediately on every fast hand movement!
   */
  function playHussSound(speed) {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

      const now = audioCtx.currentTime;
      const intensity = Math.min(1, Math.max(0.35, speed / 1500));

      // Filtered white-noise burst shaped like "H-U-S-S!"
      const dur = 0.22;
      const len = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Quick attack, strong mid body ("HU"), crisp sibilant tail ("SS")
        const env = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.3);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const src = audioCtx.createBufferSource();
      src.buffer = buf;

      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 1.6;
      // Sweep from warm "HU" (650Hz) up to sharp "SS" (3600Hz)
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(3600, now + dur * 0.85);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.32 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter).connect(gain).connect(audioCtx.destination);
      src.start(now);
    } catch {}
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
    id: "speedHuss",
    name: "HUSS! كاشف السرعة",
    icon: "💨",
    hint: "حرّك يدك بسرعة ليظهر «HUSS» مع الصوت الأصلي والمنحنى المباشر (كما في الفيديو)",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      history.fill(0);
      popups = [];
      maxSpeed = 0;
    },

    deactivate() {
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
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);

      let peakNow = 0;
      for (const h of hands) {
        const sp = h.velocity.speed || 0;
        if (sp > peakNow) peakNow = sp;
        if (sp > maxSpeed) maxSpeed = Math.round(sp);

        // Exact "HUSS" trigger on fast swipe / jab!
        if (sp > 580 && timestamp - (lastTriggerAt.get(h.handedness) || 0) > 220) {
          lastTriggerAt.set(h.handedness, timestamp);
          playHussSound(sp);
          const color = HUSS_COLORS[Math.floor(Math.random() * HUSS_COLORS.length)];
          popups.push({
            x: h.center.x,
            y: h.center.y,
            color,
            rot: (Math.random() - 0.5) * 0.28,
            life: 0,
            maxLife: 0.95,
          });
        }
      }

      history.shift();
      history.push(Math.min(1, peakNow / 1400));

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Draw exact bold "HUSS" popups matching the video!
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.life += step;
        if (p.life >= p.maxLife) {
          popups.splice(i, 1);
          continue;
        }
        const t = p.life / p.maxLife;
        const scale = 0.85 + Math.sin(Math.min(1, t * 2.5) * Math.PI * 0.5) * 0.45;
        ctx2d.save();
        ctx2d.translate(p.x, p.y - t * 42);
        ctx2d.rotate(p.rot);
        ctx2d.scale(scale, scale);
        ctx2d.globalAlpha = 1 - t * 0.95;
        ctx2d.font = '900 54px "JetBrains Mono", system-ui, sans-serif';
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.lineWidth = 10;
        ctx2d.strokeStyle = "#000000";
        ctx2d.strokeText("HUSS", 0, 0);
        ctx2d.fillStyle = p.color;
        ctx2d.fillText("HUSS", 0, 0);
        ctx2d.restore();
      }

      // Live green speed waveform graph at bottom-left (exact style of v04)
      const gw = Math.min(340, viewW - 40);
      const gh = 74;
      const gx = 18;
      const gy = viewH - gh - 106;
      ctx2d.save();
      ctx2d.fillStyle = "rgba(0, 0, 0, 0.58)";
      ctx2d.strokeStyle = "rgba(74, 222, 128, 0.5)";
      ctx2d.lineWidth = 1.4;
      ctx2d.beginPath();
      ctx2d.roundRect(gx, gy, gw, gh, 8);
      ctx2d.fill();
      ctx2d.stroke();

      ctx2d.strokeStyle = "#4ade80";
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      history.forEach((v, idx) => {
        const px = gx + 8 + (idx / (history.length - 1)) * (gw - 16);
        const py = gy + gh - 10 - v * (gh - 24);
        if (idx === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      });
      ctx2d.stroke();

      ctx2d.fillStyle = "#ecfdf5";
      ctx2d.font = '600 11px "JetBrains Mono", monospace';
      ctx2d.fillText(`HUSS SPEED: ${Math.round(peakNow)} | PEAK: ${maxSpeed}`, gx + 10, gy + 16);
      ctx2d.restore();
    },
  };
}
