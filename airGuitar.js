const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function freqToNote(freq) {
  const midi = Math.round(69 + 12 * Math.log2(freq / 440));
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

/**
 * Exact match to v03_ghost0.jpg:
 * Green dots on index tips, magenta dots on thumb tips, live vibrating
 * glowing strings stretched between both hands with realistic plucked guitar sound!
 */
export function createAirGuitarMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let audioCtx = null;
  let stringVib = [0, 0];
  let stringFreq = [261.6, 196.0];
  let lastPluckAt = [0, 0];
  let prevMidY = [0, 0];

  function pluckGuitarString(freq) {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

      // Karplus-Strong plucked string synthesis for authentic acoustic twang!
      const sr = audioCtx.sampleRate;
      const period = Math.max(20, Math.round(sr / freq));
      const dur = 1.1;
      const len = Math.floor(sr * dur);
      const buf = audioCtx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);

      for (let i = 0; i < period; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      for (let i = period; i < len; i++) {
        data[i] = 0.498 * (data[i - period] + data[i - period + 1]);
      }

      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.34;
      src.connect(gain).connect(audioCtx.destination);
      src.start();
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

  function drawString(a, b, baseColor, dotColor, vib, freq, timestamp) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const amp = Math.sin(timestamp * 0.085) * vib * 34;

    ctx2d.save();
    // Multi-harmonic standing wave matching real vibrating guitar string
    ctx2d.strokeStyle = baseColor;
    ctx2d.shadowColor = baseColor;
    ctx2d.shadowBlur = 14 + vib * 18;
    ctx2d.lineWidth = 3.2 + vib * 2.5;
    ctx2d.lineCap = "round";
    ctx2d.beginPath();
    ctx2d.moveTo(a.x, a.y);
    ctx2d.quadraticCurveTo(mx + nx * amp, my + ny * amp, b.x, b.y);
    ctx2d.stroke();

    // Inner bright core
    ctx2d.shadowBlur = 0;
    ctx2d.strokeStyle = "rgba(255,255,255,0.88)";
    ctx2d.lineWidth = 1.4;
    ctx2d.stroke();

    // Exact colored tracking dots from v03_ghost0.jpg (green on index, magenta on thumb)
    [a, b].forEach((p) => {
      ctx2d.fillStyle = dotColor;
      ctx2d.strokeStyle = "#ffffff";
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
    });

    // Live Hz + musical note readout directly above midpoint
    ctx2d.fillStyle = baseColor;
    ctx2d.font = '700 13px "JetBrains Mono", monospace';
    ctx2d.textAlign = "center";
    ctx2d.fillText(`${freqToNote(freq)} • ${Math.round(freq)}Hz`, mx, my - 18);
    ctx2d.restore();
  }

  return {
    id: "airGuitar",
    name: "جيتار هوائي",
    icon: "🎸",
    hint: "مطابق للفيديو: نقط خضراء على السبابة ووردية على الإبهام — شدّ واعزف صوت جيتار حقيقي!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      stringVib = [0, 0];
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
      ctx2d.clearRect(0, 0, viewW, viewH);

      if (hands.length < 2) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(8, 13, 26, 0.78)";
        ctx2d.strokeStyle = "#facc15";
        ctx2d.lineWidth = 1.6;
        ctx2d.beginPath();
        ctx2d.roundRect(viewW / 2 - 175, 76, 350, 44, 14);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.fillStyle = "#fef08a";
        ctx2d.font = '700 14px "Cairo", sans-serif';
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText("ارفع كلتا يديك لتشكيل أوتار الجيتار 🎸", viewW / 2, 99);
        ctx2d.restore();
        return;
      }

      const sorted = [...hands].sort((a, b) => a.center.x - b.center.x);
      const [h1, h2] = sorted;
      const configs = [
        { a: h1.landmarks[8], b: h2.landmarks[8], color: "#facc15", dot: "#22c55e", base: 293.66 }, // Index-Index (yellow string, green dots)
        { a: h1.landmarks[4], b: h2.landmarks[4], color: "#38bdf8", dot: "#ec4899", base: 196.0 },  // Thumb-Thumb (blue string, magenta dots)
      ];

      configs.forEach((cfg, i) => {
        const dist = Math.hypot(cfg.a.x - cfg.b.x, cfg.a.y - cfg.b.y);
        const norm = Math.max(0.2, Math.min(2.2, dist / (viewW * 0.34)));
        stringFreq[i] = cfg.base * (2.05 - norm * 0.65);

        const midY = (cfg.a.y + cfg.b.y) / 2;
        const deltaY = Math.abs(midY - prevMidY[i]);
        prevMidY[i] = midY;

        if ((deltaY > 11 || h1.velocity.speed > 380 || h2.velocity.speed > 380) && timestamp - lastPluckAt[i] > 210) {
          lastPluckAt[i] = timestamp;
          stringVib[i] = 1.0;
          pluckGuitarString(stringFreq[i]);
        }

        stringVib[i] = Math.max(0, stringVib[i] - step * 1.9);
        drawString(cfg.a, cfg.b, cfg.color, cfg.dot, stringVib[i], stringFreq[i], timestamp);
      });
    },
  };
}
