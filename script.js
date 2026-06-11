/* Birthday wishes logic:
   - Mobile-first interactions (vibration, touch feedback)
   - Cake + sequential candle lighting
   - Confetti system on a canvas (background + bursts)
   - Smoke puffs on blow
   - Note slide-in + typewriter effect
*/

(() => {
  const startBtn = document.getElementById("startBtn");
  const balloonLayer = document.getElementById("balloonLayer");
  const cakeZone = document.getElementById("cakeZone");
  const candles = Array.from(document.querySelectorAll(".candle"));
  const blowBtn = document.getElementById("blowBtn");
  const noteZone = document.getElementById("noteZone");
  const typedTextEl = document.getElementById("typedText");
  const hbAudio = document.getElementById("hbAudio");
  const smokeLayer = document.getElementById("smokeLayer");

  const canvas = document.getElementById("confetti-canvas");
  const ctx = canvas.getContext("2d", { alpha: true });

  const COLORS = ["#8b0000", "#1d4ed8", "#5b21b6", "#b45309", "#0f766e", "#be123c", "#312e81"];
  const BALLOON_COLORS = [
    { base: "#ff4fa6", top: "#ff9fd0", knot: "#d43d7f" },
    { base: "#6d5bff", top: "#a79dff", knot: "#5448d9" },
    { base: "#22c7ff", top: "#8adfff", knot: "#1693bd" },
    { base: "#ffc93d", top: "#ffe391", knot: "#cd9f2a" },
    { base: "#4fdb9a", top: "#97ecc2", knot: "#39b378" },
  ];

  const message = `Happy Birthday, El Ricablanca (Iris) 🎉

May your day be filled with endless joy, beautiful moments, and unforgettable smiles.

I am grateful that I became your friend on Roblox last year, and every moment spent playing with you has been truly special.

You are such a joyful and kind person who brings happiness to everyone around you, and today is all about celebrating you.

I miss playing with you so much, and I hope we can share many more fun adventures together in the future.

Keep shining, keep smiling, and never stop being the wonderful friend you have always been.

Wishing you a life full of love, laughter, happiness, and countless blessings ahead. 💖`;

  let w = 0;
  let h = 0;
  let dpr = 1;
  let rafId = 0;
  let lastT = 0;

  const particles = [];
  const BG_COUNT = 180;

  const state = {
    started: false,
    candlesDone: false,
    blewOut: false,
    musicUnlocked: false,
    musicStarted: false,
    confettiRunning: true,
    confettiStopping: false,
  };

  let webAudioCtx = null;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const rand = (min, max) => min + Math.random() * (max - min);

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function vibrate(pattern) {
    try {
      if ("vibrate" in navigator) navigator.vibrate(pattern);
    } catch {
      // Ignore vibration failures
    }
  }

  function chooseColor() {
    return COLORS[(Math.random() * COLORS.length) | 0];
  }

  function resizeCanvas() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createBgParticles() {
    particles.length = 0;
    for (let i = 0; i < BG_COUNT; i++) {
      const size = rand(6, 12);
      particles.push({
        kind: "bg",
        x: rand(0, w),
        y: rand(-h, h),
        vx: rand(-0.32, 0.32),
        vy: rand(1.0, 2.5),
        gravity: rand(0.004, 0.012),
        swaySpeed: rand(0.6, 1.3),
        swayAmp: rand(0.4, 1.8),
        angle: rand(0, Math.PI * 2),
        vr: rand(-1.6, 1.6),
        size,
        rectH: size * rand(0.35, 0.6),
        color: chooseColor(),
        alpha: rand(0.45, 0.9),
      });
    }
  }

  function spawnBurst({ x, y, count, spread, speedMin, speedMax, gravity, lifeMin, lifeMax }) {
    for (let i = 0; i < count; i++) {
      // `spread` is the maximum launch angle from straight up.
      // Keep it <= ~PI/2 so particles always start by moving upward.
      const theta = rand(-spread, spread);
      const speed = rand(speedMin, speedMax);
      const life = rand(lifeMin, lifeMax);
      const size = rand(5, 10);
      particles.push({
        kind: "burst",
        x,
        y,
        vx: Math.sin(theta) * speed + rand(-0.4, 0.4),
        vy: -Math.cos(theta) * speed,
        gravity,
        angle: rand(0, Math.PI * 2),
        vr: rand(-6, 6),
        size,
        rectH: size * rand(0.35, 0.6),
        color: chooseColor(),
        alpha: rand(0.65, 1),
        life,
        life0: life,
      });
    }
  }

  function drawParticle(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    ctx.globalAlpha = p.alpha;
    const rectW = p.size;
    const rectH = p.rectH || p.size * 0.45;
    ctx.fillStyle = p.color;
    ctx.shadowBlur = 3;
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.fillRect(-rectW / 2, -rectH / 2, rectW, rectH);
    ctx.restore();
  }

  function tick(t) {
    const dt = lastT ? (t - lastT) / 1000 : 0;
    lastT = t;

    ctx.clearRect(0, 0, w, h);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      if (p.kind === "bg") {
        p.vy += p.gravity * dt * 60;
        p.x += (p.vx + Math.sin((t / 1000) * p.swaySpeed) * p.swayAmp * 0.04) * dt * 60;
        p.y += p.vy * dt * 60;
        p.angle += p.vr * dt;
        if (state.confettiStopping) p.alpha = Math.max(0, p.alpha - dt * 0.45);

        if (p.y > h + 20) {
          if (state.confettiStopping) {
            particles.splice(i, 1);
            continue;
          }
          p.y = rand(-140, -18);
          p.x = rand(0, w);
          p.vy = rand(1.0, 2.5);
          p.alpha = rand(0.45, 0.9);
          p.color = chooseColor();
        }
        drawParticle(p);
      } else {
        // Keep physics consistent with our dt scaling in position updates.
        p.vy += p.gravity * dt * 60;
        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;
        p.angle += p.vr * dt;

        p.life -= dt;
        const k = clamp(p.life / (p.life0 || 1), 0, 1);
        p.alpha = 0.9 * k;

        if (p.life <= 0 || p.y > h + 80) {
          particles.splice(i, 1);
        } else {
          drawParticle(p);
        }
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  function startConfetti() {
    resizeCanvas();
    createBgParticles();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame((t) => {
      lastT = t;
      rafId = requestAnimationFrame(tick);
    });
  }

  function topConfetti() {
    if (!state.confettiRunning) return;
    spawnConfettiRain(260, false);
  }

  function createBalloon() {
    const b = document.createElement("div");
    b.className = "balloon";

    const palette = BALLOON_COLORS[(Math.random() * BALLOON_COLORS.length) | 0];
    const width = rand(88, 142);
    const dur = rand(1850, 2200);
    const delay = rand(0, 120);
    const drift = rand(-24, 24);
    const tilt = rand(-7, 7);
    const alpha = rand(0.76, 0.98);
    const z = Math.random() < 0.48 ? 1 : 2;
    const x = rand(-6, 96);

    b.style.setProperty("--x", `${x}%`);
    b.style.setProperty("--w", `${width}px`);
    b.style.setProperty("--dur", `${dur}ms`);
    b.style.setProperty("--drift", `${drift}px`);
    b.style.setProperty("--tilt", `${tilt}deg`);
    b.style.setProperty("--alpha", alpha.toFixed(2));
    b.style.setProperty("--z", `${z}`);
    b.style.setProperty("--balloon-color", palette.base);
    b.style.setProperty("--balloon-top", palette.top);
    b.style.setProperty("--balloon-knot", palette.knot);
    b.style.animationDelay = `${delay}ms`;

    b.addEventListener("animationend", () => b.remove());
    balloonLayer.appendChild(b);
    return b;
  }

  function createBalloonCurtainBalloon(xPercent) {
    const b = document.createElement("div");
    b.className = "balloon";

    const palette = BALLOON_COLORS[(Math.random() * BALLOON_COLORS.length) | 0];
    const width = rand(96, 156);
    const dur = rand(1850, 2100);
    const drift = rand(-18, 18);
    const tilt = rand(-6, 6);
    const alpha = rand(0.84, 0.99);
    const z = Math.random() < 0.42 ? 1 : 2;

    b.style.setProperty("--x", `${xPercent}%`);
    b.style.setProperty("--w", `${width}px`);
    b.style.setProperty("--dur", `${dur}ms`);
    b.style.setProperty("--drift", `${drift}px`);
    b.style.setProperty("--tilt", `${tilt}deg`);
    b.style.setProperty("--alpha", alpha.toFixed(2));
    b.style.setProperty("--z", `${z}`);
    b.style.setProperty("--balloon-color", palette.base);
    b.style.setProperty("--balloon-top", palette.top);
    b.style.setProperty("--balloon-knot", palette.knot);
    b.style.setProperty("--scale", rand(0.95, 1.16).toFixed(3));
    b.style.animationDelay = "0ms";

    b.addEventListener("animationend", () => b.remove());
    return b;
  }

  function clearBalloons() {
    while (balloonLayer.firstChild) balloonLayer.removeChild(balloonLayer.firstChild);
  }

  async function showBalloonTransition() {
    clearBalloons();
    balloonLayer.classList.add("is-active");

    const total = Math.max(22, Math.ceil(window.innerWidth / 34) + 12);
    const promises = [];

    for (let i = 0; i < total; i++) {
      const b = createBalloon();

      // Densely pack balloons like a curtain with minimal gaps.
      const colRatio = i / Math.max(1, total - 1);
      const laneJitter = rand(-2.8, 2.8);
      const x = -4 + colRatio * 108 + laneJitter;
      b.style.setProperty("--x", `${x}%`);

      // Slight front/back scale variation while keeping balloons large.
      const scale = rand(0.94, 1.12);
      b.style.setProperty("--scale", scale.toFixed(3));

      promises.push(
        new Promise((resolve) => {
          b.addEventListener("animationend", resolve, { once: true });
        })
      );
    }

    await Promise.all(promises);
    clearBalloons();
    balloonLayer.classList.remove("is-active");
  }

  async function showFirstBalloonTransition() {
    clearBalloons();
    balloonLayer.classList.add("is-active");

    const minCols = 34;
    const responsiveCols = Math.ceil(window.innerWidth / 28) + 10;
    const total = Math.max(minCols, responsiveCols);
    const fragment = document.createDocumentFragment();
    const promises = [];

    for (let i = 0; i < total; i++) {
      const colRatio = i / Math.max(1, total - 1);
      const x = -9 + colRatio * 118 + rand(-1.5, 1.5);
      const b = createBalloonCurtainBalloon(x);
      fragment.appendChild(b);
      promises.push(
        new Promise((resolve) => {
          b.addEventListener("animationend", resolve, { once: true });
        })
      );
    }

    // Single append avoids stagger/reflow-like visual delay.
    balloonLayer.appendChild(fragment);

    await Promise.all(promises);
    clearBalloons();
    balloonLayer.classList.remove("is-active");
  }

  function spawnConfettiRain(count, stronger = false) {
    if (!state.confettiRunning) return;
    for (let i = 0; i < count; i++) {
      const size = rand(7, 14);
      const life = rand(2.1, 3.2);
      particles.push({
        kind: "burst",
        x: rand(-16, w + 16),
        y: rand(-h * 0.32, -8),
        vx: rand(-1.1, 1.1),
        vy: rand(0.4, 2.2),
        gravity: stronger ? rand(0.09, 0.14) : rand(0.07, 0.11),
        angle: rand(0, Math.PI * 2),
        vr: rand(-4.6, 4.6),
        size,
        rectH: size * rand(0.4, 0.72),
        color: chooseColor(),
        alpha: rand(0.72, 0.98),
        life,
        life0: life,
      });
    }
  }

  function bigConfettiBlast() {
    if (!state.confettiRunning) return;
    spawnConfettiRain(420, true);
  }

  function stopConfettiSmoothly() {
    if (!state.confettiRunning || state.confettiStopping) return;
    state.confettiStopping = true;
    state.confettiRunning = false;
    canvas.classList.add("is-fading-out");

    // Let existing particles finish and then cleanup the canvas loop.
    window.setTimeout(() => {
      particles.length = 0;
      ctx.clearRect(0, 0, w, h);
      cancelAnimationFrame(rafId);
    }, 1300);
  }

  function setFlamesLit(index) {
    candles[index].classList.add("is-lit");
  }

  function setFlamesOutAll() {
    candles.forEach((c) => {
      c.classList.remove("is-lit");
      c.classList.add("is-out");
    });
  }

  function clearSmoke() {
    while (smokeLayer.firstChild) smokeLayer.removeChild(smokeLayer.firstChild);
  }

  function spawnSmokePuffs() {
    clearSmoke();
    const cakeRect = cakeZone.getBoundingClientRect();
    const originX = cakeRect.left + cakeRect.width / 2;
    const originY = cakeRect.top + cakeRect.height * 0.28;

    const count = 20;
    for (let i = 0; i < count; i++) {
      const puff = document.createElement("div");
      puff.className = "smoke-puff";

      const size = rand(18, 38);
      const dx1 = rand(-20, 20);
      const dx2 = dx1 + rand(-18, 18);
      const dy1 = -rand(70, 110);
      const dy2 = -rand(140, 200);
      const dur = rand(900, 1400);
      const delay = rand(0, 180);
      const blur = rand(1.8, 4.2);
      const smokeAlpha = rand(0.38, 0.72);
      const left = originX + rand(-40, 40);
      const top = originY + rand(-16, 12);

      puff.style.setProperty("--size", `${size}px`);
      puff.style.setProperty("--dx1", `${dx1}px`);
      puff.style.setProperty("--dx2", `${dx2}px`);
      puff.style.setProperty("--dy1", `${dy1}px`);
      puff.style.setProperty("--dy2", `${dy2}px`);
      puff.style.setProperty("--dur", `${dur}ms`);
      puff.style.setProperty("--blur", `${blur}px`);
      puff.style.setProperty("--smoke-alpha", smokeAlpha.toFixed(2));
      puff.style.left = `${left}px`;
      puff.style.top = `${top}px`;
      puff.style.animationDelay = `${delay}ms`;

      smokeLayer.appendChild(puff);
      puff.addEventListener("animationend", () => puff.remove());
    }
  }

  async function typeMessage() {
    typedTextEl.textContent = "";

    // Random typing speed variation for a more natural feel.
    for (const ch of message) {
      typedTextEl.textContent += ch;
      const base = 42;
      const jitter = rand(0, 45);
      const isSpace = ch === " ";
      const isPunct = ch === "!" || ch === "," || ch === ".";
      const extra = isPunct ? rand(60, 120) : isSpace ? rand(10, 25) : rand(0, 10);
      await sleep(base + jitter + extra);
    }
  }

  async function unlockMusicOnce() {
    if (state.musicUnlocked) return;
    state.musicUnlocked = true;

    // Also unlock WebAudio so our fallback can start later.
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      webAudioCtx = webAudioCtx || new AudioCtx();
      await webAudioCtx.resume();
    } catch {
      // If WebAudio isn't allowed, fallback will just silently fail.
    }
  }

  async function startAudioOnFirstClick() {
    if (state.musicStarted) return;
    try {
      hbAudio.currentTime = 0;
      await hbAudio.play();
      state.musicStarted = true;
      state.musicUnlocked = true;
    } catch {
      // If direct MP3 play fails, the normal later fallback still works.
    }
  }

  async function playHappyBirthday() {
    if (state.musicStarted) return;
    state.musicStarted = true;

    try {
      hbAudio.currentTime = 0;
      await hbAudio.play();
      return;
    } catch {
      // Fallback: tiny synth intro if mp3 isn't present.
    }

    // Minimal WebAudio fallback (keeps the experience alive).
    try {
      const ac = webAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
      await ac.resume();

      const seq = [
        523.25, 659.25, 784.0, 659.25, 587.33, 587.33, 659.25, 587.33, 523.25, 659.25, 784.0,
      ];
      const dur = 0.14;
      const start = ac.currentTime + 0.02;

      for (let i = 0; i < seq.length; i++) {
        const t = start + i * dur;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = seq[i];

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.95);

        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + dur * 1.02);
      }
    } catch {
      // If even fallback fails, silently continue.
    }
  }

  async function lightCandlesSequentially() {
    for (let i = 0; i < candles.length; i++) {
      setFlamesLit(i);
      await sleep(1500);
    }
    state.candlesDone = true;

    // Candle lighting completion: confetti burst + music start.
    topConfetti();
    blowBtn.hidden = false;
    blowBtn.classList.add("is-in");
    await playHappyBirthday();
  }

  async function onStart() {
    if (state.started) return;
    state.started = true;

    // User interaction feedback
    vibrate(30);
    startBtn.classList.add("is-opening");
    startBtn.disabled = true;

    // First user interaction: play birthday mp3 once and keep it running.
    startAudioOnFirstClick();
    unlockMusicOnce();

    // Let the gift opening pop animation be visible before transition.
    await sleep(320);
    startBtn.classList.add("is-exiting");

    // Realistic balloons rise before cake enters.
    await showFirstBalloonTransition();

    // Cake enters from the right.
    cakeZone.classList.add("is-in");

    // Candle lighting one-by-one.
    await lightCandlesSequentially();
  }

  async function onBlow() {
    if (!state.candlesDone || state.blowedOut) return;
    state.blowedOut = true;

    blowBtn.classList.add("is-exiting-left");
    blowBtn.disabled = true;
    vibrate(60);

    // Flames go out smoothly; smoke rises.
    setFlamesOutAll();
    spawnSmokePuffs();

    // Big confetti blast after blowing candles.
    await sleep(520);
    bigConfettiBlast();

    // Scene transition: cake to left while note comes in.
    cakeZone.classList.add("is-exiting-left");

    // Balloons again before note enters.
    await showBalloonTransition();
    noteZone.hidden = false;
    noteZone.classList.add("is-in");

    // Start the typewriter after note slides in.
    await sleep(420);
    await typeMessage();
    stopConfettiSmoothly();
  }

  // Touch feedback + vibration
  startBtn.addEventListener("pointerdown", () => {
    startBtn.classList.add("is-tapped");
    vibrate(20);
    window.setTimeout(() => startBtn.classList.remove("is-tapped"), 380);
  });

  startBtn.addEventListener("click", onStart, { once: true });

  blowBtn.addEventListener("click", onBlow);

  // Keep animations smooth on resize.
  window.addEventListener("resize", () => {
    // Repaint confetti properly; scene layout is mostly transform-based.
    resizeCanvas();
    createBgParticles();
  });

  // Boot
  startConfetti();
})();

