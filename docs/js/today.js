/* '오늘' 화면 */
(function () {
  const { h, icon, fold } = UI, L = Logic, mapLink = Detail.link, lines = Detail.lines;
  const FOLD = [['must', '꼭 지킬 시간'], ['bring', '챙길 것'], ['late', '늦어지면'], ['rain', '비 오면']];

  function before(app, p) {
    const list = L.urgent(app.trip), t = list[0], start = app.trip.days[p.first];
    return [
      h('section', { class: 'hero' },
        h('p', { class: 'over' }, p.dday ? `${L.place(start)}로 떠나기까지` : '드디어 오늘 떠나요'),
        h('h1', { class: 'dday' }, p.dday ? 'D-' + p.dday : 'D-DAY'),
        h('p', { class: 'sub' }, p.dday ? L.longDate(p.first) + '에 출발해요' : start.must)),
      t ? h('section', { class: 'one' },
        h('h2', { class: 'label' }, '지금 할 일 하나'),
        h('button', { class: 'task', onclick: () => Detail.todo(app, t.id) },
          h('span', { class: 'grow' }, h('b', null, t.name), h('small', null, `${L.dueDate(t)} · ${L.dueText(p.today, t.due)}`)), icon('right')),
        h('p', { class: 'rest' }, list.length > 1 ? `이거 말고 ${list.length - 1}개가 더 남았어요` : '이것만 하면 끝이에요'))
        : h('section', { class: 'one' }, h('p', { class: 'rest' }, '할 일을 모두 끝냈어요')),
      t && h('div', { class: 'cta' }, h('button', { class: 'btn', onclick: () => Detail.todo(app, t.id) }, '어떻게 하는지 보기'))];
  }

  function hero(app, day, n) {
    const date = `${L.longDate(day)} · ${L.place(app.trip.days[day])}`;
    if (!n) return h('section', { class: 'hero' }, h('p', { class: 'over' }, date), h('h1', null, '오늘 일정이 끝났어요'), h('p', { class: 'sub' }, '수고했어요'));
    const e = n.event, w = L.what(app.trip, e), night = e.kind === '호텔' && !n.clock;
    const first = e.stale && e.prev ? '이동시간 다시 확인' : lines(e.way)[0];
    return h('section', { class: 'hero' },
      h('p', { class: 'over' }, date),
      h('h1', null, h('em', null, night ? '오늘 밤' : n.clock ? L.leftText(n.mins) : '다음은'), ' ', night ? '숙소' : w),
      h('p', { class: 'place' }, e.name),
      h('p', { class: 'sub' }, night ? first : [e.time, first].filter(Boolean).join(' · ')),
      MapView.info(app, e).url ? mapLink(MapView.info(app, e).url, '길찾기') : h('button', { class: 'btn', onclick: () => Detail.event(app, e.id) }, '자세히 보기'));
  }

  function during(app, day, now) {
    const t = app.trip, n = L.nextEvent(t, day, now, app.done), minute = Math.floor(now / 60000) * 60000;
    return [
      hero(app, day, n),
      h('section', null, h('h2', { class: 'label' }, '오늘 일정'),
        h('ol', { class: 'group' }, L.eventsOf(t, day).map(e => {
          const next = n && n.event.id === e.id, past = !next && L.instant(day, e.min) < minute, b = !past && Detail.book(app, e);
          return h('li', null, h('button', { class: 'ev' + (next ? ' next' : past ? ' past' : ''), 'aria-current': next && 'step', onclick: () => Detail.event(app, e.id) },
            h('time', null, e.time),
            h('span', { class: 'grow' }, h('b', null, e.name),
              h('small', null, icon(e.kind, 18), h('span', null, e.kind + (b && b.s !== '완료' && e.kind !== '호텔' ? ' · ' + b.text : '')))),
            icon('right')));
        }))),
      h('section', null, h('h2', { class: 'label' }, '알아두면 좋아요'),
        h('div', { class: 'group' }, FOLD.map(([k, name]) => t.days[day][k] && fold(k, name, t.days[day][k].split(/, (?=\d\d:\d\d)/)
          .map(x => h('p', null, x)).concat(k === 'must' ? Detail.text('고치기', () => Edit.must(app, day)) : [])))))];
  }

  window.Today = function (app, now) {
    const p = L.phase(app.trip, now);
    if (p.mode === 'before') return before(app, p);
    if (p.mode === 'after') return [h('section', { class: 'hero' }, h('h1', null, '여행이 끝났어요'), h('p', { class: 'sub' }, '둘 다 수고했어요'))];
    return during(app, p.day, now);
  };
})();
