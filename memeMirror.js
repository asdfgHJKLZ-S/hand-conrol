// Real viral meme images from Imgflip paired with Face Expressions + Hand Gestures!
const HAND_MEMES = {
  fist: { title: "PUNCHING / ANGRY", sub: "لا تقترب! 👊", img: "https://i.imgflip.com/6h017w.jpg", fallback: "👊", accent: "#fb7185" },
  pointing: { title: "SUS / SHHH", sub: "هدوء لو سمحت 🤫", img: "https://i.imgflip.com/atrbxr.jpg", fallback: "🤫", accent: "#a855f7" },
  open_palm: { title: "WAIT A SECOND", sub: "توقف دقيقة ✋", img: "https://i.imgflip.com/780mby.png", fallback: "✋", accent: "#34d399" },
  two_fingers: { title: "GIGACHAD CHILL", sub: "رايق عالآخر ✌️", img: "https://i.imgflip.com/3f7ex7.jpg", fallback: "✌️", accent: "#e879f9" },
  thumbs_up: { title: "APPROVED CHAD", sub: "ممتاز يا بطل 👍", img: "https://i.imgflip.com/3f7ex7.jpg", fallback: "👍", accent: "#4ade80" },
  thumbs_down: { title: "DISAPPROVED", sub: "ما عجبني 👎", img: "https://i.imgflip.com/atrbxr.jpg", fallback: "👎", accent: "#fb923c" },
  rock_on: { title: "LEGEND MODE", sub: "ولّعت! 🤘", img: "https://i.imgflip.com/6h017w.jpg", fallback: "🤘", accent: "#f43f5e" },
  ok_sign: { title: "PERFECTION", sub: "مضبوط 100% 👌", img: "https://i.imgflip.com/780mby.png", fallback: "👌", accent: "#22d3ee" },
};

const FACE_MEMES = {
  happy: { title: "GIGACHAD SMILE", sub: "أحلى ابتسامة 😄", img: "https://i.imgflip.com/3f7ex7.jpg", fallback: "😁", accent: "#4ade80" },
  surprised: { title: "SHOCKED PIKACHU", sub: "صدمة العمر! 😲", img: "https://i.imgflip.com/4sbwca.jpg", fallback: "😲", accent: "#facc15" },
  shock: { title: "SHOCKED PIKACHU", sub: "مستحيل! 😱", img: "https://i.imgflip.com/4sbwca.jpg", fallback: "😱", accent: "#fb7185" },
  angry: { title: "THE ROCK STARE", sub: "معصّب رسمي 😠", img: "https://i.imgflip.com/atrbxr.jpg", fallback: "😡", accent: "#ef4444" },
  wink: { title: "GIGACHAD CAT", sub: "غمزة احترافية 😉", img: "https://i.imgflip.com/780mby.png", fallback: "😉", accent: "#22d3ee" },
  kiss: { title: "CHILL CAT", sub: "كلاسيكي 😗", img: "https://i.imgflip.com/780mby.png", fallback: "😗", accent: "#f472b6" },
  curious: { title: "THE ROCK BROW", sub: "أنت جاد؟ 🤨", img: "https://i.imgflip.com/atrbxr.jpg", fallback: "🤨", accent: "#a855f7" },
  neutral: { title: "STARING CAT", sub: "يراقب بصمت... 😐", img: "https://i.imgflip.com/780mby.png", fallback: "😼", accent: "#94a3b8" },
};

const imgCache = new Map();
function getMemeImage(url) {
  if (!url) return null;
  if (!imgCache.has(url)) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    imgCache.set(url, img);
  }
  return imgCache.get(url);
}

export function createMemeMirrorMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;
  let activeMeme = FACE_MEMES.neutral;
  let activeSource = "وجه + يد";

  // Preload all real meme images
  Object.values(HAND_MEMES).forEach((m) => getMemeImage(m.img));
  Object.values(FACE_MEMES).forEach((m) => getMemeImage(m.img));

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
    id: "memeMirror",
    name: "مرآة الميمز الحقيقية",
    icon: "😂",
    hint: "صور ميمز حقيقية من الإنترنت تطابق تعابير وجهك + إيماءات يدك فوراً!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, face } = state;

      let nextMeme = FACE_MEMES.neutral;
      let nextSource = "الوضع الطبيعي";

      if (hands.length > 0 && HAND_MEMES[hands[0].primaryGesture]) {
        nextMeme = HAND_MEMES[hands[0].primaryGesture];
        nextSource = `إيماءة يد: ${hands[0].primaryGesture}`;
      } else if (face && FACE_MEMES[face.expression.id] && face.expression.id !== "neutral") {
        nextMeme = FACE_MEMES[face.expression.id];
        nextSource = `تعبير وجه: ${face.expression.label}`;
      }

      activeMeme = nextMeme;
      activeSource = nextSource;

      ctx2d.clearRect(0, 0, viewW, viewH);

      const cardW = Math.min(340, viewW * 0.42);
      const cardH = Math.min(400, viewH - 210);
      const x = viewW - cardW - 22;
      const y = Math.max(82, (viewH - cardH) / 2 - 12);

      ctx2d.save();
      ctx2d.fillStyle = "#090d16";
      ctx2d.strokeStyle = activeMeme.accent;
      ctx2d.shadowColor = activeMeme.accent;
      ctx2d.shadowBlur = 22;
      ctx2d.lineWidth = 3;
      ctx2d.beginPath();
      ctx2d.roundRect(x, y, cardW, cardH, 20);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.shadowBlur = 0;

      // Clip & render REAL meme photo from web
      const img = getMemeImage(activeMeme.img);
      const imgTop = y + 52;
      const imgH = cardH - 122;
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.roundRect(x + 12, imgTop, cardW - 24, imgH, 14);
      ctx2d.clip();
      if (img && img.complete && img.naturalWidth > 0) {
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;
        const scale = Math.max((cardW - 24) / iw, imgH / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        ctx2d.drawImage(img, x + 12 + (cardW - 24 - dw) / 2, imgTop + (imgH - dh) / 2, dw, dh);
      } else {
        ctx2d.fillStyle = "#1e293b";
        ctx2d.fillRect(x + 12, imgTop, cardW - 24, imgH);
        ctx2d.font = "84px system-ui, sans-serif";
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(activeMeme.fallback, x + cardW / 2, imgTop + imgH / 2);
      }
      ctx2d.restore();

      // Header title
      ctx2d.fillStyle = "#ffffff";
      ctx2d.font = '800 16px "JetBrains Mono", monospace';
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(activeMeme.title, x + cardW / 2, y + 28);

      // Bottom Arabic caption & detection source
      ctx2d.fillStyle = activeMeme.accent;
      ctx2d.font = '700 20px "Cairo", sans-serif';
      ctx2d.fillText(activeMeme.sub, x + cardW / 2, y + cardH - 44);
      ctx2d.fillStyle = "rgba(226,232,240,0.7)";
      ctx2d.font = '600 12px "Cairo", sans-serif';
      ctx2d.fillText(activeSource, x + cardW / 2, y + cardH - 18);
      ctx2d.restore();
    },
  };
}
