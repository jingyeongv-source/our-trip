/* 저장과 동기화.
   - trip: 엑셀 원본(읽기만) / live: 둘이 고친 내용
   - 바뀐 칸 하나하나를 '보낼 것'으로 휴대폰에 먼저 적어두고, 연결되면 그 칸만 보내요. */
(function () {
  const OUT = 'trip-out:', CACHE = 'trip-cache';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const S = { state: 'loading', trip: null, live: {}, user: null, online: false, pending: 0, error: '' };
  let leaving = false, backend, out = {}, remote = {}, last = 0, sending = new Set(), subs = [], timer, warned = false; const waits = {};

  const emit = () => { S.live = overlay(); S.pending = Object.keys(out).length; subs.forEach(f => f()); };
  function setPath(o, path, v) {
    const ks = path.split('/'), end = ks.pop(); let x = o;
    for (const k of ks) { if (!x[k] || typeof x[k] !== 'object') { if (v === null) return; x[k] = {}; } x = x[k]; }
    if (v === null) delete x[end]; else x[end] = v;
  }
  function overlay() {
    const o = structuredClone(remote || {});
    Object.entries(out).sort((a, b) => a[1].n - b[1].n).forEach(([p, e]) => setPath(o, p, structuredClone(e.v)));
    return o;
  }
  const cache = () => !leaving && S.trip && S.user && put(CACHE, { uid: S.user.uid, email: S.user.email, trip: S.trip, live: remote });
  const clearOut = () => { Object.keys(localStorage).filter(k => k.startsWith(OUT)).forEach(k => localStorage.removeItem(k)); out = {}; sending.clear(); };
  const wipe = () => { localStorage.removeItem(CACHE); S.trip = null; remote = {}; };

  function flush() {
    if (!S.online || !S.user || !S.trip) return;
    for (const [path, e] of Object.entries(out).sort((a, b) => a[1].n - b[1].n)) {
      if (sending.has(e.n) || e.bad) continue;
      sending.add(e.n);
      const tell = how => { if (waits[e.n]) { waits[e.n](how); delete waits[e.n]; } };
      const done = () => { tell('ok'); S.error2 = ''; sending.delete(e.n); if (out[path] && out[path].n === e.n) { delete out[path]; const d = get(OUT + path); if (d && d.n === e.n) localStorage.removeItem(OUT + path); } emit(); };
      backend.write(path, e.v).then(done, err => {
        const code = (err && (err.code || err.message)) || '';
        // 막혀도 적은 내용은 이 휴대폰에 남겨두고, 다시 저장할 수 있게 해요
        if (/permission/i.test(code)) { e.bad = true; sending.delete(e.n); tell('denied'); emit(); S.onReject && S.onReject(); }
        else { S.error2 = code || '알 수 없음'; emit(); sending.delete(e.n); clearTimeout(timer); timer = setTimeout(flush, 5000); }
      });
    }
  }
  function queue(path, v) {
    if (v === undefined) v = null;
    for (const p of Object.keys(out)) if (p.startsWith(path + '/')) { delete out[p]; localStorage.removeItem(OUT + p); }
    const e = { v, n: last = Math.max(Date.now(), last + 1) };
    out[path] = e;
    if (!put(OUT + path, e) && !warned) { warned = true; S.onFull && S.onFull(); }
    const saved = new Promise(r => { waits[e.n] = r; });   // 서버에 저장되면 'ok', 막히면 'denied'
    return saved;
  }
  /* 저장이 안 된 칸: bad는 막힌 칸, late는 10초 넘게 기다리는 칸 */
  S.stuck = () => { const l = Object.values(out); return { bad: l.filter(e => e.bad).length, late: l.filter(e => !e.bad && Date.now() - e.n > 10000).length }; };
  S.retry = () => { Object.values(out).forEach(e => { delete e.bad; }); emit(); flush(); };
  S.drop = () => { for (const [p, e] of Object.entries(out)) if (e.bad) { delete out[p]; localStorage.removeItem(OUT + p); } emit(); };
  const later = () => setTimeout(() => S.stuck().late && emit(), 10500);
  S.set = (path, v) => { const r = queue(path, v); emit(); flush(); later(); return r; };
  /* 여러 칸을 한 번에. 화면은 한 번만 다시 그려요 */
  S.setMany = ch => { const r = Object.entries(ch).map(([p, v]) => queue(p, v)); emit(); flush(); later(); return Promise.all(r); };
  /* 저장하기 전에 결과를 미리 계산해볼 때 */
  S.preview = ch => { const o = overlay(); for (const [p, v] of Object.entries(ch)) setPath(o, p, structuredClone(v)); return o; };
  S.id = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  S.subscribe = f => subs.push(f);
  S.login = () => { S.error = ''; return backend.login().catch(e => { S.error = /popup-closed|cancelled/.test(e.code || '') ? '' : /network/.test(e.code || '') ? '인터넷 연결을 확인해 주세요' : /popup-blocked/.test(e.code || '') ? '팝업이 막혔어요. 브라우저에서 팝업을 허용해 주세요' : '로그인이 안 됐어요 (' + (e.code || '알 수 없음') + ')'; emit(); }); };
  /* 로그아웃하면 이 휴대폰에 남은 여행 내용을 모두 지우고, 메모리에도 남지 않게 화면을 새로 열어요 */
  const sweep = () => { wipe(); clearOut(); Object.keys(localStorage).filter(k => k.startsWith('trip-')).forEach(k => localStorage.removeItem(k)); };
  S.logout = async () => { leaving = true; window.Drive && Drive.forget(); sweep(); try { await backend.logout(); } finally { sweep(); S.user = null; S.state = 'login'; emit(); location.reload(); } };
  S.start = function (b) {
    backend = b;
    for (const k of Object.keys(localStorage)) if (k.startsWith(OUT)) { const e = get(k); if (e) { out[k.slice(OUT.length)] = e; last = Math.max(last, e.n); } }
    const c = get(CACHE);
    if (c && c.trip) { S.trip = c.trip; remote = c.live || {}; S.user = { uid: c.uid, email: c.email }; S.state = 'ready'; }
    emit();
    b.start({
      user(u) {
        if (!u && !leaving && S.trip && navigator.onLine === false) return;   // 인터넷이 없어서 로그인을 확인하지 못한 것이면 저장된 일정을 지우지 않아요
        if (!u) { wipe(); S.user = null; S.state = 'login'; return emit(); }
        if (get('trip-uid') && get('trip-uid') !== u.uid) { wipe(); clearOut(); }   // 다른 계정이면 이전 내용은 지워요
        put('trip-uid', u.uid); S.user = { uid: u.uid, email: (u.email || '').toLowerCase() };
        if (!S.trip) S.state = 'loading'; emit();
      },
      trip(t) { if (!t) { if (!S.trip) S.state = 'empty'; return emit(); } S.trip = t; S.state = 'ready'; cache(); emit(); flush(); },
      live(l) { remote = l || {}; cache(); emit(); },
      online(x) { S.online = x; emit(); flush(); },
      denied() { wipe(); S.state = 'denied'; emit(); },
    });
  };
  window.Store = S;
})();
