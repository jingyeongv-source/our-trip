/* 관광지마다 할 것: 종류 · 이름 · 여기서 할 것. 일정 카드, 상세, 오늘, 전체의 모아보기가 같이 써요 */
(function () {
  const { h, icon, toast, ask, choose, opened } = UI, L = Logic;
  const tag = t => h('span', { class: 'tag' }, t);
  const url = s => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.q || s.n);
  /* "카페 1 · 사진 명소 1" */
  const count = l => { const c = new Map(); l.forEach(s => c.set(s.k, (c.get(s.k) || 0) + 1)); return [...c].map(([k, n]) => `${k} ${n}`).join(' · '); };
  function edit(app, e, s, after) {
    const path = `spots/${e.id}/${s.id}`, raw = () => ((app.store.live.spots || {})[e.id] || {})[s.id];
    ask({ title: '여기서 할 것을 적어주세요', hint: `${s.n}. 비우고 저장하면 지워져요`, multi: true, current: () => (raw() || {}).d || '',
      save: v => { const old = raw(); if (v) { if (v !== s.d) app.set(path + '/d', v); } else if (old) { app.set(path, null); toast('지웠어요', '되돌리기', () => app.set(path, old)); } after(); } });
  }
  function item(app, e, s, after) {
    const who = (app.trip.members[s.did] || {}).name;
    return h('li', { class: 'thing' + (s.did ? ' did' : '') },
      h('button', { class: 'check' + (s.did ? ' on' : ''), role: 'checkbox', 'aria-checked': String(!!s.did), 'aria-label': s.n + ' 했어요', onclick: () => app.set(`spots/${e.id}/${s.id}/did`, s.did ? null : app.me || 'm1') }, h('i', null, icon('check', 18))),
      h('div', { class: 'grow' }, h('p', null, tag(s.k), ' ', h('b', null, s.n)), String(s.d || '').split('\n').map(x => h('p', null, x)), s.did && h('p', { class: 'dim' }, '했어요' + (who ? ' · ' + who : '')),
        h('div', { class: 'acts' }, h('a', { class: 'textlink', href: url(s), target: '_blank', rel: 'noopener' }, '구글 지도에서 찾기'), after && h('button', { class: 'textlink', onclick: () => edit(app, e, s, after) }, '고치기'))));
  }
  const list = (app, e, after) => h('ol', { class: 'things' }, e.spots.map(s => item(app, e, s, after)));
  /* 일정 카드 아래: 누르면 펼쳐져요 */
  function fold(app, e) {
    const key = 'spot' + e.id, did = e.spots.filter(s => s.did).length;
    return h('details', { class: 'more', open: opened.has(key), ontoggle: x => x.target.open ? opened.add(key) : opened.delete(key) }, h('summary', null, h('span', { class: 'grow' }, count(e.spots) + (did ? ` (${did}개 했어요)` : '')), icon('down')), list(app, e));
  }

  /* 전체 탭의 모아보기 */
  let city = null, kind = null;
  function all(app) {
    const t = app.trip, rows = Object.keys(t.days).sort().flatMap(d => L.eventsOf(t, d).filter(e => e.spots).map(e => ({ e, d, c: L.cityOf(t, e) })));
    const uniq = l => [...new Set(l)], cities = uniq(rows.map(r => r.c)), kinds = uniq(rows.flatMap(r => r.e.spots.map(s => s.k)));
    if (city && !cities.includes(city)) city = null; if (kind && !kinds.includes(kind)) kind = null;
    const n = (c, k) => L.sum(rows.filter(r => !c || r.c === c).map(r => r.e.spots.filter(s => !k || s.k === k).length));
    const pick = (title, l, now, num, set) => () => choose({ title, options: [null, ...l].filter(x => x == null || x === now || num(x)).map(x => ({ value: x, label: x || '전체', sub: num(x) + '개', on: x === now })), pick: v => { set(v); UI.close(); app.draw(); } });
    const show = rows.filter(r => !city || r.c === city).map(r => ({ ...r, e: { ...r.e, spots: r.e.spots.filter(s => !kind || s.k === kind) } })).filter(r => r.e.spots.length);
    const drop = (name, v, f) => h('button', { class: 'soft filter', 'aria-label': `${name} 고르기, 지금 ${v || '전체'}`, onclick: f }, h('span', { class: 'grow' }, h('small', null, name), h('b', null, v || '전체')), icon('down'));
    return [h('div', { class: 'filters' }, drop('도시', city, pick('어느 도시를 볼까요?', cities, city, c => n(c, kind), v => { city = v; })), drop('종류', kind, pick('어떤 종류를 볼까요?', kinds, kind, k => n(city, k), v => { kind = v; }))),
      ...(show.length ? uniq(show.map(r => r.c)).map(c => h('section', { class: 'acity' }, h('h2', { class: 'label' }, c + ' ', h('span', null, n(c, kind) + '개')),
        h('div', { class: 'group gather' }, show.filter(r => r.c === c).map(r => h('div', null, h('button', { class: 'at', onclick: () => Detail.event(app, r.e.id) }, h('span', { class: 'grow' }, `${L.md(r.d)} ${r.e.name}`), icon('right')), list(app, r.e))))))
        : [h('p', { class: 'rest nospot' }, rows.length ? '여기에 맞는 것이 없어요' : '아직 적은 것이 없어요')])];
  }
  window.Spots = { tag, count, list, fold, all };
})();
