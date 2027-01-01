/* '일정' 화면: 날짜를 옆으로 넘겨 보기 */
(function () {
  const { h, icon, sheet, close, toast, ask, choose } = UI, L = Logic;
  let day = null, dir = 0, mode = 'list', why = null;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];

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
  window.Plan = {
    enter(app, now) { const p = L.phase(app.trip, now), ds = Object.keys(app.trip.days).sort(); if (!day || !app.trip.days[day]) day = p.day || (p.mode === 'after' ? ds[ds.length - 1] : ds[0]); },
    after(app, main) {
      const on = mode === 'map' && !why, top = main.querySelector('.top'); document.body.classList.toggle('mapmode', on); if (on) scrollTo(0, 0);
      MapView.sync(app, day, on ? top.getBoundingClientRect().bottom : null); Plan.middle(main);
    },
    leave(app) { document.body.classList.remove('mapmode'); MapView.sync(app, day, null); },
    middle(main) { const s = main.querySelector('.days'), on = s && s.querySelector('.on'); if (on) s.scrollLeft = on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2; },
    move(app, n) { const ds = Object.keys(app.trip.days).sort(), i = ds.indexOf(day) + n; if (ds[i]) { day = ds[i]; dir = n; app.draw(); scrollTo(0, 0); } },
    view(app) {
      const t = app.trip, ds = Object.keys(t.days).sort(), list = L.eventsOf(t, day), out = t.removed.filter(e => e.day === day).length, d = dir; dir = 0;
      why = mode === 'map' ? MapView.why(app) : null;
      const sw = (m, name) => h('button', { 'aria-pressed': String(mode === m), onclick: () => { mode = m; app.draw(); scrollTo(0, 0); } }, name);
      const head = h('div', { class: 'modes' }, h('div', { class: 'seg', role: 'group', 'aria-label': '보는 방법' }, sw('list', '목록'), sw('map', '지도')));
      const strip =
        h('header', { class: 'top' }, h('div', { class: 'days', role: 'group', 'aria-label': '날짜' }, ds.map(x =>
          h('button', { class: x === day ? 'on' : '', 'aria-pressed': String(x === day), 'aria-label': L.longDate(x), onclick: () => Plan.move(app, ds.indexOf(x) - ds.indexOf(day)) },
            h('span', null, WD[new Date(x + 'T00:00:00Z').getUTCDay()]), h('b', null, +x.slice(8))))));
      if (mode === 'map' && !why) return [head, strip];
      return [head, strip,
        why && h('div', { class: 'mapnote', role: 'status' }, h('p', null, why.text + (app.store.live.map ? '. 대신 목록을 보여드려요' : '')), why.btn && h('button', { class: 'textlink', onclick: why.act }, why.btn)),
        h('div', { class: 'pager' + (d > 0 ? ' from-right' : d < 0 ? ' from-left' : '') },
          h('div', { class: 'title' }, h('p', { class: 'over' }, L.longDate(day)), h('h1', null, L.place(t.days[day]))),
          h('section', null, h('ol', { class: 'group' }, list.map(e => {
            const done = !!app.done[e.id], b = !done && Detail.book(app, e);
            return h('li', { class: 'line' },
              h('button', { class: 'ev' + (done ? ' past' : ''), onclick: () => Detail.event(app, e.id) }, h('time', null, e.time),
                h('span', { class: 'grow' }, h('b', null, e.name), h('small', null, icon(e.kind, 18), h('span', null, e.kind + (b && b.s !== '완료' && e.kind !== '호텔' ? ' · ' + b.text : ''))))),
              h('button', { class: 'check' + (done ? ' on' : ''), role: 'checkbox', 'aria-checked': String(done), 'aria-label': e.name + ' 다녀옴', onclick: () => app.set('done/' + e.id, done ? null : true) }, h('i', null, icon('check', 18))));
          })), out > 0 && h('button', { class: 'textlink pad8', onclick: () => removed(app, day) }, `뺀 일정 ${out}개 보기`))),
        h('div', { class: 'cta' }, h('button', { class: 'btn', onclick: () => add(app, day) }, '일정 추가하기'))];
    },
  };
  // 옆으로 밀어서 날짜 넘기기
  let x0, y0;
  addEventListener('touchstart', e => { x0 = e.target.closest('.pager') ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', e => { if (x0 == null || UI.isOpen()) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) Plan.move(window.App, dx < 0 ? 1 : -1); }, { passive: true });
})();
