/* '일정' 화면: 지도 위에 목록판을 얹고, 손으로 올리고 내려요 */
(function () {
  const { h, icon, sheet, close, toast, ask, choose } = UI, L = Logic;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  let day = null, slide = 0, active = null, forced = null, lastApp;

  const title = h('div', { class: 'ptitle' }), days = h('div', { class: 'pills', role: 'group', 'aria-label': '날짜' }), body = h('div', { class: 'pbody' });
  const grab = h('button', { class: 'pull', onclick: () => turn(!low) }), list = h('div', { class: 'pscroll' }, title, days, body);
  const panel = h('div', { class: 'panel' }, grab, list);
  const fab = h('button', { class: 'fab', onclick: () => Edit.open(lastApp, null, day) }, icon('plus', 26), h('span', null, '일정 추가하기'));
  const root = h('div', { class: 'plan' }, MapView.box, panel, fab);

  /* ---- 목록판 올리고 내리기. low면 지도를 크게 보는 상태예요 ---- */
  let low = false, top = 0, ends = [0, 0];
  function setTop(y, slow) { top = y; root.classList.toggle('slow', !!slow); root.style.setProperty('--top', y + 'px'); }
  function place(slow) {
    const H = root.clientHeight; if (!H) return;
    const up = Math.round(Math.min(260, Math.max(180, H * .27))), peek = grab.offsetHeight + title.offsetHeight + days.offsetHeight;
    ends = [up, Math.max(up + 60, H - peek)]; root.style.setProperty('--up', up + 'px');
    root.classList.toggle('low', low); grab.setAttribute('aria-label', low ? '목록 올리기' : '지도 크게 보기'); grab.setAttribute('aria-expanded', String(!low));
    setTop(ends[+low], slow);
  }
  /* 뒤로 가기로도 목록이 올라오게, 내릴 때 방문 기록을 하나 남겨요 */
  function turn(x) { if (x === low) return place(true); low = x; if (x) list.scrollTop = 0; place(true); x ? MapView.expand() : MapView.leave(); }
  new ResizeObserver(() => place()).observe(root);
  let t0 = null;
  panel.addEventListener('touchstart', e => { const t = e.touches[0]; t0 = e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY, top, on: false, grab: grab.contains(e.target), last: t.clientY, at: e.timeStamp, v: 0 }; }, { passive: true });
  panel.addEventListener('touchmove', e => {
    if (!t0) return; const t = e.touches[0], dy = t.clientY - t0.y, dx = t.clientX - t0.x;
    if (!t0.on) {
      if (Math.abs(dx) > Math.abs(dy) || !(low || t0.grab || (list.scrollTop <= 0 && dy > 0))) { if (Math.hypot(dx, dy) > 6) t0 = null; return; }
      if (e.cancelable) e.preventDefault(); if (Math.abs(dy) < 6) return;
      t0.on = true; t0.y = t.clientY; return;
    }
    if (e.cancelable) e.preventDefault();
    t0.v = (t.clientY - t0.last) / Math.max(1, e.timeStamp - t0.at); t0.last = t.clientY; t0.at = e.timeStamp;
    setTop(Math.min(ends[1], Math.max(ends[0], t0.top + dy)));
  }, { passive: false });
  const drop = () => { const s = t0; t0 = null; if (s && s.on) turn(Math.abs(s.v) > .35 ? s.v > 0 : top > (ends[0] + ends[1]) / 2); };
  panel.addEventListener('touchend', drop); panel.addEventListener('touchcancel', drop);

  /* ---- 엑셀 글에서 짧은 말 뽑기 ---- */
  let MODE, modeOf;
  function moveText(e) {
    const t = lastApp.trip;
    if (modeOf !== t.moves) {   // 교통수단 이름은 여행 데이터의 이동표에서 가져와요
      modeOf = t.moves; const w = new Set(['버스', '트램', '택시', '페리', '기차', '셔틀', '걷기', '배', ...t.moves.map(m => m.pick).filter(x => /^[가-힣]+$/.test(x || ''))]);
      MODE = new RegExp('(' + [...w].sort((a, b) => b.length - a.length).join('|') + ')(?=[ (에0-9]|$)');
    }
    if (e.mod.way || e.added) return Detail.lines(e.way)[0].slice(0, 40).replace(/약 (?=\d)/g, '');
    const parts = String(e.way || '').split(/ · |\n|, |\. /), timed = parts.find(p => MODE.test(p) && /\d+(시간|분)/.test(p)), p = timed || parts.find(p => MODE.test(p));
    if (p) return p.slice(p.search(MODE)).replace(/약 /g, '').trim();
    return parts[0].length <= 12 && !/\d/.test(parts[0]) ? parts[0] : '';
  }
  /* 카드에 보여줄 가장 중요한 것 하나 */
  function badge(app, e) {
    if (app.done[e.id]) return ['다녀왔어요', 'ok'];
    const b = Detail.book(app, e), go = `${e.note || ''} ${e.way || ''}`.match(/\d{1,2}:\d\d(쯤)? 출발/);
    if (e.rebook) return ['예약도 바꿔야 해요', 'need'];
    if (b && b.s === '할 일') return ['예약 필요', 'need'];
    if (b && b.s === '확인 필요') return ['예약 확인 필요', 'need'];
    if (/들고/.test(e.bag || '')) return ['캐리어 들고'];
    if (go && !e.mod.time && !e.mod.day) return [go[0]];
    if (b && b.s === '하면 좋음') return ['예약하면 좋아요'];
    return b ? ['예약했어요', 'ok'] : null;
  }

  function removed(app, d) {
    sheet('뺀 일정', () => {
      const l = app.trip.removed.filter(e => e.day === d); if (!l.length) return null;
      return [[h('h2', null, '뺀 일정'), h('p', { class: 'how' }, '누르면 다시 넣어요'), h('div', { class: 'choices' }, l.map(e =>
        h('button', { onclick: () => Edit.restore(app, e.id) }, icon(e.kind, 22), h('span', { class: 'grow' }, e.name, h('small', null, [e.time, e.rebook && '예약도 바꿔야 해요', Edit.who(app, e)].filter(Boolean).join(' · '))))))], null];
    }, { live: true });
  }

  const wrap = (app, e, c) => { const f = [...(e.files || []), ...(e.innFiles || [])]; return e.spots || f.length ? h('div', { class: 'cardbox' }, c, f.length > 0 && Files.button(f), e.spots && Spots.fold(app, e)) : c; };
  function card(app, e, no, first, next, past) {
    const b = badge(app, e), mv = !first && !(e.fly && e.fly.rail && /^기차/.test(e.way || '')) && moveText(e), photo = Art.photo(app, e);
    const by = (e.added || Object.keys(e.mod).length > 0) && Edit.who(app, e);
    return [!first && e.stale ? h('li', { class: 'mv again' }, h('button', { onclick: () => Edit.travel(app, e.id) }, '이동시간 다시 확인', icon('right'))) : mv && h('li', { class: 'mv' }, h('span', null, mv)),
      h('li', { class: 'stop' + (app.done[e.id] ? ' done' : '') + (past ? ' past' : ''), 'data-id': e.id, 'data-k': e.kind },
        h('div', { class: 'when' }, !no && (e.home || e.kind === '호텔') ? h('span', { class: 'bed', 'data-k': '호텔', role: 'img', 'aria-label': e.home ? '호텔에서' : '오늘 숙소' }, icon('호텔', 18)) : h('span', { class: no ? 'no' : 'dot', role: 'img', 'aria-label': no ? no + '번' : '지도에 없는 일정' }, no || ''), h('span', { class: 'time' }, e.time)),
        wrap(app, e, e.fly ? Fly.card(app, e, next) : h('button', { class: 'card', onclick: () => Detail.event(app, e.id) }, photo,
          h('span', { class: 'grow' }, next && h('em', null, '다음 일정'), h('b', null, L.isDiner(e) && [Spots.tag('식당'), ' '], e.name), L.innName(app.trip, e) && h('small', { class: 'inn' }, L.innName(app.trip, e)), h('small', null, h('span', null, e.kind), b && h('span', { class: 'badge ' + (b[1] || '') }, b[0])), e.tip && e.tip.todo && h('small', { class: 'tip' + (e.tip.did ? ' did' : '') }, (e.tip.did ? '✓ ' : '⭐ ') + e.tip.todo.replace(/\n/g, ' · ')), by && h('small', { class: 'who' }, by)))))];
  }

  /* 하루의 첫 줄: 전날 묵은 호텔 */
  const hotel = (app, s) => s.stay ? More.stay(app, s.stay) : Detail.event(app, s.event);
  const from = (app, s) => h('li', { class: 'stop from', 'data-id': 'start', 'data-k': '호텔' },
    h('div', { class: 'when' }, h('span', { class: 'bed', role: 'img', 'aria-label': '호텔' }, icon('호텔', 18)), h('span', { class: 'time' }, '출발')),
    h('button', { class: 'card', onclick: () => hotel(app, s) }, h('span', { class: 'grow' }, h('b', null, s.name), h('small', null, '호텔에서 하루를 시작해요'))));

  function setActive(id) {
    active = id;
    body.querySelectorAll('.stop.on').forEach(x => x.dataset.id !== id && x.classList.remove('on'));
    const el = id && body.querySelector(`.stop[data-id="${id}"]`); el && el.classList.add('on');
    MapView.focus(id);
  }
  function onScroll() {
    if (!root.isConnected || low) return;
    const stops = [...body.querySelectorAll('.stop')].filter(x => x.querySelector('.no, .bed')); if (!stops.length) return setActive(null);
    const box = list.getBoundingClientRect(), y = list.scrollTop, mid = (box.top + days.offsetHeight + box.bottom) / 2;
    let best = forced && stops.some(s => s.dataset.id === forced) ? forced : null;
    if (!best && y < 8) best = stops[0].dataset.id;
    if (!best && y + list.clientHeight >= list.scrollHeight - 4) best = stops[stops.length - 1].dataset.id;
    if (!best) { let d = 1e9; for (const s of stops) { const r = s.getBoundingClientRect(), k = Math.abs((r.top + r.bottom) / 2 - mid); if (k < d) { d = k; best = s.dataset.id; } } }
    if (best !== active) setActive(best);
    MapView.follow(y > 8 || !!forced);
  }
  /* 핀을 누르면 그 카드로 이동 */
  function reveal(id) {
    const el = body.querySelector(`.stop[data-id="${id}"]`); if (!el) return;
    if (low) turn(false);
    forced = id; setActive(id); MapView.follow(true);
    const r = el.getBoundingClientRect(), b = list.getBoundingClientRect(), h1 = root.clientHeight - ends[0] - grab.offsetHeight;
    list.scrollTo({ top: Math.max(0, list.scrollTop + (r.top + r.bottom) / 2 - b.top - (days.offsetHeight + h1) / 2), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  let raf = 0; list.addEventListener('scroll', () => { raf = raf || requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true });
  for (const ev of ['touchmove', 'wheel', 'keydown']) list.addEventListener(ev, () => { forced = null; }, { passive: true });

  function go(d) {
    const ds = Object.keys(lastApp.trip.days).sort(); if (!ds.includes(d) || d === day) return;
    slide = d > day ? 1 : -1; day = d; active = forced = null; lastApp.draw(); list.scrollTop = 0; onScroll();
  }
  window.Plan = {
    enter(app, now) { const p = L.phase(app.trip, now), ds = Object.keys(app.trip.days).sort(); if (!day || !app.trip.days[day]) day = p.day || (p.mode === 'after' ? ds[ds.length - 1] : ds[0]); },
    leave() { MapView.leave(); },
    badge, wrap, reveal, go, turn,
    /* 오늘 화면도 같은 카드를 써요 */
    row(app, e, no, next, past) { lastApp = app; return card(app, e, no, true, next, past); },
    /* 지도 쪽에서 뒤로 가기 등으로 상태가 바뀌면 목록판도 맞춰요 */
    from, hotel,
    lowered(x) { if (x !== low) { low = x; place(true); } },
    top() { list.scrollTo({ top: 0, behavior: 'smooth' }); },
    /* 고친 일정을 화면에 보여줘요 */
    show(id, d) { if (!root.isConnected) return; if (d !== day) go(d); if (low) turn(false); setTimeout(() => reveal(id), 60); },
    view(app) {
      lastApp = app;
      const t = app.trip, ds = Object.keys(t.days).sort(), D = t.days[day], evs = L.eventsOf(t, day), st = L.startOf(t, day), no = MapView.numbers(app, day), out = t.removed.filter(e => e.day === day).length;
      const ph = L.phase(t, app.now()), nx = ph.day === day && L.nextEvent(t, day, app.now(), app.done), where = L.place(D);
      title.replaceChildren(h('h1', null, `${D.city || where} 여행 일정`), h('p', null, `${ds[0].replace(/-/g, '.')} - ${ds[ds.length - 1].slice(5).replace('-', '.')}`));
      const moved = days.dataset.day !== day; days.dataset.day = day;
      days.replaceChildren(...ds.map((x, i) => h('button', { class: x === day ? 'on' : '', 'aria-pressed': String(x === day), 'aria-label': L.longDate(x), onclick: () => go(x) }, `Day ${i + 1}`)));
      const s = slide; slide = 0;
      body.replaceChildren(...[h('h2', { class: 'dayhead' }, `Day ${ds.indexOf(day) + 1} `, h('span', null, `${+day.slice(5, 7)}.${+day.slice(8)}/${WD[new Date(day + 'T00:00:00Z').getUTCDay()]}${where.includes('→') ? ' · ' + where : ''}`)), h('ol', { class: 'line2' + (s > 0 ? ' from-right' : s < 0 ? ' from-left' : '') }, st && from(app, st), evs.map((e, i) => card(app, e, no[e.id], !i && !st, nx && nx.event.id === e.id)).flat().filter(Boolean)),
        D.must && h('section', { class: 'must' }, h('div', { class: 'pair' }, h('h2', null, '꼭 지킬 시간'), h('button', { class: 'textlink', onclick: () => Edit.must(app, day) }, '고치기')),
          t.check[day] && h('p', { class: 'strong' }, '일정이 바뀌었어요. 확인해 주세요'), D.must.split(/, (?=\d\d:\d\d)/).map(x => h('p', null, x)),
          D.bring && [h('h2', { class: 'bring' }, '챙길 것'), h('p', null, D.bring)]),
        out > 0 && h('div', { class: 'after' }, h('button', { class: 'quiet', onclick: () => removed(app, day) }, `뺀 일정 ${out}개 보기`))].filter(Boolean));
      requestAnimationFrame(() => {
        const on = days.querySelector('.on'); if (moved && on) days.scrollTo({ left: on.offsetLeft - (days.clientWidth - on.offsetWidth) / 2, behavior: 'auto' });
        if (!t0) place(); MapView.sync(app, day); active = null; onScroll();
      });
      return [root];
    },
  };
  // 일정을 옆으로 밀어서 날짜 넘기기
  let x0, y0;
  root.addEventListener('touchstart', e => { x0 = e.target.closest('.pbody') ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  root.addEventListener('touchend', e => {
    if (x0 == null || low || UI.isOpen()) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const ds = Object.keys(lastApp.trip.days).sort(); go(ds[ds.indexOf(day) + (dx < 0 ? 1 : -1)]); }
  }, { passive: true });
})();
