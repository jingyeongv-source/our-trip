/* '일정' 화면: 지도와 일정을 한 화면에 */
(function () {
  const { h, icon, sheet, close, toast, ask, choose } = UI, L = Logic;
  const WD = ['일', '월', '화', '수', '목', '금', '토'], CUT = 104;   // 스크롤하면 지도가 줄어드는 높이
  let day = null, slide = 0, active = null, forced = null, lastApp;

  const title = h('div', { class: 'ptitle' }), days = h('div', { class: 'pills', role: 'group', 'aria-label': '날짜' });
  const stick = h('div', { class: 'stick' }, MapView.box, days), body = h('div', { class: 'pbody' });
  const root = h('div', { class: 'plan' }, title, stick, body);

  /* ---- 엑셀 글에서 짧은 말 뽑기 ---- */
  let MODE, modeOf;
  function moveText(e) {
    const t = lastApp.trip;
    if (modeOf !== t.moves) {   // 교통수단 이름은 여행 데이터의 이동표에서 가져와요
      modeOf = t.moves; const w = new Set(['버스', '트램', '택시', '페리', '기차', '셔틀', '걷기', '배', ...t.moves.map(m => m.pick).filter(x => /^[가-힣]+$/.test(x || ''))]);
      MODE = new RegExp('(' + [...w].sort((a, b) => b.length - a.length).join('|') + ')(?=[ (에0-9]|$)');
    }
    const parts = String(e.way || '').split(/ · |\n|, |\. /), timed = parts.find(p => MODE.test(p) && /\d+(시간|분)/.test(p)), p = timed || parts.find(p => MODE.test(p));
    if (p) return p.slice(p.search(MODE)).replace(/약 /g, '').trim();
    return parts[0].length <= 12 && !/\d/.test(parts[0]) ? parts[0] : '';
  }
  const about = e => { const l = Detail.lines(e.note); return (/^★/.test(l[0]) ? l[1] : l[0]) || ''; };
  /* 카드에 보여줄 가장 중요한 것 하나 */
  function badge(app, e) {
    if (app.done[e.id]) return ['다녀왔어요', 'ok'];
    const b = Detail.book(app, e), go = `${e.note || ''} ${e.way || ''}`.match(/\d{1,2}:\d\d(쯤)? 출발/);
    if (b && b.s === '할 일') return ['예약 필요', 'need'];
    if (b && b.s === '확인 필요') return ['예약 확인 필요', 'need'];
    if (/들고/.test(e.bag || '')) return ['캐리어 들고'];
    if (go) return [go[0]];
    if (b && b.s === '하면 좋음') return ['예약하면 좋아요'];
    return b ? ['예약했어요', 'ok'] : null;
  }

  function add(app, d) {
    ask({ title: '무엇을 할까요?', placeholder: '예: 젤라토 먹기', cta: '다음', required: '할 일을 적어주세요', save: name =>
      choose({ title: '어떤 일정인가요?', hint: name, options: ['관광', '밥집', '이동', '호텔'].map(k => ({ value: k, label: k, icon: k })), pick: kind =>
        ask({ title: '몇 시에 할까요?', hint: name, type: 'time', required: '시간을 골라주세요', cta: '일정에 넣기', save: time => {
          const id = Store.id(); app.set('add/' + id, { day: d, time, kind, name }); close();
          toast('일정에 넣었어요', '되돌리기', () => app.set('add/' + id, null));
        } }) }) });
  }
  function removed(app, d) {
    sheet('뺀 일정', () => {
      const l = app.trip.removed.filter(e => e.day === d); if (!l.length) return null;
      return [[h('h2', null, '뺀 일정'), h('p', { class: 'how' }, '누르면 다시 넣어요'), h('div', { class: 'choices' }, l.map(e =>
        h('button', { onclick: () => app.set(`ev/${e.id}/hidden`, null) }, icon(e.kind, 22), h('span', { class: 'grow' }, e.name), h('small', null, e.time))))], null];
    }, { live: true });
  }

  function card(app, e, no, first, next) {
    const b = badge(app, e), mv = !first && moveText(e), t = about(e);
    return [mv && h('li', { class: 'mv' }, h('i'), h('span', null, mv)),
      h('li', { class: 'stop' + (app.done[e.id] ? ' done' : ''), 'data-id': e.id, 'data-k': e.kind },
        h('span', { class: no ? 'no' : 'dot', 'aria-label': no ? no + '번' : '지도에 없는 일정' }, no || ''),
        h('p', { class: 'when' }, h('b', null, e.time), ' ', e.kind, next && h('em', null, '다음 일정')),
        h('button', { class: 'card', onclick: () => Detail.event(app, e.id) },
          h('span', { class: 'main' }, Art.view(app, e), h('span', { class: 'grow' }, h('b', null, e.name), t && h('small', null, t))),
          b && h('span', { class: 'badge ' + (b[1] || '') }, b[0])))];
  }

  function setActive(id) {
    active = id;
    body.querySelectorAll('.stop.on').forEach(x => x.dataset.id !== id && x.classList.remove('on'));
    const el = id && body.querySelector(`.stop[data-id="${id}"]`); el && el.classList.add('on');
    MapView.focus(id);
  }
  const cutNow = () => Math.min(CUT, Math.max(0, scrollY - title.offsetHeight));
  function onScroll() {
    if (!root.isConnected) return;
    const c = cutNow(); MapView.shrink(c, CUT);
    if (MapView.isFull()) return;
    const top = stick.getBoundingClientRect().bottom, mid = (top + innerHeight - 64) / 2, stops = [...body.querySelectorAll('.stop')].filter(x => x.querySelector('.no'));
    if (!stops.length) return setActive(null);
    let best = forced && stops.some(s => s.dataset.id === forced) ? forced : null;
    if (!best && scrollY > 8 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4) best = stops[stops.length - 1].dataset.id;
    if (!best) { let d = 1e9; for (const s of stops) { const r = s.getBoundingClientRect(), k = Math.abs((r.top + r.bottom) / 2 - mid); if (k < d) { d = k; best = s.dataset.id; } } }
    if (best !== active) setActive(best);
  }
  /* 핀을 누르면 그 카드로 이동 */
  function reveal(id) {
    const el = body.querySelector(`.stop[data-id="${id}"]`); if (!el) return;
    forced = id; setActive(id);
    const r = el.getBoundingClientRect(), stuck = stick.offsetHeight - CUT, mid = (stuck + innerHeight - 64) / 2;
    scrollTo({ top: Math.max(0, scrollY + (r.top + r.bottom) / 2 - mid), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  let raf = 0; addEventListener('scroll', () => { raf = raf || requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true });
  for (const ev of ['touchmove', 'wheel', 'keydown']) addEventListener(ev, () => { forced = null; }, { passive: true });

  function go(d) {
    const ds = Object.keys(lastApp.trip.days).sort(); if (!ds.includes(d) || d === day) return;
    slide = d > day ? 1 : -1; day = d; active = forced = null; lastApp.draw(); scrollTo(0, 0); onScroll();
  }
  window.Plan = {
    enter(app, now) { const p = L.phase(app.trip, now), ds = Object.keys(app.trip.days).sort(); if (!day || !app.trip.days[day]) day = p.day || (p.mode === 'after' ? ds[ds.length - 1] : ds[0]); },
    leave() { MapView.leave(); },
    moveText, about, badge, reveal, go,
    view(app) {
      lastApp = app;
      const t = app.trip, ds = Object.keys(t.days).sort(), D = t.days[day], list = L.eventsOf(t, day), no = MapView.numbers(app, day), out = t.removed.filter(e => e.day === day).length;
      const ph = L.phase(t, app.now()), nx = ph.day === day && L.nextEvent(t, day, app.now(), app.done), where = L.place(D);
      title.replaceChildren(h('h1', null, h('em', null, D.city || where), `, ${ds.indexOf(day) + 1}일째`), h('p', null, L.longDate(day) + (where.includes('→') ? ' · ' + where : '')));
      const moved = days.dataset.day !== day; days.dataset.day = day;
      days.replaceChildren(...ds.map(x => h('button', { class: x === day ? 'on' : '', 'aria-pressed': String(x === day), 'aria-label': L.longDate(x), onclick: () => go(x) }, `${+x.slice(8)}일 ${WD[new Date(x + 'T00:00:00Z').getUTCDay()]}`)));
      const s = slide; slide = 0;
      body.replaceChildren(h('ol', { class: 'line2' + (s > 0 ? ' from-right' : s < 0 ? ' from-left' : '') }, list.map((e, i) => card(app, e, no[e.id], !i, nx && nx.event.id === e.id)).flat().filter(Boolean)),
        h('div', { class: 'after' }, h('button', { class: 'addbtn', onclick: () => add(app, day) }, '일정 추가하기'), out > 0 && h('button', { class: 'quiet', onclick: () => removed(app, day) }, `뺀 일정 ${out}개 보기`)));
      requestAnimationFrame(() => {
        const on = days.querySelector('.on'); if (moved && on) days.scrollTo({ left: on.offsetLeft - (days.clientWidth - on.offsetWidth) / 2, behavior: 'auto' });
        MapView.sync(app, day); active = null; onScroll();
      });
      return [root];
    },
  };
  // 일정을 옆으로 밀어서 날짜 넘기기
  let x0, y0;
  root.addEventListener('touchstart', e => { x0 = e.target.closest('.pbody') ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  root.addEventListener('touchend', e => {
    if (x0 == null || UI.isOpen()) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const ds = Object.keys(lastApp.trip.days).sort(); go(ds[ds.indexOf(day) + (dx < 0 ? 1 : -1)]); }
  }, { passive: true });
})();
