/* Cantonese guidance via the Web Speech API.
   Prefers a zh-HK / Yue voice. If the device has none, captions still show. */
(function (root) {
  const KEY = "xiaomo-k1-mute";
  const api = {
    muted: false,
    status: "pending",
    voice: null,
    current: "",
    onStatus: null,
  };
  let pending = null;

  function canSpeak() {
    return typeof root.speechSynthesis !== "undefined" && typeof root.SpeechSynthesisUtterance !== "undefined";
  }

  function rank(v) {
    const lang = String(v.lang || "").toLowerCase().replace(/_/g, "-");
    const name = String(v.name || "").toLowerCase();
    if (
      lang === "zh-hk" || lang.startsWith("zh-hk") ||
      lang.startsWith("yue") || lang.includes("yue") ||
      name.includes("cantonese") || name.includes("hong kong") || name.includes("hongkong") ||
      name.includes("sinji") || name.includes("sin-ji") || name.includes("hiugaai") ||
      name.includes("粵") || name.includes("广东") || name.includes("廣東")
    ) return 0;
    if (lang.startsWith("zh-tw") || lang.startsWith("zh-hant") || name.includes("taiwan")) return 2;
    if (lang.startsWith("zh")) return 3;
    return 9;
  }

  function pick() {
    if (!canSpeak()) {
      api.status = "none";
      api.voice = null;
      return;
    }
    const voices = root.speechSynthesis.getVoices() || [];
    let best = null;
    let bestRank = 99;
    for (const v of voices) {
      const r = rank(v);
      if (r < bestRank) {
        best = v;
        bestRank = r;
      }
    }
    api.voice = bestRank <= 3 ? best : null;
    api.status = bestRank === 0 ? "yue" : bestRank <= 3 ? "other-zh" : "none";
    if (api.onStatus) api.onStatus();
  }

  function init() {
    try {
      api.muted = root.localStorage.getItem(KEY) === "1";
    } catch (e) {
      api.muted = false;
    }
    if (!canSpeak()) {
      api.status = "none";
      if (api.onStatus) api.onStatus();
      return;
    }
    pick();
    root.speechSynthesis.addEventListener("voiceschanged", pick);
  }

  function finishPending(why) {
    if (!pending) return;
    const fn = pending;
    pending = null;
    fn(why);
  }

  function cancel() {
    finishPending("cancel");
    try {
      if (canSpeak()) root.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
  }

  function speak(text) {
    api.current = text || "";
    finishPending("cancel");
    try { if (canSpeak()) root.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    if (!text || api.muted || !canSpeak() || api.status === "none") {
      return Promise.resolve("silent");
    }
    return new Promise((resolve) => {
      const utter = new root.SpeechSynthesisUtterance(text);
      if (api.voice) {
        utter.voice = api.voice;
        utter.lang = api.voice.lang || "zh-HK";
      } else {
        utter.lang = "zh-HK";
      }
      utter.rate = 0.92;
      utter.pitch = 1.05;
      let settled = false;
      const done = (why) => {
        if (settled) return;
        settled = true;
        if (pending === done) pending = null;
        resolve(why);
      };
      pending = done;
      const timer = setTimeout(() => done("timeout"), Math.min(9000, 1600 + text.length * 240));
      utter.onend = () => { clearTimeout(timer); done("end"); };
      utter.onerror = () => { clearTimeout(timer); done("error"); };
      /* Some browsers drop an utterance spoken in the same turn as cancel(). */
      setTimeout(() => {
        if (settled) return;
        try { root.speechSynthesis.speak(utter); }
        catch (e) { clearTimeout(timer); done("error"); }
      }, 60);
    });
  }

  function replay() {
    if (!api.current) return Promise.resolve("silent");
    return speak(api.current);
  }

  function toggleMute() {
    api.muted = !api.muted;
    try {
      root.localStorage.setItem(KEY, api.muted ? "1" : "0");
    } catch (e) { /* ignore */ }
    if (api.muted) cancel();
    return api.muted;
  }

  api.init = init;
  api.speak = speak;
  api.cancel = cancel;
  api.replay = replay;
  api.toggleMute = toggleMute;
  api.canSpeak = canSpeak;
  root.XiaoMoSpeech = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
