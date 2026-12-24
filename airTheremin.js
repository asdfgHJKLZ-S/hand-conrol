const NOTES = [
  { name: "C4", freq: 261.63 },
  { name: "D4", freq: 293.66 },
  { name: "E4", freq: 329.63 },
  { name: "F4", freq: 349.23 },
  { name: "G4", freq: 392.0 },
  { name: "A4", freq: 440.0 },
  { name: "B4", freq: 493.88 },
  { name: "C5", freq: 523.25 },
  { name: "D5", freq: 587.33 },
  { name: "E5", freq: 659.25 },
];

export function createAirThereminMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let audioCtx = null;
  let osc = null;
  let filter = null;
  let gain = null;
  let analyser = null;
  let waveData = null;

  let soundEnabled = false;
  let snapScale = true;
  let currentNote = "—";
  let currentFreq = 440;
  let currentVol = 0;
  let prevLeftPinch = false;

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    osc = audioCtx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 440;

    filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;

    gain = audioCtx.createGain();
    gain.gain.value = 0;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    waveData = new Uint8Array(analyser.frequencyBinCount);

    osc.connect(filter).connect(gain).connect(analyser).connect(audioCtx.destination);
    osc.start();
  }

  function triggerDrumHit(kind = "kick") {
    if (!audioCtx || !soundEnabled) return;
    const now = audioCtx.currentTime;
    const dOsc = audioCtx.createOscillator();
    const dGain = audioCtx.createGain();
    if (kind === "kick") {
      dOsc.type = "sine";
      dOsc.frequency.setValueAtTime(150, now);
      dOsc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
      dGain.gain.setValueAtTime(0.42, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else {
      dOsc.type = "square";
      dOsc.frequency.setValueAtTime(340, now);
      dOsc.frequency.exponentialRampToValueAtTime(110, now + 0.09);
      dGain.gain.setValueAtTime(0.16, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    }
    dOsc.connect(dGain).connect(audioCtx.destination);
    dOsc.start(now);
    dOsc.stop(now + 0.24);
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
    id: "airTheremin",
    name: "آلة موسيقية",
    icon: "🎵",
    hint: "اليمنى: النغمة والصوت • اليسرى: الفلتر وقرصة (pinch) لضربة إيقاع • اضغط «تشغيل الصوت» أولاً",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      soundEnabled = false;
      prevLeftPinch = false;

      const startBtn = document.createElement("button");
      startBtn.type = "button";
      startBtn.className = "hud-btn primary";
      startBtn.textContent = "🔊 تشغيل الصوت";
      startBtn.addEventListener("click", () => {
        initAudio();
        soundEnabled = !soundEnabled;
        startBtn.textContent = soundEnabled ? "🔇 كتم الصوت" : "🔊 تشغيل الصوت";
        startBtn.classList.toggle("active", soundEnabled);
        if (!soundEnabled && gain && audioCtx) {
          gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
        }
      });

      const scaleBtn = document.createElement("button");
      scaleBtn.type = "button";
      scaleBtn.className = "hud-btn active";
      scaleBtn.textContent = "سلم موسيقي";
      scaleBtn.addEventListener("click", () => {
        snapScale = !snapScale;
        scaleBtn.classList.toggle("active", snapScale);
        scaleBtn.textContent = snapScale ? "سلم موسيقي" : "حر (Theremin)";
      });

      ctx.extras.append(startBtn, scaleBtn);
    },

    deactivate() {
      soundEnabled = false;
      if (osc) {
        try { osc.stop(); } catch {}
        osc = null;
      }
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
      const { hands } = state;
      const rightHand = hands.find((h) => h.handedness === "Right") || hands[0];
      const leftHand = hands.find((h) => h.handedness === "Left");

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Draw subtle vertical musical note grid
      const colW = viewW / NOTES.length;
      ctx2d.save();
      for (let i = 0; i < NOTES.length; i++) {
        const x = i * colW;
        ctx2d.strokeStyle = "rgba(34, 211, 238, 0.14)";
        ctx2d.lineWidth = 1;
        ctx2d.beginPath();
        ctx2d.moveTo(x, 70);
        ctx2d.lineTo(x, viewH - 105);
        ctx2d.stroke();

        ctx2d.fillStyle =
          currentNote === NOTES[i].name
            ? "#22d3ee"
            : "rgba(226, 232, 240, 0.35)";
        ctx2d.font = '600 13px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.fillText(NOTES[i].name, x + colW / 2, viewH - 122);
      }
      ctx2d.restore();

      // Update pitch & volume from right hand
      if (rightHand) {
        const nx = Math.max(0, Math.min(1, rightHand.center.x / viewW));
        const ny = Math.max(0, Math.min(1, 1 - rightHand.center.y / viewH));
        const noteIdx = Math.min(NOTES.length - 1, Math.floor(nx * NOTES.length));
        if (snapScale) {
          currentFreq = NOTES[noteIdx].freq;
          currentNote = NOTES[noteIdx].name;
        } else {
          currentFreq = 220 + nx * 620;
          currentNote = `${Math.round(currentFreq)}Hz`;
        }
        currentVol = Math.max(0.02, Math.min(0.32, ny * 0.35));

        if (soundEnabled && audioCtx && osc && gain) {
          osc.frequency.setTargetAtTime(currentFreq, audioCtx.currentTime, 0.035);
          gain.gain.setTargetAtTime(currentVol, audioCtx.currentTime, 0.04);
        }

        // Glow aura on active pitch hand
        ctx2d.save();
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.shadowColor = "#22d3ee";
        ctx2d.shadowBlur = 24;
        ctx2d.lineWidth = 3;
        ctx2d.beginPath();
        ctx2d.arc(rightHand.center.x, rightHand.center.y, 26 + currentVol * 120, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.fillStyle = "#ecfeff";
        ctx2d.font = '700 18px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.fillText(currentNote, rightHand.center.x, rightHand.center.y - 44);
        ctx2d.restore();
      } else {
        currentVol = 0;
        if (gain && audioCtx) {
          gain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.06);
        }
      }

      // Left hand controls filter cutoff + pinch drum kick
      if (leftHand) {
        const ny = Math.max(0, Math.min(1, 1 - leftHand.center.y / viewH));
        if (filter && audioCtx) {
          filter.frequency.setTargetAtTime(300 + ny * 3800, audioCtx.currentTime, 0.05);
        }
        const isPinch = leftHand.pinch.active;
        if (isPinch && !prevLeftPinch) {
          triggerDrumHit("kick");
        }
        prevLeftPinch = isPinch;
      } else {
        prevLeftPinch = false;
      }

      // Live audio waveform across center
      if (analyser && waveData && soundEnabled) {
        analyser.getByteTimeDomainData(waveData);
        ctx2d.save();
        ctx2d.strokeStyle = "#e879f9";
        ctx2d.shadowColor = "#e879f9";
        ctx2d.shadowBlur = 16;
        ctx2d.lineWidth = 3.2;
        ctx2d.beginPath();
        const slice = viewW / waveData.length;
        for (let i = 0; i < waveData.length; i++) {
          const v = (waveData[i] - 128) / 128;
          const x = i * slice;
          const y = viewH / 2 + v * 150;
          if (i === 0) ctx2d.moveTo(x, y);
          else ctx2d.lineTo(x, y);
        }
        ctx2d.stroke();
        ctx2d.restore();
      }
    },
  };
}
