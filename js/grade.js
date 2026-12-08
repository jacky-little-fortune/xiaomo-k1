/* Forgiving stroke check for kindergarten tracing.
   Points are in the same 1024 space as STROKE_DATA svg medians (y grows down). */
(function (root) {
  function dist(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }

  function distToSeg(p, a, b) {
    const vx = b[0] - a[0];
    const vy = b[1] - a[1];
    const l2 = vx * vx + vy * vy;
    if (l2 < 1e-6) return dist(p, a);
    let t = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2;
    t = Math.max(0, Math.min(1, t));
    return dist(p, [a[0] + t * vx, a[1] + t * vy]);
  }

  function minDistToPoly(p, poly) {
    let m = Infinity;
    for (let i = 1; i < poly.length; i++) {
      const d = distToSeg(p, poly[i - 1], poly[i]);
      if (d < m) m = d;
    }
    if (!isFinite(m)) m = dist(p, poly[0]);
    return m;
  }

  function pathLen(pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
    return L;
  }

  function bbox(pts) {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const p of pts) {
      if (p[0] < minx) minx = p[0];
      if (p[1] < miny) miny = p[1];
      if (p[0] > maxx) maxx = p[0];
      if (p[1] > maxy) maxy = p[1];
    }
    return {
      cx: (minx + maxx) / 2,
      cy: (miny + maxy) / 2,
      diag: Math.hypot(maxx - minx, maxy - miny),
    };
  }

  function resample(pts, n) {
    if (!pts.length) return [];
    const total = pathLen(pts);
    if (pts.length === 1 || total < 1) {
      return Array.from({ length: n }, () => pts[0].slice());
    }
    const step = total / (n - 1);
    const out = [pts[0].slice()];
    let acc = 0;
    let i = 1;
    for (let k = 1; k < n; k++) {
      const target = step * k;
      while (i < pts.length && acc + dist(pts[i - 1], pts[i]) < target - 1e-6) {
        acc += dist(pts[i - 1], pts[i]);
        i++;
      }
      if (i >= pts.length) {
        out.push(pts[pts.length - 1].slice());
        continue;
      }
      const sl = dist(pts[i - 1], pts[i]);
      const t = sl === 0 ? 0 : (target - acc) / sl;
      out.push([
        pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t,
      ]);
    }
    return out;
  }

  function gradeStroke(user, median, isDot) {
    if (!user || user.length === 0 || !median || median.length === 0) {
      return { ok: false, reason: "short" };
    }
    const mLen = pathLen(median);
    const uLen = pathLen(user);
    const ub = bbox(user);
    const nearLine = Math.min(
      minDistToPoly(user[0], median),
      minDistToPoly(user[user.length - 1], median)
    );

    if (isDot || mLen < 130) {
      if (nearLine < 175 && ub.diag < 380) return { ok: true, reason: "dot" };
      return { ok: false, reason: "dot" };
    }

    /* A tap on a short stroke (such as 父's 點) counts. */
    if (uLen < 55 && mLen < 280 && nearLine < 155) {
      return { ok: true, reason: "dot" };
    }
    if (user.length < 2 || uLen < 36) return { ok: false, reason: "short" };

    const startToStart = dist(user[0], median[0]);
    const startToEnd = dist(user[0], median[median.length - 1]);
    const endToStart = dist(user[user.length - 1], median[0]);
    const endToEnd = dist(user[user.length - 1], median[median.length - 1]);
    const reversed =
      startToEnd + 30 < startToStart &&
      endToStart + 30 < endToEnd &&
      startToEnd < 300 &&
      endToStart < 340 &&
      uLen > mLen * 0.32;
    if (reversed) return { ok: false, reason: "reverse" };

    const userVec = [user[user.length - 1][0] - user[0][0], user[user.length - 1][1] - user[0][1]];
    const medVec = [median[median.length - 1][0] - median[0][0], median[median.length - 1][1] - median[0][1]];
    const overall = normDot(userVec, medVec);
    const u = resample(user, 6);
    const m = resample(median, 6);
    let agree = 0;
    let n = 0;
    for (let i = 1; i < u.length; i++) {
      const uv = [u[i][0] - u[i - 1][0], u[i][1] - u[i - 1][1]];
      const mv = [m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]];
      const d = normDot(uv, mv);
      if (d === 0 && (Math.hypot(uv[0], uv[1]) < 1 || Math.hypot(mv[0], mv[1]) < 1)) continue;
      agree += d;
      n++;
    }
    const dir = Math.max(overall, n ? agree / n : -1);

    let covered = 0;
    for (const p of m) if (minDistToPoly(p, user) < 220) covered++;
    const cover = covered / m.length;
    let far = 0;
    const samples = resample(user, 12);
    for (const p of samples) far += minDistToPoly(p, median);
    far /= samples.length;

    const lenOk = uLen > mLen * 0.32;
    if (startToStart < 340 && dir > 0.05 && cover >= 0.55 && far < 230 && lenOk) {
      return { ok: true, reason: "good" };
    }
    if (mLen < 380 && startToStart < 280 && dir > -0.05 && far < 170 && uLen > mLen * 0.28) {
      return { ok: true, reason: "good" };
    }
    if (uLen <= mLen * 0.32) return { ok: false, reason: "short" };
    if (startToStart >= 340 && dir > 0) return { ok: false, reason: "start" };
    if (dir < -0.15) return { ok: false, reason: "reverse" };
    return { ok: false, reason: "path" };
  }

  function normDot(a, b) {
    const la = Math.hypot(a[0], a[1]);
    const lb = Math.hypot(b[0], b[1]);
    if (la < 1 || lb < 1) return 0;
    return (a[0] * b[0] + a[1] * b[1]) / (la * lb);
  }

  root.gradeStroke = gradeStroke;
})(typeof globalThis !== "undefined" ? globalThis : this);
