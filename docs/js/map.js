/* 일정 지도. Leaflet과 OpenStreetMap을 써서 키나 결제가 필요 없어요. 일정 화면을 열 때만 불러와요. */
(function () {
  const { h, icon, sheet, close, toast } = UI, L = Logic, R = Math.PI / 180, LF = window.L;
  const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  let state = 'idle', map, pins, tiles, line, got = false, me = null, whole = null, fitted = '', shown = [], app, day, full = false, focus = null, cut = 0, W = 38, H = 38;
  const canvas = h('div', { class: 'canvas' }), tools = h('div', { class: 'maptools' }), note = h('div', { class: 'mapnote', role: 'status', hidden: true });
  const credit = h('a', { class: 'osm', href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap contributors');
  const box = h('div', { class: 'mapbox' }, canvas, note, tools, credit);

  const km = (a, b) => { const x = (b.lng - a.lng) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371; };
  const size = l => { const a = l.map(p => p.lat), o = l.map(p => p.lng); return km({ lat: Math.min(...a), lng: Math.min(...o) }, { lat: Math.max(...a), lng: Math.max(...o) }); };
  /* 가까운 곳끼리 묶어서 가장 큰 묶음(시내)을 찾아요 */
  function center(points) {
    const left = [...points], groups = [];
    while (left.length) { const g = [left.shift()]; for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (km(g[i], left[j]) < 4) g.push(...left.splice(j, 1)); groups.push(g); }
    groups.sort((a, b) => b.length - a.length);
    return groups.length > 1 && size(groups[0]) < size(points) * .31 ? groups[0] : points;
  }
  /* 겹친 핀 벌리기: 핀마다 원래 자리에서 가장 가까운 빈자리를 찾아요.
     화면 안의 장소는 화면 밖이나 버튼 아래로 나가지 않아요 */
  const STEPS = []; for (let x = -320; x <= 320; x += 8) for (let y = -320; y <= 320; y += 8) STEPS.push([x, y, x * x + y * y]);
  STEPS.sort((a, b) => a[2] - b[2]);
  function spread(ps, view) {
    const out = [], done = [], side = (p, x, y) => { return [x - W / 2, x + W / 2, y - H / 2, y + H / 2 + (p.tag ? 20 : 0)]; };
    const free = b => done.every(d => b[1] <= d[0] || b[0] >= d[1] || b[3] <= d[2] || b[2] >= d[3]);
    for (const i of ps.map((_, i) => i)) {
      const p = ps[i], seen = view && p.x >= view.l && p.x <= view.r && p.y >= view.t && p.y <= view.b;
      const inside = b => !seen || (b[0] >= view.l && b[1] <= view.r && b[2] >= view.t && b[3] <= view.b);
      let at = STEPS.find(([x, y]) => { const b = side(p, p.x + x, p.y + y); return free(b) && inside(b); }) || STEPS.find(([x, y]) => free(side(p, p.x + x, p.y + y))) || [0, 0];
      out[i] = { x: p.x + at[0], y: p.y + at[1] }; done.push(side(p, out[i].x, out[i].y));
    }
    return out;
  }

  function points(a, d) {
    const t = a.trip, M = a.store.live.map || {}, on = [], off = [];
    for (const e of L.eventsOf(t, d)) {
      const m = M[e.id], s = e.kind === '호텔' && t.stays[t.days[d].stay];
      if (!m) { off.push(e); continue; }
      on.push({ e, lat: m.lat, lng: m.lng, guess: !!m.guess, addr: (s && s.addr) || '', no: on.length + 1 });
    }
    return { on, off };
  }

  function dirUrl(p) {
    const u = p.e.map && new URL(p.e.map), D = 'https://www.google.com/maps/dir/?api=1&destination=';
    if (p.addr) return D + encodeURIComponent(p.addr);
    if (u && u.pathname.includes('/dir')) return p.e.map;
    if (u && u.searchParams.get('query')) return D + encodeURIComponent(u.searchParams.get('query')) + (u.searchParams.get('query_place_id') ? '&destination_place_id=' + u.searchParams.get('query_place_id') : '');
    return D + p.lat + ',' + p.lng;
  }
  /* 지도 데이터 넣기: live/map 한 칸만 쓰기 때문에 체크, 예약번호, 경비는 그대로예요 */
  function parse(text, trip) {
    let list; try { list = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw '파일을 읽지 못했어요. 파일이 깨졌거나 다른 종류의 파일이에요'; }
    if (!Array.isArray(list) || !list.length || !list[0] || list[0].lat == null) throw '다른 파일을 골랐어요. 이름이 trip_map인 파일을 골라주세요';
    const o = {}, bad = [];
    for (const x of list) {
      const m = /^(\d+)-(\d+)$/.exec(String((x && x.id) || '')), id = m && 'e' + m[1] + m[2].padStart(2, '0'), e = trip.events[id], lat = parseFloat(x && x.lat), lng = parseFloat(x && x.lng);
      if (!e || +e.day.slice(8) !== +x.day || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) { bad.push((x && x.id) || '번호 없음'); continue; }
      o[id] = { lat, lng, ...(x.guess ? { guess: true } : {}) };
    }
    if (bad.length) throw `일정과 맞지 않는 곳이 ${bad.length}개 있어서 넣지 않았어요: ${bad.slice(0, 5).join(', ')}`;
    return o;
  }
  const tell = (title, text, ...btn) => sheet(title, () => [[h('h2', null, title), [].concat(text).map(x => h('p', { class: 'how' }, x))], btn.length ? btn : h('button', { class: 'btn', onclick: close }, '확인했어요')]);
  function pick() {
    document.querySelector('.filepick')?.remove();
    const f = h('input', { type: 'file', class: 'filepick', 'aria-label': '지도 데이터 파일', tabindex: -1 });
    document.body.append(f);      // 화면에 붙어 있어야 모든 휴대폰에서 고른 파일을 받을 수 있어요
    f.addEventListener('change', async () => {
      const file = f.files[0]; if (!file) return;
      const again = h('button', { class: 'btn', onclick: pick }, '다시 고르기');
      let o; try { o = parse(await file.text(), app.raw); } catch (e) { f.remove(); return tell('넣지 못했어요', [typeof e === 'string' ? e : '파일을 열지 못했어요', '고른 파일: ' + file.name], again); }
      f.remove(); const n = Object.keys(o).length; fitted = '';
      tell('저장하고 있어요', `${n}곳을 넣는 중이에요`);
      const slow = setTimeout(() => tell('연결되면 저장돼요', `${n}곳을 이 기기에 적어뒀어요. 인터넷이 연결되면 저절로 저장돼요`), 8000);
      const r = await app.set('map', o); clearTimeout(slow);
      if (r === 'denied') tell('저장이 막혔어요', ['Firebase 규칙이 저장을 막았어요. 체크, 예약번호, 경비는 그대로예요', '컴퓨터에서 Firebase → Realtime Database → 규칙을 확인해 주세요'], again);
      else tell(`${n}곳을 넣었어요`, '이제 지도에서 볼 수 있어요');
    });
    f.click();
  }

  const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
  const fail = () => { state = 'failed'; if (full) history.back(); paint(); };
  const OFF = { dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tapHold: false };
  function base(el, opt) {
    const m = LF.map(el, { zoomControl: false, attributionControl: false, zoomAnimation: false, zoomSnap: .5, maxZoom: 19, ...opt }).setView([45, 10], 4);
    return [m, LF.tileLayer(TILES, { maxZoom: 19 }).addTo(m)];
  }
  function open() {
    [map, tiles] = base(canvas, OFF); pins = h('div', { class: 'pins' }); map.getPane('markerPane').append(pins);
    // 지도 그림을 하나도 못 받으면 안내를 보여줘요
    tiles.on('tileload', () => { got = true; }).on('load', () => { got || fail(); });
    let raf = 0; map.on('zoom viewreset moveend', () => { raf = raf || requestAnimationFrame(() => { raf = 0; drawPins(); }); });
    map.on('click', () => full || expand()); state = 'ready'; fitted = '';
  }
  function drawPins() {
    const px = p => map.latLngToLayerPoint([p.lat, p.lng]), o0 = map.containerPointToLayerPoint([0, 0]), ox = o0.x, oy = o0.y;
    W = H = full ? 48 : 38;
    const ps = shown.map(p => { const q = px(p); return { x: q.x, y: q.y, tag: p.guess }; });
    const o = spread(ps, full ? { l: ox + 4, r: ox + canvas.clientWidth - 4, t: oy + 76, b: oy + canvas.clientHeight - 96 } : { l: ox + 4, r: ox + canvas.clientWidth - 4, t: oy + 4, b: oy + canvas.clientHeight - 20 });
    pins.replaceChildren(...shown.flatMap((p, i) => {
      const a = ps[i], b = o[i], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), at = (x, y) => `left:${x}px;top:${y}px`;
      const btn = h('button', { class: 'pin' + (p.guess ? ' guess' : '') + (p.e.id === focus ? ' on' : ''), 'data-id': p.e.id, 'data-k': p.e.kind, 'aria-label': `${p.no}번 ${p.e.time} ${p.e.kind} ${p.e.name}${p.guess ? ' 임시 위치' : ''}`, style: at(b.x, b.y) + `;width:${W}px;height:${H}px`,
        onclick: () => full ? Detail.event(app, p.e.id) : Plan.reveal(p.e.id) }, h('span', null, p.no), p.guess && h('i', null, '임시 위치'));
      LF.DomEvent.disableClickPropagation(btn);
      return [d > 6 && h('i', { class: 'lead', style: `${at(b.x, b.y)};width:${d}px;transform:rotate(${Math.atan2(dy, dx)}rad)` }), d > 6 && h('i', { class: 'spot', style: at(a.x, a.y) }), btn];
    }).filter(Boolean), ...(me ? [(q => h('i', { class: 'me', 'aria-label': '내 위치', style: `left:${q.x}px;top:${q.y}px` }))(px(me))] : []));
  }
  function fit(l) {
    const PAD = .002, v = Math.min(150, canvas.clientHeight * .3);   // 너무 가까이 당겨지지 않게 둘레를 조금 둬요
    const b = LF.latLngBounds(l.flatMap(p => [[p.lat + PAD, p.lng + PAD], [p.lat - PAD, p.lng - PAD]]));
    const [x, t, u] = !full ? [40, 30, 36] : whole && l.length > 4 ? [90, v, v] : [48, 110, 130];
    map.fitBounds(b, { animate: false, maxZoom: 17, paddingTopLeft: [x, t], paddingBottomRight: [x, u] });
  }
  function paint() {
    if (!app) return;
    const w = why(); note.hidden = !w; canvas.style.visibility = w ? 'hidden' : ''; tools.hidden = credit.hidden = !!w;
    if (w) { note.replaceChildren(h('p', null, w.text), ...(w.btn ? [h('button', { class: 'textlink', onclick: w.act }, w.btn)] : [])); return; }
    if (!canvas.clientWidth) return;
    if (state === 'idle') open();
    const { on } = points(app, day), city = center(on), far = on.length - city.length, ph = L.phase(app.trip, app.now()), n = ph.day === day && L.nextEvent(app.trip, day, app.now(), app.done);
    if (whole === null) whole = !!n && on.some(p => p.e.id === n.event.id && !city.includes(p));   // 다음 갈 곳이 멀리 있으면 처음부터 다 보여줘요
    shown = on; line && line.remove();
    line = on.length > 1 && LF.polyline(on.map(p => [p.lat, p.lng]), { color: css('--route'), weight: 2.5, opacity: .85, dashArray: '5 7', interactive: false }).addTo(map);
    drawPins();
    const key = [day, whole, full, on.map(p => p.lat + ',' + p.lng)].join('|'); if (key !== fitted && on.length) { fitted = key; fit(whole ? on : city); }
    const b = (t, f, c) => h('button', { class: c || '', onclick: f }, t);
    tools.replaceChildren(...(full ? [h('div', { class: 'row' }, b('닫기', () => history.back()), far > 0 && b(whole ? '시내만 보기' : `멀리 있는 ${far}곳도 보기`, () => { whole = !whole; paint(); })), h('div', { class: 'row low' }, h('span'), b('내 위치', locateMe))]
      : [h('button', { class: 'grow2', 'aria-label': '지도 크게 보기', onclick: expand }, icon('expand', 22))]));
  }
  /* 지도를 누르면 전체 화면으로. 휴대폰 뒤로 가기로도 닫혀요 */
  function setFull(x) { full = x; me = null; document.body.classList.toggle('mapfull', x); if (map) { for (const k of ['dragging', 'touchZoom', 'scrollWheelZoom', 'doubleClickZoom']) map[k] && map[k][x ? 'enable' : 'disable'](); map.invalidateSize({ animate: false, pan: false }); } shift(); fitted = ''; paint(); }
  function expand() { if (full || state !== 'ready') return; history.pushState({ full: 1 }, ''); setFull(true); }
  addEventListener('popstate', e => { if (full && !(e.state && e.state.full)) setFull(false); });
  const shift = () => { const t = full ? '' : `translateY(${cut / 2}px)`; canvas.style.transform = t; note.style.transform = t; };
  /* 줄어든 지도에서는 지금 보는 일정의 핀을 가운데로 */
  function follow() {
    if (state !== 'ready' || full) return; const p = shown.find(p => p.e.id === focus);
    if (cut > 60 && p) { map.panTo([p.lat, p.lng]); fitted = 'pan'; } else if (cut < 20 && fitted === 'pan') { fitted = ''; paint(); }
  }
  function locateMe() {
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 알 수 없어요');
    toast('내 위치를 찾고 있어요');
    navigator.geolocation.getCurrentPosition(p => { me = { lat: p.coords.latitude, lng: p.coords.longitude }; document.querySelector('.toast')?.remove(); map.setView([me.lat, me.lng], Math.max(map.getZoom(), 15)); drawPins(); },
      e => toast(e.code === 1 ? '위치 권한이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요' : '지금은 위치를 찾지 못했어요'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  const WHY = { offline: '인터넷이 없어서 지도를 못 보여드려요. 일정은 그대로 볼 수 있어요', failed: '지도를 불러오지 못했어요. 일정은 그대로 볼 수 있어요' };
  /* 지도를 보여줄 수 없는 이유. 없으면 지도를 보여줘요 */
  function why() {
    if (!app.store.live.map) return { text: '지도 데이터를 아직 넣지 않았어요', btn: '지도 데이터 넣기', act: pick };
    const w = navigator.onLine === false || app.offline ? 'offline' : state === 'failed' ? state : '';
    return w && { text: WHY[w], btn: '다시 불러오기', act: () => { if (state === 'failed') { state = 'ready'; tiles.redraw(); } paint(); } };
  }
  window.MapView = {
    box, points, center, spread, km, parse, pick, isFull: () => full,
    /* 지도와 일정이 같이 쓰는 번호. 지도 데이터가 없으면 순서대로 매겨요 */
    numbers(a, d) { const has = a.store.live.map, l = has ? points(a, d).on.map(p => p.e) : L.eventsOf(a.trip, d); return Object.fromEntries(l.map((e, i) => [e.id, i + 1])); },
    info(a, e) { const p = points(a, e.day).on.find(p => p.e.id === e.id); return { no: p && p.no, guess: p && p.guess, addr: p && p.addr, url: p ? dirUrl(p) : e.map }; },
    sync(a, d) { app = a; if (d !== day) { day = d; whole = null; } paint(); },
    focus(id) { focus = id; box.querySelectorAll('.pin').forEach(p => p.classList.toggle('on', p.dataset.id === id)); follow(); },
    shrink(c) { if (c === cut) return; cut = c; shift(); follow(); },
    leave() { if (full) history.back(); me = null; },
  };
})();
