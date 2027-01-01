/* 일정 지도. '지도'를 눌렀을 때만 Google 지도를 불러와요. */
(function () {
  const { h, icon, sheet, close, toast } = UI, L = Logic, R = Math.PI / 180;
  const W = 66, H = 52, GEO = 'trip-geo:', MONTH = 30 * 86400000;
  let state = 'idle', map, layer, lines = [], me = null, whole = null, fitted = '', shown = [], app, day, finding = {};
  const box = h('div', { class: 'mapbox', hidden: true }), canvas = h('div', { class: 'canvas' }), tools = h('div', { class: 'maptools' });
  box.append(canvas, tools);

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
    const out = [], done = [], side = (p, x, y) => { const k = p.big ? 1.25 : 1; return [x - W * k / 2, x + W * k / 2, y - H * k / 2, y + H * k / 2 + (p.tag ? 22 : 0)]; };
    const free = b => done.every(d => b[1] <= d[0] || b[0] >= d[1] || b[3] <= d[2] || b[2] >= d[3]);
    for (const i of ps.map((_, i) => i).sort((a, b) => !!ps[b].big - !!ps[a].big || a - b)) {
      const p = ps[i], seen = view && p.x >= view.l && p.x <= view.r && p.y >= view.t && p.y <= view.b;
      const inside = b => !seen || (b[0] >= view.l && b[1] <= view.r && b[2] >= view.t && b[3] <= view.b);
      let at = STEPS.find(([x, y]) => { const b = side(p, p.x + x, p.y + y); return free(b) && inside(b); }) || STEPS.find(([x, y]) => free(side(p, p.x + x, p.y + y))) || [0, 0];
      out[i] = { x: p.x + at[0], y: p.y + at[1] }; done.push(side(p, out[i].x, out[i].y));
    }
    return out;
  }

  const geo = addr => { try { const g = JSON.parse(localStorage.getItem(GEO + addr)); return g && Date.now() - g.at < MONTH ? g : null; } catch { return null; } };
  function points(a, d) {
    const t = a.trip, M = a.store.live.map || {}, on = [], off = [], find = [];
    for (const e of L.eventsOf(t, d)) {
      const m = M[e.id], s = e.kind === '호텔' && t.stays[t.days[d].stay], addr = s && s.addr;
      let p = m && { e, lat: m.lat, lng: m.lng, guess: !!m.guess };
      if (addr && (!m || m.guess)) { const g = geo(addr); if (g) p = { e, lat: g.lat, lng: g.lng }; else find.push(addr); if (p) p.addr = addr; }
      if (!p) { off.push(e); continue; }
      on.push(p); p.no = on.length;
    }
    return { on, off, find };
  }
  /* 적어둔 숙소 주소로 위치 찾기. 결과는 이 휴대폰에만 30일 동안 둬요(Google 약관) */
  async function locate(addr) {
    if (finding[addr]) return; finding[addr] = 1;
    try {
      const { Geocoder } = await google.maps.importLibrary('geocoding'), r = await new Geocoder().geocode({ address: addr }), g = r.results[0].geometry.location;
      localStorage.setItem(GEO + addr, JSON.stringify({ lat: g.lat(), lng: g.lng(), at: Date.now() })); fitted = ''; paint();
    } catch { finding[addr] = 2; toast('숙소 주소로 위치를 못 찾았어요. 주소를 확인해 주세요'); }
  }

  function dirUrl(p) {
    const u = p.e.map && new URL(p.e.map), D = 'https://www.google.com/maps/dir/?api=1&destination=';
    if (p.addr) return D + encodeURIComponent(p.addr);
    if (u && u.pathname.includes('/dir')) return p.e.map;
    if (u && u.searchParams.get('query')) return D + encodeURIComponent(u.searchParams.get('query')) + (u.searchParams.get('query_place_id') ? '&destination_place_id=' + u.searchParams.get('query_place_id') : '');
    return D + p.lat + ',' + p.lng;
  }
  function pin(id) {
    sheet('장소', () => {
      const p = points(app, day).on.find(p => p.e.id === id); if (!p) return null; const e = p.e;
      return [[h('p', { class: 'kind' }, icon(e.kind), `${p.no}번 · ${e.time} · ${e.kind === '밥집' ? L.mealName(app.trip, e) : e.kind}`), h('h2', null, e.name),
        p.guess && h('p', { class: 'how' }, h('b', null, '임시 위치'), p.addr ? '예요. 적어둔 주소로는 위치를 아직 못 찾았어요' : "예요. 더보기 → 숙소 주소에 주소를 적으면 바뀌어요"),
        e.way && h('dl', null, Detail.row('가는 법', Detail.lines(e.way).map(x => h('p', null, x))))],
      [Detail.link(dirUrl(p), '구글 지도로 길찾기'), h('button', { class: 'quiet', onclick: () => Detail.event(app, id) }, '자세히 보기')]];
    }, { live: true });
  }
  const offSheet = () => sheet('지도에 없는 일정', () => [[h('h2', null, '지도에 없는 일정'), h('div', { class: 'choices' }, points(app, day).off.map(e =>
    h('button', { onclick: () => Detail.event(app, e.id) }, icon(e.kind, 22), h('span', { class: 'grow' }, e.name), h('small', null, e.time))))], h('button', { class: 'quiet', onclick: pick }, '지도 데이터 다시 넣기')]);

  /* 지도 데이터 넣기: live/map 한 칸만 쓰기 때문에 체크, 예약번호, 경비는 그대로예요 */
  function parse(list, trip) {
    if (!Array.isArray(list)) throw 0;
    const o = {};
    for (const x of list) {
      const m = /^(\d+)-(\d+)$/.exec(x.id), id = m && 'e' + m[1] + m[2].padStart(2, '0'), e = trip.events[id];
      if (!e || +e.day.slice(8) !== +x.day || !(Math.abs(x.lat) <= 90) || !(Math.abs(x.lng) <= 180)) throw 0;
      o[id] = { lat: +x.lat, lng: +x.lng, ...(x.guess ? { guess: true } : {}) };
    }
    if (!Object.keys(o).length) throw 0;
    return o;
  }
  function pick() {
    const f = h('input', { type: 'file', accept: '.json,application/json' });
    f.addEventListener('change', async () => {
      let o; try { o = parse(JSON.parse(await f.files[0].text()), app.raw); } catch { return toast('이 파일은 지도 데이터가 아니에요'); }
      fitted = ''; app.set('map', o); toast(`장소 ${Object.keys(o).length}곳을 넣었어요`); UI.isOpen() && close();
    });
    f.click();
  }

  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function load() {
    if (window.google && google.maps && google.maps.importLibrary) return Promise.resolve();
    return new Promise((ok, no) => {
      window.__mapsReady = ok;
      const s = h('script', { src: 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(MAPS_KEY) + '&v=weekly&language=ko&loading=async&callback=__mapsReady', async: true });
      s.onerror = () => { s.remove(); no(); }; document.head.append(s); setTimeout(no, 15000);
    });
  }
  const fail = why => { state = why; box.hidden = true; window.App && App.draw(); };
  window.gm_authFailure = () => fail('denied');
  async function open() {
    state = 'loading';
    try {
      await load();
      const [{ Map, OverlayView }] = await Promise.all([google.maps.importLibrary('maps')]);
      if (state !== 'loading') return;
      const t = document.documentElement.dataset.theme, dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      map = new Map(canvas, { center: { lat: 0, lng: 0 }, zoom: 2, maxZoom: 19, disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy', colorScheme: dark ? 'DARK' : 'LIGHT' });
      layer = new (class extends OverlayView {
        onAdd() { this.el = h('div', { class: 'pins' }); this.getPanes().overlayMouseTarget.append(this.el); }
        onRemove() { this.el.remove(); }
        draw() { drawPins(this); }
      })();
      layer.setMap(map); state = 'ready'; fitted = ''; paint();
    } catch { fail('failed'); }
  }
  function drawPins(l) {
    const pr = l.getProjection(); if (!pr || !l.el) return;
    const px = p => pr.fromLatLngToDivPixel(new google.maps.LatLng(p.lat, p.lng));
    const ps = shown.map(p => { const q = px(p); return { x: q.x, y: q.y, big: p.next, tag: p.guess }; }), c0 = pr.fromLatLngToContainerPixel(new google.maps.LatLng(0, 0)), d0 = pr.fromLatLngToDivPixel(new google.maps.LatLng(0, 0)), ox = d0.x - c0.x, oy = d0.y - c0.y,
      o = spread(ps, { l: ox + 2, r: ox + canvas.clientWidth - 2, t: oy + 62, b: oy + canvas.clientHeight - 82 });
    l.el.replaceChildren(...shown.flatMap((p, i) => {
      const a = ps[i], b = o[i], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), name = `${p.no}번 ${p.e.time} ${p.e.name}${p.guess ? ' 임시 위치' : ''}`;
      const at = (x, y) => `left:${x}px;top:${y}px`, btn = h('button', { class: 'pin' + (p.next ? ' next' : '') + (p.guess ? ' guess' : ''), 'aria-label': name, style: at(b.x, b.y), onclick: () => pin(p.e.id) }, h('span', null, icon(p.e.kind, 18), h('b', null, p.no)), p.guess && h('i', null, '임시 위치'));
      google.maps.OverlayView.preventMapHitsFrom(btn);
      return [d > 8 && h('i', { class: 'lead', style: `${at(b.x, b.y)};width:${d}px;transform:rotate(${Math.atan2(dy, dx)}rad)` }), h('i', { class: 'spot', style: at(a.x, a.y) }), btn];
    }).filter(Boolean), ...(me ? [(q => h('i', { class: 'me', 'aria-label': '내 위치', style: `left:${q.x}px;top:${q.y}px` }))(px(me))] : []));
  }
  function fit(l) {
    const b = new google.maps.LatLngBounds(), PAD = .003;   // 너무 가까이 당겨지지 않게 둘레를 조금 둬요
    l.forEach(p => { b.extend({ lat: p.lat + PAD, lng: p.lng + PAD }); b.extend({ lat: p.lat - PAD, lng: p.lng - PAD }); });
    // 전체 보기에서는 몰린 핀이 옆으로 벌어질 자리를 넉넉히 둬요
    const v = Math.min(150, canvas.clientHeight * .34);
    map.fitBounds(b, whole && l.length > 4 ? { top: v, bottom: v, left: 104, right: 104 } : { top: 72, bottom: 88, left: 44, right: 44 });
  }
  function paint() {
    if (state !== 'ready' || box.hidden) return;
    const { on, off, find } = points(app, day), city = center(on), far = on.length - city.length, ph = L.phase(app.trip, app.now()), n = ph.day === day && L.nextEvent(app.trip, day, app.now(), app.done);
    on.forEach(p => { p.next = !!n && n.event.id === p.e.id; }); find.forEach(locate);
    if (whole === null) whole = on.some(p => p.next && !city.includes(p));   // 다음 갈 곳이 멀리 있으면 처음부터 다 보여줘요
    shown = on;
    lines.forEach(x => x.setMap(null)); lines = [];
    const color = css('--accent');
    on.slice(1).forEach((b, i) => {
      const a = on[i], path = [{ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }], trip = km(a, b) > 30;   // 30km가 넘으면 도시를 옮기는 비행기, 기차
      lines.push(new google.maps.Polyline(trip ? { map, path, strokeOpacity: 0, clickable: false, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: .9, strokeColor: color, strokeWeight: 3, scale: 3 }, offset: '0', repeat: '16px' }] } : { map, path, strokeColor: color, strokeOpacity: .8, strokeWeight: 4, clickable: false }));
    });
    layer.draw();
    const key = day + whole + on.length; if (key !== fitted && on.length) { fitted = key; fit(whole ? on : city); }
    const b = (t, f, c) => h('button', { class: c || '', onclick: f }, t);
    tools.replaceChildren(...[far > 0 && b(whole ? '시내만 보기' : `멀리 있는 ${far}곳도 보기`, () => { whole = !whole; paint(); }, 'up'),
      h('div', null, off.length ? b(`지도에 없는 일정 ${off.length}개`, offSheet) : h('span'), b('내 위치', locateMe))].filter(Boolean));
  }
  function locateMe() {
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 알 수 없어요');
    toast('내 위치를 찾고 있어요');
    navigator.geolocation.getCurrentPosition(p => { me = { lat: p.coords.latitude, lng: p.coords.longitude }; document.querySelector('.toast')?.remove(); layer.draw(); map.panTo(me); if (map.getZoom() < 14) map.setZoom(15); },
      e => toast(e.code === 1 ? '위치 권한이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요' : '지금은 위치를 찾지 못했어요'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  const WHY = { nokey: '지도 키를 아직 넣지 않았어요', offline: '인터넷이 없어서 지도를 못 보여드려요', failed: '지도를 불러오지 못했어요', denied: '지도를 쓸 수 없어요. 키 설정이나 하루 한도를 확인해 주세요' };
  window.MapView = {
    box, points, center, spread, km, parse, pick,
    /* 지도를 보여줄 수 없는 이유. 없으면 지도를 보여줘요 */
    why(a) {
      if (!a.store.live.map) return { text: '지도 데이터를 아직 넣지 않았어요', btn: '지도 데이터 넣기', act: pick };
      const w = !window.MAPS_KEY ? 'nokey' : navigator.onLine === false || a.offline ? 'offline' : state === 'failed' || state === 'denied' ? state : '';
      return w && { text: WHY[w], btn: w !== 'nokey' && '다시 불러오기', act: () => { if (w === 'denied') return location.reload(); if (w === 'failed') state = 'idle'; a.draw(); } };
    },
    sync(a, d, top) {
      app = a; if (d !== day) { day = d; whole = null; }
      const show = top != null; if (!show) { box.hidden = true; me = null; whole = null; fitted = ''; return; }
      box.hidden = false; box.style.top = top + 'px';
      if (state === 'idle') { tools.replaceChildren(h('p', null, '지도를 불러오고 있어요')); open(); } else paint();
    },
  };
})();
