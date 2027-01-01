/* 날짜와 시간 계산. 화면과 무관한 순수 함수만 있어요. */
(function (root) {
  const MIN = 60000, EU = 120, KR = 540; // 여행지는 모두 서머타임 UTC+2, 한국은 UTC+9
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const dateAt = (now, off) => new Date(now + off * MIN).toISOString().slice(0, 10);
  const instant = (day, min) => Date.parse(day + 'T00:00:00Z') + (min - EU) * MIN;
  /* 일정이 시작하는 순간. 한국에서 하는 일정은 한국 시간으로 세요 */
  const at = (day, e) => instant(day, e.min) - ((e.off || EU) - EU) * MIN;
  const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const isClock = t => /^\d\d:\d\d$/.test(t);

  function eventsOf(trip, day) {
    return Object.entries(trip.events).filter(([, e]) => e.day === day)
      .map(([id, e]) => ({ id, ...e })).sort((a, b) => a.min - b.min || (a.id < b.id ? -1 : 1));
  }
  /* 아침에 출발하는 곳: 전날 밤에 묵은 호텔. 여행 첫날은 없어요 */
  const HOME = /호텔|숙소|체크인|체크아웃|짐 싸기/;
  /* 숙소와 관련된 일정이 어느 숙소 이야기인지. 숙소를 옮기는 날은 도착하기 전까지 전날 숙소, 그 뒤로는 새 숙소예요.
     역에 맡긴 짐은 숙소가 아니에요 */
  const INN = /호텔|숙소|체크인|체크아웃|짐 싸기|짐 맡기|짐 찾/, AT = /(호텔|숙소)에서/, LOCKER = /역에서 짐|보관소/;
  const isInn = e => !e.swap && (e.kind === '호텔' || (e.kind === '이동' ? INN.test(e.name) && !LOCKER.test(e.name) : AT.test(e.name)));
  function sideOf(l) {   // 일정마다 'am'(전날 숙소) 또는 'pm'(그날 밤 숙소)
    const last = l.map(e => isInn(e) && /체크아웃/.test(e.name)).lastIndexOf(true);
    const arrive = l.findIndex((e, i) => i > last && isInn(e) && e.kind !== '호텔' && /맡기|체크인/.test(e.name));
    const turn = arrive >= 0 ? arrive : last >= 0 ? last + 1 : 1;
    return l.map((e, i) => e.kind === '호텔' ? 'pm' : i < turn ? 'am' : 'pm');
  }
  function startOf(trip, day) { const prev = Object.keys(trip.days).sort().filter(d => d < day).pop(); return prev ? nightOf(trip, prev) : null; }
  /* 그날 밤 묵는 호텔 */
  function nightOf(trip, day) {
    const e = eventsOf(trip, day).filter(e => e.kind === '호텔').pop(), stay = trip.days[day].stay, s = trip.stays[stay], own = e && (e.added || e.swap || e.other);
    return e || s ? { id: 'start', name: e ? e.name : s.name, kind: '호텔', pos: e ? e.pos : s.pos || null, rough: e ? e.rough : s.rough, event: e && e.id, stay: own ? null : s && stay, moved: !!(own || e && e.far) } : null;
  }
  function mealName(trip, e) {
    const f = trip.food.find(f => f.day === e.day && f.name === e.name && f.rank === '1순위');
    if (f) return f.meal;
    return mealAt(e.min);
  }
  const mealAt = min => min < 660 ? '아침' : min < 960 ? '점심' : '저녁';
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
    const DEP = /(\d\d):(\d\d) 인천 출발/, dep = (trip.days[first].must || '').match(DEP) || (trip.days[first].must0 || '').match(DEP);
    const go = eventsOf(trip, first).find(e => e.fly && e.off === KR); if (go) { if (now < at(first, go)) return { mode: 'before', today: kr, dday: 0, first }; }
    else if (dep && now < Date.parse(first + 'T' + dep[1] + ':' + dep[2] + ':00+09:00')) return { mode: 'before', today: kr, dday: 0, first };
    const home = eventsOf(trip, last).find(e => e.landOf && e.off === KR);   // 한국에 내린 다음에는 한국 날짜로 세요
    if ((home && now >= at(last, home) ? kr : eu) > last) return { mode: 'after' };
    return { mode: 'trip', day: eu < first ? first : eu };
  }
  /* 지금 타고 있는 비행기. 밤새 나는 동안에도 어디로 가는지 보여줘요 */
  function flying(trip, day, now) {
    return eventsOf(trip, day).find(e => { const l = e.fly && !e.fly.rail && Object.entries(trip.events).find(([, x]) => x.landOf === e.id); return l && now >= at(day, e) && now < at(l[1].day, l[1]); }) || null;
  }
  /* 고친 시각은 휴대폰 시간대와 상관없이, 여행 중이면 여행지 시간, 아니면 한국 시간으로 적어요 */
  const stamp = (trip, ms) => { const s = new Date(ms + (phase(trip, ms).mode === 'trip' ? EU : KR) * MIN).toISOString(); return `${+s.slice(5, 7)}/${+s.slice(8, 10)} ${s.slice(11, 16)}`; };
  function nextEvent(trip, day, now, done) {
    const minute = Math.floor(now / MIN) * MIN;
    const e = eventsOf(trip, day).find(e => !(done && done[e.id]) && at(day, e) >= minute);
    if (!e) return null;
    return { event: e, clock: isClock(e.time), mins: Math.round((at(day, e) - minute) / MIN) };
  }
  /* 앱에서 추가한 할 일(todoAdd)을 원본에 더하고 일정과 이어요.
     after가 있으면 그 할 일을 끝낸 다음에 하는 일이라, 날짜도 그 일을 따라가요 */
  function withTodos(trip, live) {
    const add = Object.entries((live || {}).todoAdd || {}).filter(([id, t]) => t && t.name && t.day && !trip.todos[id]); if (!add.length) return trip;
    const todos = { ...trip.todos }, events = { ...trip.events }, now = id => ({ ...trip.todos[id], ...((live.todo || {})[id] || {}) });
    for (const [id, t] of add) {
      const b = t.after && trip.todos[t.after] && now(t.after); todos[id] = { status: '할 일', ...t, due: t.due || (b && b.due) || t.day, wait: !!b && b.status !== '완료' };
      const e = events[t.ev]; if (e && !e.todo) events[t.ev] = { ...e, todo: id, status: '할 일', ...(t.open ? { open: t.open } : {}), ...(t.url ? { openUrl: t.url } : {}) };
    }
    return { ...trip, todos, events };
  }
  /* 구글 드라이브 주소만 받아요. 같이 복사된 글이 있으면 주소만 꺼내요 */
  function driveUrl(text) {
    const s = String(text || '').trim(), m = s.match(/https?:\/\/\S+/i), t = m ? m[0] : /^(drive|docs)\.google\.com\//i.test(s) ? 'https://' + s.split(/\s/)[0] : '';
    let u; try { u = new URL(t); } catch { return ''; }
    if (!['drive.google.com', 'docs.google.com'].includes(u.hostname) || u.port || u.username || u.password || u.pathname.length < 2) return '';
    u.protocol = 'https:'; return u.href;
  }
  const filesOf = (live, owner) => Object.entries(((live || {}).files || {})[owner] || {}).filter(([, f]) => f && f.url && driveUrl(f.url)).map(([id, f]) => ({ ...f, id, name: f.name || '예약 파일', url: driveUrl(f.url) })).sort((a, b) => a.id < b.id ? -1 : 1);
  function urgent(trip, status) {
    return Object.entries(trip.todos).map(([id, t]) => ({ id, ...t, status: (status && status[id]) || t.status }))
      .filter(t => t.status !== '완료')
      .sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : !!a.wait - !!b.wait || +a.id.slice(1) - +b.id.slice(1));
  }
  function dueText(today, due) {
    const n = gap(today, due);
    return n > 0 ? n + '일 남았어요' : n === 0 ? '오늘까지예요' : -n + '일 지났어요';
  }
  /* 엑셀 원본(trip) 위에 둘이 고친 내용(live)을 덮어써요. 원본은 바뀌지 않아요.
     mod: 바뀐 칸 / swap: 다른 장소로 바뀜 / stale: 이동시간을 다시 봐야 함 / rebook: 예약도 바꿔야 함 */
  const FIELDS = ['day', 'time', 'kind', 'name', 'way', 'note'], KINDS = ['관광', '밥집', '호텔', '이동'], BOOKED = /^(할 일|확인 필요|완료)$/;
  const order = (a, b) => a.min - b.min || (a.id < b.id ? -1 : 1);
  const spot = p => p && isFinite(p.lat) && isFinite(p.lng) ? { lat: +p.lat, lng: +p.lng, ...(p.guess ? { guess: true } : {}) } : null;
  function before(events) {   // 날짜마다 바로 앞 일정
    const days = {}, out = {}; for (const [id, e] of Object.entries(events)) (days[e.day] ||= []).push({ id, ...e });
    for (const l of Object.values(days)) l.sort(order).forEach((e, i) => { out[e.id] = i ? l[i - 1].id : ''; });
    return out;
  }
  function merge(trip, live) {
    live = live || {}; trip = withTodos(trip, live);
    const events = {}, removed = [], over = (base, ov) => Object.fromEntries(Object.entries(base || {}).map(([id, x]) => [id, { ...x, ...((ov || {})[id] || {}) }]));
    const ok = { day: v => !!trip.days[v], time: v => isClock(v), kind: v => KINDS.includes(v), name: v => !!v, way: () => true, note: () => true };
    const all = [];
    for (const [id, a] of Object.entries(live.add || {})) if (a && a.name && ok.day(a.day) && isClock(a.time || '')) all.push([id, { ...a, pos: spot(a.pos), added: true, mod: {}, swap: false, min: toMin(a.time) }, a]);
    for (const [id, e] of Object.entries(trip.events)) {
      const o = (live.ev || {})[id] || {}, x = { ...e, mod: {}, swap: !!o.swap, by: o.by, at: o.at };
      for (const f of FIELDS) if (o[f] != null && o[f] !== (e[f] || '') && ok[f](o[f])) { x[f] = o[f]; x.mod[f] = true; }
      if (x.mod.time) x.min = toMin(x.time);
      x.pos = spot((live.map || {})[id]);
      if (o.pos != null) { x.pos = spot(o.pos); x.mod.pos = true; }
      if (x.swap) { x.mod.swap = true; for (const k of ['alt', 'altMap', 'map', 'status', 'open', 'openUrl']) delete x[k]; if (o.note == null) delete x.note; }
      if (x.swap || x.mod.day) delete x.bag;
      if (o.hidden) x.mod.hidden = true;
      if (Object.keys(x.mod).length) x.base = e;
      all.push([id, x, o]);
    }
    /* 숙소는 여러 밤을 묵으니, 한 밤에서 정한 이름과 위치를 나머지 밤에도 같이 써요 */
    const stays = over(trip.stays, live.stay);
    for (const [sid, s] of Object.entries(stays)) {
      const nights = all.filter(([, x, o]) => !x.added && !o.hidden && !x.mod.day && x.kind === '호텔' && trip.days[x.day].stay === sid); if (!nights.length) continue;
      const src = nights.filter(([, x]) => x.mod.name || x.swap || x.mod.pos).sort((a, b) => (b[1].at || 0) - (a[1].at || 0))[0], raw = trip.events[nights[0][0]], open = /미정/.test(raw.name);   // open: 엑셀에서 아직 안 정한 숙소
      const was = spot((live.map || {})[nights[0][0]]), named = src && (src[1].mod.name || src[1].swap), name = named ? src[1].name : open && s.addr ? s.name : null, swap = !!src && src[1].swap && !open, pos = src && src[1].pos;
      const far = !!(pos && !pos.guess && was && Math.hypot((pos.lat - was.lat) * 111, (pos.lng - was.lng) * 111 * Math.cos(was.lat * Math.PI / 180)) > .3);
      s.night = src ? src[0] : nights[0][0]; if (name) { s.name = name; if (open) delete s.memo; } s.guess = !(pos || was) || !!(pos || was).guess; s.label = name || (open ? '숙소 미정' : s.name);
      if (swap && !((live.stay || {})[sid] || {}).addr) { delete s.addr; delete s.tel; delete s.memo; }   // 다른 숙소로 바꿨으면 예전 주소는 보여주지 않아요
      for (const n of nights) {
        const x = n[1], base = trip.events[n[0]]; x.far = far;
        if (name) x.name = name;
        if (src && n !== src) { x.pos = pos ? { ...pos } : null; if (swap) { x.other = true; delete x.map; delete x.altMap; delete x.alt; } }
        if (open && name) { x.swap = false; for (const k of ['status', 'open', 'openUrl']) if (base[k]) x[k] = base[k]; if ((n[2].note || base.note) === base.note) delete x.note; }   // 정했어도 예약은 아직일 수 있어요
      }
    }
    for (const [id, x, o] of all) {
      x.key = id + (x.mod.day ? '@' + x.day : '') + (x.added || x.swap || x.far || x.other ? '@' + (x.pos ? x.pos.lat.toFixed(4) + ',' + x.pos.lng.toFixed(4) : x.name) : '');
      x.bookSig = o.hidden ? 'hidden' : [x.day, x.time, x.key].join('|');
      x.rebook = !x.added && !!(x.todo || BOOKED.test(x.base && x.base.status || '')) && !!(x.mod.hidden || x.mod.day || x.mod.time || x.swap) && o.bookOk !== x.bookSig;
      if (o.hidden) removed.push({ id, ...x }); else events[id] = x;
    }
    // 앞 일정이나 장소가 처음과 달라지면 적혀 있던 이동시간과 요금은 숨겨요
    const was = before(trip.events), now = before(events), lost = {};
    for (const [id, x, o] of all) if (!o.hidden) {
      x.prev = now[id]; x.sig = (x.prev ? events[x.prev].key : '-') + '>' + x.key;
      const mine = x.added ? !!x.way : o.way != null;
      // 시간이나 메모만 바꾸면 그대로 두고, 앞 일정이나 장소가 달라진 구간만 다시 확인해요
      x.stale = mine ? (o.wayFor != null ? o.wayFor !== x.sig : o.way !== '') : x.sig !== (was[id] || '-') + '>' + id;
      x.oldWay = x.way || ''; x.seg = x.sig;
    }
    const far = (x, s) => { x.stale = true; x.seg = x.sig + '#' + (s.pos ? s.pos.lat.toFixed(4) + ',' + s.pos.lng.toFixed(4) : s.name); };
    // 묵는 호텔을 바꾸면 다음 날 첫 일정까지의 이동시간도 다시 봐야 해요
    for (const d of Object.keys(trip.days)) {
      const s = startOf({ days: trip.days, stays: trip.stays, events }, d), f = s && s.moved && eventsOf({ events }, d)[0], x = f && events[f.id];
      if (x && !x.added && !x.mod.way) far(x, s);
    }
    // 같은 숙소가 여러 날이면 한 번 넣은 위치를 같이 써요
    for (const x of Object.values(events)) if (x.kind === '호텔' && !x.pos && !x.swap && !x.added) { const y = Object.values(events).find(y => y.kind === '호텔' && y.pos && !y.swap && y.name === x.name); if (y) x.pos = { ...y.pos }; }
    // 숙소마다 위치 하나. 아직 없으면 처음 도착한 역(없으면 그 앞 일정)을 대략 위치로 써요. 지도에 보여줄 때만 쓰고 길찾기에는 쓰지 않아요
    for (const [sid, s] of Object.entries(stays)) {
      const ids = Object.keys(trip.events).filter(i => trip.events[i].kind === '호텔' && trip.days[trip.events[i].day].stay === sid), mine = ids.map(i => events[i]).filter(x => x && !x.mod.day);
      const p = (mine.find(x => x.pos) || {}).pos || !mine.length && ids.map(i => spot((live.map || {})[i])).find(Boolean); if (p) { s.pos = { ...p }; continue; }
      const d = Object.keys(trip.days).sort().find(d => trip.days[d].stay === sid); if (!d) continue;
      const l = eventsOf({ events }, d), k = l.findIndex(e => e.kind === '호텔' || isInn(e) && /체크인|맡기/.test(e.name)), b = l.slice(0, k < 0 ? l.length : k).filter(e => e.pos), q = b.filter(e => e.kind === '이동').pop() || b.pop() || l.find(e => e.pos);
      if (q) { s.rough = { lat: q.pos.lat, lng: q.pos.lng, guess: true }; for (const x of mine) x.rough = s.rough; }
    }
    // 위치가 따로 없는 호텔 일정(짐 싸기, 휴식, 체크인)은 그날 호텔에서 해요
    for (const d of Object.keys(trip.days)) {
      const T = { days: trip.days, stays: trip.stays, events }, am = startOf(T, d), l = eventsOf(T, d), pm = nightOf(T, d), side = sideOf(l), ds = Object.keys(trip.days).sort(), before1 = ds[ds.indexOf(d) - 1];
      const sid = { am: before1 && trip.days[before1].stay, pm: trip.days[d].stay }; if (!sid.am) sid.am = sid.pm; if (!sid.pm) sid.pm = sid.am;
      l.forEach((e, i) => {
        const x = events[e.id], id = sid[side[i]], s = stays[id]; if (!s || e.added && e.kind === '호텔') return;
        if (isInn(e)) x.inn = id; else if (!i && e.kind === '이동' && !e.swap && before1) { x.inn = sid.am; x.leave = true; }
        for (const k of [sid.am, sid.pm]) { const o = k && (trip.stays[k] || {}).name; if (o && x.way && !x.mod.way && !x.added && stays[k].label && stays[k].label !== o) x.way = x.way.split(o).join(stays[k].label); }
      });
      l.forEach((e, i) => { if (!e.pos && !e.swap && e.kind !== '호텔' && HOME.test(e.name)) { const p = side[i] === 'am' ? am || pm : pm || am; if (p) events[e.id].home = p; } });
      // 숙소가 처음 위치에서 멀어졌으면, 숙소에 들렀다 나오는 이동시간도 다시 봐야 해요
      l.forEach((e, i) => { const h = events[e.id].home; if (h && h.moved) for (const y of [l[i], l[i + 1]]) { const x = y && events[y.id]; if (x && !x.added && !x.mod.way && (x.way || x !== events[e.id])) far(x, h); } });
    }
    // '그대로 쓰기'를 누른 구간은 또 달라지기 전까지 안내하지 않아요
    // 비행기에서 내리는 일정은 비행기가 곧 가는 법이라 이동시간을 묻지 않아요
    const landed = x => { const f = (live.fly || {})[x.prev]; return !!f && !x.way && !f.plus && f.arr === x.time && /도착/.test(x.name); };
    for (const [, x, o] of all) if (!o.hidden) { if (x.stale && (o.wayOk === x.seg || landed(x))) x.stale = false; if (x.stale) delete x.way; x.ride = !x.stale && o.ride && o.way != null ? o.ride : null; }
    const food = trip.food.map(f => {
      if (f.rank !== '1순위') return f; const r = Object.entries(trip.events).find(([, e]) => e.day === f.day && e.name === f.name); if (!r) return f;
      const x = events[r[0]]; if (!x || x.swap) return null;
      return { ...f, day: x.day, name: x.name, ...(x.mod.time ? { meal: mealAt(x.min) } : {}) };
    }).filter(Boolean);
    const moves = trip.moves.filter(m => {
      const r = Object.entries(trip.events).find(([, e]) => e.day === m.day && e.map && e.map === m.map) || Object.entries(trip.events).find(([, e]) => e.day === m.day && e.time === m.time); if (!r) return true;
      const x = events[r[0]]; if (x && !x.stale && !x.mod.way) return true; if (!x || !x.ride) lost[m.day] = true; return false;
    });
    const rates = { ...trip.rates, ...(live.rates || {}) };   // 직접 적은 2인 요금도 예상 교통비에 넣어요
    for (const x of Object.values(events)) if (x.ride && x.ride.amt) moves.push({ day: x.day, pick: x.ride.mode, won: Math.round(x.ride.amt * (+rates[x.ride.cur] || 0)) });
    /* 예상 비용 목록. key로 경비와 이어요. won이 null이면 금액을 모르는 예약이에요 */
    const plans = [], evs = Object.entries(trip.events), todos = over(trip.todos, live.todo), B = trip.rates || {};
    const scale = (w, n) => { if (!(+n > 0)) return w; const c = Math.abs(w / n - B.CZK) < Math.abs(w / n - B.EUR) ? 'CZK' : 'EUR', k = (+rates[c] || 0) / (+B[c] || 1); return k === 1 ? w : Math.round(w * k); };   // 환율을 고치면 예상 비용도 같이 바뀌어요
    for (const f of trip.food) if (f.rank === '1순위' && f.won) {
      const r = evs.find(([, e]) => e.day === f.day && e.name === f.name), x = r ? events[r[0]] : f; if (!x || x.swap) continue;
      plans.push({ key: '식비:' + (r ? r[0] : f.day + f.name), ev: r && r[0], cat: '식비', day: x.day, min: x.min || 0, name: x.name, won: scale(f.won, f.price) });
    }
    const way = {};
    for (const m of trip.moves) { const r = evs.find(([, e]) => e.day === m.day && e.map && e.map === m.map) || evs.find(([, e]) => e.day === m.day && e.time === m.time); if (r && +m.won) way[r[0]] = { won: (way[r[0]] || { won: 0 }).won + scale(+m.won, m.fare), pick: m.pick }; }
    for (const [id, x] of Object.entries(events)) {
      const w = !x.swap && way[id], ride = x.ride, fee = ride && ride.amt ? Math.round(ride.amt * (+rates[ride.cur] || 0)) : 0, put = (key, name, won) => won && plans.push({ key: '교통:' + key, ev: id, cat: '교통', day: x.day, min: x.min, name, won });
      // 표를 사는 기차는 표 값과 역까지 가는 비용이 따로예요. 가는 법만 바꿔도 표 값은 남아요
      if (w && x.todo && (todos[x.todo] || {}).kind === '기차') { const own = fee && ride.mode === '기차'; put(x.todo, todos[x.todo].name, own ? fee : w.won); if (fee && !own) put(id, `${x.name} · ${ride.mode}`, fee); }
      else put(id, `${x.name} · ${ride ? ride.mode : w ? w.pick : ''}`, ride ? fee : w ? w.won : 0);
    }
    for (const [id, t] of Object.entries(todos)) {
      const cat = { 항공: '항공', 숙소: '숙소', 입장권: '입장권', 기차: '교통' }[t.kind]; if (!cat) continue;
      const mine = Object.entries(events).filter(([, e]) => e.todo === id && !e.swap), had = evs.some(([, e]) => e.todo === id); if (had && !mine.length && t.status !== '완료') continue;
      const p = plans.find(p => p.cat === cat && mine.some(([k]) => k === p.ev)); if (p && cat === '교통') continue;
      plans.push({ key: cat + ':' + id, cat, day: mine.length ? mine[0][1].day : t.day, min: mine.length ? mine[0][1].min : 0, name: t.name, won: null });
    }
    // 직접 적은 예상 금액(2인)이 있으면 그걸 써요
    for (const p of plans) { const e = (live.est || {})[estKey(p.key)]; if (e && +e.amt > 0) { p.was = p.won; p.est = e; p.won = Math.round(won(rates, e)); } }
    plans.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.min - b.min);
    const days = over(trip.days, live.day), check = {};
    for (const [id, e] of Object.entries(trip.events)) { const x = events[id]; if ((!x || x.mod.day || x.mod.time || x.swap) && related(trip.days[e.day].must, e) && !((live.day || {})[e.day] || {}).must) check[e.day] = true; }
    for (const d of Object.keys(days)) days[d].must0 = trip.days[d].must;
    const spend = Object.entries(live.spend || {}).filter(([, s]) => s && s.day && s.amt).map(([id, s]) => ({ id, ...s }))
      .sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : (b.ts || 0) - (a.ts || 0));
    // 꼭 하기와 주의. 메모와 따로 저장하고, 다른 장소로 바꾼 일정에는 예전 장소 것을 보여주지 않아요
    for (const [id, x] of Object.entries(events)) { const t = (live.tips || {})[id]; if (t && (t.todo || t.care) && !(x.swap && t.of !== x.name)) x.tip = { todo: t.todo || '', care: t.care || '', did: (live.did || {})[id] || null }; }
    // 여기서 할 것 목록. 다른 장소로 바꾼 일정에는 예전 장소 것을 보여주지 않아요
    for (const [id, x] of Object.entries(events)) { const l = Object.entries((live.spots || {})[id] || {}).filter(([, s]) => s && s.n && s.k && !(x.swap && s.of !== x.name)).map(([k, s]) => ({ ...s, id: k })).sort((a, b) => (a.o || 0) - (b.o || 0)); if (l.length) x.spots = l; }
    // 예약 파일 링크. 숙소의 파일은 숙소에 처음 가는 일정, 체크인, 호텔 카드에도 보여줘요
    for (const [id, x] of [...Object.entries(events), ...removed.map(x => [x.id, x])]) { const l = filesOf(live, id); if (l.length) x.files = l; }
    for (const [id, s] of Object.entries(stays)) {
      const l = filesOf(live, id), ds = Object.keys(trip.days).sort(); if (!l.length) continue; s.files = l;
      const first = eventsOf({ events }, ds.find(d => trip.days[d].stay === id)).find(e => e.inn === id && !e.leave);
      for (const [k, e] of Object.entries(events)) if (e.inn === id && !e.leave && (e.kind === '호텔' || /체크인/.test(e.name) || first && first.id === k)) e.innFiles = l;
    }
    // 항공편. 이름은 도시와 시간에서 만들고, 마지막 비행기가 여행이 끝난 다음 날 내리면 그날도 보여줘요
    const HOMELAND = /인천|김포|서울|부산|김해|제주/;
    for (const [id, x] of Object.entries(events)) {
      const f = (live.fly || {})[id]; if (!f || !f.from || !f.to || x.swap) continue;
      const arr = isClock(f.arr || '') ? f.arr : '', todo = x.todo && todos[x.todo], land = new Date(Date.parse(x.day) + (f.plus ? 864e5 : 0)).toISOString().slice(0, 10);
      x.fly = { ...f, arr, land, state: f.state || (todo ? todo.status : x.status) || '할 일' }; if (HOMELAND.test(f.from)) x.off = KR;
      x.name = `${f.rail ? '기차' : '✈'} ${f.from} → ${[land !== x.day && arr && md(land), arr, f.to].filter(Boolean).join(' ')}${f.temp ? ' (임시 시간)' : ''}`;
      if (arr && !trip.days[land] && land > Object.keys(trip.days).sort().pop()) {
        days[land] = days[land] || { title: `${md(land)} (${WD[new Date(land + 'T00:00:00Z').getUTCDay()]}) ${f.to} 도착`, city: f.to, cur: HOMELAND.test(f.to) ? 'KRW' : 'EUR', land: true };
        events['land-' + id] = { day: land, time: arr, min: toMin(arr), kind: '이동', name: f.to + ' 도착', mod: {}, swap: false, landOf: id, ...(HOMELAND.test(f.to) ? { off: KR } : {}) };
      }
    }
    const members = Object.fromEntries(Object.entries(trip.members || {}).map(([k, m]) => [k, { ...m, name: (live.names || {})[k] || m.name }]));
    return { ...trip, members, plans, days, events, removed, food, moves, lost, check, spend, pack: { ...trip.pack, ...(live.packAdd || {}) }, todos, stays, sos: over(trip.sos, live.sos), rates };
  }
  /* '꼭 지킬 시간'에 나오는 일정인지 */
  function related(must, e) {
    const text = [e.time, e.name, e.way, e.note].join(' '), words = e.name.split(/[\s,·→()]+/).filter(w => w.length > 1);
    return String(must || '').split(/, /).some(s => { const m = s.match(/\d\d:\d\d/); return m ? text.includes(m[0]) : words.some(w => s.includes(w)); });
  }
  /* 시간이 겹칠 수 있는 일정. 끝나는 시간이 따로 적혀 있으면 그 시간, 없으면 30분으로 봐요 */
  function clash(trip, id) {
    const end = e => { const m = [...`${e.name} `.matchAll(/→ (\d\d:\d\d)/g), ...(e.mod.time || e.mod.day ? [] : String(e.note || '').matchAll(/(\d\d:\d\d)(?:쯤)? 출발/g))].map(x => toMin(x[1])); return Math.max(e.min + (isClock(e.time) ? 30 : 0), ...m); };
    const x = trip.events[id], l = eventsOf(trip, x.day), i = l.findIndex(e => e.id === id), out = [];
    const a = l.slice(0, i).reverse().find(e => end(e) > x.min); if (a) out.push(['앞', a]);
    if (l[i + 1] && end(l[i]) > l[i + 1].min) out.push(['다음', l[i + 1]]);
    return out;
  }
  const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const won = (rates, s) => Math.round(s.amt * (+rates[s.cur] || 0));
  const sum = l => l.reduce((a, b) => a + b, 0);
  /* 총 예상 금액 = 낸 돈 + 아직 안 낸 예상 비용. 예상 비용과 이어진 경비가 있으면 그 예상은 빼요 */
  /* 같이 가는 사람 이름에 '이/가'를 붙여요 */
  const mate = (trip, me) => { const r = Object.entries((trip || {}).members || {}).find(([k]) => k !== me), n = me && r && r[1].name || '상대방', c = n.charCodeAt(n.length - 1) - 0xAC00; return n + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
  /* 그 일정이 있는 도시. 도시를 옮기는 날, 떠나기 전이면 전날 도시예요 */
  function cityOf(trip, e) {
    const ds = Object.keys(trip.days).sort(), b = trip.days[ds[ds.indexOf(e.day) - 1]], c = trip.days[e.day].city; if (!b || b.city === c) return c;
    const l = eventsOf(trip, e.day), go = l.findIndex(x => x.kind === '이동' && /✈|기차/.test(x.name)); return l.findIndex(x => x.id === e.id) < go ? b.city : c;
  }
  /* 식당 이름인 밥집 일정. 장소만 적은 끼니(○○에서)는 빼요 */
  const isDiner = e => e.kind === '밥집' && !/에서 /.test(e.name);
  const estKey = k => k.replace(/[.#$\[\]/]/g, ' ');
  const CATS = ['항공', '숙소', '교통', '입장권', '식비', '기타'], catOf = c => CATS.includes(c) ? c : '기타';
  const planOf = (trip, s) => s.for && trip.plans.find(p => p.key === s.for && p.cat === catOf(s.cat));
  function budget(trip) {
    const paid = {}; for (const s of trip.spend) { const p = planOf(trip, s); if (p) paid[p.key] = (paid[p.key] || 0) + won(trip.rates, s); }
    const cats = CATS.map(cat => {
      const spends = trip.spend.filter(s => catOf(s.cat) === cat), open = trip.plans.filter(p => p.cat === cat && paid[p.key] == null), p = sum(spends.map(s => won(trip.rates, s))), rest = sum(open.map(x => x.won || 0));
      return { cat, paid: p, rest, total: p + rest, spends, open, unknown: open.filter(x => x.won == null).length, none: !spends.length && !open.some(x => x.won != null) };
    });
    const out = cats.filter(c => c.cat !== '기타').map(c => c.none ? c.cat : c.unknown ? `안 적은 ${c.cat}` : '').filter(Boolean);
    return { cats, paidOf: paid, paid: sum(cats.map(c => c.paid)), rest: sum(cats.map(c => c.rest)), total: sum(cats.map(c => c.total)), out };
  }
  /* 그날의 예상 비용. 다른 날 미리 낸 것은 빼요 */
  const expected = (trip, day) => trip.plans ? sum(trip.plans.filter(p => p.day === day && /식비|교통/.test(p.cat) && !trip.spend.some(s => s.day !== day && planOf(trip, s) === p)).map(p => p.won || 0)) : sum(trip.food.filter(f => f.day === day && f.rank === '1순위').map(f => f.won || 0)) + sum(trip.moves.filter(m => m.day === day).map(m => +m.won || 0));
  const dueDate = t => t.after ? t.wait ? t.waitText || '앞의 일을 끝낸 다음에' : '이제 할 수 있어요' : md(t.due) + (t.basis === '예매 시작' ? '에 예매가 열려요' : '까지');
  const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
  const longDate = d => +d.slice(5, 7) + '월 ' + +d.slice(8, 10) + '일 ' + WD[new Date(d + 'T00:00:00Z').getUTCDay()] + '요일';
  const place = d => d.title.replace(/^\S+\s*\(.\)\s*/, '');
  /* 카드에 보여줄 숙소 이름. 제목이 이미 숙소 이름이면 비워요 */
  const innName = (trip, e) => { const s = e.inn && trip.stays[e.inn]; if (!s) return ''; const n = s.label || s.name; return e.leave ? n + '에서 출발' : e.name.startsWith(n) ? '' : n; };
  root.Logic = { at, flying, stamp, driveUrl, filesOf, withTodos, cityOf, isDiner, mate, estKey, budget, planOf, catOf, innName, eventsOf, startOf, mealName, what, leftText, phase, nextEvent, urgent, dueText, md, longDate, place, isClock, instant, merge, related, clash, BOOKED, won, sum, expected, dueDate, dateAt, EU, KR };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window === 'undefined' ? globalThis : window);
