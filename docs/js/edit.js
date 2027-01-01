/* 일정 고치기. 원래 일정은 그대로 두고 바뀐 칸만 따로 저장해요 */
(function () {
  const { h, icon, sheet, close, toast, ask, choose } = UI, L = Logic;
  const KINDS = ['관광', '밥집', '호텔', '이동'], NAMES = { day: '날짜', time: '시간', name: '이름', kind: '구분', pos: '위치', way: '가는 법', note: '메모' };
  const CELLS = ['day', 'time', 'kind', 'name', 'way', 'wayFor', 'wayOk', 'ride', 'note', 'pos', 'swap', 'hidden', 'bookOk', 'by', 'at'];
  const get = (o, p) => { const v = p.split('/').reduce((a, k) => a == null ? a : a[k], o); return v === undefined ? null : v; };
  const flat = v => v && typeof v === 'object' ? JSON.stringify(Object.keys(v).sort().filter(k => v[k] != null).map(k => [k, flat(v[k])])) : JSON.stringify(v == null ? null : v);
  const same = (a, b) => flat(a) === flat(b), at2 = n => String(n).padStart(2, '0');
  const root = (app, id) => (app.raw.events[id] ? 'ev/' : 'add/') + id;
  const stamp = (app, r) => ({ [r + '/by']: app.me || null, [r + '/at']: Date.now() });
  const find = (t, id) => t.events[id] || t.removed.find(x => x.id === id);

  function who(app, x) {
    if (!x || !x.at) return '';
    const d = new Date(x.at), m = app.trip.members && app.trip.members[x.by];
    return [m && m.name, `${d.getMonth() + 1}/${d.getDate()} ${at2(d.getHours())}:${at2(d.getMinutes())}`].filter(Boolean).join(' · ');
  }

  /* 저장하고, 되돌릴 수 있게 전 값을 기억해요. 그 사이 상대방이 바꾼 칸은 되돌리지 않아요 */
  function save(app, ch) {
    const old = Object.fromEntries(Object.keys(ch).map(p => [p, get(app.store.live, p)]));
    app.store.setMany(ch);
    return () => {
      const back = Object.fromEntries(Object.keys(ch).filter(p => same(get(app.store.live, p), ch[p])).map(p => [p, old[p]]));
      if (!Object.keys(back).some(p => !/\/(by|at)$/.test(p))) return toast(`그 사이 ${L.mate(app.trip, app.me)} 바꿔서 그대로 뒀어요`);
      app.store.setMany(back); toast('되돌렸어요');
    };
  }
  /* 저장한 뒤 같이 확인할 것 */
  function checks(app, was, id) {
    const t = app.trip, x = find(was, id), y = t.events[id], out = [], moved = x && y && (x.day !== y.day || x.time !== y.time || x.swap !== y.swap || (y.swap && !same(x.pos, y.pos)));
    const raw = app.raw.events[id];
    if (x && raw && !(y && y.fly) && (raw.todo || L.BOOKED.test(raw.status || '')) && (!y || moved)) out.push({ t: '예약도 바꿔야 해요', d: '예약번호는 지우지 않고 그대로 뒀어요' });
    if (x && (!y || moved)) for (const d of new Set([x.day, y ? y.day : x.day])) if (L.related(t.days[d].must, x) || (raw && raw.day === d && L.related(app.raw.days[d].must, raw)))
      out.push({ t: '꼭 지킬 시간도 확인해 주세요', d: `${L.md(d)} · ${t.days[d].must}`, b: ['꼭 지킬 시간 고치기', () => must(app, d)] });
    if (y && (!x || x.day !== y.day || x.time !== y.time)) for (const [name, e] of L.clash(t, id)) out.push({ t: `${name} 일정과 시간이 겹칠 수 있어요`, d: `${e.time} ${e.name}` });
    if (x && y && x.time !== y.time && x.name === y.name && /\d\d:\d\d/.test(y.name)) out.push({ t: '이름에 예전 시간이 남아 있어요', d: y.name });
    if (x && y && y.kind === '호텔' && y.swap && !same(x.pos, y.pos)) out.push({ t: '숙소 주소도 확인해 주세요', d: '더보기 → 숙소 정보에서 고칠 수 있어요' });
    return out;
  }
  function commit(app, id, ch, msg, first) {
    UI.freeze();   // 내가 저장한 것 때문에 열린 창이 바뀌지 않게
    const was = app.trip, undo = save(app, ch), l = checks(app, was, id), y = app.trip.events[id];
    const next = () => { if (!l.length) { close(); toast(msg, '되돌리기', undo); }
    else sheet('확인해 주세요', () => [[h('h2', null, msg), h('dl', null, l.map(x => h('div', { class: 'info' }, h('p', { class: 'strong' }, x.t), h('p', { class: 'dim' }, x.d), x.b && h('button', { class: 'textlink', onclick: x.b[1] }, x.b[0]))))],
      [h('button', { class: 'btn', onclick: close }, '확인했어요'), h('button', { class: 'quiet', onclick: () => { close(); undo(); } }, '되돌리기')]]); };
    first ? first(next) : next(); return y;
  }

  const remove = (app, id) => commit(app, id, { [root(app, id) + '/hidden']: true, ...stamp(app, root(app, id)) }, '일정에서 뺐어요');
  const restore = (app, id) => commit(app, id, { [root(app, id) + '/hidden']: null, ...stamp(app, root(app, id)) }, '다시 넣었어요');
  function move(app, id) {
    const e = app.trip.events[id];
    choose({ title: '어느 날로 옮길까요?', hint: e.name, options: Object.keys(app.trip.days).filter(d => !app.trip.days[d].land).sort().map(d => ({ value: d, label: `${L.longDate(d)} · ${app.trip.days[d].city || L.place(app.trip.days[d])}`, on: d === e.day })), pick: d => {
      if (d === e.day) return close(); const r = root(app, id), raw = app.raw.events[id];
      commit(app, id, { [r + '/day']: raw && raw.day === d ? null : d, ...stamp(app, r) }, `${L.md(d)}로 옮겼어요`);
    } });
  }
  const clear = (app, id) => Object.fromEntries(CELLS.map(c => `ev/${id}/${c}`).filter(p => get(app.store.live, p) != null).map(p => [p, null]));
  const reset = (app, id) => commit(app, id, clear(app, id), '처음 일정으로 되돌렸어요');
  const booked = (app, id) => { const x = find(app.trip, id), r = root(app, id); app.store.setMany({ [r + '/bookOk']: x.bookSig }); };

  function must(app, d) {
    const cur = () => app.trip.days[d].must || '', p = `day/${d}`;
    ask({ title: '꼭 지킬 시간', hint: L.longDate(d) + ' · 쉼표로 나눠 적어요', multi: true, current: cur, cta: '저장', save: v => {
      if (v === cur()) return close();
      const undo = save(app, { [p + '/must']: v === (app.raw.days[d].must || '') ? null : v, ...stamp(app, p) }); close(); toast('꼭 지킬 시간을 바꿨어요', '되돌리기', undo);
    } });
  }

  /* 바꾼 일정 모아보기 */
  const list = app => [...Object.entries(app.trip.events).map(([id, e]) => ({ id, ...e })).filter(e => e.added || Object.keys(e.mod || {}).length), ...app.trip.removed.map(e => ({ ...e, gone: true }))].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.min - b.min);
  function all(app) {
    sheet('바꾼 일정', () => {
      const l = list(app), D = Object.keys(app.store.live.day || {}).filter(d => app.store.live.day[d].must != null);
      if (!l.length && !D.length) return [[h('h2', null, '바꾼 일정이 없어요'), h('p', { class: 'how' }, '모두 처음 일정 그대로예요')], h('button', { class: 'btn', onclick: close }, '닫기')];
      return [[h('h2', null, '바꾼 일정'), h('div', { class: 'choices' },
        l.map(e => h('button', { onclick: () => e.gone ? restore(app, e.id) : Detail.event(app, e.id) }, icon(e.kind, 22), h('span', { class: 'grow' }, e.name, h('small', null, [L.md(e.day) + ' ' + e.time, e.gone ? '뺐어요. 누르면 다시 넣어요' : e.added ? '새로 넣었어요' : '바꿨어요', who(app, e)].filter(Boolean).join(' · '))))),
        D.map(d => h('button', { onclick: () => must(app, d) }, icon('today', 22), h('span', { class: 'grow' }, '꼭 지킬 시간', h('small', null, [L.md(d), who(app, app.store.live.day[d])].filter(Boolean).join(' · '))))))],
      h('button', { class: 'btn plain', onclick: () => resetAll(app) }, '모두 처음 일정으로 되돌리기')];
    }, { live: true });
  }
  function resetAll(app) {
    sheet('처음 일정으로', () => [[h('h2', null, '모두 처음 일정으로 되돌릴까요?'), h('p', { class: 'how' }, '둘이 바꾼 일정이 모두 처음으로 돌아가고, 새로 넣은 일정은 빠져요. 체크, 예약번호, 경비는 그대로예요')],
      [h('button', { class: 'btn', onclick: () => {
        const v = app.store.live, ch = {};
        for (const id of Object.keys(v.ev || {})) Object.assign(ch, clear(app, id));
        for (const id of Object.keys(v.add || {})) if (!v.add[id].hidden) Object.assign(ch, { [`add/${id}/hidden`]: true }, stamp(app, 'add/' + id));
        for (const d of Object.keys(v.day || {})) for (const c of ['must', 'bring', 'by', 'at']) if (v.day[d][c] != null) ch[`day/${d}/${c}`] = null;
        const undo = save(app, ch); close(); toast('처음 일정으로 되돌렸어요', '되돌리기', undo);
      } }, '되돌리기'), h('button', { class: 'quiet', onclick: () => all(app) }, '취소')]]);
  }

  /* ---- 고치는 창 ---- */
  /* renamed: 이름을 먼저 저장하고 새 위치를 고르러 다시 열었을 때 */
  function open(app, id, day, renamed) {
    const neu = !id, e0 = neu ? { day, time: '', kind: '관광', name: '', pos: null } : app.trip.events[id]; if (!e0) return;
    const pick = e => ({ day: e.day, time: L.isClock(e.time) ? e.time : '', kind: e.kind, name: e.name, way: e.way || '', note: e.note || '', pos: e.pos ? { lat: e.pos.lat, lng: e.pos.lng } : null });
    let start = pick(e0), pos = start.pos, kind = start.kind, seen = e0.at, autoNote = false, gone = false;
    const first = !!(e0.pos && !e0.pos.guess) && start.pos;
    const field = (name, el, hint) => h('label', { class: 'f' }, h('span', null, name), el, hint && h('small', null, hint));
    const I = {
      time: h('input', { type: 'time', value: start.time }), name: h('input', { type: 'text', value: start.name, maxlength: 100, readonly: !!e0.fly, autocomplete: 'off', enterkeyhint: 'done', placeholder: '예: 젤라토 먹기' }),
      day: h('select', null, Object.keys(app.trip.days).filter(d => !app.trip.days[d].land).sort().map(d => h('option', { value: d, selected: d === start.day }, `${L.longDate(d)} · ${app.trip.days[d].city || ''}`))),
      way: h('textarea', { rows: 2, maxlength: 400, placeholder: '예: 걷기 10분' }), note: h('textarea', { rows: 3, maxlength: 1000 }),
    };
    I.way.value = start.way; I.note.value = start.note;
    const val = k => k === 'pos' ? pos : k === 'kind' ? kind : I[k].value.trim(), dirty = k => !same(val(k), start[k]);
    const msg = h('p', { class: 'note', role: 'status', hidden: true }), say = t => { msg.textContent = t; msg.hidden = !t; };
    const side = h('small'), seg = h('div', { class: 'seg', role: 'group', 'aria-label': '구분' }, KINDS.map(k => h('button', { type: 'button', 'data-v': k, onclick: () => { kind = k; show(); } }, k)));

    /* 위치 */
    const status = h('p', { class: 'dim', role: 'status' }), panel = h('div'), near = MapView.near(app, e0.day), clearBtn = h('button', { class: 'textlink', type: 'button', onclick: () => set(null) }, '위치 비우기');
    const map = MapView.picker({ app, pos, old: start.pos, near, pick: p => set(p, '', true) });
    const far = () => pos && first && MapView.km(pos, first) > .2, newName = () => renamed || dirty('name'), swapped = () => !neu && !e0.fly && dirty('pos') && (pos ? (first ? !!far() : newName()) : newName());
    const oldNote = () => start.note && (!renamed || start.note === ((app.raw.events[id] || {}).note || ''));   // 방금 직접 적은 메모는 지우지 않아요
    function set(p, extra, quiet) {
      pos = p && { lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6) }; if (!quiet) map.set(pos);
      const away = pos && near && MapView.km(pos, near) > 150;
      status.textContent = [!pos && e0.home && e0.home.pos ? '그날 호텔 위치로 지도에 보여요' : !pos ? '위치를 비워뒀어요. 지도 번호 없이 목록에만 보여요' : !dirty('pos') ? '지금 위치예요' : '바뀔 위치예요. 저장을 눌러야 바뀌어요', extra, away && '이날 다른 장소와 아주 멀어요. 맞는지 봐주세요'].filter(Boolean).join('. '); clearBtn.hidden = !pos; show();
    }
    const near1 = el => setTimeout(() => el.isConnected && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
    /* 구글 지도를 따로 열어서 찾고, 좌표나 링크를 가져오는 칸. 키나 요금이 들지 않아요 */
    const gmap = text => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(text());
    function pasteBox(text) {
      const q = h('input', { type: 'text', 'aria-label': '좌표나 구글 지도 링크', placeholder: '좌표나 구글 지도 링크', maxlength: 2000 }), n = h('p', { class: 'note', role: 'status' }, '구글 지도에서 장소를 찾아 길게 누르면 좌표가 나와요. 그 좌표를 붙여넣어 주세요');
      const a = h('a', { class: 'soft wide', target: '_blank', rel: 'noopener', href: gmap(text), onclick: () => { a.href = gmap(text); } }, '구글 지도에서 찾기');
      const run = () => { const r = Places.read(q.value); if (!r) { n.textContent = '위치를 못 읽었어요. 좌표를 붙여넣어 주세요'; return; } n.textContent = '위치를 읽었어요'; set(r, r.rough ? '지도 가운데를 읽었으니 핀이 맞는지 봐주세요' : ''); map.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      q.addEventListener('keydown', e => e.key === 'Enter' && (e.preventDefault(), run()));
      return h('div', { class: 'f' }, a, h('div', { class: 'row2' }, q, h('button', { class: 'soft', type: 'button', onclick: run }, '가져오기')), n);
    }
    const cityOf = () => app.trip.days[I.day.value].city || '', paste = () => { panel.replaceChildren(pasteBox(() => [I.name.value.trim(), cityOf()].filter(Boolean).join(' '))); near1(panel); };
    function search() {
      const city = cityOf(), q = h('input', { type: 'search', value: I.name.value, 'aria-label': '장소 이름', placeholder: '장소 이름', maxlength: 100, enterkeyhint: 'search' }), c = h('input', { type: 'text', value: city, 'aria-label': '도시', placeholder: '도시', maxlength: 60, enterkeyhint: 'search' });
      const out = h('div', { role: 'status' }), b = h('button', { class: 'soft', type: 'button', onclick: run }, '찾기');
      const line = r => h('button', { type: 'button', onclick: () => { out.replaceChildren(h('p', { class: 'note' }, '골랐어요: ' + r.name)); set(r); map.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, h('span', { class: 'grow' }, r.name, h('small', null, [r.km != null && (r.km < 1 ? '시내에서 1km 안' : `시내에서 ${Math.round(r.km).toLocaleString('ko-KR')}km`), r.addr].filter(Boolean).join(' · '))));
      async function run() {
        const name = q.value.trim(), where = c.value.trim(); if (!name) return q.focus(); if (b.disabled) return;
        b.disabled = true; out.replaceChildren(h('p', { class: 'note' }, '찾고 있어요'));
        const other = () => pasteBox(() => [name, where].filter(Boolean).join(' '));
        try {
          const spot = where === city ? MapView.near(app, I.day.value) : null, l = await Places.find(name, where, spot), close1 = l.filter(r => r.near), far1 = spot ? l.filter(r => !r.near) : l;
          const tip = /[가-힣]/.test(name) ? '한글로는 안 나올 수 있어요. 영어나 현지 이름으로 다시 찾아보세요' : '영어나 현지 이름이 맞는지 보고 다시 찾아보세요', block = (t, l) => l.length > 0 && [t && h('p', { class: 'dim sub2' }, t), h('div', { class: 'choices' }, l.map(line))];
          out.replaceChildren(...(l.length ? [spot && !close1.length && h('p', { class: 'note' }, `${city || '이날 도시'} 근처에는 없어요. ${tip}`), block(spot && `${city || '이날 도시'} 근처`, close1), block(spot && '먼 곳', far1), spot && !close1.length && other()] : [h('p', { class: 'note strong' }, '찾은 곳이 없어요. ' + tip), other()]).flat().filter(Boolean));
        } catch (x) { out.replaceChildren(h('p', { class: 'note' }, x === 'offline' ? '장소 찾기만 인터넷이 필요해요. 다른 내용은 지금도 저장할 수 있어요' : '지금은 찾지 못했어요. 조금 뒤에 다시 하거나 아래에서 좌표를 붙여넣어 주세요'), other()); }
        b.disabled = false; near1(out);
      }
      for (const i of [q, c]) i.addEventListener('keydown', e => e.key === 'Enter' && !e.isComposing && (e.preventDefault(), run()));
      panel.replaceChildren(h('div', { class: 'f' }, q, h('div', { class: 'row2' }, c, b)), out, h('a', { class: 'by', href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '장소 찾기 © OpenStreetMap contributors')); near1(panel);
    }
    const hint = h('p', { class: 'dim', role: 'status', hidden: true }), files = Files.editor(app, id || 'new');
    function show() {
      seg.childNodes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === kind)));
      side.textContent = `${L.md(I.day.value)} · ${kind}`;
      // 장소가 바뀌면 예전 설명을 비워요. 직접 적은 글은 그대로 둬요
      const s = swapped();
      if (s && !autoNote && I.note.value.trim() === start.note && oldNote()) { autoNote = true; I.note.value = ''; }
      else if (!s && autoNote) { autoNote = false; if (!I.note.value) I.note.value = start.note; }
      hint.hidden = !s; hint.textContent = '장소가 바뀌어서 예전 설명, 2순위 식당, 지도 링크는 숨겨요';
    }
    I.day.addEventListener('change', show);
    const more = h('details', { class: 'morefold' }, h('summary', null, h('span', { class: 'grow' }, '더 고치기'), side, icon('down')),
      field('날짜', I.day), h('div', { class: 'f' }, h('span', null, '구분'), seg), field('가는 법', I.way), field('메모', I.note));
    const body = [h('h2', null, neu ? '일정 추가하기' : '일정 고치기'), field('시간', I.time, !neu && !start.time && `지금은 '${e0.time}'이에요. 정해진 시간이 있으면 골라주세요`), field('이름', I.name, e0.fly && `도시와 도착 시간은 ${Fly.word(e0)} 고치기에서 바꿔요`),
      h('div', { class: 'f' }, h('span', null, '위치'), map.el, status, hint, h('div', { class: 'row2 even' }, h('button', { class: 'soft', type: 'button', onclick: search }, '이름으로 찾기'), h('button', { class: 'soft', type: 'button', onclick: paste }, '링크나 좌표 넣기')), panel, clearBtn),
      h('div', { class: 'f' }, h('span', null, '예약 파일'), files.el, h('small', null, Files.HELP)), more];

    /* 상대방이 같은 일정을 바꿨을 때: 내가 적은 칸은 그대로, 안 건드린 칸만 새 내용으로 */
    function watch() {
      if (neu) return; files.watch();
      const e = app.trip.events[id]; if (!e) { if (!gone) { gone = true; say(`${L.mate(app.trip, app.me)} 방금 이 일정을 뺐어요. 저장하면 다시 들어가요`); } return; }
      const back = gone; gone = false;
      const n = pick(e), l = Object.keys(n).filter(k => !same(n[k], start[k])); if (!l.length) { seen = e.at; if (back) say(''); return; }
      const mine = l.filter(dirty); const before = start; start = { ...n };
      for (const k of l) if (!mine.includes(k)) { if (k === 'pos') pos = n.pos; else if (k === 'kind') kind = n.kind; else if (!(k === 'note' && autoNote)) I[k].value = n[k]; }
      if (l.includes('pos') && !mine.includes('pos')) { map.set(pos); set(pos); } show();
      const told = l.filter(k => k !== 'way' || e.at !== seen); seen = e.at;
      if (told.length) say(`${L.mate(app.trip, app.me)} 방금 바꿨어요 (${told.map(k => NAMES[k] + (k === 'time' ? ' ' + e.time : k === 'day' ? ' ' + L.md(n.day) : k === 'name' ? ' ' + n.name : '')).join(', ')})` + (mine.length ? '. 저장하면 내가 적은 내용으로 바뀌어요' : ''));
    }
    const mount = () => sheet(neu ? '일정 추가하기' : '일정 고치기', () => [body, [msg, h('button', { class: 'btn', onclick: () => done() }, '저장')]], { watch, left: () => { if (Object.keys(NAMES).some(dirty) || files.dirty()) toast('저장하지 않고 닫았어요', '이어서 고치기', () => { mount(); set(pos); }); } });

    function done() {
      const v = Object.fromEntries(Object.keys(NAMES).map(k => [k, val(k)]));
      if (!v.name) { say('이름을 적어주세요'); return I.name.focus(); }
      if (!v.time && (neu || start.time)) { say('시간을 골라주세요'); return I.time.focus(); }
      const nid = neu && Store.id(), fch = files.collect(nid); if (!fch) return;
      if (neu) {
        const item = { day: v.day, time: v.time, kind: v.kind, name: v.name, by: app.me || null, at: Date.now() };
        for (const k of ['way', 'note', 'pos']) if (v[k]) item[k] = v[k];
        if (item.way) item.wayFor = L.merge(app.raw, app.store.preview({ ['add/' + nid]: item })).events[nid].sig;
        commit(app, nid, { ['add/' + nid]: item, ...fch }, '일정에 넣었어요'); return after(nid, v.day);
      }
      const r = root(app, id), raw = app.raw.events[id], ch = {}, put = (k, x) => { ch[`${r}/${k}`] = x; };
      const swap = swapped();
      // 먼저 저장하고, 장소 이름이 바뀌었으면 위치도 바꿀지 물어봐요. 답하지 않고 닫아도 저장돼 있어요
      const where = dirty('name') && !dirty('pos') && !renamed && v.kind !== '이동' && start.kind !== '이동' && (next => choose({ title: '저장했어요. 지도 위치도 바꿀까요?', hint: v.name, options: [{ value: 'same', label: '아니요, 같은 곳이에요' }, { value: 'new', label: '네, 새 위치를 정할게요' }, { value: 'none', label: '다른 곳인데 위치는 비워둘게요' }],
        pick: a => { if (a === 'new') return open(app, id, null, true); if (a === 'none') commit(app, id, { ...(raw ? { [r + '/swap']: true, [r + '/pos']: false } : { [r + '/pos']: null }), [r + '/way']: null, [r + '/wayFor']: null, [r + '/ride']: null, ...stamp(app, r) }, '일정을 바꿨어요'); else next(); after(id, v.day); } }));
      for (const k of ['day', 'time', 'kind', 'name', 'note']) if (dirty(k)) put(k, raw ? (v[k] === (raw[k] || '') ? null : v[k]) : v[k] || null);
      if (swap && raw) { put('swap', true); if (!v.note || v.note === start.note && oldNote()) put('note', raw.note ? '' : null); }
      if (dirty('pos')) { const m = (app.store.live.map || {})[id]; put('pos', raw ? (v.pos ? (m && !m.guess && same(v.pos, { lat: m.lat, lng: m.lng }) ? null : v.pos) : m ? false : null) : v.pos); }
      if (raw && e0.swap && dirty('pos') && ch[r + '/pos'] === null && v.pos && v.name === raw.name) { put('swap', null); if (!v.note) put('note', null); }   // 처음 장소로 돌아왔어요
      if (dirty('way')) put('way', v.way || (raw && raw.way ? '' : null)); else if (swap) { put('way', null); put('wayFor', null); put('ride', null); }
      if (gone) put('hidden', null);
      if (!Object.keys(ch).length) { if (!Object.keys(fch).length) return close(); UI.freeze(); const undo = save(app, fch); close(); toast('예약 파일을 저장했어요', '되돌리기', undo); return after(id, v.day); }
      if (dirty('way')) { put('wayFor', L.merge(app.raw, app.store.preview(ch)).events[id].sig); put('ride', null); }
      commit(app, id, { ...ch, ...fch, ...stamp(app, r) }, '일정을 바꿨어요', where); after(id, v.day);
    }
    const after = (x, d) => setTimeout(() => !UI.isOpen() && Plan.show(x, d), 420);
    mount(); set(pos); more.open = false; if (renamed) search();
  }
  /* 숙소 이름: 한 밤에만 적으면 나머지 밤에도 같이 나와요 */
  const nameStay = (app, id, v) => { const r = root(app, id); commit(app, id, { [`${r}/name`]: v === app.raw.events[id].name ? null : v, ...stamp(app, r) }, '숙소 이름을 바꿨어요'); };

  /* 이동시간 확인하기: 앞 일정에서 오는 길의 이동수단, 시간, 2인 요금. 구글 지도는 링크로만 열어요 */
  const MODES = { 걷기: 'walking', 대중교통: 'transit', 택시: 'driving', 기차: 'transit' }, CUR = { EUR: '유로', CZK: '코루나', KRW: '원' };
  const long = m => [m >= 60 && Math.floor(m / 60) + '시간', m % 60 && m % 60 + '분'].filter(Boolean).join(' ');
  const money = (n, c) => (Number.isInteger(n) ? n.toLocaleString('ko-KR') : n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + CUR[c];
  function travel(app, id) {
    const e0 = app.trip.events[id]; if (!e0) return;
    const old = e0.way || e0.oldWay || '', ride = (app.store.live[app.raw.events[id] ? 'ev' : 'add'] || {})[id]?.ride, cur = app.trip.days[e0.day].cur || 'EUR';
    const t = old.match(/(?:(\d+)시간)?\s*(?:(\d+)분)?/g).find(x => /\d/.test(x)) || '', had = ride || { min: (+(t.match(/(\d+)시간/) || [])[1] || 0) * 60 + (+(t.match(/(\d+)분/) || [])[1] || 0) };
    let mode = ride ? ride.mode : /택시|볼트/.test(old) ? '택시' : /기차/.test(old) ? '기차' : !old || /걷기|바로/.test(old) ? '걷기' : '대중교통', seen = e0.way, saved = false;
    const first = { mode, min: e0.stale ? '' : String(had.min || ''), fare: !e0.stale && ride && ride.amt ? String(ride.amt) : '' }, unit = ride && ride.cur || cur;
    const min = h('input', { type: 'text', inputmode: 'numeric', value: first.min, maxlength: 4, autocomplete: 'off', placeholder: '예: 10' }), fare = h('input', { type: 'text', inputmode: 'decimal', value: first.fare, maxlength: 9, autocomplete: 'off', placeholder: '안 들면 비워두세요' });
    const msg = h('p', { class: 'note', role: 'status', hidden: true }), say = t => { msg.textContent = t; msg.hidden = !t; };
    const seg = h('div', { class: 'seg four', role: 'group', 'aria-label': '이동수단' }, Object.keys(MODES).map(k => h('button', { type: 'button', 'data-v': k, onclick: () => { mode = k; show(); } }, k)));
    const prev = app.trip.events[e0.prev] || L.startOf(app.trip, e0.day), link = h('a', { class: 'soft wide', target: '_blank', rel: 'noopener' }, '구글 지도에서 확인');
    for (const i of [min, fare]) i.addEventListener('input', () => say(''));
    const show = () => { seg.childNodes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === mode))); const u = MapView.info(app, { ...app.trip.events[id] || e0, id }).route; link.hidden = !u; if (u) { const w = new URL(u); w.searchParams.set('travelmode', MODES[mode]); link.href = w.href; } };
    const r = root(app, id), write = (ch, text) => { saved = true; UI.freeze(); const undo = save(app, { ...ch, ...stamp(app, r) }); close(); toast(text, '되돌리기', undo); };
    function done() {
      const m = min.value.trim(), f = fare.value.trim().replace(',', '.'), e = app.trip.events[id]; if (!e) return close();
      if (!/^\d+$/.test(m) || +m < 1 || +m > 1440) { say('걸리는 시간을 분으로 적어주세요. 예: 10'); return min.focus(); }
      if (f && !/^\d+(\.\d{1,2})?$/.test(f)) { say('요금은 숫자로 적어주세요. 예: 12.50'); return fare.focus(); }
      write({ [r + '/way']: [`${mode} 약 ${long(+m)}`, +f > 0 && `2인 ${money(+f, unit)}`].filter(Boolean).join(' · '), [r + '/wayFor']: e.sig, [r + '/wayOk']: null, [r + '/ride']: { mode, min: +m, ...(+f > 0 ? { amt: +f, cur: unit } : {}) } }, '이동시간을 저장했어요');
    }
    const keep = () => { const e = app.trip.events[id]; e ? write({ [r + '/wayOk']: e.seg }, old ? '예전 이동시간을 그대로 써요' : '안내를 없앴어요') : close(); };
    sheet('이동시간', () => [[h('p', { class: 'kind' }, prev ? prev.name + '에서' : L.longDate(e0.day)), h('h2', null, e0.name), h('p', { class: 'how' }, old ? '예전 값: ' + old.split('\n')[0] : '아직 적은 이동시간이 없어요'), link,
      h('div', { class: 'f' }, h('span', null, '이동수단'), seg), h('label', { class: 'f' }, h('span', null, '걸리는 시간 (분)'), min), h('label', { class: 'f' }, h('span', null, `2인 요금 (${CUR[unit]})`), fare)],
      [msg, h('button', { class: 'btn', onclick: done }, '저장'), e0.stale && h('button', { class: 'quiet', onclick: keep }, old ? '그대로 쓰기' : '비워두고 안내 없애기')]],
      { watch() { const e = app.trip.events[id]; if (!e) return say(`${L.mate(app.trip, app.me)} 방금 이 일정을 뺐어요`); if (!e.stale && e.way !== seen) { seen = e.way; say(`${L.mate(app.trip, app.me)} 방금 적었어요 (${(e.way || '그대로 쓰기').split('\n')[0]}). 저장하면 내가 적은 내용으로 바뀌어요`); } show(); },
        left: () => { if (!saved && (min.value !== first.min || fare.value !== first.fare || mode !== first.mode)) toast('이동시간을 저장하지 않고 닫았어요', '다시 열기', () => travel(app, id)); } });
    show();
  }
  window.Edit = { save, commit, travel, nameStay, open, move, remove, restore, reset, must, all, who, booked, list };
})();
