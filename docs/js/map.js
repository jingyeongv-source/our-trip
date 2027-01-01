/* 일정 지도(Google Maps JavaScript API만 써요). 일정 탭을 열 때 한 번만 불러오고, 그 뒤로는 핀과 선만 바꿔요.
   키는 이 파일에 없어요. 로그인한 뒤 Firebase(live/mapsKey)에서만 가져와요. */
(function () {
  const { h, icon, sheet, close, toast, ask } = UI, L = Logic, R = Math.PI / 180;
  let state = 'idle', map, layer, lines = [], me = null, whole = false, city = [], fitted = '', panned = null, last = '', shown = [], app, day, full = false, focus = null, named = null, W = 34, H = 34, host = null;
  const canvas = h('div', { class: 'canvas' }), tools = h('div', { class: 'maptools' }), note = h('div', { class: 'mapnote', role: 'status', hidden: true });
  const box = h('div', { class: 'mapbox' }, canvas, note, tools);

  /* 지도 색. 큰길, 물, 공원, 동네 이름만 연하게 남겨요 */
  const look = (c, local) => [
    { elementType: 'geometry', stylers: [{ color: c.land }] }, { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: c.text }] }, { elementType: 'labels.text.stroke', stylers: [{ color: c.land }, { weight: 3 }] },
    { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] }, { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: c.city }] },
    { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: c.green }] }, { featureType: 'landscape', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] }, { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: c.park }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    { featureType: 'road', elementType: 'labels', stylers: [{ visibility: local ? 'on' : 'off' }] }, { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: c.road }] }, { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: c.high }] },
    { featureType: 'road.local', stylers: [{ visibility: local ? 'on' : 'off' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: c.water }] }, { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: c.wtext }] }, { featureType: 'water', elementType: 'labels.text.stroke', stylers: [{ visibility: 'off' }] }];
  const LIGHT = { city: '#59616b', land: '#f5f6f7', text: '#6f7782', green: '#daf3e2', park: '#c9ebd2', road: '#dfe3ec', high: '#b3bedb', water: '#a5d9ee', wtext: '#4f8fae' };
  const DARK = { city: '#8b95a1', green: '#1c2723', land: '#1d2126', text: '#8b95a1', park: '#1f2e27', road: '#2c323a', high: '#39414b', water: '#14283c', wtext: '#5c7f9f' };
  const media = matchMedia('(prefers-color-scheme: dark)'), dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : media.matches; };
  const styles = () => look(dark() ? DARK : LIGHT, !!host);
  media.addEventListener('change', () => { if (map) { map.setOptions({ styles: styles(), backgroundColor: dark() ? DARK.land : LIGHT.land }); paint(); } });

  const km = (a, b) => { const x = (b.lng - a.lng) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371; };
  const size = l => { const a = l.map(p => p.lat), o = l.map(p => p.lng); return km({ lat: Math.min(...a), lng: Math.min(...o) }, { lat: Math.max(...a), lng: Math.max(...o) }); };
  /* 가까운 곳끼리 묶어서 가장 큰 묶음(시내)을 찾아요 */
  function groupsOf(points) {
    const left = [...points], groups = [];
    while (left.length) { const g = [left.shift()]; for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (km(g[i], left[j]) < 4) g.push(...left.splice(j, 1)); groups.push(g); }
    return groups.sort((a, b) => b.length - a.length);
  }
  function center(points) {
    const groups = groupsOf(points);
    return groups.length > 1 && size(points) > 8 && size(groups[0]) < size(points) * .5 ? groups[0] : points;
  }
  /* 처음 화면에 담을 곳. 비행기 타는 날은 도착해서 묵는 도시, 다른 날은 일정이 가장 많은 곳이에요.
     하루에 다니는 곳이 모두 가까우면 숙소가 빠지지 않게 다 담아요 */
  function focusOn(on, fly) {
    const g = groupsOf(on), all = size(on); if (g.length < 2 || all <= 8) return on;
    const tonight = g.find(l => l.some(p => p.pm)); if (fly && tonight) return tonight;
    const c = tonight && tonight.length === g[0].length ? tonight : g[0];
    return size(c) >= all * .5 || all < 25 && on.some(p => (p.am || p.pm) && !c.includes(p)) ? on : c;
  }
  /* 겹친 핀 벌리기: 핀마다 원래 자리에서 가장 가까운 빈자리를 찾아요.
     화면 안의 장소는 화면 밖이나 버튼 아래로 나가지 않아요 */
  const STEPS = []; for (let x = -320; x <= 320; x += 8) for (let y = -320; y <= 320; y += 8) STEPS.push([x, y, x * x + y * y]);
  STEPS.sort((a, b) => a[2] - b[2]);
  function spread(ps, view, blocks) {
    const out = [], done = [...(blocks || [])], side = (p, x, y) => { const w = Math.max(W, p.tag || 0) / 2; return [[x - W / 2, x + W / 2, y - H / 2, y + H / 2], ...(p.tag ? [[x - w, x + w, y + H / 2, y + H / 2 + 20]] : [])]; };   // tag: 핀 밑 이름표 너비
    const free = l => l.every(b => done.every(d => b[1] <= d[0] || b[0] >= d[1] || b[3] <= d[2] || b[2] >= d[3]));
    for (const i of ps.map((_, i) => i)) {
      const p = ps[i], seen = view && p.x >= view.l && p.x <= view.r && p.y >= view.t && p.y <= view.b;
      const inside = l => !seen || l.every(b => b[0] >= view.l && b[1] <= view.r && b[2] >= view.t && b[3] <= view.b);
      let at = STEPS.find(([x, y]) => { const b = side(p, p.x + x, p.y + y); return free(b) && inside(b); }) || STEPS.find(([x, y]) => free(side(p, p.x + x, p.y + y))) || [0, 0];
      out[i] = { x: p.x + at[0], y: p.y + at[1] }; done.push(...side(p, out[i].x, out[i].y));
    }
    return out;
  }

  function points(a, d) {
    const on = [], off = []; let n = 0;   // 숙소는 번호 대신 침대 표시예요
    for (const e of L.eventsOf(a.trip, d)) e.pos ? on.push({ e, lat: e.pos.lat, lng: e.pos.lng, guess: !!e.pos.guess, no: e.kind === '호텔' ? 0 : ++n }) : off.push(e);
    return { on, off };
  }
  /* 키가 필요 없는 구글 지도 길찾기 링크. from이 있으면 거기서 출발해요 */
  // 위치가 없거나 임시일 때는 적어둔 숙소 주소를 써요
  const addrOf = (t, x) => { if (!x || x.swap || x.other || x.pos && !x.pos.guess) return ''; const h = x.home; if (h && h.pos && !h.pos.guess) return ''; const id = x.stay || h && h.stay || x.kind === '호텔' && x.day && t.days[x.day].stay, s = id && t.stays[id]; return s && s.addr || ''; };
  function dirUrl(a, e, from) {
    const t = a.trip, D = new URL('https://www.google.com/maps/dir/?api=1'), P = D.searchParams, changed = e.added || e.swap || e.mod.pos, s = e.kind === '호텔' && t.stays[t.days[e.day].stay], ll = p => p.lat + ',' + p.lng;
    const to0 = addrOf(t, e);
    if (to0 && (e.home || e.kind === '호텔') && !(e.map && !e.stale && !e.pos && !e.home)) P.set('destination', to0);
    else if (!changed && e.map) {
      const u = new URL(e.map), q = u.searchParams; if (u.pathname.includes('/dir') && !e.stale) return e.map;
      const to = s && s.addr && !e.mod.day ? s.addr : q.get('destination') || q.get('query'); if (!to) return e.map;
      P.set('destination', to); if (to === q.get('query') && q.get('query_place_id')) P.set('destination_place_id', q.get('query_place_id'));
    } else if (e.pos || e.home && e.home.pos) P.set('destination', ll(e.pos || e.home.pos));
    else if (changed) P.set('destination', [e.name, t.days[e.day].city].filter(Boolean).join(', '));
    else return null;
    const o = from && (from.pos || from.home && from.home.pos), fa = addrOf(t, from); if (fa) P.set('origin', fa); else if (o) P.set('origin', ll(o));
    return D.href;
  }
  /* 그날(없으면 같은 도시의) 시내 가운데 */
  function near(a, d) {
    const ds = [d, ...Object.keys(a.trip.days).filter(x => x !== d && a.trip.days[x].city === a.trip.days[d].city)];
    for (const x of ds) { const l = center(points(a, x).on); if (l.length) return { lat: l.reduce((s, p) => s + p.lat, 0) / l.length, lng: l.reduce((s, p) => s + p.lng, 0) / l.length }; }
    return null;
  }
  /* 고치기 창의 작은 지도: 누르거나 핀을 끌어서 위치를 골라요.
     새 지도를 만들지 않고, 이미 불러온 지도를 잠깐 이 창으로 옮겨서 써요 */
  let P = null;
  function picker(o) {
    app = o.app;   // 일정 탭을 한 번도 안 열고 고칠 때도 있어요
    const c = h('div', { class: 'pickmap' }), msg = h('div', { class: 'mapnote' }), el = h('div', { class: 'pickbox' }, c, msg);
    const me = { c, msg, old: o.old, near: o.near, pos: o.pos, take(q) { me.pos = { lat: q.lat(), lng: q.lng() }; layer.draw(); o.pick(me.pos); },
      view() { const v = me.pos || me.near; if (v) { map.setZoom(me.pos ? 16 : 13); map.setCenter({ lat: v.lat, lng: v.lng }); } } };
    new ResizeObserver(() => c.clientWidth ? grab(me) : c.isConnected || release(me)).observe(c);
    return { el, set(p) { me.pos = p; if (host === me) { me.view(); layer.draw(); } } };
  }
  function grab(p) {
    P = p; if (host === p) return;
    if (state !== 'ready') {
      const w = why(), t = state === 'loading' ? '지도를 불러오고 있어요' : w ? w.short : '';
      return p.msg.replaceChildren(h('p', null, t || '지도에서 위치를 고를 수 있어요'), ...(t ? [] : [h('button', { class: 'textlink', type: 'button', onclick: () => { open(); grab(p); } }, '지도 열기')]));
    }
    host = p; p.msg.hidden = true; p.c.append(canvas); lines.forEach(x => x.setMap(null)); lines = [];
    map.setOptions({ gestureHandling: 'greedy', styles: styles() }); p.view(); layer.draw();
  }
  function release(p) {
    if (P === p) P = null; if (host !== p) return;
    host = null; box.prepend(canvas); map.setOptions({ gestureHandling: full ? 'greedy' : 'none', styles: styles() }); fitted = ''; paint();
  }
  function drawPick(px, pr) {
    const at = q => `left:${q.x}px;top:${q.y}px`, p = host.pos, out = [];
    if (host.old && !(p && km(p, host.old) < .005)) out.push(h('i', { class: 'was', style: at(px(host.old)) }));
    if (p) {
      const b = h('button', { class: 'drop', type: 'button', 'aria-label': '끌어서 위치 옮기기', style: at(px(p)) }, h('i')); let s = null;
      google.maps.OverlayView.preventMapHitsAndGesturesFrom(b);
      b.addEventListener('pointerdown', e => { const q = px(p); s = { x: e.clientX, y: e.clientY, q }; b.setPointerCapture(e.pointerId); });
      b.addEventListener('pointermove', e => { if (s) { s.to = { x: s.q.x + e.clientX - s.x, y: s.q.y + e.clientY - s.y }; b.style.left = s.to.x + 'px'; b.style.top = s.to.y + 'px'; } });
      b.addEventListener('pointerup', () => { const t = s && s.to; s = null; if (t) host.take(pr.fromDivPixelToLatLng(new google.maps.Point(t.x, t.y))); });
      out.push(b);
    }
    return out;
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
  /* 아껴 쓰기: 이 기기에서 지도를 연 횟수를 세고, 하루 50번이 넘으면 열지 않아요 */
  const MAX = 50, COUNT = 'maps-count', today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };
  let mem = { d: '', n: 0 };
  const used = () => { let c = mem; try { c = JSON.parse(localStorage.getItem(COUNT)) || mem; } catch {} return c.d === today() ? Math.max(+c.n || 0, mem.d === c.d ? mem.n : 0) : 0; };
  const count = () => { mem = { d: today(), n: used() + 1 }; try { localStorage.setItem(COUNT, JSON.stringify(mem)); } catch {} };
  const key = () => (app.store.live.mapsKey || '').trim();
  function load() {
    if (window.google && google.maps && google.maps.importLibrary) return Promise.resolve();
    return new Promise((ok, no) => {
      window.__mapsReady = ok;
      const s = h('script', { src: 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key()) + '&v=weekly&language=ko&loading=async&callback=__mapsReady', async: true });
      s.onerror = () => { s.remove(); no(); }; document.head.append(s); setTimeout(no, 15000);
    });
  }
  const fail = w => { if (state === w) return; state = w; if (full) history.back(); if (host) { const p = host; release(p); P = p; } paint(); if (P) { P.msg.hidden = false; grab(P); } };
  window.gm_authFailure = () => state === 'limit' || fail('denied');
  // 구글은 한도 초과 같은 이유를 콘솔에만 적어줘서, 그 글을 보고 알맞은 안내를 보여줘요
  const log = console.error; console.error = (...a) => { const m = /Google Maps.*?(\w+MapError)/.exec(String(a[0])); if (m) fail(m[1] === 'OverQuotaMapError' ? 'limit' : 'denied'); log.apply(console, a); };
  async function open() {
    if (state !== 'idle') return; if (!map && used() >= MAX) return fail('cap'); state = 'loading';
    try {
      await load(); const { Map, OverlayView } = await google.maps.importLibrary('maps'); if (state !== 'loading') return;
      if (!map) {
        count(); map = new Map(canvas, { center: { lat: 45, lng: 10 }, zoom: 4, maxZoom: 19, disableDefaultUI: true, clickableIcons: false, keyboardShortcuts: false, gestureHandling: 'none', isFractionalZoomEnabled: true, styles: styles(), backgroundColor: dark() ? DARK.land : LIGHT.land });
        layer = new (class extends OverlayView {
          onAdd() { this.el = h('div', { class: 'pins' }); this.getPanes().overlayMouseTarget.append(this.el); }
          onRemove() { this.el.remove(); }
          draw() { drawPins(this); }
        })();
        layer.setMap(map); map.addListener('click', e => host ? host.take(e.latLng) : full || Plan.turn(true));
      }
      state = 'ready'; fitted = ''; paint(); P && P.c.clientWidth && grab(P);
    } catch { fail('failed'); }
  }
  /* 숙소 핀을 누르면 나오는 말 */
  const roleOf = p => p.am ? '아침 출발' : '오늘 숙소', innOf = p => p.bed ? roleOf(p) + ' · ' + p.bed.name : '';
  function drawPins(l) {
    const pr = l.getProjection(); if (!pr || !l.el) return;
    const ll = p => new google.maps.LatLng(p.lat, p.lng), px = p => pr.fromLatLngToDivPixel(ll(p));
    if (host) return l.el.replaceChildren(...drawPick(px, pr));
    const z = { lat: 0, lng: 0 }, c0 = pr.fromLatLngToContainerPixel(ll(z)), d0 = px(z), ox = d0.x - c0.x, oy = d0.y - c0.y, cw = canvas.clientWidth, ch = canvas.clientHeight;
    W = H = full ? 48 : 34;
    const ps = shown.map(p => { const q = px(p); return { x: q.x, y: q.y, tag: p.tag ? p.tag.length * 11 + 12 : 0 }; });
    const btn = [...tools.querySelectorAll('button')].map(b => [ox + b.offsetLeft - 2, ox + b.offsetLeft + b.offsetWidth + 2, oy + b.offsetTop - 2, oy + b.offsetTop + b.offsetHeight + 2]);
    const o = spread(ps, full ? { l: ox + 4, r: ox + cw - 4, t: oy + 4, b: oy + ch - 24 } : { l: ox + 2, r: ox + cw - 2, t: oy + 8, b: oy + ch - 24 }, btn);
    l.el.replaceChildren(...shown.flatMap((p, i) => {
      const a = ps[i], b = o[i], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), at = (x, y) => `left:${x}px;top:${y}px`;
      const btn = h('button', { class: 'pin' + (p.bed ? ' from' : '') + (p.guess ? ' guess' : '') + (p.ids.includes(focus) ? ' on' : ''), 'data-id': p.e.id, 'data-ids': p.ids.join(' '), 'data-k': p.bed ? '호텔' : p.e.kind, 'aria-label': (p.bed ? innOf(p) : `${p.no}번 ${p.e.time} ${p.e.kind} ${p.e.name}`) + (p.guess ? ' 대략 위치' : ''), style: at(b.x, b.y) + `;width:${W}px;height:${H}px`,
        onclick: () => { const n = innOf(p), again = named === p.e.id; named = n && !again ? p.e.id : null; layer.draw(); if (full && p.bed && !again) return; p.bed && full ? Plan.hotel(app, p.bed) : full ? Detail.event(app, p.e.id) : Plan.reveal(p.e.id); } }, h('span', null, p.bed ? icon('호텔', 18) : p.no), p.tag && h('i', null, p.tag), named === p.e.id && h('strong', null, innOf(p)));
      google.maps.OverlayView.preventMapHitsFrom(btn);
      return [d > 6 && h('i', { class: 'lead', style: `${at(b.x, b.y)};width:${d}px;transform:rotate(${Math.atan2(dy, dx)}rad)` }), d > 6 && h('i', { class: 'spot', style: at(a.x, a.y) }), btn];
    }).filter(Boolean), ...(me ? [(q => h('i', { class: 'me', 'aria-label': '내 위치', style: `left:${q.x}px;top:${q.y}px` }))(px(me))] : []));
  }
  function fit(l) {
    const b = new google.maps.LatLngBounds(), PAD = .0015, v = Math.min(150, canvas.clientHeight * .3);   // 너무 가까이 당겨지지 않게 둘레를 조금 둬요
    l.forEach(p => { b.extend({ lat: p.lat + PAD, lng: p.lng + PAD }); b.extend({ lat: p.lat - PAD, lng: p.lng - PAD }); });
    const [x, t, u] = full ? whole && l.length > 4 ? [90, v, v] : [48, 60, 90] : [32, 26, 44];
    map.fitBounds(b, { top: t, bottom: u, left: x, right: x });
  }
  /* 비행기나 도시 간 기차로 가는 구간은 선을 긋지 않아요. 아침 숙소에서 첫 일정까지는 비행기일 때만 빼요 */
  function routes(a, d, on) {
    const all = L.eventsOf(a.trip, d), out = []; let run = on.slice(0, 1);
    for (let i = 1; i < on.length; i++) {
      const p = on[i - 1], q = on[i], from = all.findIndex(e => e.id === p.e.id), to = all.findIndex(e => e.id === q.e.id);
      const ride = all.slice(from + 1, to + 1).map(e => [e.name, e.way, e.base && e.base.way].join(' ')).join(' ');
      const first = on[0].e.id === 'start' && on.slice(0, i).every(x => km(x, on[0]) < .05);
      if (km(p, q) > 15 && (first ? /✈|비행기/ : /✈|비행기|기차/).test(ride)) { out.push(run); run = [q]; } else run.push(q);
    }
    out.push(run); return out.filter(l => l.length > 1);
  }
  function paint() {
    if (!app || host) return;
    const w = why(); note.hidden = !w; canvas.style.visibility = w ? 'hidden' : ''; tools.hidden = !!w;
    if (w) { note.replaceChildren(h('p', null, w.text), ...(w.btn ? [h('button', { class: 'textlink', onclick: w.act }, w.btn)] : [])); return; }
    if (state === 'idle') { tools.replaceChildren(h('p', null, '지도를 불러오고 있어요')); return open(); }
    if (state !== 'ready' || !canvas.clientWidth) return;
    // 번호 있는 곳 + 호텔(아침 출발, 짐 싸기, 휴식). 호텔은 번호 대신 침대 표시예요
    const st = L.startOf(app.trip, day), no = Object.fromEntries(points(app, day).on.map(p => [p.e.id, p.no]));
    const at = x => x && (x.pos || x.rough), evs = L.eventsOf(app.trip, day);
    const path = [...(at(st) ? [{ e: st, bed: st, am: true }] : []), ...evs.map(e => e.kind === '호텔' ? at(e) && { e, pm: true, bed: { ...e, event: e.id, stay: e.added || e.swap || e.other ? null : app.trip.days[day].stay } } : e.pos ? { e, no: no[e.id] } : at(e.home) ? { e, bed: e.home } : null).filter(Boolean)]
      .map(p => { const q = at(p.bed || p.e); return { ...p, lat: q.lat, lng: q.lng, guess: !!q.guess, ids: [p.e.id] }; });
    const on = []; for (const p of path) { const q = p.bed && on.find(q => q.bed && km(p, q) < .05); if (q) { q.ids.push(p.e.id); q.am = q.am || p.am; q.pm = q.pm || p.pm; } else on.push(p); }   // 같은 호텔은 핀 하나로
    const two = on.some(p => p.am && !p.pm) && on.some(p => p.bed && !p.am);   // 숙소를 옮기는 날
    for (const p of on) p.tag = [two && p.bed && roleOf(p), p.guess && '대략 위치'].filter(Boolean).join(' · ');
    city = focusOn(on, evs.some(e => /✈|비행기/.test(e.name))); const far = on.length - city.length, away = on.some(p => p.am && !city.includes(p));
    shown = on; lines.forEach(x => x.setMap(null));
    const dot = { icon: { path: 'M 0,-1 0,1', strokeOpacity: .9, strokeColor: css('--route'), strokeWeight: 3, scale: 2 }, offset: '0', repeat: '11px' };
    lines = routes(app, day, path).map(l => new google.maps.Polyline({ map, path: l.map(p => ({ lat: p.lat, lng: p.lng })), strokeOpacity: 0, clickable: false, icons: [dot] }));
    const b = (t, f, c) => h('button', { class: c || '', onclick: f }, t), wide = c => far > 0 && b(whole ? '시내만 보기' : away ? '아침 숙소까지 보기' : '전체 보기', () => { whole = !whole; paint(); }, c);
    tools.replaceChildren(...[wide('all'), full && b('내 위치', locateMe, 'mine')].filter(Boolean));
    layer.draw();
    const k = [day, whole, on.map(p => p.lat + ',' + p.lng)].join('|'); if (k !== fitted && on.length && !(fitted === 'pan' && k === last)) { fitted = last = k; fit(whole ? on : city); }
  }
  /* 목록을 내리면 지도를 크게 보고 움직일 수 있어요. 휴대폰 뒤로 가기로도 돌아와요 */
  function setFull(x) { full = x; me = null; map && map.setOptions({ gestureHandling: x ? 'greedy' : 'none' }); if (!x) fitted = ''; Plan.lowered(x); setTimeout(paint, 300); }
  function expand() { if (full) return; history.pushState({ full: 1 }, ''); setFull(true); }
  addEventListener('popstate', e => { if (full && !(e.state && e.state.full)) setFull(false); });
  let rt = 0; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { if (state === 'ready' && !host && canvas.clientWidth) { paint(); layer.draw(); } }, 120); }).observe(box);
  /* 목록을 보다가 지금 일정의 핀이 지도 밖에 있으면 그 핀으로 옮겨요 */
  function follow(on) {
    if (state !== 'ready' || full || host) return; const p = shown.find(p => p.ids.includes(focus)), q = p && box.querySelector(`.pin[data-id="${p.e.id}"]`); if (!q) return;
    const a = q.getBoundingClientRect(), b = box.getBoundingClientRect(), near = city.includes(p);
    if (!on || near) { if (fitted === 'pan') { fitted = ''; paint(); } }
    else if (fitted !== 'pan' ? a.left < b.left || a.right > b.right || a.top < b.top || a.bottom > b.bottom : panned !== focus) { map.panTo({ lat: p.lat, lng: p.lng }); fitted = 'pan'; panned = focus; }
  }
  function locateMe() {
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 알 수 없어요');
    toast('내 위치를 찾고 있어요');
    navigator.geolocation.getCurrentPosition(p => { me = { lat: p.coords.latitude, lng: p.coords.longitude }; document.querySelector('.toast')?.remove(); if (map.getZoom() < 15) map.setZoom(15); map.panTo(me); layer.draw(); },
      e => toast(e.code === 1 ? '위치 권한이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요' : '지금은 위치를 찾지 못했어요'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  /* 키 넣기: live/mapsKey 한 칸만 저장해요. 로그인한 두 사람만 읽을 수 있어요 */
  function keyIn(a) {
    app = a; const cur = key();
    ask({ title: '구글 지도 키', hint: 'Google Cloud에서 만든 키를 붙여넣어 주세요. 로그인한 두 사람만 볼 수 있게 저장돼요', current: key, cta: '저장', placeholder: 'AIza…', check: v => v && !/^[\w.-]{30,120}$/.test(v) && '키가 아닌 것 같아요. 처음부터 끝까지 복사했는지 봐주세요',
      save: async v => { close(); if (v === cur) return; const r = await app.set('mapsKey', v || null); if (r === 'denied') return; toast(v ? '지도 키를 저장했어요' : '지도 키를 지웠어요'); if (map || !/idle/.test(state)) setTimeout(() => location.reload(), 600); } });
  }
  const again = () => { if (state === 'failed') state = 'idle'; paint(); }, STAY = '. 일정은 그대로 볼 수 있어요';
  const WHY = { nokey: ['구글 지도 키를 넣으면 지도가 보여요', '지도 키 넣기', () => keyIn(app)], offline: ['인터넷이 없어서 지도를 못 보여드려요' + STAY, '다시 불러오기', again], failed: ['지도를 불러오지 못했어요' + STAY, '다시 불러오기', again],
    cap: [`오늘 이 기기에서 지도를 ${MAX}번 열어서 쉬고 있어요${STAY}. 내일 다시 나와요`], limit: ['오늘 지도 사용 한도를 다 썼어요' + STAY + '. 내일 다시 나와요'], denied: ['지도를 쓸 수 없어요. 키 설정을 확인해 주세요' + STAY, '지도 키 확인하기', () => keyIn(app)] };
  /* 지도를 보여줄 수 없는 이유. 없으면 지도를 보여줘요 */
  function why() {
    if (!app.store.live.map) return { text: '지도 데이터를 아직 넣지 않았어요', short: '지도 없이 좌표를 붙여넣을 수 있어요', btn: '지도 데이터 넣기', act: pick };
    if (state === 'cap' && used() < MAX) state = 'idle';   // 날짜가 바뀌면 다시 열어요
    const w = /cap|limit|denied/.test(state) ? state : !key() ? 'nokey' : navigator.onLine === false || app.offline ? 'offline' : state === 'failed' ? state : '';
    return w && { text: WHY[w][0], short: w === 'offline' ? '지도는 인터넷이 필요해요. 좌표는 붙여넣을 수 있어요' : '지금은 지도를 쓸 수 없어요. 좌표는 붙여넣을 수 있어요', btn: WHY[w][1], act: WHY[w][2] };
  }
  window.MapView = {
    box, points, center, spread, km, parse, pick, picker, near, keyIn, routes, isFull: () => full,
    /* 지도와 일정이 같이 쓰는 번호. 지도 데이터가 없으면 순서대로 매겨요 */
    numbers(a, d) { const l = a.store.live.map ? points(a, d).on.map(p => p.e) : L.eventsOf(a.trip, d); return Object.fromEntries(l.filter(e => e.kind !== '호텔').map((e, i) => [e.id, i + 1])); },
    /* url: 길찾기, route: 바로 앞 일정에서 출발하는 길찾기 */
    info(a, e) { const p = points(a, e.day).on.find(p => p.e.id === e.id); return { no: p && p.no, guess: p ? p.guess : !!e.rough, url: dirUrl(a, e), route: dirUrl(a, { ...e, stale: true }, a.trip.events[e.prev] || L.startOf(a.trip, e.day)) }; },
    sync(a, d) { app = a; if (d !== day) { day = d; whole = false; named = null; } paint(); },
    focus(id) { focus = id; box.querySelectorAll('.pin').forEach(p => p.classList.toggle('on', p.dataset.ids.split(' ').includes(id))); },
    follow, expand,
    leave() { if (full) history.back(); me = null; },
  };
})();
