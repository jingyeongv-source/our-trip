/* 예약 파일: 사진과 PDF는 올리는 사람의 구글 드라이브에 두고, 앱에는 이름과 링크만 저장해요. 일정, 숙소, 교통편이 같이 써요 */
(function () {
  const { h, icon, sheet, close, toast } = UI, L = Logic, MAX = 20 * 1024 * 1024;
  const WRONG = '구글 드라이브 주소만 넣을 수 있어요. 드라이브에서 파일의 링크를 복사해 주세요 (drive.google.com, docs.google.com)';
  const line = f => h('a', { class: 'fileline', href: f.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': f.name + ' 새 창에서 열기' }, icon('book', 22), h('span', { class: 'grow' }, f.name), icon('right'));
  const list = l => h('div', { class: 'filelist' }, l.map(line));

  /* 일정 카드의 버튼. 하나면 바로 열고, 여러 개면 고르게 해요 */
  const show = l => sheet('예약 내역', () => [[h('h2', null, '예약 내역'), h('p', { class: 'how' }, '누르면 새 창에서 열려요'), list(l)], h('button', { class: 'btn', onclick: close }, '닫기')]);
  const button = l => l.length === 1 ? h('a', { class: 'filebtn', href: l[0].url, target: '_blank', rel: 'noopener noreferrer' }, icon('book', 20), '예약 내역 보기')
    : h('button', { class: 'filebtn', onclick: () => show(l) }, icon('book', 20), `예약 내역 보기 ${l.length}개`);

  /* 올리는 중인 파일과 적는 중인 칸은 창을 닫아도 남아 있어요.
     held는 아직 저장하지 않은 새 일정의 파일이에요 */
  const jobs = [], held = {}, forms = {}, note = {}; let running = false;
  const form = o => forms[o] = forms[o] || {};
  const now = (app, o) => L.filesOf(held[o] ? { files: { [o]: held[o] } } : app.store.live, o);
  const put = (app, o, id, v) => { if (held[o]) { v ? held[o][id] = v : delete held[o][id]; } else app.store.setMany({ [`files/${o}/${id}`]: v }); redraw(o); };
  const rec = f => { const { id, ...r } = f; return r; };
  const redraw = o => document.querySelectorAll('.filebox').forEach(b => b.dataset.o === o && b.draw());
  const seen = o => [...document.querySelectorAll('.scrim.on .filebox')].some(b => b.dataset.o === o);
  const mateMail = app => { const me = (app.store.user || {}).email, m = Object.values(app.trip.members || {}).find(m => m.email && m.email.toLowerCase() !== me); return m ? m.email.toLowerCase() : ''; };

  /* 확인 창. 열려 있는 창 위에 떠요 */
  function confirm(title, text, yes, act) {
    const d = h('dialog', { class: 'ask', 'aria-label': title }, h('h2', null, title), h('p', null, text), h('div', { class: 'two' }, h('button', { class: 'soft', onclick: () => d.close() }, '그대로 두기'), h('button', { class: 'soft danger', onclick: () => { d.close(); act(); } }, yes)));
    d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
  }

  /* 올리기 */
  const typeOf = f => /^image\/(?!svg)/.test(f.type) || f.type === 'application/pdf' ? f.type : f.type ? '' : /\.pdf$/i.test(f.name) ? 'application/pdf' : /\.(heic|heif)$/i.test(f.name) ? 'image/heic' : '';
  function pick(app, o) {
    const i = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true });
    i.addEventListener('change', () => add(app, o, [...i.files])); i.click();
  }
  function add(app, o, l) {
    for (const file of l) {
      const type = typeOf(file), no = !type ? '사진과 PDF만 올릴 수 있어요' : file.size > MAX ? '20MB보다 커서 올릴 수 없어요' : !file.size ? '비어 있는 파일이에요' : '';
      jobs.push({ id: Store.id(), o, uid: app.store.user.uid, file, type, name: (file.name || '').replace(/\.\w{2,5}$/, '').slice(0, 60) || '예약 파일', state: no ? 'no' : 'wait', say: no, pct: 0 });
    }
    redraw(o); run(app); const ask = document.querySelector('.scrim.on .fileask'); ask && ask.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  /* share 표시: none은 상대방 이메일이 없을 때 올린 것(조용히 기다려요), fail은 공유하다 실패한 것, 없으면 공유한 것 */
  const FAIL = '공유가 안 됐어요';
  async function give(app, fid) {
    const to = mateMail(app); if (!to) return 'none';
    try { await Drive.share(fid, to); return ''; } catch (e) { if (e.kind === 'auth') throw e; return 'fail'; }
  }
  /* 한 개씩 차례로 올려요. 허락이 없으면 버튼을 누를 때까지 기다려요 */
  async function run(app) {
    if (running) return; running = true;
    try {
      for (let j; Drive.ready() && (j = jobs.find(j => j.state === 'wait' && j.uid === app.store.user.uid));) {
        j.state = 'up'; j.say = ''; redraw(j.o);
        try {
          if (!j.up) { await Drive.upload(j, p => { j.pct = p; document.querySelectorAll(`[data-job="${j.id}"]`).forEach(x => { x.textContent = `올리고 있어요 ${p}%`; }); }); j.up = true; }
          const bad = await give(app, j.fid).catch(() => 'fail'); if ((app.store.user || {}).uid !== j.uid) break;
          jobs.splice(jobs.indexOf(j), 1); note[j.o] = bad === 'fail' ? '' : bad ? '다 올렸어요' : '다 올렸어요. 상대방도 볼 수 있어요';
          put(app, j.o, j.id, { name: j.name, url: Drive.url(j.fid), by: app.me || null, at: Date.now(), up: true, ...(bad ? { share: bad } : {}) });
          if (!seen(j.o)) toast(bad === 'fail' ? `'${j.name}' 파일은 올렸지만 ${FAIL}` : `'${j.name}' 파일을 올렸어요`);
        } catch (e) { j.state = e.kind === 'auth' ? 'wait' : 'bad'; j.say = e.say || '올리지 못했어요'; redraw(j.o); if (!seen(j.o)) toast(`'${j.name}' 파일을 올리지 못했어요. ${j.say}`); if (e.kind === 'auth') break; }
      }
    } finally { running = false; }
    sync(app);
  }
  /* 버튼을 누른 그 순간에 허락 창을 띄워요 */
  const allowed = (app, o, next) => Drive.allow().then(next, e => { note[o] = e.say; redraw(o); });

  function remove(app, o, f) {
    const mine = f.up && (!f.by || f.by === app.me), gone = () => { note[o] = mine ? '지웠어요. 드라이브 휴지통에서 30일 안에 되살릴 수 있어요' : '앱에서 링크를 지웠어요'; put(app, o, f.id, null); };
    if (!mine) return confirm('링크를 지울까요?', f.up ? `'${f.name}' 파일은 올린 사람만 드라이브에서 지울 수 있어요. 앱에서 링크만 지워요` : `앱에서 '${f.name}' 링크만 지워요. 드라이브에 있는 파일은 그대로예요`, '링크 지우기', gone);
    confirm('파일을 삭제할까요?', `'${f.name}' 파일이 앱에서 없어지고, 구글 드라이브에서는 휴지통으로 가요`, '삭제하기', () => allowed(app, o, async () => {
      note[o] = '지우고 있어요'; redraw(o);
      try { await Drive.trash(Drive.idOf(f.url)); gone(); } catch (e) { note[o] = `지우지 못해서 그대로 뒀어요. ${e.say || ''}`; redraw(o); }
    }));
  }
  const reshare = (app, o, f) => allowed(app, o, async () => {
    note[o] = '공유하고 있어요'; redraw(o); let bad; try { bad = await give(app, Drive.idOf(f.url)); } catch (e) { note[o] = e.say; return redraw(o); }
    sync(app); const cur = now(app, o).find(x => x.id === f.id); if (!cur) return; note[o] = bad ? '' : '이제 상대방도 볼 수 있어요'; const r = rec(cur); delete r.share; put(app, o, f.id, bad ? { ...r, share: bad } : r);
  });

  /* 상대방 이메일이 등록되기 전에 내가 올린 파일. 이메일이 생기면 모두 그 사람에게만 공유해요.
     구글 허락이 살아 있으면 바로 하고, 아니면 버튼을 눌러줄 때까지 기다려요 */
  let syncing = false, asked = false;
  const late = app => !app.me || !mateMail(app) ? [] : Object.entries(app.store.live.files || {}).flatMap(([o, l]) => Object.entries(l || {}).filter(([, f]) => f && f.up && f.by === app.me && f.share === 'none').map(([id, f]) => ({ o, id, fid: Drive.idOf(f.url) })));
  async function sync(app) {
    if (syncing || app.store.state !== 'ready' || !app.store.online || !app.trip) return; const l = late(app); if (!l.length) return;
    if (!Drive.ready()) { if (!asked && app.store.online) { asked = true; toast(`예약 파일 ${l.length}개를 상대방에게 공유할까요?`, '공유하기', () => shareAll(app)); } return; }
    syncing = true; const me = app.store.user.uid; let bad = 0, n = 0;
    try {
      for (const x of l) {
        let r; try { r = await give(app, x.fid); } catch { break; }   // 허락 시간이 지나면 멈추고 다시 물어봐요
        if (r === 'none' || (app.store.user || {}).uid !== me) break;
        const cur = ((app.store.live.files || {})[x.o] || {})[x.id]; if (!cur) continue; const v = { ...cur }; delete v.share; if (r) { v.share = r; bad++; } else n++;
        put(app, x.o, x.id, v);
      }
    } finally { syncing = false; }
    app.draw(); [...new Set(l.map(x => x.o))].forEach(redraw); if (n || bad) toast(bad ? `파일 ${bad}개는 ${FAIL}` : `파일 ${n}개를 상대방에게 공유했어요`);
  }
  const shareAll = app => Drive.allow().then(() => sync(app), e => toast(e.say, '다시 하기', () => shareAll(app)));
  const lateAsk = (app, o) => { const l = Drive.ready() ? [] : late(app); return l.length > 0 && (!o || l.some(x => x.o === o)) && h('div', { class: 'fileask' }, h('p', null, `전에 올린 파일 ${l.length}개를 상대방에게 공유하려면 구글 허락이 필요해요`), h('button', { class: 'pickfile', type: 'button', onclick: () => shareAll(app) }, '상대방에게 공유하기')); };

  /* 링크로 넣는 칸과 이름 고치는 칸 */
  const input = (label, v, max, more) => h('input', { type: 'text', value: v, maxlength: max, autocomplete: 'off', 'aria-label': label, placeholder: label, ...more });
  const linkOf = (app, F) => { const url = L.driveUrl(F.url.value); return url && { name: F.name.value.trim() || '예약 파일', url, by: app.me || null, at: Date.now() }; };
  function linkForm(app, o) {
    const F = { name: input('이름 (예: 입장권)', '', 60), url: input('구글 드라이브 링크', '', 2000, { inputmode: 'url', autocapitalize: 'off', spellcheck: 'false' }), note: h('p', { class: 'note', role: 'status', hidden: true }) };
    F.tell = t => { F.note.textContent = t; F.note.hidden = !t; F.url.setAttribute('aria-invalid', String(!!t)); if (t) F.url.focus(); };
    F.url.addEventListener('input', () => F.tell('')); const shut = () => { delete form(o).link; redraw(o); };
    const ok = () => { const r = linkOf(app, F); if (!r) return F.tell(F.url.value.trim() ? WRONG : '구글 드라이브 링크를 넣어주세요'); delete form(o).link; note[o] = '링크를 넣었어요'; put(app, o, Store.id(), r); };
    F.el = h('div', { class: 'filerow' }, F.name, F.url, F.note, h('div', { class: 'two' }, h('button', { class: 'soft', type: 'button', onclick: shut }, '취소'), h('button', { class: 'soft', type: 'button', onclick: ok }, '링크 저장'))); return F;
  }
  function nameForm(app, o, f) {
    const F = { id: f.id, was: f.name, name: input('파일 이름', f.name, 60) }, shut = () => { delete form(o).name; redraw(o); };
    const ok = () => { const v = F.name.value.trim(), cur = now(app, o).find(x => x.id === f.id); delete form(o).name; if (v && cur && v !== cur.name) put(app, o, f.id, { ...rec(cur), name: v }); else redraw(o); };
    F.name.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok(); } });
    F.el = h('div', { class: 'filerow' }, F.name, h('div', { class: 'two' }, h('button', { class: 'soft', type: 'button', onclick: shut }, '취소'), h('button', { class: 'soft', type: 'button', onclick: ok }, '이름 저장'))); return F;
  }

  /* 파일 목록과 넣기 버튼. 어느 창에서나 같은 모양이에요 */
  function box(app, o) {
    const el = h('div', { class: 'filebox', 'data-o': o }), act = (t, f, c) => h('button', { class: 'textlink' + (c || ''), type: 'button', onclick: f }, t);
    const item = f => { const F = form(o).name; return F && F.id === f.id ? F.el : h('div', { class: 'filerow' },
      h('div', { class: 'filetop' }, h('b', { class: 'grow', title: f.name }, f.name), h('a', { class: 'see', href: f.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': f.name + ' 보기' }, '보기'),
        h('button', { class: 'dots', type: 'button', 'aria-label': f.name + ' 더보기', 'aria-haspopup': 'menu', 'aria-expanded': String(form(o).menu === f.id), onclick: () => { const F = form(o); F.menu = F.menu === f.id ? null : f.id; redraw(o); const m = el.querySelector('.filemenu'); if (m) { m.scrollIntoView({ block: 'nearest' }); m.firstChild.focus({ preventScroll: true }); } } }, '⋮'),
        form(o).menu === f.id && h('div', { class: 'filemenu', role: 'menu' }, pop('이름 고치기', () => { const N = form(o).name = nameForm(app, o, f); redraw(o); N.name.focus(); }), pop('삭제', () => { redraw(o); remove(app, o, f); }))),
      f.share === 'fail' && (!f.by || f.by === app.me) && mateMail(app) && h('p', { class: 'note sharebad', role: 'alert' }, FAIL + '. ', act('다시 하기', () => reshare(app, o, f)))); };
    /* ⋮ 메뉴. 다른 곳을 누르거나 Esc를 누르면 닫혀요 */
    const pop = (t, f) => h('button', { type: 'button', role: 'menuitem', onclick: () => { form(o).menu = null; f(); } }, t);
    el.addEventListener('keydown', e => { if (e.key === 'Escape' && form(o).menu) { e.stopPropagation(); const b = el.querySelector('.dots[aria-expanded=true]'), i = [...el.querySelectorAll('.dots')].indexOf(b); form(o).menu = null; redraw(o); el.querySelectorAll('.dots')[i].focus(); } });
    const job = j => h('div', { class: 'filerow' }, h('div', { class: 'filetop' }, h('b', { class: 'grow' }, j.name)),
      h('p', { class: j.state === 'up' || j.state === 'wait' && !j.say ? 'dim' : 'note', role: 'status', 'data-job': j.state === 'up' && !j.up && j.id }, j.state === 'up' ? (j.up ? (mateMail(app) ? '상대방에게 공유하고 있어요' : '거의 다 됐어요') : `올리고 있어요 ${j.pct}%`) : j.say || (Drive.ready() ? '차례를 기다리고 있어요' : '아직 올리지 않았어요')),
      j.state !== 'up' && h('div', { class: 'fileacts' }, j.state === 'bad' && act('다시 하기', () => { j.state = 'wait'; j.say = ''; redraw(o); Drive.ready() ? run(app) : allowed(app, o, () => run(app)); }, ' again'), act('빼기', () => { jobs.splice(jobs.indexOf(j), 1); redraw(o); })));
    el.draw = () => {
      const keep = document.activeElement, mine = jobs.filter(j => j.o === o && j.uid === (app.store.user || {}).uid), ask = mine.some(j => j.state === 'wait') && !Drive.ready(), F = form(o);
      el.replaceChildren(...[ask && h('div', { class: 'fileask' }, h('p', null, '구글 드라이브에 올리려면 허락이 필요해요. 이 앱이 올린 파일만 볼 수 있어요'), h('button', { class: 'pickfile', type: 'button', onclick: () => { note[o] = ''; allowed(app, o, () => { redraw(o); run(app); }); } }, '구글에서 허락하고 올리기')), lateAsk(app, o), now(app, o).map(item), mine.map(job), 
        note[o] && h('p', { class: 'filenote', role: 'status' }, note[o]),
        h('button', { class: 'pickfile', type: 'button', onclick: () => { note[o] = ''; pick(app, o); } }, '사진·파일 넣기'),
        F.link ? F.link.el : h('button', { class: 'small', type: 'button', onclick: () => { F.link = linkForm(app, o); redraw(o); F.link.name.focus(); } }, '링크로 넣기')].flat().filter(Boolean));
      if (keep && keep !== document.activeElement && el.contains(keep)) keep.focus({ preventScroll: true });
    };
    const keep = document.activeElement; el.draw();   // 상대방이 고쳐서 창을 다시 그려도 적던 칸을 이어서 써요
    if (keep && el.contains(keep)) queueMicrotask(() => keep.isConnected && keep.focus({ preventScroll: true }));
    return el;
  }

  const HELP = '파일은 내 구글 드라이브에 두고, 앱에는 이름과 링크만 저장해요';
  /* 고치기 창에서 쓰는 칸. 파일은 바로 저장되고, 새 일정이면 일정을 저장할 때 같이 저장돼요 */
  function editor(app, owner) {
    const o = owner === 'new' ? 'new-' + Store.id() : owner; if (owner === 'new') held[o] = {};
    const el = box(app, o), typed = () => { const F = form(o); return !!(F.link && (F.link.url.value.trim() || F.link.name.value.trim())) || !!(F.name && F.name.name.value.trim() !== F.name.was); };
    return {
      el, dirty: () => typed() || !!held[o] && (Object.keys(held[o]).length > 0 || jobs.some(j => j.o === o)), watch: () => el.draw(),
      collect(to) {
        const F = form(o), ch = {}, at = id => `files/${to || o}/${id}`;
        if (held[o] && jobs.some(j => j.o === o && j.state !== 'no')) { note[o] = '파일을 다 올리거나 뺀 다음 저장해 주세요'; redraw(o); el.scrollIntoView({ block: 'center' }); return null; }
        if (held[o]) for (const [id, r] of Object.entries(held[o])) ch[at(id)] = r;
        if (F.name) { const v = F.name.name.value.trim(), cur = now(app, o).find(x => x.id === F.name.id); if (v && cur && v !== cur.name) ch[at(cur.id)] = { ...rec(cur), name: v }; }
        if (F.link && (F.link.url.value.trim() || F.link.name.value.trim())) { const r = linkOf(app, F.link); if (!r) { F.link.tell(F.link.url.value.trim() ? WRONG : '구글 드라이브 링크를 넣어주세요'); return null; } ch[at(Store.id())] = r; }
        delete forms[o]; return ch;
      },
    };
  }
  const row = (app, owner) => h('div', { class: 'info' }, h('dt', null, '예약 파일'), h('dd', null, box(app, owner)));
  const innRow = l => h('div', { class: 'info' }, h('dt', null, '숙소 예약 파일'), h('dd', null, list(l)));

  /* 전체 탭의 예약 파일 모아보기: 날짜순, 오늘 쓸 것은 맨 위 */
  function all(app, today) {
    const t = app.trip, WD = ['일', '월', '화', '수', '목', '금', '토'], ds = Object.keys(t.days).sort(), head = d => `${L.md(d)} ${WD[new Date(d + 'T00:00:00Z').getUTCDay()]}`;
    const rows = ds.flatMap(d => [...L.eventsOf(t, d).filter(e => e.files).map(e => ({ d, l: e.files, name: `${e.time} ${e.name}`, go: () => Detail.event(app, e.id) })),
      ...Object.entries(t.stays).filter(([id, s]) => s.files && ds.find(x => t.days[x].stay === id) === d).map(([id, s]) => ({ d, l: s.files, name: `숙소 ${s.label || s.name}`, go: () => More.stay(app, id) }))]);
    const gone = t.removed.filter(e => e.files).map(e => ({ l: e.files, name: `${L.md(e.day)} ${e.name}` }));
    const part = (title, rs, cls) => rs.length > 0 && h('section', { class: 'acity' + (cls || '') }, h('h2', { class: 'label' }, title), h('div', { class: 'group gather' }, rs.map(r => h('div', null, r.go ? h('button', { class: 'at', onclick: r.go }, h('span', { class: 'grow' }, r.name), icon('right')) : h('p', { class: 'at' }, r.name), list(r.l)))));
    const out = [part('오늘 쓸 파일', rows.filter(r => r.d === today), ' todayfiles'), ...ds.filter(d => d !== today).map(d => part(head(d), rows.filter(r => r.d === d))), part('뺀 일정', gone)].filter(Boolean);
    const la = lateAsk(app); if (la) out.unshift(h('section', null, la));
    return out.length ? out : [h('p', { class: 'rest nospot' }, '아직 넣은 파일이 없어요. 일정을 눌러 사진이나 파일을 넣어주세요')];
  }
  document.addEventListener('click', e => { if (!e.target.closest || e.target.closest('.filemenu, .dots')) return; for (const [o, F] of Object.entries(forms)) if (F.menu) { F.menu = null; redraw(o); } });
  const busy = () => running;
  addEventListener('beforeunload', e => { if (busy()) e.preventDefault(); });
  window.Files = { button, editor, row, innRow, all, busy, sync, HELP };
})();
