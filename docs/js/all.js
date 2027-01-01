/* '전체' 화면: 모든 일정을 도시별로 묶고, 날짜를 누르면 펼쳐져요 */
(function () {
  const { h, icon, opened } = UI, L = Logic, WD = ['일', '월', '화', '수', '목', '금', '토'], KEY = d => 'all' + d;
  const won = n => n.toLocaleString('ko-KR') + '원', md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`, star = () => h('i', { class: 'star', role: 'img', 'aria-label': '챙길 예약' }, '★');
  const needs = (app, e) => (Plan.badge(app, e) || [])[1] === 'need';

  function bags(evs) {   // 캐리어 상태가 바뀔 때만 적어요
    const out = []; for (const e of evs) { const b = (e.bag || '').trim(), l = out[out.length - 1]; if (b && (!l || l.b !== b)) out.push({ b, t: e.time }); }
    return out.length === 1 ? out[0].b : out.map(x => `${x.t} ${x.b}`).join('\n');
  }
  /* 그날의 비용: 낸 것은 낸 돈으로, 아직이면 예상으로 */
  const costs = (t, d, paid) => ['교통', '입장권', '식비'].map(c => { const l = t.plans.filter(p => p.day === d && p.cat === c); return [c, L.sum(l.map(p => paid[p.key] != null ? paid[p.key] : p.won || 0)), l.length > 0 && l.every(p => paid[p.key] != null)]; }).filter(x => x[1] > 0);
  function day(app, d, i, today) {
    const t = app.trip, D = t.days[d], evs = L.eventsOf(t, d), see = evs.filter(e => e.kind === '관광').map(e => e.name), n = evs.filter(e => needs(app, e)).length, c = costs(t, d, L.budget(t).paidOf), bag = bags(evs);
    const fly = !i && !evs.some(e => e.fly && e.off) && (D.must0 || D.must || '').match(/(\d\d:\d\d) (인천 출발)/), info = (k, v) => v && h('p', { class: 'pair' }, h('span', null, k), h('span', { class: 'end' }, v));
    return h('details', { class: 'aday', 'data-d': d, open: opened.has(KEY(d)), ontoggle: e => { e.target.open ? opened.add(KEY(d)) : opened.delete(KEY(d)); label(app); } },
      h('summary', null, h('span', { class: 'grow' }, h('b', null, `${md(d)} ${WD[new Date(d + 'T00:00:00Z').getUTCDay()]}`, today && h('em', null, ' 오늘')), h('small', null, see.slice(0, 2).join(' · ') + (see.length > 2 ? ` 외 ${see.length - 2}곳` : ''))),
        n > 0 && h('span', { class: 'need', 'aria-label': `챙길 예약 ${n}개` }, `★ ${n}`), icon('down')),
      h('ol', null, fly && h('li', { class: 'aline', 'data-k': '이동' }, h('time', null, fly[1]), h('span', { class: 'grow' }, fly[2])),
        evs.map(e => h('li', null, h('button', { class: 'aline' + (app.done[e.id] ? ' done' : ''), 'data-k': e.kind, 'aria-label': `${e.time} ${e.kind} ${e.name}${needs(app, e) ? ' 챙길 예약' : ''}`, onclick: () => Detail.event(app, e.id) }, h('time', null, e.time), h('span', { class: 'grow' }, L.isDiner(e) && [Spots.tag('식당'), ' '], e.name, needs(app, e) && [' ', star()], L.innName(t, e) && h('small', { class: 'inn' }, L.innName(t, e))))))),
      h('div', { class: 'afoot' }, info('캐리어', bag), c.map(([k, v, done]) => info((done ? '낸 ' : '예상 ') + (k === '교통' ? '교통비' : k), won(v))),
        h('button', { class: 'textlink', onclick: () => { app.go('plan'); Plan.go(d); } }, '지도로 보기')));
  }
  const btn = h('button', { class: 'soft allbtn' });
  const label = app => { const ds = Object.keys(app.trip.days), all = ds.every(d => opened.has(KEY(d))); btn.textContent = all ? '모두 접기' : '모두 펼치기'; btn.onclick = () => { ds.forEach(d => all ? opened.delete(KEY(d)) : opened.add(KEY(d))); app.draw(); }; };
  let first = true, gather = false;
  window.All = function (app, now) {
    const t = app.trip, ds = Object.keys(t.days).sort(), ph = L.phase(t, now), groups = [];
    if (first) { first = false; if (ph.day) opened.add(KEY(ph.day)); }   // 여행 중에는 오늘을 펼쳐둬요
    for (const d of ds) { const c = t.days[d].city, g = groups[groups.length - 1]; g && g.c === c ? g.l.push(d) : groups.push({ c, l: [d] }); }
    label(app);
    const seg = h('div', { class: 'seg four views', role: 'group', 'aria-label': '보는 방법' }, [[false, '날짜별'], [true, '모아보기'], ['files', '예약 파일'], ['fly', '항공편']].map(([v, name]) => h('button', { 'aria-pressed': String(gather === v), onclick: () => { gather = v; app.draw(); } }, name)));
    if (gather === 'fly') return [h('section', { class: 'hero allhead' }, h('div', { class: 'grow' }, h('h1', null, '항공편 모아보기'), h('p', { class: 'sub' }, '누르면 자세히 보고 고칠 수 있어요. 모두 현지 시간이에요'))), seg, ...Fly.all(app)];
    if (gather === 'files') return [h('section', { class: 'hero allhead' }, h('div', { class: 'grow' }, h('h1', null, '예약 파일 모아보기'), h('p', { class: 'sub' }, '누르면 구글 드라이브가 새 창에서 열려요'))), seg, ...Files.all(app, ph.day)];
    if (gather) return [h('section', { class: 'hero allhead' }, h('div', { class: 'grow' }, h('h1', null, '모아보기'), h('p', { class: 'sub' }, '관광지마다 할 것을 도시와 종류로 골라요'))), seg, ...Spots.all(app)];
    return [h('section', { class: 'hero allhead' }, h('div', { class: 'grow' }, h('h1', null, '전체 일정'), h('p', { class: 'sub' }, `${md(ds[0])} - ${md(ds[ds.length - 1])} · `, h('span', { class: 'need' }, '★ 챙길 예약')), h('button', { class: 'textlink', onclick: () => document.querySelector('.budget').scrollIntoView({ behavior: 'smooth' }) }, '예상 ' + won(L.budget(t).total))), btn), seg,
      ...groups.map(g => h('section', { class: 'acity' }, h('h2', { class: 'label' }, g.c + ' ', h('span', null, g.l.length > 1 ? `${md(g.l[0])} - ${md(g.l[g.l.length - 1])}` : md(g.l[0]))), h('div', { class: 'group' }, g.l.map(d => day(app, d, ds.indexOf(d), ph.day === d))))),
      Money.budget(app, now, false)];
  };
})();
