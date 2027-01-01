/* 일정 상세와 할 일 상세. 오늘, 일정, 예약 화면이 같이 써요 */
(function () {
  const { h, icon, sheet, close, toast, ask } = UI, L = Logic;
  const BOOK = { '할 일': '예약해야 해요', '확인 필요': '예약을 확인해야 해요', '하면 좋음': '예약하면 좋아요', '완료': '예약했어요' };
  const lines = s => String(s || '').split('\n');
  const para = s => lines(s).map(x => h('p', null, x));
  const link = (url, text, cls) => h('a', { class: cls || 'btn', href: url, target: '_blank', rel: 'noopener' }, text);
  const row = (k, ...v) => h('div', { class: 'info' }, h('dt', null, k), h('dd', null, v));
  const text = (t, f, cls) => h('button', { class: cls || 'textlink', onclick: f }, t);
  const book = (app, e) => { const s = e.todo ? app.trip.todos[e.todo].status : e.status; return s ? { s, text: BOOK[s] || s } : null; };

  function event(app, id) {
    sheet('일정', () => {
      const t = app.trip, e = t.events[id]; if (!e) return null;
      const todo = e.todo && t.todos[e.todo], b = book(app, e);
      const food = e.kind === '밥집' && t.food.find(f => f.day === e.day && f.name === e.name);
      const alt = e.alt && (t.food.find(f => f.name === e.alt && f.day === e.day) || t.food.find(f => f.name === e.alt));
      const mv = e.map && t.moves.find(m => m.day === e.day && m.map === e.map);
      const at = MapView.info(app, { ...e, id }), done = !!app.done[id], photo = (app.store.live.photo || {})[id];
      const ways = mv && [['걷기', mv.walk], ['대중교통', mv.transit], ['택시', mv.taxi]].filter(x => x[1] && x[1] !== '-').map(x => x.join(' ')).join(' · ');
      return [[
        h('p', { class: 'kind' }, icon(e.kind), (at.no ? at.no + '번 · ' : '') + e.time + ' · ' + (e.kind === '밥집' ? L.mealName(t, e) : e.kind)), h('h2', null, e.name),
        h('button', { class: 'packrow', role: 'checkbox', 'aria-checked': String(done), onclick: () => app.set('done/' + id, done ? null : true) }, h('span', { class: 'check' + (done ? ' on' : '') }, h('i', null, icon('check', 18))), h('b', null, '다녀왔어요')),
        h('dl', null,
          at.guess && row('임시 위치', h('p', null, '정확한 위치가 아니라 근처에 표시했어요')),
          e.was && row('바꾼 시간', h('p', null, `원래 ${e.was}였어요`)),
          e.way && row('가는 법', para(e.way)),
          mv && (ways || mv.ticket) && row('다르게 가려면', ways && h('p', null, ways), mv.ticket && h('p', null, '표: ' + mv.ticket)),
          b && row('예약', h('p', null, b.text), b.s !== '완료' && e.open && !/예약 끝/.test(e.open) && para(e.open), b.s !== '완료' && e.openUrl && link(e.openUrl, '예약 사이트 열기', 'textlink')),
          todo && row('예약번호', todo.code && h('p', { class: 'code' }, todo.code), text(todo.code ? '예약번호 고치기' : '예약번호 적기', () => code(app, e.todo, () => event(app, id)))),
          e.note && row('메모', para(e.note)),
          e.alt && row('자리 없으면', h('p', { class: 'strong' }, e.alt), alt && h('p', null, `★${alt.rating} · ${alt.menu}`), alt && alt.hours && h('p', null, '영업시간 ' + alt.hours), e.altMap && link(e.altMap, '2순위 지도 열기', 'textlink')),
          food && food.hours && row('영업시간', h('p', null, food.hours)),
          e.bag && row('캐리어', h('p', null, e.bag.replace('🧳 ', '')))),
        h('div', { class: 'two' }, text('시간 고치기', () => time(app, id), 'soft'), text('일정에서 빼기', () => {
          app.set(`ev/${id}/hidden`, true); close(); toast('일정에서 뺐어요', '되돌리기', () => app.set(`ev/${id}/hidden`, null));
        }, 'soft')),
        h('div', { class: 'two' }, text(photo ? '사진 바꾸기' : '내 사진 넣기', () => Art.pick(app, id), 'soft'), photo && text('사진 지우기', () => app.set('photo/' + id, null), 'soft'))],
      at.url ? link(at.url, '길찾기') : h('button', { class: 'btn', onclick: close }, '확인했어요')];
    }, { live: true });
  }
  function time(app, id) {
    const e = app.trip.events[id], now = () => { const x = app.trip.events[id]; return x && L.isClock(x.time) ? x.time : ''; };
    const write = v => { app.set(e.added ? `add/${id}/time` : `ev/${id}/time`, v); event(app, id); };
    ask({ title: '몇 시로 바꿀까요?', hint: e.name, type: 'time', current: now, required: '시간을 골라주세요', save: write,
      skip: e.was && !e.added && [`원래 시간(${e.was})으로 되돌리기`, () => write(null)] });
  }
  function code(app, id, after) {
    ask({ title: '예약번호를 적어주세요', hint: app.trip.todos[id].name, current: () => app.trip.todos[id].code, placeholder: '예약번호',
      save: v => { if (v !== (app.trip.todos[id].code || '')) app.set(`todo/${id}/code`, v || null); after(); } });
  }
  function todo(app, id) {
    sheet('할 일', () => {
      const t = app.trip.todos[id], done = t.status === '완료', site = Object.values(app.trip.events).find(e => e.todo === id && e.openUrl);
      const finish = () => {
        app.set(`todo/${id}/status`, '완료');
        if (t.code || /서류|준비/.test(t.kind)) { close(); return toast('하나 끝냈어요', '되돌리기', () => app.set(`todo/${id}/status`, t.status)); }
        ask({ title: '예약번호도 적어둘까요?', hint: '적어두면 일정에서 바로 볼 수 있어요', placeholder: '예약번호', current: () => app.trip.todos[id].code,
          save: v => { if (v) app.set(`todo/${id}/code`, v); close(); toast('하나 끝냈어요'); }, skip: ['나중에 적을게요', () => { close(); toast('하나 끝냈어요', '되돌리기', () => app.set(`todo/${id}/status`, t.status)); }] });
      };
      return [[
        h('p', { class: 'kind' }, t.kind + ' · ' + (done ? '끝냈어요' : L.dueDate(t))), h('h2', null, t.name), t.how && h('p', { class: 'how' }, t.how),
        h('dl', null,
          row('쓰는 날', h('p', null, L.longDate(t.day))),
          !done && t.basis === '권장' && row('날짜 기준', h('p', null, '공식 마감일이 아니라 권장하는 날이에요')),
          site && row('예약하는 곳', link(site.openUrl, '예약 사이트 열기', 'textlink')),
          row('예약번호', t.code && h('p', { class: 'code' }, t.code), text(t.code ? '예약번호 고치기' : '예약번호 적기', () => code(app, id, () => todo(app, id))))) ],
      done ? h('button', { class: 'btn plain', onclick: () => app.set(`todo/${id}/status`, app.raw.todos[id].status === '완료' ? '할 일' : null) }, '아직 안 끝났어요')
        : h('button', { class: 'btn', onclick: finish }, t.status === '확인 필요' ? '확인했어요' : '완료했어요')];
    }, { live: true });
  }
  window.Detail = { event, todo, code, book, link, row, text, lines };
})();
