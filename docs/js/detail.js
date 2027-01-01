/* 일정 상세와 할 일 상세. 오늘, 일정, 예약 화면이 같이 써요 */
(function () {
  const { h, icon, sheet, close, toast, ask } = UI, L = Logic;
  const BOOK = { '할 일': '예약해야 해요', '확인 필요': '예약을 확인해야 해요', '하면 좋음': '예약하면 좋아요', '완료': '예약했어요' };
  const lines = s => String(s || '').split('\n');
  const para = s => lines(s).map(x => h('p', null, x));
  const link = (url, text, cls) => h('a', { class: cls || 'btn', href: url, target: '_blank', rel: 'noopener' }, text);
  const row = (k, ...v) => h('div', { class: 'info' }, h('dt', null, k), h('dd', null, v));
  const text = (t, f, cls) => h('button', { class: cls || 'textlink', onclick: f }, t);
  const book = (app, e) => { if (e.swap) return null; const s = e.fly ? e.fly.state : e.todo ? app.trip.todos[e.todo].status : e.status; return s ? { s, text: BOOK[s] || s } : null; };

  /* 숙소 정보 줄: 주소, 전화, 체크인과 체크아웃 시간. 일정과 숙소 창이 같이 써요 */
  const none = '아직 안 적었어요', INFO = [['addr', '주소'], ['tel', '전화'], ['in', '체크인 시간'], ['out', '체크아웃 시간']];
  function inn(app, id, back, big) {
    const s = app.trip.stays[id];
    const fix = (k, name) => ask({ title: `${name}${k === 'addr' ? '를' : k === 'tel' ? '번호를' : '을'} 적어주세요`, hint: s.label || s.name, type: k === 'tel' ? 'tel' : k === 'addr' ? 'text' : 'time', current: () => app.trip.stays[id][k], save: v => { if (v !== (app.trip.stays[id][k] || '')) app.set(`stay/${id}/${k}`, v || null); back(); } });
    return INFO.map(([k, name]) => h('div', { class: 'info innrow' }, h('dt', null, name), h('dd', null, k === 'tel' && /\d/.test(s.tel || '') ? link('tel:' + s.tel.replace(/[^\d+]/g, ''), s.tel, 'textlink') : h('p', { class: !s[k] ? 'dim' : big && k === 'addr' ? 'addr' : '' }, s[k] || none), text(s[k] ? '고치기' : '적기', () => fix(k, name)))));
  }
  /* 숙소까지 길찾기: 주소, 지도 위치, 이름 순서로 써요 */
  function innUrl(app, id) {
    const t = app.trip, s = t.stays[id], e = s.night && t.events[s.night], p = e && e.pos && !e.pos.guess && e.pos, open = s.label === '숙소 미정';
    const to = s.addr || (p ? `${p.lat},${p.lng}` : open ? '' : `${s.label || s.name}, ${t.days[e ? e.day : Object.keys(t.days).find(d => t.days[d].stay === id)].city}`);
    return to && 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(to);
  }

  /* 꼭 하기(체크 칸)와 주의 */
  function must(app, id) {
    const p = app.trip.events[id].tip, who = (app.trip.members[p.did] || {}).name;
    return h('button', { class: 'musthave', role: 'checkbox', 'aria-checked': String(!!p.did), onclick: () => app.set('did/' + id, p.did ? null : app.me || 'm1') }, h('span', { class: 'check' + (p.did ? ' on' : '') }, h('i', null, icon('check', 18))), h('span', { class: 'grow' }, para(p.todo), p.did && h('small', null, `했어요${who ? ' · ' + who : ''}`)));
  }
  function tips(app, id) {
    const e = app.trip.events[id], p = e.tip || {}; if (!e.tip) return null;
    const fix = (k, name) => text(p[k] ? '고치기' : '적기', () => ask({ title: `${name}를 적어주세요`, hint: e.name, multi: true, current: () => ((app.trip.events[id] || {}).tip || {})[k] || '',
      save: v => { if (v !== (p[k] || '')) app.store.setMany({ [`tips/${id}/${k}`]: v || null, [`tips/${id}/of`]: e.name, [`tips/${id}/by`]: app.me || null, [`tips/${id}/at`]: Date.now(), ...(k === 'todo' && !v ? { [`did/${id}`]: null } : {}) }); event(app, id); } }));
    return [row('⭐ 꼭 하기', p.todo ? must(app, id) : h('p', { class: 'dim' }, none), fix('todo', '꼭 하기')), row('⚠️ 주의', p.care ? para(p.care) : h('p', { class: 'dim' }, none), fix('care', '주의'))];
  }

  function event(app, id) {
    id = (app.trip.events[id] || {}).landOf || id;   // 도착 줄을 누르면 그 비행기를 보여줘요
    sheet('일정', () => {
      const t = app.trip, e = t.events[id]; if (!e) return null;
      const todo = e.todo && t.todos[e.todo], b = book(app, e);
      const food = e.kind === '밥집' && t.food.find(f => f.day === e.day && f.name === e.name);
      const alt = e.alt && (t.food.find(f => f.name === e.alt && f.day === e.day) || t.food.find(f => f.name === e.alt));
      const mv = e.map && t.moves.find(m => m.day === e.day && m.map === e.map);
      const at = MapView.info(app, { ...e, id }), done = !!app.done[id], photo = (app.store.live.photo || {})[id];
      const ways = mv && [['걷기', mv.walk], ['대중교통', mv.transit], ['택시', mv.taxi]].filter(x => x[1] && x[1] !== '-').map(x => x.join(' ')).join(' · ');
      return [[
        e.fly ? h('div', { class: 'ticket big' }, Fly.face({ ...e, id })) : [h('p', { class: 'kind' }, icon(e.kind), (at.no ? at.no + '번 · ' : '') + e.time + ' · ' + (e.kind === '밥집' ? L.mealName(t, e) : e.kind)), h('h2', null, L.isDiner(e) && [Spots.tag('식당'), ' '], e.name)],
        h('button', { class: 'packrow', role: 'checkbox', 'aria-checked': String(done), onclick: () => app.set('done/' + id, done ? null : true) }, h('span', { class: 'check' + (done ? ' on' : '') }, h('i', null, icon('check', 18))), h('b', null, '다녀왔어요')),
        h('dl', null,
          (e.files || e.fly) && Files.row(app, id, e.name, e.files || [], () => event(app, id)), e.innFiles && Files.row(app, e.inn, t.stays[e.inn].label || t.stays[e.inn].name, e.innFiles, () => event(app, id)),
          e.spots && row('여기서 할 것', Spots.list(app, { ...e, id }, () => event(app, id))), tips(app, id), e.note && row(e.kind === '관광' ? '내 메모' : '메모', para(e.note)),
          e.inn && [row(e.leave ? '출발하는 숙소' : '숙소', h('p', { class: 'strong' }, t.stays[e.inn].label || t.stays[e.inn].name), innUrl(app, e.inn) && link(innUrl(app, e.inn), '숙소까지 길찾기', 'textlink')), inn(app, e.inn, () => event(app, id))],
          at.guess && row('임시 위치', h('p', null, '정확한 위치가 아니라 근처에 표시했어요')),
          e.rebook && row('예약', h('p', { class: 'strong' }, '예약도 바꿔야 해요'), todo && h('p', null, '처음 예약: ' + todo.name), text('예약도 바꿨어요', () => Edit.booked(app, id))),
          e.way ? row('가는 법', para(e.way), text('이동시간 고치기', () => Edit.travel(app, id))) : (e.prev || L.startOf(t, e.day)) && row('가는 법', h('p', null, e.stale ? '이동시간을 다시 확인해 주세요' : '아직 적지 않았어요'), text(e.stale ? '확인하기' : '이동시간 적기', () => Edit.travel(app, id))),
          mv && (ways || mv.ticket) && row('다르게 가려면', ways && h('p', null, ways), mv.ticket && h('p', null, '표: ' + mv.ticket)),
          b && row('예약', h('p', null, b.text), b.s !== '완료' && e.open && !/예약 끝/.test(e.open) && para(todo && todo.due !== app.raw.todos[e.todo].due ? L.dueDate(todo) + ' 예약' : e.open), b.s !== '완료' && e.openUrl && link(e.openUrl, '예약 사이트 열기', 'textlink')),
          todo && !(e.fly && !e.fly.rail) && row('예약번호', todo.code && h('p', { class: 'code' }, todo.code), text(todo.code ? '예약번호 고치기' : '예약번호 적기', () => code(app, e.todo, () => event(app, id)))),
          e.alt && row('자리 없으면', h('p', { class: 'strong' }, e.alt), alt && h('p', null, `★${alt.rating} · ${alt.menu}`), alt && alt.hours && h('p', null, '영업시간 ' + alt.hours), e.altMap && link(e.altMap, '2순위 지도 열기', 'textlink')),
          food && food.hours && row('영업시간', h('p', null, food.hours)),
          e.bag && row('캐리어', h('p', null, e.bag.replace('🧳 ', ''))),
          e.base && row('처음 일정', h('p', null, `${L.md(e.base.day)} ${e.base.time} ${e.base.name}`), text('처음 일정으로 되돌리기', () => Edit.reset(app, id)))),
        Edit.who(app, e) && h('p', { class: 'foot' }, (e.added ? '넣은 사람과 시간: ' : '바꾼 사람과 시간: ') + Edit.who(app, e)),
        h('div', { class: 'two' }, text('고치기', () => e.fly ? Fly.edit(app, id) : Edit.open(app, id), 'soft'), text('다른 날로 옮기기', () => Edit.move(app, id), 'soft')),
        h('div', { class: 'two bare' }, text('일정에서 빼기', () => Edit.remove(app, id), 'soft'), e.fly ? text('지도 위치 고치기', () => Edit.open(app, id), 'soft') : text(photo ? '사진 바꾸기' : '내 사진 넣기', () => Art.pick(app, id), 'soft'), photo && !e.fly && text('사진 지우기', () => app.set('photo/' + id, null), 'soft'))],
      at.url ? link(at.url, '길찾기') : h('button', { class: 'btn', onclick: close }, '확인했어요')];
    }, { live: true });
  }
  function code(app, id, after) {
    ask({ title: '예약번호를 적어주세요', hint: app.trip.todos[id].name, current: () => app.trip.todos[id].code, placeholder: '예약번호',
      save: v => { if (v !== (app.trip.todos[id].code || '')) app.set(`todo/${id}/code`, v || null); after(); } });
  }
  function todo(app, id) {
    sheet('할 일', () => {
      const t = app.trip.todos[id], done = t.status === '완료', mine = [...Object.entries(app.trip.events).map(([k, e]) => ({ ...e, id: k })), ...app.trip.removed].filter(e => e.todo === id), turn = mine.filter(e => e.rebook), site = Object.values(app.trip.events).find(e => e.todo === id && e.openUrl);
      const finish = () => {
        app.set(`todo/${id}/status`, '완료'); mine.filter(e => ((app.store.live.fly || {})[e.id] || {}).state).forEach(e => app.set(`fly/${e.id}/state`, null));
        if (t.code || /서류|준비/.test(t.kind)) { close(); return toast('하나 끝냈어요', '되돌리기', () => app.set(`todo/${id}/status`, t.status)); }
        ask({ title: '예약번호도 적어둘까요?', hint: '적어두면 일정에서 바로 볼 수 있어요', placeholder: '예약번호', current: () => app.trip.todos[id].code,
          save: v => { if (v) app.set(`todo/${id}/code`, v); close(); toast('하나 끝냈어요'); }, skip: ['나중에 적을게요', () => { close(); toast('하나 끝냈어요', '되돌리기', () => app.set(`todo/${id}/status`, t.status)); }] });
      };
      return [[
        h('p', { class: 'kind' }, t.kind + ' · ' + (done ? '끝냈어요' : L.dueDate(t))), h('h2', null, t.name), t.how && h('p', { class: 'how' }, t.how),
        h('dl', null,
          turn.length > 0 && row('일정이 바뀌었어요', h('p', { class: 'strong' }, '예약도 바꿔야 해요'), turn.map(e => h('p', null, e.mod.hidden ? `${e.name} 일정을 뺐어요` : `${L.md(e.day)} ${e.time} ${e.name}`)), text('예약도 바꿨어요', () => turn.forEach(e => Edit.booked(app, e.id)))),
          row('쓰는 날', h('p', null, L.longDate(mine.length === 1 ? mine[0].day : t.day))),
          !done && t.basis === '권장' && row('날짜 기준', h('p', null, '공식 마감일이 아니라 권장하는 날이에요')),
          site && row('예약하는 곳', link(site.openUrl, '예약 사이트 열기', 'textlink')),
          row('예약번호', t.code && h('p', { class: 'code' }, t.code), text(t.code ? '예약번호 고치기' : '예약번호 적기', () => code(app, id, () => todo(app, id))))) ],
      done ? h('button', { class: 'btn plain', onclick: () => app.set(`todo/${id}/status`, app.raw.todos[id].status === '완료' ? '할 일' : null) }, '아직 안 끝났어요')
        : h('button', { class: 'btn', onclick: finish }, t.status === '확인 필요' ? '확인했어요' : '완료했어요')];
    }, { live: true });
  }
  window.Detail = { must, inn, innUrl, event, todo, code, book, link, row, text, lines };
})();
