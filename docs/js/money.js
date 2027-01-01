/* '경비' 화면 */
(function () {
  const { h, icon, sheet, close, toast, ask, choose, keypad, fold } = UI, L = Logic;
  const won = n => n.toLocaleString('ko-KR') + '원';
  const unit = { EUR: s => '€' + s, CZK: s => s + ' 코루나', KRW: s => s + '원' };
  const amt = s => unit[s.cur]((+s.amt).toLocaleString('ko-KR'));
  const CURS = [['EUR', '유로'], ['CZK', '코루나'], ['KRW', '원']];
  const cityOf = (t, d) => t.days[d] ? t.days[d].city : t.cities[0];
  const where = (app, now) => { const p = L.phase(app.trip, now); return { p, day: p.day || L.dateAt(now, p.mode === 'before' ? L.KR : L.EU) }; };
  const pad = (app, o) => keypad({ ...o, curs: CURS, format: (s, c) => unit[c](s), sub: (v, c) => c === 'KRW' ? '' : +app.trip.rates[c] ? '약 ' + won(L.won(app.trip.rates, { amt: v, cur: c })) : '환율을 먼저 적어주세요' });
  const people = (app, o) => choose({ title: '누가 냈어요?', hint: o.hint, options: Object.entries(app.trip.members).map(([k, m]) => ({ value: k, label: m.name + (k === app.me ? ' (나)' : ''), on: o.on === k })), pick: o.pick });

  function add(app, now) {
    const { p, day } = where(app, now), t = app.trip;
    let lastCur = localStorage.getItem('trip-cur-' + day);
    pad(app, { title: '얼마 썼어요?', cur: lastCur || (p.day ? t.days[p.day].cur : 'KRW'), save: (v, c) => {
      localStorage.setItem('trip-cur-' + day, c);
      const s = { amt: v, cur: c };
      choose({ title: '어디에 썼어요?', hint: amt(s), options: t.cats.map(x => ({ value: x, label: x })), pick: cat =>
        people(app, { hint: `${cat} · ${amt(s)}`, pick: by =>
          ask({ title: '무엇을 샀어요?', hint: '안 적어도 돼요', placeholder: '예: 점심', cta: '저장하기', save: memo => {
            const id = Store.id(); app.set('spend/' + id, { day, cat, by, ...s, ts: Date.now(), ...(memo ? { memo } : {}) }); close();
            toast(amt(s) + ' 적었어요', '되돌리기', () => app.set('spend/' + id, null));
          } }) }) });
    } });
  }
  function detail(app, id) {
    sheet('쓴 돈', () => {
      const t = app.trip, s = t.spend.find(x => x.id === id); if (!s) return null;
      const set = (k, v) => app.set(`spend/${id}/${k}`, v), again = () => detail(app, id);
      const line = (k, v, f) => h('button', { onclick: f }, h('small', null, k), h('span', { class: 'grow end' }, v), icon('right'));
      return [[h('p', { class: 'kind' }, s.memo || s.cat), h('h2', null, amt(s)), s.cur !== 'KRW' && h('p', { class: 'how' }, '약 ' + won(L.won(t.rates, s))),
        h('div', { class: 'choices' },
          line('금액', '고치기', () => pad(app, { title: '얼마 썼어요?', value: s.amt, cur: s.cur, cta: '저장하기', save: (v, c) => { if (v !== s.amt) set('amt', v); if (c !== s.cur) set('cur', c); again(); } })),
          line('날짜', L.longDate(s.day), () => ask({ title: '언제 썼어요?', type: 'date', current: () => s.day, required: '날짜를 골라주세요', save: v => { set('day', v); again(); } })),
          line('분류', s.cat, () => choose({ title: '어디에 썼어요?', options: t.cats.map(x => ({ value: x, label: x, on: x === s.cat })), pick: v => { set('cat', v); again(); } })),
          line('낸 사람', (t.members[s.by] || {}).name || '-', () => people(app, { on: s.by, pick: v => { set('by', v); again(); } })),
          line('내용', s.memo || '적기', () => ask({ title: '무엇을 샀어요?', current: () => (app.trip.spend.find(x => x.id === id) || {}).memo, save: v => { set('memo', v || null); again(); } })))],
      h('button', { class: 'btn plain', onclick: () => { const keep = { ...s }; delete keep.id; app.set('spend/' + id, null); close(); toast('지웠어요', '되돌리기', () => app.set('spend/' + id, keep)); } }, '지우기')];
    }, { live: true });
  }
  window.Money = function (app, now) {
    const t = app.trip, { p, day } = where(app, now), W = s => L.won(t.rates, s), total = L.sum(t.spend.map(W)), mine = t.spend.filter(s => s.day === day);
    const by = f => { const o = {}; t.spend.forEach(s => { const k = f(s); o[k] = (o[k] || 0) + W(s); }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
    const table = l => l.map(([k, v]) => h('p', { class: 'pair' }, h('span', null, k), h('b', null, won(v))));
    const days = [...new Set(t.spend.map(s => s.day))];
    return [
      h('section', { class: 'hero' }, h('p', { class: 'over' }, p.day ? '오늘 쓴 돈' : '지금까지 쓴 돈'),
        h('h1', { class: 'num' }, won(p.day ? L.sum(mine.map(W)) : total)),
        p.day && h('p', { class: 'sub' }, `예상 ${won(L.expected(t, day))} (식비, 교통비)` + (t.lost[day] ? '. 바꾼 일정의 교통비는 뺐어요' : '')), p.day && h('p', { class: 'sub' }, `지금까지 모두 ${won(total)}`)),
      t.spend.length > 0 && h('section', null, h('h2', { class: 'label' }, '누가 냈나요'), h('div', { class: 'group box' }, table(Object.entries(t.members).map(([k, m]) => [m.name, L.sum(t.spend.filter(s => s.by === k).map(W))])))),
      t.spend.length > 0 && h('section', null, h('h2', { class: 'label' }, '쓴 돈'), h('div', { class: 'cards' },
        days.map(d => fold('d' + d, d === day ? '오늘' : L.md(d), h('ol', null, t.spend.filter(s => s.day === d).map(s => h('li', null, h('button', { class: 'ev todo', onclick: () => detail(app, s.id) },
          h('span', { class: 'grow' }, h('b', null, s.memo || s.cat), h('small', null, `${s.memo ? s.cat + ' · ' : ''}${(t.members[s.by] || {}).name || ''}`)), h('span', { class: 'end' }, h('b', null, amt(s)))))))
          , won(L.sum(t.spend.filter(s => s.day === d).map(W))))),
        fold('bycat', '분류별로 보기', table(by(s => s.cat))), fold('bycity', '도시별로 보기', table(by(s => cityOf(t, s.day)))))),
      !t.spend.length && h('section', null, h('p', { class: 'rest' }, '아직 적은 돈이 없어요')),
      h('div', { class: 'cta' }, h('button', { class: 'btn', onclick: () => add(app, now) }, '쓴 돈 적기'))];
  };
  Money.won = won; Money.enter = (app, now) => UI.opened.add('d' + where(app, now).day);
})();
