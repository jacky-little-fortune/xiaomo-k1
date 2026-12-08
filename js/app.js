(function () {
  const ORDER = ["三", "大", "女", "父", "母", "子", "山", "高"];
  const PROG_KEY = "xiaomo-k1-progress";
  const MOOD = {
    front: "assets/xiao-mo/front.png",
    point: "assets/xiao-mo/point.png",
    happy: "assets/xiao-mo/happy.png",
    thumb: "assets/xiao-mo/thumb.png",
    think: "assets/xiao-mo/think.png",
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ANIM_MS = reduceMotion ? 180 : 1100;

  let progress = {};
  let route = { name: "home" };
  let write = { index: 0, fails: 0, finished: false, pts: [] };
  let match = null;
  let demoToken = 0;
  let hintGen = 0;
  let animGen = 0;
  let timers = [];
  const state = { showBead: false, beadPts: null, drawing: false };

  const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h3.2L12 5v14l-4.8-4H4V9zm9.2 1.2v3.6a3.2 3.2 0 0 0 0-3.6z"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h3.2L12 5v6.1L6.7 15H4V9zm8 4.2V19l-2.2-1.8 2.2-2zM4.7 19.3 19.3 4.7l1.4 1.4L6.1 20.7z"/></svg>';

  function loadProgress() {
    try { progress = JSON.parse(localStorage.getItem(PROG_KEY)) || {}; }
    catch (e) { progress = {}; }
  }
  function lessonBy(ch) {
    return LESSONS.find((l) => l.char === ch);
  }
  function starCount(ch) {
    const p = progress[ch] || {};
    return ["demo", "write", "match"].filter((k) => p[k]).length;
  }
  function starsHtml(ch) {
    const n = starCount(ch);
    const bits = [0, 1, 2].map((i) => `<span class="${i < n ? "on" : "off"}">★</span>`).join("");
    return `<span class="stars" id="starBar" aria-label="${n}粒星">${bits}</span>`;
  }
  function award(ch, kind) {
    progress[ch] = progress[ch] || {};
    progress[ch][kind] = true;
    try { localStorage.setItem(PROG_KEY, JSON.stringify(progress)); } catch (e) { /* ignore */ }
    const bar = document.getElementById("starBar");
    if (bar) bar.outerHTML = starsHtml(ch);
  }
  function nextChar(ch) {
    const i = ORDER.indexOf(ch);
    return ORDER[(i + 1) % ORDER.length];
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function readTime(text) {
    return Math.min(2800, Math.max(1100, String(text).length * 120));
  }
  function later(ms) {
    return new Promise((resolve) => {
      const item = { id: 0, resolve };
      item.id = setTimeout(() => {
        timers = timers.filter((t) => t !== item);
        resolve(true);
      }, ms);
      timers.push(item);
    });
  }
  function clearTimers() {
    for (const t of timers) {
      clearTimeout(t.id);
      t.resolve(false);
    }
    timers = [];
  }
  function parseRoute() {
    const raw = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    const m = raw.match(/^\/c\/([^/]+)\/(demo|write|words|match)$/);
    if (m && STROKE_DATA[m[1]] && lessonBy(m[1])) return { name: "lesson", char: m[1], step: m[2] };
    return { name: "home" };
  }
  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function miniSvg(ch) {
    const paths = STROKE_DATA[ch].d.map((d) => `<path d="${d}" fill="#4a3428"/>`).join("");
    return `<svg class="mini" viewBox="0 0 1024 1024" aria-hidden="true">${paths}</svg>`;
  }
  function plum() {
    return `<svg class="plum" viewBox="0 0 120 48" aria-hidden="true">
      <path d="M8 34 C28 30 40 22 58 24" fill="none" stroke="#8d6a45" stroke-width="2"/>
      <circle cx="62" cy="22" r="6" fill="#f0b7c0"/>
      <circle cx="74" cy="16" r="5" fill="#f3c7c4"/>
      <circle cx="84" cy="24" r="4.5" fill="#e7a3b0"/>
    </svg>`;
  }

  function homeHtml() {
    const cards = ORDER.map((ch) => `
      <button class="char-card" data-act="open" data-char="${ch}" data-step="demo" aria-label="${ch}">
        ${miniSvg(ch)}
        ${starsHtml(ch).replace('id="starBar"', "")}
      </button>`).join("");
    return `<div class="shell">
      <header class="topbar">
        <span style="width:48px"></span>
        <h1>小墨姐姐寫字</h1>
        <button class="icon-btn" id="muteBtn" data-act="mute" type="button"></button>
      </header>
      <p class="voice-note" id="voiceNote" hidden></p>
      <section class="hero">
        <img src="${MOOD.front}" alt="小墨姐姐，手持毛筆同筆記簿">
        <div class="hero-copy">
          ${plum()}
          <h2>一齊寫字</h2>
          <p>幼稚園 K1 筆順練習。揀一個字，跟住小墨姐姐寫呀。</p>
        </div>
      </section>
      <div class="char-grid">${cards}</div>
      <p class="foot-note">星星會記低喺呢部裝置：睇完示範、寫完個字、配對成功。</p>
    </div>`;
  }

  function polyPath(pts) {
    return "M " + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L ");
  }
  function boardHtml(ch) {
    const data = STROKE_DATA[ch];
    const masks = data.svg.map((pts, i) => `
      <mask id="mask-${i}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">
        <path id="maskpath-${i}" d="${polyPath(pts)}" fill="none" stroke="#fff" stroke-width="280"
          stroke-linecap="round" stroke-linejoin="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
      </mask>`).join("");
    const paths = data.d.map((d, i) => `
      <g class="stroke">
        <path class="stroke-ghost" d="${d}"/>
        <path class="stroke-guide" id="guide-${i}" d="${d}" visibility="hidden"/>
        <path class="stroke-ink" id="ink-${i}" d="${d}" mask="url(#mask-${i})"/>
      </g>`).join("");
    return `<div class="board-wrap" id="boardWrap">
      <svg id="board" viewBox="0 0 1024 1024" role="img" aria-label="寫字格">
        <defs>${masks}</defs>
        <g fill="none">
          <rect x="36" y="36" width="952" height="952" rx="28" stroke="#d9cbb4" stroke-width="8"/>
          <path d="M512 48 V976 M48 512 H976" stroke="#e7dac6" stroke-width="4"/>
          <path d="M48 48 L976 976 M976 48 L48 976" stroke="#f3eadc" stroke-width="3"/>
        </g>
        ${paths}
        <circle id="bead" r="13" fill="#e07a5f" stroke="#fffdf8" stroke-width="4" visibility="hidden"/>
        <circle id="startDot" r="28" fill="#e07a5f" stroke="#fffdf8" stroke-width="8" visibility="hidden"/>
      </svg>
      <canvas id="ink" aria-label="寫字位置"></canvas>
    </div>
    <p class="stroke-count" id="strokeCount"></p>`;
  }

  function actionsHtml() {
    if (route.step === "demo") {
      return `<button class="btn" data-act="replay-demo" type="button">再睇一次</button>
        <button class="btn primary" data-act="open" data-char="${route.char}" data-step="write" type="button">我來寫</button>`;
    }
    if (route.step === "write") {
      if (write.finished) {
        return `<button class="btn" data-act="redo" type="button">重寫呢個字</button>
          <button class="btn primary" data-act="open" data-char="${route.char}" data-step="words" type="button">睇配詞</button>`;
      }
      return `<button class="btn" data-act="redo" type="button">重寫呢個字</button>
        <button class="btn" data-act="hear" type="button">聽呢一筆</button>`;
    }
    if (route.step === "words") {
      return `<button class="btn primary" data-act="open" data-char="${route.char}" data-step="match" type="button">玩配對</button>`;
    }
    return `<button class="btn" data-act="rematch" type="button">再玩一次</button>
      <button class="btn primary" data-act="open" data-char="${nextChar(route.char)}" data-step="demo" type="button">下一個：${nextChar(route.char)}</button>
      <button class="btn" data-act="home" type="button">返去揀字</button>`;
  }

  function lessonHtml() {
    const lesson = lessonBy(route.char);
    const steps = [
      ["demo", "示範"],
      ["write", "書寫"],
      ["words", "配詞"],
      ["match", "配對"],
    ].map(([id, label]) => {
      const done = progress[route.char] && progress[route.char][id];
      return `<button type="button" data-act="step" data-step="${id}" ${route.step === id ? 'aria-current="true"' : ""}>${label}${done ? ' <span class="done-mark">★</span>' : ""}</button>`;
    }).join("");
    let panel = "";
    if (route.step === "demo" || route.step === "write") panel = boardHtml(route.char);
    if (route.step === "words") {
      panel = `<div class="word-list">${lesson.words.map((w) => `
        <button class="word-card" type="button" data-act="say" data-say="${w.say}">
          <img src="${w.img}" alt="${w.alt}">
          <span class="word">${w.word}</span>
        </button>`).join("")}</div>`;
    }
    if (route.step === "match") {
      const pics = match.pics.map((idx) => {
        const w = lesson.words[idx];
        return `<button class="pic-btn" type="button" data-act="pick" data-idx="${idx}" aria-label="${w.alt}">
          <img src="${w.img}" alt="${w.alt}">
        </button>`;
      }).join("");
      const first = lesson.words[match.ask[0]];
      panel = `<p class="big-word" id="bigWord">${first.word}</p><div class="pic-list" id="picList">${pics}</div>`;
    }
    return `<div class="shell">
      <header class="topbar">
        <button class="back" type="button" data-act="home">返回</button>
        <h1 class="char-title">${route.char}</h1>
        <button class="icon-btn" id="muteBtn" data-act="mute" type="button"></button>
      </header>
      <div style="text-align:center">${starsHtml(route.char)}</div>
      <p class="voice-note" id="voiceNote" hidden></p>
      <nav class="steps">${steps}</nav>
      <div class="speak-row">
        <img class="mood" id="mood" src="${MOOD.point}" alt="小墨姐姐">
        <div class="bubble" id="bubble">
          <p id="caption"></p>
          <button class="replay" type="button" data-act="replay">再聽一次</button>
        </div>
      </div>
      <div class="lesson-grid">
        <img class="side-figure" src="${MOOD.front}" alt="">
        <div>
          ${panel}
          <div class="actions" id="actions">${actionsHtml()}</div>
        </div>
      </div>
    </div>`;
  }

  function setCaption(text, mood) {
    const el = document.getElementById("caption");
    if (!el) return;
    el.textContent = text;
    XiaoMoSpeech.current = text;
    if (mood) setMood(mood);
  }
  function setMood(mood) {
    const img = document.getElementById("mood");
    if (img && MOOD[mood]) img.src = MOOD[mood];
  }
  function placeDot(i, visible) {
    const dot = document.getElementById("startDot");
    if (!dot) return;
    if (!visible) { dot.setAttribute("visibility", "hidden"); return; }
    const p = STROKE_DATA[route.char].svg[i][0];
    const isDot = STROKE_DATA[route.char].dots[i];
    dot.setAttribute("cx", p[0]);
    dot.setAttribute("cy", p[1]);
    dot.setAttribute("r", isDot ? 42 : 28);
    dot.setAttribute("visibility", "visible");
  }
  function setMask(i, offset, animate) {
    const path = document.getElementById("maskpath-" + i);
    if (!path) return;
    path.style.transition = animate ? `stroke-dashoffset ${ANIM_MS}ms linear` : "none";
    if (animate) path.getBoundingClientRect();
    path.style.strokeDashoffset = String(offset);
  }
  function resetStrokes() {
    const n = STROKE_DATA[route.char].d.length;
    for (let i = 0; i < n; i++) {
      setMask(i, 100, false);
      const guide = document.getElementById("guide-" + i);
      if (guide) guide.setAttribute("visibility", "hidden");
    }
    placeDot(0, false);
  }
  function animateStroke(i) {
    const gen = animGen;
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        if (gen !== animGen) { resolve(false); return; }
        const path = document.getElementById("maskpath-" + i);
        if (!path) { resolve(false); return; }
        setMask(i, 100, false);
        requestAnimationFrame(() => {
          if (gen !== animGen) { resolve(false); return; }
          setMask(i, 0, true);
          const item = { id: 0, resolve };
          item.id = setTimeout(() => {
            timers = timers.filter((t) => t !== item);
            resolve(gen === animGen);
          }, ANIM_MS + 40);
          timers.push(item);
        });
      });
    });
  }
  async function waitLine(text, token) {
    const speech = XiaoMoSpeech;
    let said;
    if (speech.muted || speech.status === "none" || !speech.canSpeak()) {
      said = await later(readTime(text));
      if (!said) return false;
    } else {
      said = await speech.speak(text);
      if (said === "cancel") return false;
    }
    return token === demoToken;
  }

  async function playDemo(token) {
    const lesson = lessonBy(route.char);
    const n = STROKE_DATA[route.char].d.length;
    resetStrokes();
    const count = document.getElementById("strokeCount");
    setCaption(lesson.intro, "point");
    if (!(await waitLine(lesson.intro, token))) return;
    for (let i = 0; i < n; i++) {
      if (token !== demoToken) return;
      if (count) count.textContent = `第 ${i + 1} 筆，共 ${n} 筆`;
      placeDot(i, true);
      setCaption(lesson.strokes[i].say, "point");
      const saidP = waitLine(lesson.strokes[i].say, token);
      const animP = animateStroke(i);
      const [ok] = await Promise.all([saidP, animP]);
      if (!ok || token !== demoToken) return;
    }
    if (token !== demoToken) return;
    placeDot(0, false);
    if (count) count.textContent = "示範完喇";
    setCaption(lesson.outro, "happy");
    award(route.char, "demo");
    await waitLine(lesson.outro, token);
  }

  function resizeCanvas() {
    const canvas = document.getElementById("ink");
    const wrap = document.getElementById("boardWrap");
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    canvas._dpr = dpr;
  }
  function svgToCanvas(p, canvas) {
    return [p[0] / 1024 * canvas.width, p[1] / 1024 * canvas.height];
  }
  function eventToSvg(e, canvas) {
    const rect = canvas.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * 1024,
      ((e.clientY - rect.top) / rect.height) * 1024,
    ];
  }
  function clearCanvas() {
    const canvas = document.getElementById("ink");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  function bindCanvas() {
    const canvas = document.getElementById("ink");
    if (!canvas || canvas.dataset.bound) return;
    canvas.dataset.bound = "1";
    canvas.classList.add("live");
    resizeCanvas();
    const ctx = canvas.getContext("2d");
    let last = null;
    const down = (e) => {
      if (write.finished || route.step !== "write") return;
      if (e.cancelable) e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      state.drawing = true;
      const p = eventToSvg(e, canvas);
      write.pts = [p];
      last = svgToCanvas(p, canvas);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#3e2a22";
      ctx.lineWidth = canvas.width * 0.068;
      ctx.beginPath();
      ctx.moveTo(last[0], last[1]);
    };
    const move = (e) => {
      if (!state.drawing) return;
      if (e.cancelable) e.preventDefault();
      const p = eventToSvg(e, canvas);
      const prev = write.pts[write.pts.length - 1];
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 4) return;
      write.pts.push(p);
      const c = svgToCanvas(p, canvas);
      ctx.beginPath();
      ctx.moveTo(last[0], last[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.stroke();
      last = c;
    };
    const up = () => {
      if (!state.drawing) return;
      state.drawing = false;
      onStrokeDone();
    };
    canvas.addEventListener("pointerdown", down, { passive: false });
    canvas.addEventListener("pointermove", move, { passive: false });
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  function showWriteStroke(i) {
    const data = STROKE_DATA[route.char];
    for (let k = 0; k < data.d.length; k++) {
      const guide = document.getElementById("guide-" + k);
      if (k < i) {
        if (guide) guide.setAttribute("visibility", "hidden");
        setMask(k, 0, false);
      } else if (k === i) {
        if (guide) guide.setAttribute("visibility", "visible");
        setMask(k, 100, false);
      } else {
        if (guide) guide.setAttribute("visibility", "hidden");
        setMask(k, 100, false);
      }
    }
    placeDot(i, true);
    state.showBead = !data.dots[i];
    state.beadPts = data.svg[i];
    const count = document.getElementById("strokeCount");
    if (count) count.textContent = `第 ${i + 1} 筆，共 ${data.d.length} 筆`;
  }
  function failLine(reason, stroke) {
    if (reason === "reverse") return "方向調轉咗呀，由紅點開始畫。";
    if (reason === "start") return "由紅色點點開始畫呀。";
    if (reason === "short") return "畫長少少，跟住筆畫慢慢畫。";
    if (reason === "dot") return "喺紅色點點度輕輕點一點。";
    return stroke.tip;
  }
  function syncActions() {
    const el = document.getElementById("actions");
    if (el) el.innerHTML = actionsHtml();
  }
  function onStrokeDone() {
    const data = STROKE_DATA[route.char];
    const lesson = lessonBy(route.char);
    const i = write.index;
    const result = gradeStroke(write.pts, data.svg[i], data.dots[i]);
    clearCanvas();
    if (result.ok) {
      hintGen++;
      const guide = document.getElementById("guide-" + i);
      if (guide) guide.setAttribute("visibility", "hidden");
      setMask(i, 0, false);
      if (navigator.vibrate) navigator.vibrate(12);
      write.fails = 0;
      if (i + 1 >= data.d.length) {
        write.finished = true;
        state.showBead = false;
        placeDot(0, false);
        const count = document.getElementById("strokeCount");
        if (count) count.textContent = "寫完喇";
        setCaption("你寫得好好呀！小墨姐姐好開心。", "thumb");
        XiaoMoSpeech.speak("你寫得好好呀！小墨姐姐好開心。");
        award(route.char, "write");
        confetti();
        syncActions();
      } else {
        write.index = i + 1;
        const praise = ["好呀！", "啱喇！", "繼續呀！"][i % 3];
        setCaption(praise + lesson.strokes[write.index].say, "happy");
        XiaoMoSpeech.speak(praise + lesson.strokes[write.index].say);
        showWriteStroke(write.index);
        const keep = write.index;
        setTimeout(() => {
          if (!write.finished && write.index === keep && route.step === "write") setMood("point");
        }, 900);
      }
    } else {
      write.fails++;
      setCaption(failLine(result.reason, lesson.strokes[i]), "think");
      XiaoMoSpeech.speak(document.getElementById("caption").textContent);
      if (write.fails % 3 === 0) hintDraw();
    }
  }
  async function hintDraw() {
    const gen = ++hintGen;
    const i = write.index;
    const lesson = lessonBy(route.char);
    setCaption("小墨姐姐畫一次俾你睇，你再試過。", "point");
    XiaoMoSpeech.speak("小墨姐姐畫一次俾你睇，你再試過。");
    await animateStroke(i);
    if (gen !== hintGen || write.index !== i || write.finished) return;
    setMask(i, 100, false);
    const guide = document.getElementById("guide-" + i);
    if (guide) guide.setAttribute("visibility", "visible");
    setCaption(lesson.strokes[i].say, "point");
  }
  function bootWrite() {
    bindCanvas();
    showWriteStroke(0);
    const line = lessonBy(route.char).strokes[0].say;
    setCaption(line, "point");
    XiaoMoSpeech.speak(line);
  }
  function bootWords() {
    const lesson = lessonBy(route.char);
    const line = `「${lesson.char}」可以組成呢啲詞語呀。點一點圖畫，聽我讀。`;
    setCaption(line, "point");
    XiaoMoSpeech.speak(line);
  }
  function bootMatch() {
    askMatch(true);
  }
  function askMatch(first) {
    const lesson = lessonBy(route.char);
    const w = lesson.words[match.ask[match.cursor]];
    const wordEl = document.getElementById("bigWord");
    if (wordEl) wordEl.textContent = w.word;
    document.querySelectorAll(".pic-btn").forEach((b) => b.classList.remove("good", "bad"));
    const line = `邊幅圖係「${w.word}」呀？點一點佢。`;
    setCaption(line, "point");
    if (!first) XiaoMoSpeech.speak(line);
    else XiaoMoSpeech.speak(line);
  }
  function onPick(idx, btn) {
    if (!match || match.lock) return;
    const lesson = lessonBy(route.char);
    const want = match.ask[match.cursor];
    if (idx === want) {
      match.lock = true;
      btn.classList.add("good");
      const w = lesson.words[want];
      setCaption(`啱喇！「${w.word}」。你好叻呀！`, "thumb");
      XiaoMoSpeech.speak("啱喇！你好叻呀！");
      if (navigator.vibrate) navigator.vibrate(12);
      const delay = setTimeout(() => {
        match.cursor++;
        match.lock = false;
        if (match.cursor >= match.ask.length) {
          setCaption("配對完成喇！你好叻呀！", "thumb");
          XiaoMoSpeech.speak("配對完成喇！你好叻呀！");
          award(route.char, "match");
          confetti();
          const actions = document.getElementById("actions");
          if (actions) actions.style.display = "";
        } else {
          askMatch(false);
        }
      }, 800);
      timers.push({ id: delay, resolve: () => {} });
    } else {
      btn.classList.remove("bad");
      void btn.offsetWidth;
      btn.classList.add("bad");
      setCaption("再試下，唔緊要呀。", "think");
      XiaoMoSpeech.speak("再試下，唔緊要呀。");
    }
  }
  function confetti() {
    const layer = document.createElement("div");
    layer.className = "confetti";
    const colors = ["#e7a3b0", "#8eae86", "#e0a34a", "#d8b08a", "#c97b6a"];
    for (let i = 0; i < 16; i++) {
      const s = document.createElement("i");
      s.style.left = (8 + Math.random() * 84) + "%";
      s.style.background = colors[i % colors.length];
      s.style.width = s.style.height = (7 + Math.random() * 8) + "px";
      s.style.setProperty("--dx", (Math.random() * 220 - 110) + "px");
      layer.appendChild(s);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 1100);
  }

  function syncMuteBtn() {
    const b = document.getElementById("muteBtn");
    if (!b) return;
    const muted = XiaoMoSpeech.muted;
    b.setAttribute("aria-pressed", muted ? "true" : "false");
    b.setAttribute("aria-label", muted ? "開聲" : "靜音");
    b.innerHTML = muted ? ICON_OFF : ICON_ON;
  }
  function syncVoiceNote() {
    const n = document.getElementById("voiceNote");
    if (!n) return;
    const st = XiaoMoSpeech.status;
    if (st === "yue" || st === "pending") { n.hidden = true; return; }
    n.hidden = false;
    n.textContent = st === "other-zh"
      ? "未有廣東話語音，而家用其他中文聲，請一齊睇字幕。"
      : "未有語音，請睇住字幕跟小墨姐姐寫。";
  }
  function flashCaption() {
    const b = document.getElementById("bubble");
    if (!b) return;
    b.classList.remove("flash");
    void b.offsetWidth;
    b.classList.add("flash");
  }

  function render() {
    clearTimers();
    demoToken++;
    hintGen++;
    animGen++;
    state.showBead = false;
    state.drawing = false;
    XiaoMoSpeech.cancel();
    route = parseRoute();
    if (route.name === "lesson" && route.step === "write") {
      write = { index: 0, fails: 0, finished: false, pts: [] };
    }
    if (route.name === "lesson" && route.step === "match") {
      const n = lessonBy(route.char).words.length;
      match = {
        pics: shuffle([...Array(n).keys()]),
        ask: shuffle([...Array(n).keys()]),
        cursor: 0,
        lock: false,
      };
    }
    document.getElementById("app").innerHTML = route.name === "home" ? homeHtml() : lessonHtml();
    document.title = route.name === "home" ? "小墨姐姐寫字" : route.char + " · 小墨姐姐寫字";
    syncMuteBtn();
    syncVoiceNote();
    const token = demoToken;
    const step = route.name === "lesson" ? route.step : "";
    requestAnimationFrame(() => {
      if (token !== demoToken) return;
      if (step === "demo") playDemo(token);
      if (step === "write") bootWrite();
      if (step === "words") bootWords();
      if (step === "match") bootMatch();
    });
  }

  function onClick(e) {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const act = t.dataset.act;
    if (act === "mute") {
      XiaoMoSpeech.toggleMute();
      syncMuteBtn();
      return;
    }
    if (act === "replay") {
      flashCaption();
      XiaoMoSpeech.replay();
      return;
    }
    if (act === "hear") {
      const lesson = lessonBy(route.char);
      if (!lesson) return;
      const line = write.finished ? "你寫得好好呀！小墨姐姐好開心。" : lesson.strokes[write.index].say;
      setCaption(line, write.finished ? "thumb" : "point");
      XiaoMoSpeech.speak(line);
      return;
    }
    if (act === "home") { go("#/"); return; }
    if (act === "open" || act === "step") {
      const ch = t.dataset.char || route.char;
      const step = t.dataset.step;
      go("#/c/" + encodeURIComponent(ch) + "/" + step);
      return;
    }
    if (act === "replay-demo") { render(); return; }
    if (act === "redo") {
      write = { index: 0, fails: 0, finished: false, pts: [] };
      hintGen++;
      clearCanvas();
      showWriteStroke(0);
      const line = lessonBy(route.char).strokes[0].say;
      setCaption(line, "point");
      XiaoMoSpeech.speak(line);
      syncActions();
      return;
    }
    if (act === "say") {
      setCaption(t.dataset.say, "happy");
      XiaoMoSpeech.speak(t.dataset.say);
      return;
    }
    if (act === "pick") {
      onPick(Number(t.dataset.idx), t);
      return;
    }
    if (act === "rematch") { render(); return; }
  }

  function beadLoop(now) {
    const bead = document.getElementById("bead");
    if (bead && state.showBead && state.beadPts && state.beadPts.length > 1 && !state.drawing && !write.finished) {
      const pts = state.beadPts;
      const f = (0.18 + ((now % 1600) / 1600) * 0.78) * (pts.length - 1);
      const i = Math.floor(f);
      const t = f - i;
      const a = pts[Math.min(i, pts.length - 1)];
      const b = pts[Math.min(i + 1, pts.length - 1)];
      bead.setAttribute("cx", a[0] + (b[0] - a[0]) * t);
      bead.setAttribute("cy", a[1] + (b[1] - a[1]) * t);
      bead.setAttribute("visibility", "visible");
    } else if (bead) {
      bead.setAttribute("visibility", "hidden");
    }
    requestAnimationFrame(beadLoop);
  }

  function boot() {
    loadProgress();
    for (const lesson of LESSONS) {
      const n = STROKE_DATA[lesson.char] && STROKE_DATA[lesson.char].d.length;
      if (n !== lesson.strokes.length) console.error("筆畫數量唔夾", lesson.char, n, lesson.strokes.length);
    }
    XiaoMoSpeech.onStatus = syncVoiceNote;
    XiaoMoSpeech.init();
    document.body.addEventListener("click", onClick);
    window.addEventListener("hashchange", render);
    window.addEventListener("resize", () => {
      if (route.step === "write") resizeCanvas();
    });
    requestAnimationFrame(beadLoop);
    if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
