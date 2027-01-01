/* 공통 부품: 요소 만들기, 아이콘, 아래에서 올라오는 창, 알림 */
(function () {
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
    return el;
  }
  const P = {
    관광: 'M4 20h16M6 20v-8M18 20v-8M10 20v-8M14 20v-8M4 12h16L12 5z',
    밥집: 'M7 4v6a2.5 2.5 0 0 0 5 0V4M9.5 4v16M17 20v-6M17 14c-2 0-2.5-2-2.5-4.500S15.500 4 17 4z',
    호텔: 'M4 19V6M4 16h16v3M20 16v-2.500a3 3 0 0 0-3-3h-6V16M7.500 13a1.600 1.600 0 1 0 0-3.200 1.600 1.600 0 0 0 0 3.200z',
    이동: 'M5 17h12M13.500 13.500 17 17l-3.500 3.500M19 7H7M10.500 3.500 7 7l3.500 3.500',
    기차: 'M8 4h8a2.500 2.500 0 0 1 2.500 2.500V14a2.500 2.500 0 0 1-2.500 2.500H8A2.500 2.500 0 0 1 5.500 14V6.500A2.500 2.500 0 0 1 8 4zM5.500 11h13M9 13.800h.1M15 13.800h.1M8.500 16.500 6.500 20M15.500 16.500l2 3.500',
    비행기: 'M21 12c0-.9-1-1.500-2.200-1.500H14.500L9.500 3.500H7.500l2.300 7H5.500L3.800 8.300H2.500L3.600 12l-1.100 3.700h1.300l1.700-2.200h4.300l-2.300 7h2l5-7h4.300C20 13.500 21 12.900 21 12z',
    today: 'M12 7.500V12l3 2M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z',
    plan: 'M5 6.500h14v13H5zM5 10.500h14M9 4v4M15 4v4',
    all: 'M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.1M4.500 12h.1M4.500 17.500h.1',
    book: 'M5 7h14v3.500a1.700 1.700 0 0 0 0 3.400V17H5v-3.100a1.700 1.700 0 0 0 0-3.400zM14 7.500v9',
    money: 'M4.500 7.500h15v11h-15zM4.500 7.500 15 4.500v3M15.500 13h1',
    more: 'M5 7h14M5 12h14M5 17h9',
    check: 'M6 12.500l4 4 8-9',
    plus: 'M12 5v14M5 12h14',
    expand: 'M14 4.500h5.500V10M19 5l-5.500 5.500M10 19.500H4.500V14M5 19l5.500-5.500',
    down: 'M7 10l5 5 5-5', right: 'M10 7l5 5-5 5',
  };
  function icon(name, size) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size || 20, height: size || 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    p.setAttribute('d', P[name] || ''); s.append(p); return s;
  }

  /* 아래에서 올라오는 창. 이미 열려 있으면 내용만 바꿔요.
     render()는 [내용, 아래 버튼]을 돌려줘요. live면 상대방이 고칠 때 다시 그리고,
     글자를 적는 창(live 아님)은 절대 다시 그리지 않아서 쓰던 글이 그대로 남아요. */
  let cur = null;
  function paint(keep) {
    const body = cur.box.querySelector('.sheet-body'), foot = cur.box.querySelector('.sheet-foot'), top = body.scrollTop;
    const out = cur.render();
    if (!out) return close();
    body.replaceChildren(...[out[0]].flat(9).filter(x => x != null && x !== false));
    foot.replaceChildren(...[out[1]].flat(9).filter(Boolean)); foot.hidden = !foot.firstChild;
    body.scrollTop = keep ? top : 0;
  }
  function sheet(title, render, opt) {
    opt = opt || {};
    if (cur) {
      Object.assign(cur, { render, live: !!opt.live, watch: opt.watch, left: opt.left });
      cur.box.setAttribute('aria-label', title); paint();
      const b = cur.box.querySelector('.sheet-body'); b.classList.remove('swap'); b.offsetHeight; b.classList.add('swap');
      if (!cur.box.contains(document.activeElement)) cur.box.focus({ preventScroll: true });
      return;
    }
    const back = document.activeElement;
    const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: -1 },
      h('div', { class: 'grab' }, h('i')), h('div', { class: 'sheet-body' }), h('div', { class: 'sheet-foot' }));
    const wrap = h('div', { class: 'scrim', onclick: e => e.target === wrap && close() }, box);
    const key = e => {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('a[href],button,input,select,textarea,summary')].filter(x => x.offsetParent); if (!f.length) return;
      const a = document.activeElement, last = f[f.length - 1];
      if (e.shiftKey && (a === f[0] || a === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); f[0].focus(); }
    };
    // 손잡이를 아래로 끌면 닫혀요
    const grab = box.firstChild; let y0 = null, dy = 0;
    grab.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); box.style.transition = 'none'; });
    grab.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); box.style.transform = `translateY(${dy}px)`; });
    const up = () => { if (y0 == null) return; y0 = null; box.style.transition = box.style.transform = ''; if (dy > 90) close(); };
    grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
    // 휴대폰 글자판이 올라와도 버튼이 가려지지 않게
    const vv = window.visualViewport, fit = () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop); wrap.style.paddingBottom = k > 80 ? k + 'px' : ''; box.style.maxHeight = k > 80 ? vv.height - 12 + 'px' : ''; };
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }

    cur = { box, render, live: !!opt.live, watch: opt.watch, left: opt.left, end() {
      const left = cur.left; cur = null; document.removeEventListener('keydown', key); document.body.classList.remove('locked');
      if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
      wrap.classList.remove('on'); wrap.style.pointerEvents = 'none'; setTimeout(() => wrap.remove(), 320);
      if (back && back.isConnected) back.focus({ preventScroll: true });
      left && left();   // 저장하지 않고 닫았을 때 알려줄 것
    } };
    paint();
    document.body.append(wrap); document.body.classList.add('locked'); document.addEventListener('keydown', key);
    history.pushState({ sheet: 1 }, '');           // 휴대폰 뒤로 가기로도 닫혀요
    wrap.offsetHeight; wrap.classList.add('on'); box.focus({ preventScroll: true });
    !opt.watch && box.querySelector('input') && box.querySelector('input').focus({ preventScroll: true });
  }
  let closing = false;
  function close() { if (cur && !closing) { closing = true; history.back(); } }
  addEventListener('popstate', () => { closing = false; cur && cur.end(); });
  const mate = () => window.App && App.trip ? Logic.mate(App.trip, App.me) : '상대방이';
  /* 상대방이 뭔가 고쳤을 때 */
  function refresh() { if (!cur) return; if (cur.live) paint(true); else if (cur.watch) cur.watch(); }

  const head = (title, hint) => [h('h2', null, title), hint && h('p', { class: 'how' }, hint)];
  /* 글자 하나 적기. current()가 바뀌면 쓰던 글은 두고 알려만 줘요 */
  function ask(o) {
    const now = () => (o.current && o.current()) || '', start = now();
    const input = o.multi ? h('textarea', { rows: 4, maxlength: 400, 'aria-label': o.title }) : h('input', { type: o.type || 'text', value: o.value != null ? o.value : start, placeholder: o.placeholder, 'aria-label': o.title, maxlength: 200, autocomplete: 'off', enterkeyhint: 'done', min: o.min, max: o.max });
    if (o.multi) input.value = start;
    const note = h('p', { class: 'note', role: 'status' });
    const save = () => { const v = input.value.trim(); if (!v && o.required) { note.textContent = o.required; input.focus(); return; } const bad = o.check && o.check(v); if (bad) { note.textContent = bad; input.focus(); return; } o.save(v); };
    input.addEventListener('keydown', e => e.key === 'Enter' && !o.multi && !e.isComposing && save());
    sheet(o.title, () => [[head(o.title, o.hint), input, note], [h('button', { class: 'btn', onclick: save }, o.cta || '저장하기'), o.skip && h('button', { class: 'quiet', onclick: o.skip[1] }, o.skip[0])]],
      { watch: () => { const n = now(); if (n !== start) note.textContent = n ? `${mate()} 방금 '${n}'(으)로 적었어요. 저장하면 내 글로 바뀌어요` : `${mate()} 방금 지웠어요`; } });
    input.focus({ preventScroll: true });
  }
  function choose(o) {
    sheet(o.title, () => [[head(o.title, o.hint), h('div', { class: 'choices' }, o.options.map(x => h('button', { onclick: () => o.pick(x.value) }, x.icon && icon(x.icon, 22), h('span', { class: 'grow' }, x.label, x.sub && h('small', null, x.sub)), x.on && h('small', null, '지금'))))], null]);
  }
  /* 큰 숫자 글자판 */
  function keypad(o) {
    let v = o.value ? String(o.value) : '', c = o.cur;
    const num = h('output', { class: 'amount' }), sub = h('p', { class: 'note', role: 'status' });
    const tabs = o.curs && h('div', { class: 'seg', role: 'group', 'aria-label': '돈 종류' }, o.curs.map(([k, name]) => h('button', { 'data-k': k, onclick: () => { c = k; if (k === 'KRW') v = v.split('.')[0]; show(); } }, name)));
    const ok = h('button', { class: 'btn', onclick: () => +v > 0 && o.save(+v, c) }, o.cta || '다음');
    function show() {
      const [a, b] = v.split('.');
      num.textContent = o.format((a ? (+a).toLocaleString('ko-KR') : '0') + (b != null ? '.' + b : ''), c); num.classList.toggle('empty', !v);
      sub.textContent = o.sub ? o.sub(+v || 0, c) : ''; ok.disabled = !(+v > 0);
      tabs && tabs.childNodes.forEach(t => t.setAttribute('aria-pressed', t.dataset.k === c));
    }
    const press = k => {
      if (k === '지우기') v = v.slice(0, -1);
      else if (k === '.') { if (!v.includes('.') && c !== 'KRW') v = (v || '0') + '.'; }
      else if (!/\.\d\d$/.test(v) && v.replace('.', '').length < 9) v = (v === '0' ? '' : v) + k;
      show();
    };
    sheet(o.title, () => [[h('p', { class: 'kind' }, o.title), tabs, num, sub,
      h('div', { class: 'pad' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '지우기'].map(k => h('button', { class: k.length > 1 ? 'word' : '', 'aria-label': k === '.' ? '소수점' : k, onclick: () => press(k) }, k)))], ok], {});
    show();
  }
  const opened = new Set();
  const fold = (key, title, body, side) => h('details', { open: opened.has(key), ontoggle: e => e.target.open ? opened.add(key) : opened.delete(key) },
    h('summary', null, h('span', { class: 'grow' }, title), side && h('small', null, side), icon('down')), h('div', { class: 'fold' }, body));

  let tt;
  function toast(msg, label, act) {
    document.querySelector('.toast')?.remove(); clearTimeout(tt);
    const t = h('div', { class: 'toast', role: 'status' }, h('span', null, msg), label && h('button', { onclick: () => { t.remove(); act(); } }, label));
    document.body.append(t); tt = setTimeout(() => t.remove(), label ? 8000 : 4000);
  }
  window.UI = { h, icon, sheet, close, toast, refresh, ask, choose, keypad, fold, opened, isOpen: () => !!cur, freeze() { if (cur) { cur.live = false; cur.watch = cur.left = null; } } };
})();
