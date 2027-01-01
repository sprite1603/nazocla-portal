// カタカナなしお題(katakana/)の部屋の同期。スプレッドシートは使わず、キャッシュだけに置く(最後の更新から6時間で消える)。
// 中身は画面側で暗号化されている。r: 部屋のID, v: 手元の版, set: 書き込み [{t:名前, p:中身(null で削除), rev:状態の版}]
function kt_(b) {
  const r = String(b.r || ""), set = Array.isArray(b.set) ? b.set.slice(0, 10) : [];
  if (!/^[0-9a-f]{32}$/.test(r)) return { ok: false, error: "bad_room" };
  for (const s of set) if (!s || !/^(state|e|p\/[A-Z2-9]{10})$/.test(s.t) || !(s.p === null || (typeof s.p === "string" && s.p.length < 60000))) return { ok: false, error: "bad_set" };
  const c = CacheService.getScriptCache(), key = "kt_" + r, load = () => { const x = c.get(key); return x ? JSON.parse(x) : null; };
  let d;
  if (set.length) {
    const lock = LockService.getScriptLock(); lock.waitLock(15000);
    try {
      d = load() || { v: Date.now(), rev: 0, m: {}, e: [], x: {} };
      for (const s of set) {
        if (s.t === "e") { d.e.push(s.p); d.e = d.e.slice(-15); }
        else if (s.p === null) { delete d.m[s.t]; d.x[s.t] = 1; } // 外された人の印
        else if (s.t !== "state") { d.m[s.t] = s.p; delete d.x[s.t]; }
        else if (Number(s.rev) > d.rev) { d.m.state = s.p; d.rev = Number(s.rev); } // 同時に書かれたら先に届いた方を残す
      }
      d.v++;
      const str = JSON.stringify(d);
      if (str.length > 98000) return { ok: false, error: "too_big" };
      c.put(key, str, 21600);
    } finally { lock.releaseLock(); }
  } else d = load();
  if (!d) return { ok: true, none: true };
  return d.v === b.v ? { ok: true, v: d.v } : { ok: true, v: d.v, m: d.m, e: d.e, x: d.x };
}
