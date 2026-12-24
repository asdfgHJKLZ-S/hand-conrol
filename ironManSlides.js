const DEFAULT_SLIDES = [
  {
    title: "GestureCore Engine",
    subtitle: "تحكم كامل باليدين بدون لمس الشاشة أو الماوس",
    accent: "#22d3ee",
    badge: "01 / 04",
  },
  {
    title: "رؤية حاسوبية فورية",
    subtitle: "تتبع 21 نقطة لكل يد باستخدام MediaPipe بسرعة 60FPS",
    accent: "#a855f7",
    badge: "02 / 04",
  },
  {
    title: "أوضاع وإضافات مرنة",
    subtitle: "معمارية Modular تتيح إضافة ألعاب وأدوات 3D بملف واحد",
    accent: "#34d399",
    badge: "03 / 04",
  },
  {
    title: "تحكم بأسلوب Iron Man",
    subtitle: "اسحب يدك يمين/يسار للتقليب • وقرصة باليدين للتكبير",
    accent: "#fbbf24",
    badge: "04 / 04",
  },
];

export function createIronManSlidesMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let slides = [...DEFAULT_SLIDES];
  let index = 0;
  let zoom = 1.0;
  let targetZoom = 1.0;
  let prevPinchSpan = null;
  let baseZoom = 1.0;
  let lastSwipeAt = 0;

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

  function stepSlide(dir, notify) {
    index = (index + dir + slides.length) % slides.length;
    targetZoom = 1.0;
    if (notify) notify(`الشريحة ${index + 1} من ${slides.length}`);
  }

  return {
    id: "ironManSlides",
    name: "شرائح Iron Man",
    icon: "📽️",
    hint: "اسحب يدك يمين أو يسار بسرعة لتقليب الشرائح • قرصة باليدين للتكبير والتصغير",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      index = 0;
      zoom = 1.0;
      targetZoom = 1.0;

      const prevBtn = document.createElement("button");
      prevBtn.type = "button";
      prevBtn.className = "hud-btn";
      prevBtn.textContent = "◀ السابق";
      prevBtn.addEventListener("click", () => stepSlide(-1, ctx.notify));

      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "hud-btn";
      nextBtn.textContent = "التالي ▶";
      nextBtn.addEventListener("click", () => stepSlide(1, ctx.notify));

      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";
      fileInput.multiple = true;
      fileInput.className = "file-input-hidden";

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "hud-btn primary";
      addBtn.textContent = "🖼️ إضافة صور كشرائح";
      addBtn.addEventListener("click", () => fileInput.click());

      fileInput.addEventListener("change", () => {
        const files = Array.from(fileInput.files || []);
        files.forEach((file) => {
          const img = new Image();
          img.src = URL.createObjectURL(file);
          slides.push({
            title: file.name,
            subtitle: "",
            accent: "#22d3ee",
            img,
            badge: `${slides.length + 1}`,
          });
        });
        if (files.length) {
          index = slides.length - files.length;
          ctx.notify(`تمت إضافة ${files.length} شريحة`);
        }
      });

      ctx.extras.append(prevBtn, nextBtn, fileInput, addBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state, ctx) {
      if (!ctx2d) return;
      const { hands, timestamp } = state;

      // Swipe left / right to flip slides
      if (hands.length > 0 && timestamp - lastSwipeAt > 850) {
        const h = hands[0];
        if (!h.pinch.active) {
          if (h.velocity.vx > 680) {
            lastSwipeAt = timestamp;
            stepSlide(-1, ctx.notify);
          } else if (h.velocity.vx < -680) {
            lastSwipeAt = timestamp;
            stepSlide(1, ctx.notify);
          }
        }
      }

      // Two-hand pinch to zoom
      const pinching = hands.filter((h) => h.pinch.active);
      if (pinching.length >= 2) {
        const span = Math.hypot(
          pinching[0].pinch.x - pinching[1].pinch.x,
          pinching[0].pinch.y - pinching[1].pinch.y
        );
        if (prevPinchSpan === null) {
          prevPinchSpan = Math.max(20, span);
          baseZoom = targetZoom;
        } else {
          targetZoom = Math.max(0.65, Math.min(1.9, baseZoom * (span / prevPinchSpan)));
        }
      } else {
        prevPinchSpan = null;
      }

      zoom += (targetZoom - zoom) * 0.14;
      ctx2d.clearRect(0, 0, viewW, viewH);

      const slide = slides[index];
      const w = Math.min(720, viewW - 80);
      const h = Math.min(410, viewH - 210);

      ctx2d.save();
      ctx2d.translate(viewW / 2, viewH / 2 - 12);
      ctx2d.scale(zoom, zoom);

      // Holographic card frame
      ctx2d.fillStyle = "rgba(8, 13, 28, 0.78)";
      ctx2d.strokeStyle = slide.accent;
      ctx2d.shadowColor = slide.accent;
      ctx2d.shadowBlur = 24;
      ctx2d.lineWidth = 2.6;
      ctx2d.beginPath();
      ctx2d.roundRect(-w / 2, -h / 2, w, h, 24);
      ctx2d.fill();
      ctx2d.stroke();

      ctx2d.shadowBlur = 0;
      if (slide.img && slide.img.complete) {
        ctx2d.save();
        ctx2d.beginPath();
        ctx2d.roundRect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 16);
        ctx2d.clip();
        ctx2d.drawImage(slide.img, -w / 2 + 12, -h / 2 + 12, w - 24, h - 24);
        ctx2d.restore();
      } else {
        ctx2d.textAlign = "center";
        ctx2d.fillStyle = slide.accent;
        ctx2d.font = '700 14px "JetBrains Mono", monospace';
        ctx2d.fillText(`${index + 1} / ${slides.length}`, 0, -h / 2 + 46);

        ctx2d.fillStyle = "#f8fafc";
        ctx2d.font = '700 38px "Cairo", sans-serif';
        ctx2d.fillText(slide.title, 0, -18);

        ctx2d.fillStyle = "rgba(226, 232, 240, 0.85)";
        ctx2d.font = '600 19px "Cairo", sans-serif';
        ctx2d.fillText(slide.subtitle, 0, 38);

        // Progress dots
        const dotY = h / 2 - 42;
        slides.forEach((_, i) => {
          const dx = (i - (slides.length - 1) / 2) * 24;
          ctx2d.fillStyle = i === index ? slide.accent : "rgba(255,255,255,0.28)";
          ctx2d.beginPath();
          ctx2d.arc(dx, dotY, i === index ? 6 : 4, 0, Math.PI * 2);
          ctx2d.fill();
        });
      }

      ctx2d.restore();
    },
  };
}
