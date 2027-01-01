/* 항공편과 기차표: 비행기표 모양 카드, 고치는 창, 모아보기. 출발 날짜와 시간은 일정의 것을 그대로 써서 어디서나 같아요 */
(function () {
  const { h, icon, sheet, close, toast } = UI, L = Logic, WD = ['일', '월', '화', '수', '목', '금', '토'];
  const STATE = [['완료', '예약 완료'], ['확인 필요', '확인 필요'], ['할 일', '예약 전']], nameOf = s => (STATE.concat([DAYOF]).find(x => x[0] === s) || STATE[2])[1];
  const DAYOF = ['당일 구매', '당일 구매'], word = e => e.fly.rail ? '기차표' : '항공편';   // 기차는 그날 역에서 사는 표도 있어요
  const date = d => `${L.md(d)} ${WD[new Date(d + 'T00:00:00Z').getUTCDay()]}요일`;
  const FACTS = [['goal', '공항 도착 목표'], ['term', '터미널'], ['seat', '좌석'], ['bag', '부치는 짐']];
  const RFACTS = [['goal', '역 도착 목표'], ['term', '승강장'], ['seat', '좌석'], ['bag', '짐 크기'], ['then', '내린 다음']];

  /* 비행기표. 비어 있는 칸은 아예 보이지 않아요 */
  function face(e, next) {
    const f = e.fly, side = (k, city, air, time, plus) => h('span', { class: 'tkside' }, h('span', { class: 'tkdim' }, k), h('span', { class: 'tkcity' }, city), air && h('span', { class: 'tkdim' }, air), h('span', { class: 'tktime' }, time, plus && h('span', { class: 'tkplus' }, '+1일')));
    const facts = (f.rail ? RFACTS : FACTS).filter(([k]) => f[k]);
    return [next && h('em', null, '다음 일정'),
      h('span', { class: 'tkhead' }, h('span', { class: 'grow' }, h('span', { class: 'tkair' }, [f.air, f.no].filter(Boolean).join(' ') || (f.rail ? '기차' : '항공편')), h('span', { class: 'tkdim' }, date(e.day))), h('span', { class: 'tkstate' + (f.state === '완료' ? ' ok' : f.state === DAYOF[0] ? ' plain' : '') }, nameOf(f.state))),
      h('span', { class: 'tkway' }, side('출발', f.from, f.fromAir, e.time), h('span', { class: 'tkmid' }, icon(f.rail ? '기차' : '비행기', 24)), side('도착', f.to, f.toAir, f.arr || '미정', f.plus)),
      h('span', { class: 'tkfoot' }, f.temp && h('span', { class: 'tag' }, '임시 시간'), h('span', { class: 'tkdim' }, [f.dur, !f.rail && '현지 시간'].filter(Boolean).join(' · '))),
      e.rebook && h('span', { class: 'tkwarn' }, '예약도 바꿔야 해요'),
      facts.length > 0 && h('span', { class: 'tkfacts' }, facts.map(([k, name]) => h('span', null, h('span', { class: 'tkdim' }, name), h('span', { class: 'tkval' }, f[k]))))];
  }
  const card = (app, e, next) => h('button', { class: 'card ticket', onclick: () => Detail.event(app, e.id) }, face(e, next));

  /* 전체 탭의 항공편과 기차표 모아보기 */
  function all(app) {
    const t = app.trip, l = Object.keys(t.days).sort().flatMap(d => L.eventsOf(t, d)).filter(e => e.fly), part = (name, l) => l.length > 0 && h('section', { class: 'flights' }, h('h2', { class: 'label' }, name), l.map(e => Plan.wrap(app, e, card(app, e))));
    return l.length ? [part('항공편', l.filter(e => !e.fly.rail)), part('기차표', l.filter(e => e.fly.rail))].filter(Boolean) : [h('p', { class: 'rest nospot' }, '아직 항공편과 기차표가 없어요')];
  }

  const FTEXT = [['from', '출발 도시'], ['to', '도착 도시'], ['fromAir', '출발 공항', '같은 도시에 공항이 여러 개면 적어요'], ['toAir', '도착 공항'], ['air', '항공사'], ['no', '편명'], ['dur', '비행 시간', '예: 90분'], ['term', '터미널', '예: 2터미널'], ['seat', '좌석', '예: 12A, 12B'], ['bag', '부치는 짐', '예: 1인 1개, 23kg']];
  const RTEXT = [['from', '출발 도시'], ['to', '도착 도시'], ['fromAir', '출발역'], ['toAir', '도착역'], ['air', '열차 회사'], ['no', '열차 번호'], ['dur', '걸리는 시간', '예: 90분'], ['term', '승강장', '그날 역 전광판에서 봐요'], ['seat', '좌석', '예: 3호차 5번, 6번'], ['bag', '짐 크기'], ['then', '내린 다음', '예: 짐 맡기기']];
  function edit(app, id) {
  const rail = !!app.trip.events[id].fly.rail, TEXT = rail ? RTEXT : FTEXT, W = rail ? '기차표' : '항공편';
  const NAMES = { ...Object.fromEntries(TEXT.map(x => [x[0], x[1]])), day: '날짜', time: '출발 시간', arr: '도착 시간', plus: '도착 날짜', temp: '시간 확정', state: '예약 상태', goal: rail ? '역 도착 목표' : '공항 도착 목표', note: '메모' };
  const SEG = { plus: [['', '같은 날'], ['1', '다음 날 (+1일)']], temp: [['', '확정'], ['1', '임시 시간']], state: rail ? [...STATE, DAYOF] : STATE };
    const pick = e => ({ ...Object.fromEntries(TEXT.map(([k]) => [k, e.fly[k] || ''])), day: e.day, time: e.time, arr: e.fly.arr || '', goal: e.fly.goal || '', plus: e.fly.plus ? '1' : '', temp: e.fly.temp ? '1' : '', state: e.fly.state, note: e.note || '' });
    let start = pick(app.trip.events[id]); const I = {}, S = {}, v = k => SEG[k] ? S[k] : I[k].value.trim(), dirty = k => v(k) !== start[k];
    for (const [k, , hint] of TEXT) I[k] = h('input', { type: 'text', value: start[k], maxlength: 40, autocomplete: 'off', placeholder: hint });
    for (const k of ['time', 'arr', 'goal']) I[k] = h('input', { type: 'time', value: start[k] });
    I.day = h('select', null, Object.keys(app.trip.days).filter(d => !app.trip.days[d].land).sort().map(d => h('option', { value: d, selected: d === start.day }, L.longDate(d)))); I.note = h('textarea', { rows: 3, maxlength: 1000 }); I.note.value = start.note;
    const segs = Object.fromEntries(Object.entries(SEG).map(([k, l]) => [k, h('div', { class: 'seg', role: 'group', 'aria-label': NAMES[k] }, l.map(([x, t]) => h('button', { type: 'button', 'data-v': x, onclick: () => put(k, x) }, t)))]));
    const put = (k, x) => { if (!SEG[k]) { I[k].value = x; return; } S[k] = x; segs[k].childNodes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === x))); };
    Object.keys(SEG).forEach(k => put(k, start[k]));
    const f = k => SEG[k] ? h('div', { class: 'f' }, h('span', null, NAMES[k]), segs[k]) : h('label', { class: 'f' }, h('span', null, NAMES[k]), I[k]);
    const files = Files.editor(app, id), msg = h('p', { class: 'note', role: 'status', hidden: true }), say = t => { msg.textContent = t; msg.hidden = !t; };
    const body = [h('h2', null, W + ' 고치기'), h('p', { class: 'how' }, '시간은 모두 현지 시간이에요. 비워둔 칸은 카드에 보이지 않아요'),
      (rail ? ['from', 'fromAir', 'day', 'time', 'to', 'toAir', 'arr', 'temp', 'state', 'air', 'no', 'dur', 'goal', 'term', 'seat', 'bag', 'then'] : ['from', 'day', 'time', 'to', 'arr', 'plus', 'temp', 'state', 'air', 'no', 'dur', 'goal', 'term', 'seat', 'bag', 'fromAir', 'toAir']).map(f), h('div', { class: 'f' }, h('span', null, '예약 파일'), files.el, h('small', null, Files.HELP)), f('note')];
    /* 상대방이 고치면 내가 안 건드린 칸만 새 내용으로 */
    function watch() {
      files.watch(); const e = app.trip.events[id]; if (!e || !e.fly) return say(`${L.mate(app.trip, app.me)} 방금 이 일정을 뺐어요`);
      const n = pick(e), l = Object.keys(n).filter(k => n[k] !== start[k]); if (!l.length) return;
      const mine = l.filter(dirty); start = n; l.filter(k => !mine.includes(k)).forEach(k => put(k, n[k]));
      say(`${L.mate(app.trip, app.me)} 방금 바꿨어요 (${l.map(k => NAMES[k]).join(', ')})` + (mine.length ? '. 저장하면 내가 적은 내용으로 바뀌어요' : ''));
    }
    const mount = () => sheet(W + ' 고치기', () => [body, [msg, h('button', { class: 'btn', onclick: done }, '저장')]], { watch, left: () => { if (Object.keys(NAMES).some(dirty) || files.dirty()) toast('저장하지 않고 닫았어요', '이어서 고치기', mount); } });
    function done() {
      const e = app.trip.events[id]; if (!e || !e.fly) return say('뺀 일정이에요. 다시 넣은 다음 고쳐주세요');
      for (const k of ['from', 'to', 'time']) if (!v(k)) { say(NAMES[k] + (k === 'time' ? '을' : '를') + ' 적어주세요'); return I[k].focus(); }
      const fch = files.collect(); if (!fch) return;
      const raw = app.raw.events[id], r = (raw ? 'ev/' : 'add/') + id, ch = {}, D = Object.keys(NAMES).filter(dirty);
      for (const k of D) {
        if (k === 'day' || k === 'time') ch[`${r}/${k}`] = raw && raw[k] === v(k) ? null : v(k);
        else if (k === 'note') ch[`${r}/note`] = raw ? (v(k) === (raw.note || '') ? null : v(k)) : v(k) || null;
        else if (k !== 'state') ch[`fly/${id}/${k}`] = SEG[k] ? (v(k) ? true : null) : v(k) || null;
        else {   // 할 일과 같은 상태면 할 일을 따라가고, 다르면 따로 적어둬요
          const t = e.todo && app.trip.todos[e.todo]; if (t && v(k) === '완료' && t.status !== '완료') ch[`todo/${e.todo}/status`] = '완료';
          ch[`fly/${id}/state`] = t && (v(k) === '완료' || v(k) === t.status) ? null : v(k);
        }
      }
      if (!Object.keys(ch).length && !Object.keys(fch).length) return close();
      if (Object.keys(ch).some(p => p.startsWith(r + '/'))) Object.assign(ch, { [r + '/by']: app.me || null, [r + '/at']: Date.now() });
      if (raw && (dirty('day') || dirty('time'))) ch[r + '/bookOk'] = L.merge(app.raw, app.store.preview(ch)).events[id].bookSig;   // 여기서 예약 상태를 직접 정하니 따로 묻지 않아요
      const d = v('day'); Edit.commit(app, id, { ...ch, ...fch }, rail ? '기차표를 바꿨어요' : '항공편을 바꿨어요'); setTimeout(() => !UI.isOpen() && Plan.show(id, d), 420);
    }
    mount();
  }
  window.Fly = { face, card, all, edit, word };
})();
