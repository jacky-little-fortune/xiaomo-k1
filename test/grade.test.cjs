global.window = global;
require("../js/grade.js");
require("../js/strokes.js");

const grade = global.gradeStroke;
const data = global.STROKE_DATA;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL", msg);
    failed++;
  } else {
    console.log("OK", msg);
  }
}

function jitter(pts, noise, reverse) {
  const src = reverse ? pts.slice().reverse() : pts;
  const out = [];
  for (let i = 0; i < src.length - 1; i++) {
    const a = src[i];
    const b = src[i + 1];
    for (let t = 0; t <= 1; t += 0.12) {
      out.push([
        a[0] + (b[0] - a[0]) * t + (Math.random() * 2 - 1) * noise,
        a[1] + (b[1] - a[1]) * t + (Math.random() * 2 - 1) * noise,
      ]);
    }
  }
  out.push(src[src.length - 1].slice());
  return out;
}

function shift(pts, dx, dy) {
  return pts.map((p) => [p[0] + dx, p[1] + dy]);
}

for (const ch of Object.keys(data)) {
  data[ch].svg.forEach((median, i) => {
    const dot = data[ch].dots[i];
    const good = grade(jitter(median, 45, false), median, dot);
    assert(good.ok, `${ch} stroke ${i + 1} noisy trace (${good.reason})`);
    if (!dot) {
      const rev = grade(jitter(median, 20, true), median, dot);
      assert(!rev.ok && (rev.reason === "reverse" || rev.reason === "start"), `${ch} stroke ${i + 1} reverse blocked (${rev.reason})`);
    } else {
      const mid = median[Math.floor(median.length / 2)];
      assert(grade([mid], median, true).ok, `${ch} stroke ${i + 1} dot tap`);
      assert(!grade([[20, 20]], median, true).ok, `${ch} stroke ${i + 1} far tap rejected`);
    }
    const far = grade(shift(jitter(median, 10, false), 420, 380), median, dot);
    assert(!far.ok, `${ch} stroke ${i + 1} far scribble rejected (${far.reason})`);
  });
}

const san = data["三"].svg[0];
assert(grade([san[0], san[san.length - 1]], san, false).ok, "三 straight line passes");
const half = san.slice(0, Math.ceil(san.length / 3));
assert(!grade(half, san, false).ok, "三 half stroke fails");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("all grade checks passed");
