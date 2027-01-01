/* 날짜와 시간 계산. 화면과 무관한 순수 함수만 있어요. */
(function (root) {
  const MIN = 60000, EU = 120, KR = 540; // 여행지는 모두 서머타임 UTC+2, 한국은 UTC+9
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const dateAt = (now, off) => new Date(now + off * MIN).toISOString().slice(0, 10);
  const instant = (day, min) => Date.parse(day + 'T00:00:00Z') + (min - EU) * MIN;
  const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const isClock = t => /^\d\d:\d\d$/.test(t);

  function eventsOf(trip, day) {
    return Object.entries(trip.events).filter(([, e]) => e.day === day)
      .map(([id, e]) => ({ id, ...e })).sort((a, b) => a.min - b.min || (a.id < b.id ? -1 : 1));
  }
  function mealName(trip, e) {
    const f = trip.food.find(f => f.day === e.day && f.name === e.name && f.rank === '1순위');
    if (f) return f.meal;
    return e.min < 660 ? '아침' : e.min < 960 ? '점심' : '저녁';
  }
  const what = (trip, e) => e.kind === '밥집' ? mealName(trip, e) : e.kind;

  function leftText(mins) {
    if (mins <= 0) return '지금';
    const h = Math.floor(mins / 60), m = mins % 60;
    return (h ? h + '시간' : '') + (h && m ? ' ' : '') + (m ? m + '분' : '') + ' 뒤';
  }
  /* 지금 어떤 화면을 보여줄지: before(출발 전) / trip / after */
  function phase(trip, now) {
    const list = Object.keys(trip.days).sort(), first = list[0], last = list[list.length - 1];
    const kr = dateAt(now, KR), eu = dateAt(now, EU);
    if (kr < first) return { mode: 'before', today: kr, dday: gap(kr, first), first };
    const dep = (trip.days[first].must || '').match(/^(\d\d):(\d\d) 인천 출발/);
    if (dep && now < Date.parse(first + 'T' + dep[1] + ':' + dep[2] + ':00+09:00')) return { mode: 'before', today: kr, dday: 0, first };
    if (eu > last) return { mode: 'after' };
    return { mode: 'trip', day: eu < first ? first : eu };
  }
  function nextEvent(trip, day, now, done) {
    const minute = Math.floor(now / MIN) * MIN;
    const e = eventsOf(trip, day).find(e => !(done && done[e.id]) && instant(day, e.min) >= minute);
    if (!e) return null;
    return { event: e, clock: isClock(e.time), mins: Math.round((instant(day, e.min) - minute) / MIN) };
  }
  function urgent(trip, status) {
    return Object.entries(trip.todos).map(([id, t]) => ({ id, ...t, status: (status && status[id]) || t.status }))
      .filter(t => t.status !== '완료')
      .sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : +a.id.slice(1) - +b.id.slice(1));
  }
  function dueText(today, due) {
    const n = gap(today, due);
    return n > 0 ? n + '일 남았어요' : n === 0 ? '오늘까지예요' : -n + '일 지났어요';
  }
  /* 엑셀 원본(trip) 위에 둘이 고친 내용(live)을 덮어써요. 원본은 바뀌지 않아요. */
  function merge(trip, live) {
    live = live || {};
    const events = {}, removed = [], over = (base, ov) => Object.fromEntries(Object.entries(base || {}).map(([id, x]) => [id, { ...x, ...((ov || {})[id] || {}) }]));
    const all = { ...trip.events };
    for (const [id, a] of Object.entries(live.add || {})) if (a && a.day && a.time) all[id] = { ...a, added: true, min: toMin(a.time) };
    for (const [id, e] of Object.entries(all)) {
      const o = (live.ev || {})[id] || {}, x = { ...e };
      if (o.time && o.time !== e.time) { x.was = e.time; x.time = o.time; x.min = toMin(o.time); }
      if (o.hidden) removed.push({ id, ...x }); else events[id] = x;
    }
    const spend = Object.entries(live.spend || {}).filter(([, s]) => s && s.day && s.amt).map(([id, s]) => ({ id, ...s }))
      .sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : (b.ts || 0) - (a.ts || 0));
    return { ...trip, events, removed, spend, todos: over(trip.todos, live.todo), stays: over(trip.stays, live.stay), sos: over(trip.sos, live.sos), rates: { ...trip.rates, ...(live.rates || {}) } };
  }
  const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const won = (rates, s) => Math.round(s.amt * (+rates[s.cur] || 0));
  const sum = l => l.reduce((a, b) => a + b, 0);
  /* 엑셀 '오늘' 시트와 같은 계산: 1순위 식당 + 추천 교통비 */
  const expected = (trip, day) => sum(trip.food.filter(f => f.day === day && f.rank === '1순위').map(f => f.won || 0)) + sum(trip.moves.filter(m => m.day === day).map(m => +m.won || 0));
  const dueDate = t => md(t.due) + (t.basis === '예매 시작' ? '에 예매가 열려요' : '까지');
  const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
  const longDate = d => +d.slice(5, 7) + '월 ' + +d.slice(8, 10) + '일 ' + WD[new Date(d + 'T00:00:00Z').getUTCDay()] + '요일';
  const place = d => d.title.replace(/^\S+\s*\(.\)\s*/, '');
  root.Logic = { eventsOf, mealName, what, leftText, phase, nextEvent, urgent, dueText, md, longDate, place, isClock, instant, merge, won, sum, expected, dueDate, dateAt, EU, KR };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window === 'undefined' ? globalThis : window);
