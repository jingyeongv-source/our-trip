/* '경비' 화면 */
(function () {
  const { h, icon, sheet, close, toast, ask, choose, keypad, fold, opened } = UI, L = Logic;
  const won = n => n.toLocaleString('ko-KR') + '원';
  const unit = { EUR: s => '€' + s, CZK: s => s + ' 코루나', KRW: s => s + '원' };
  const amt = s => unit[s.cur]((+s.amt).toLocaleString('ko-KR'));
  const CURS = [['EUR', '유로'], ['CZK', '코루나'], ['KRW', '원']];
  const cityOf = (t, d) => t.days[d] ? t.days[d].city : t.cities[0];
  const where = (app, now) => { const p = L.phase(app.trip, now); return { p, day: p.day || L.dateAt(now, p.mode === 'before' ? L.KR : L.EU) }; };
  const pad = (app, o) => keypad({ ...o, curs: CURS, format: (s, c) => unit[c](s), sub: (v, c) => c === 'KRW' ? '' : +app.trip.rates[c] ? '약 ' + won(L.won(app.trip.rates, { amt: v, cur: c })) : '환율을 먼저 적어주세요' });
  const people = (app, o) => choose({ title: '누가 냈어요?', hint: o.hint, options: Object.entries(app.trip.members).map(([k, m]) => ({ value: k, label: m.name + (k === app.me ? ' (나)' : ''), on: o.on === k })), pick: o.pick });

  /* 어느 일정이나 예약의 비용인지 고르기. 고르면 그 예상 비용 대신 낸 돈으로 계산해요 */
  const planName = p => `${L.md(p.day)} ${p.name}`;
  function pickPlan(app, cat, on, next) {
    const paid = L.budget(app.trip).paidOf, l = app.trip.plans.filter(p => p.cat === L.catOf(cat)).sort((a, b) => (paid[a.key] != null) - (paid[b.key] != null)); if (!l.length) return next(null);
    choose({ title: '어느 일정이나 예약의 비용인가요?', hint: '고르면 예상 비용 대신 낸 돈으로 계산해요', options: [{ value: null, label: '고르지 않기', sub: '추가 비용으로 더해요', on: on === null }, ...l.map(p => ({ value: p.key, label: planName(p), sub: paid[p.key] != null ? '낸 돈 ' + won(paid[p.key]) : p.won != null ? '예상 ' + won(p.won) : '', on: on === p.key }))], pick: next });
  }
  function add(app, now, plan) {
    const { p, day } = where(app, now), t = app.trip;
    let lastCur = localStorage.getItem('trip-cur-' + day);
    pad(app, { title: plan ? planName(plan) : '얼마 썼어요?', cur: lastCur || (p.day ? t.days[p.day].cur : 'KRW'), save: (v, c) => {
      localStorage.setItem('trip-cur-' + day, c);
      const s = { amt: v, cur: c };
      const cats = f => plan ? f(plan.cat) : choose({ title: '어디에 썼어요?', hint: amt(s), options: t.cats.map(x => ({ value: x, label: x })), pick: f });
      cats(cat => (plan ? f => f(plan.key) : f => pickPlan(app, cat, undefined, f))(key =>
        people(app, { hint: `${cat} · ${amt(s)}`, pick: by =>
          ask({ title: '무엇을 샀어요?', hint: '안 적어도 돼요', placeholder: '예: 점심', cta: '저장하기', save: memo => {
            const id = Store.id(); app.set('spend/' + id, { day, cat, by, ...s, ts: Date.now(), ...(memo ? { memo } : {}), ...(key ? { for: key } : {}) }); close();
            toast(amt(s) + ' 적었어요', '되돌리기', () => app.set('spend/' + id, null));
          } }) })));
    } });
  }
  const nameOf = (t, s) => s.memo || (L.planOf(t, s) || {}).name || s.cat;
  const spendRow = (app, s, sub) => h('li', null, h('button', { class: 'ev todo', onclick: () => detail(app, s.id) }, h('span', { class: 'grow' }, h('b', null, nameOf(app.trip, s)), h('small', null, sub)), h('span', { class: 'end' }, h('b', null, amt(s)))));
  /* 둘이 합친 예상 금액. 전체 탭과 경비 탭이 같이 써요 */
  function budget(app, now, here) {
    const t = app.trip, b = L.budget(t), none = '아직 안 적었어요';
    const head = c => [h('span', { class: 'grow' }, h('b', null, c.cat)), h('span', { class: 'end' }, c.none ? h('span', { class: 'dim' }, none) : [h('b', { class: 'num2' }, won(c.total)), h('small', null, `낸 돈 ${won(c.paid)}`), h('small', null, '남은 예상 ' + (c.rest || !c.unknown ? won(c.rest) : none))])];
    const row = c => here ? h('details', { class: 'cost', 'data-cat': c.cat, open: opened.has('cost' + c.cat), ontoggle: e => e.target.open ? opened.add('cost' + c.cat) : opened.delete('cost' + c.cat) }, h('summary', null, head(c), icon('down')),
      h('ol', null, c.spends.map(s => spendRow(app, s, ['냈어요', L.md(s.day), (t.members[s.by] || {}).name].filter(Boolean).join(' · '))), c.open.map(p => h('li', null, h('button', { class: 'ev todo', 'aria-label': planName(p) + ' 예상 금액', onclick: () => plan(app, now, p.key) }, h('span', { class: 'grow' }, h('b', null, p.name), h('small', null, L.md(p.day))), h('span', { class: 'end dim' }, p.won != null ? '예상 ' + won(p.won) : none)))), !c.spends.length && !c.open.length && h('li', { class: 'dim nocost' }, none)))
      : h('button', { class: 'cost', 'data-cat': c.cat, onclick: () => show(app, c.cat) }, head(c), icon('right'));
    return h('section', { class: 'budget' }, h('h2', { class: 'label' }, '둘이 합친 예상 금액'), h('div', { class: 'group box' }, h('p', { class: 'num total' }, won(b.total)), b.out.length > 0 && h('p', { class: 'dim' }, b.out.join(', ') + ' 제외'),
      h('p', { class: 'pair' }, h('span', null, '낸 돈'), h('b', null, won(b.paid))), h('p', { class: 'pair' }, h('span', null, '앞으로 낼 돈'), h('b', null, won(b.rest)))), h('div', { class: 'group costs' }, b.cats.map(row)));
  }
  /* 아직 안 낸 비용 하나: 예상 금액과 근거를 보고 고치거나 낸 돈을 적어요 */
  function plan(app, now, key) {
    const path = 'est/' + L.estKey(key), again = () => plan(app, now, key);
    sheet('예상 금액', () => {
      const p = app.trip.plans.find(x => x.key === key); if (!p) return null;
      const e = p.est, edit = () => pad(app, { title: '둘이 합쳐 얼마쯤일까요?', value: e && e.amt, cur: e ? e.cur : 'EUR', cta: '저장하기', save: (v, c) => { app.set(path, { amt: v, cur: c, by: app.me }); again(); } });
      return [[h('p', { class: 'kind' }, `${p.cat} · ${L.md(p.day)}`), h('h2', null, p.name),
        h('p', { class: 'num total' }, p.won != null ? '예상 ' + won(p.won) : '아직 안 적었어요'),
        e && h('p', { class: 'how' }, `둘이 합쳐 ${amt(e)}` + (e.memo ? '\n' + e.memo : '\n직접 적은 예상이에요')),
        h('div', { class: 'two' }, h('button', { class: 'soft', onclick: edit }, p.won != null ? '예상 고치기' : '예상 적기'), e && h('button', { class: 'soft', onclick: () => { app.set(path, null); again(); } }, p.was != null ? '처음 예상으로' : '예상 지우기'))],
      h('button', { class: 'btn', onclick: () => add(app, now, p) }, '낸 돈 적기')];
    }, { live: true });
  }
  /* 전체 탭에서 항목을 누르면 경비 탭의 그 항목으로 */
  function show(app, cat) { opened.add('cost' + cat); app.go('money'); requestAnimationFrame(() => { const e = document.querySelector(`main details[data-cat="${cat}"]`); if (e) { e.scrollIntoView({ block: 'start' }); } }); }
  function detail(app, id) {
    sheet('쓴 돈', () => {
      const t = app.trip, s = t.spend.find(x => x.id === id); if (!s) return null;
      const set = (k, v) => app.set(`spend/${id}/${k}`, v), again = () => detail(app, id);
      const line = (k, v, f) => h('button', { onclick: f }, h('small', null, k), h('span', { class: 'grow end' }, v), icon('right'));
      return [[h('p', { class: 'kind' }, nameOf(t, s)), h('h2', null, amt(s)), s.cur !== 'KRW' && h('p', { class: 'how' }, '약 ' + won(L.won(t.rates, s))),
        h('div', { class: 'choices' },
          line('금액', '고치기', () => pad(app, { title: '얼마 썼어요?', value: s.amt, cur: s.cur, cta: '저장하기', save: (v, c) => { if (v !== s.amt) set('amt', v); if (c !== s.cur) set('cur', c); again(); } })),
          line('날짜', L.longDate(s.day), () => ask({ title: '언제 썼어요?', type: 'date', current: () => s.day, required: '날짜를 골라주세요', save: v => { set('day', v); again(); } })),
          line('분류', s.cat, () => choose({ title: '어디에 썼어요?', options: t.cats.map(x => ({ value: x, label: x, on: x === s.cat })), pick: v => { const p = s.for && t.plans.find(p => p.key === s.for); app.store.setMany({ [`spend/${id}/cat`]: v, ...(p && p.cat !== L.catOf(v) ? { [`spend/${id}/for`]: null } : {}) }); again(); } })),
          t.plans.some(p => p.cat === L.catOf(s.cat)) && line('어느 비용', L.planOf(t, s) ? planName(L.planOf(t, s)) : '안 골랐어요', () => pickPlan(app, s.cat, L.planOf(t, s) ? s.for : null, v => { set('for', v); again(); })),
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
        p.day && h('p', { class: 'sub' }, `예상 ${won(L.expected(t, day))} (식비, 교통비)`), p.day && h('p', { class: 'sub' }, `지금까지 모두 ${won(total)}`)),
      budget(app, now, true),
      t.spend.length > 0 && h('section', null, h('h2', { class: 'label' }, '누가 냈나요'), h('div', { class: 'group box' }, table(Object.entries(t.members).map(([k, m]) => [m.name, L.sum(t.spend.filter(s => s.by === k).map(W))])))),
      t.spend.length > 0 && h('section', null, h('h2', { class: 'label' }, '쓴 돈'), h('div', { class: 'cards' },
        days.map(d => fold('d' + d, d === day ? '오늘' : L.md(d), h('ol', null, t.spend.filter(s => s.day === d).map(s => spendRow(app, s, [nameOf(t, s) !== s.cat && s.cat, (t.members[s.by] || {}).name].filter(Boolean).join(' · ')))), won(L.sum(t.spend.filter(s => s.day === d).map(W))))),
        fold('bycity', '도시별로 보기', table(by(s => cityOf(t, (L.planOf(t, s) || s).day)))))),
      !t.spend.length && h('section', null, h('p', { class: 'rest' }, '아직 적은 돈이 없어요')),
      h('div', { class: 'cta' }, h('button', { class: 'btn', onclick: () => add(app, now) }, '쓴 돈 적기'))];
  };
  Money.won = won; Money.budget = budget; Money.enter = (app, now) => UI.opened.add('d' + where(app, now).day);
})();
