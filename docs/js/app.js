(function () {
  const { h, icon, toast } = UI, L = Logic, S = Store;
  const q = new URLSearchParams(location.search);
  // 주소 끝에 ?now=연-월-일T시:분 을 적으면 그 시각(여행지 시간)으로 시험해볼 수 있어요
  const fixed = q.get('now') ? Date.parse(q.get('now') + ':00+02:00') : null;
  if (/^(light|dark)$/.test(q.get('theme') || '')) document.documentElement.dataset.theme = q.get('theme');
  const now = () => fixed || Date.now();
  const TABS = [['today', '오늘'], ['plan', '일정'], ['all', '전체'], ['book', '예약'], ['money', '경비'], ['more', '더보기']];
  let tab = 'today';
  const app = window.App = { store: S, set: S.set, draw, go, now, get offline() { return offline; } };
  const main = h('main'), nav = h('nav', { 'aria-label': '메뉴' }, TABS.map(([id, name]) => h('button', { 'data-t': id, onclick: () => go(id) }, icon(id, 25), h('span', null, name))));
  const ENTER = { plan: () => Plan.enter(app, now()), money: () => Money.enter(app, now()) };
  const VIEW = { today: () => Today(app, now()), plan: () => Plan.view(app), all: () => All(app, now()), book: () => Book(app, now()), money: () => Money(app, now()), more: () => More(app, now()) };

  function go(id) {
    if (id === tab) return tab === 'plan' ? Plan.top() : scrollTo({ top: 0, behavior: 'smooth' });
    tab = id; ENTER[id] && ENTER[id](); draw(); scrollTo(0, 0);
    main.classList.remove('enter'); main.offsetHeight; main.classList.add('enter'); setTimeout(() => main.classList.remove('enter'), 300);
  }
  const full = (title, text, btn) => h('div', { class: 'full' }, h('div', { class: 'grow' }, h('h1', null, title), text && h('p', null, text)), btn);
  function gate() {
    const btn = (t, f, c) => h('button', { class: 'btn ' + (c || ''), onclick: f }, t);
    if (S.state === 'login') return full('우리 둘의 여행,\n같이 챙겨요', S.error || '허용된 Google 계정으로 로그인하면 볼 수 있어요', btn('Google로 로그인', () => S.login()));
    if (S.state === 'denied') return full('이 계정으로는\n볼 수 없어요', `${S.user ? S.user.email + ' 계정은 ' : ''}허용되지 않았어요. 규칙을 방금 바꿨다면 다시 확인해 주세요`, [btn('다시 확인하기', () => location.reload()), h('button', { class: 'quiet', onclick: () => S.logout() }, '다른 계정으로 로그인')]);
    if (S.state === 'empty') return full('여행 데이터가\n아직 없어요', 'Firebase에 데이터를 넣으면 여기에 나타나요');
    if (S.state === 'setup') return full('거의 다 됐어요', 'Firebase 연결 정보를 넣으면 시작할 수 있어요');
    return full('불러오고 있어요', '잠시만 기다려 주세요');
  }
  function draw() {
    const ready = S.state === 'ready' && S.trip;
    nav.hidden = !ready; 
    if (!ready) { if (UI.isOpen()) UI.close(); return main.replaceChildren(gate()); }
    app.raw = S.trip; app.trip = L.merge(S.trip, S.live); app.done = S.live.done || {}; app.packed = S.live.pack || {};
    app.me = (Object.entries(S.trip.members || {}).find(([, m]) => S.user && m.email === S.user.email) || [])[0];
    nav.childNodes.forEach(b => { const on = b.dataset.t === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    const off = offline && h('p', { class: 'offline', role: 'status' }, S.pending ? `인터넷이 없어요. 적은 내용 ${S.pending}개는 연결되면 저장돼요` : '인터넷이 없어요. 저장된 내용을 보여드려요');
    document.body.classList.toggle('onmap', tab === 'plan');
    const out = [off, ...VIEW[tab]()].filter(Boolean);
    // 지도가 깜빡이지 않게, 같은 화면이면 그대로 둬요
    const root = out[out.length - 1];
    if (root && root === main.lastChild) { while (main.firstChild !== root) main.firstChild.remove(); main.prepend(...out.slice(0, -1)); }
    else if (out.length !== main.children.length || out.some((x, i) => x !== main.children[i])) main.replaceChildren(...out);
    if (tab !== 'plan') Plan.leave();
  }
  // 잠깐 끊긴 건 알리지 않아요
  let offline = false, ot;
  function net() {
    if (S.online) { clearTimeout(ot); ot = 0; offline = false; }
    else if (!offline && !ot) ot = setTimeout(() => { ot = 0; offline = true; draw(); }, navigator.onLine ? 4000 : 300);
  }
  S.onReject = () => toast('저장할 권한이 없어요'); S.onFull = () => toast('휴대폰 저장 공간이 부족해요');
  document.body.append(main, nav);
  S.subscribe(() => { net(); draw(); UI.refresh(); });
  addEventListener('offline', () => { window.BACKEND && BACKEND.sleep(); draw(); }); addEventListener('online', () => { window.BACKEND && BACKEND.wake(); draw(); });
  if (window.BACKEND) S.start(window.BACKEND); else { S.state = 'setup'; draw(); }

  let last = Math.floor(now() / 60000);
  const tick = () => { const m = Math.floor(now() / 60000); if (m !== last) { last = m; draw(); } };
  setInterval(tick, 5000); document.addEventListener('visibilitychange', () => document.hidden || tick());
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const sw = navigator.serviceWorker, had = !!sw.controller; let fresh = false;
    // 새 버전을 받으면 바로 새 화면으로 바꿔요. 창을 열고 적는 중이면 닫을 때까지 기다려요
    const swap = () => { if (fresh && !UI.isOpen()) { fresh = false; location.reload(); } };
    sw.addEventListener('controllerchange', () => { fresh = had; swap(); }); setInterval(swap, 1000);
    sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => document.hidden || r.update().catch(() => {})), () => {});
  }
})();
