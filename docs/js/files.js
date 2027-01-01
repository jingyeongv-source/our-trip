/* 예약 파일: 파일은 구글 드라이브에 두고 이름과 링크만 저장해요. 일정과 숙소가 같이 써요 */
(function () {
  const { h, icon, sheet, close, toast } = UI, L = Logic;
  const WRONG = '구글 드라이브 주소만 넣을 수 있어요. 드라이브에서 파일의 링크를 복사해 주세요 (drive.google.com, docs.google.com)';
  const line = f => h('a', { class: 'fileline', href: f.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': f.name + ' 새 창에서 열기' }, icon('book', 22), h('span', { class: 'grow' }, f.name), icon('right'));
  const list = l => h('div', { class: 'filelist' }, l.map(line));

  /* 일정 카드의 버튼. 하나면 바로 열고, 여러 개면 고르게 해요 */
  const show = l => sheet('예약 내역', () => [[h('h2', null, '예약 내역'), h('p', { class: 'how' }, '누르면 새 창에서 열려요'), list(l)], h('button', { class: 'btn', onclick: close }, '닫기')]);
  const button = l => l.length === 1 ? h('a', { class: 'filebtn', href: l[0].url, target: '_blank', rel: 'noopener noreferrer' }, icon('book', 20), '예약 내역 보기')
    : h('button', { class: 'filebtn', onclick: () => show(l) }, icon('book', 20), `예약 내역 보기 ${l.length}개`);

  /* 이름과 링크를 적는 칸. 저장 버튼을 누를 때 collect()로 바뀐 것만 모아요 */
  function editor(app, owner) {
    const rows = [], box = h('div', { class: 'fileform' }), now = () => L.filesOf(app.store.live, owner);
    const more = h('button', { class: 'soft wide', type: 'button', onclick: () => add(null).name.focus() }, '예약 파일 추가');
    const dirty = r => r.gone ? !!r.was : r.was ? r.name.value.trim() !== r.was.name || r.url.value.trim() !== r.was.url : !!(r.name.value.trim() || r.url.value.trim());
    const tell = (r, t) => { r.note.textContent = t; r.note.hidden = !t; r.url.setAttribute('aria-invalid', String(!!t)); };
    function add(f) {
      const r = { id: f ? f.id : Store.id(), was: f, gone: false };
      r.name = h('input', { type: 'text', value: f ? f.name : '', maxlength: 60, autocomplete: 'off', 'aria-label': '파일 이름', placeholder: '이름 (예: 입장권)' });
      r.url = h('input', { type: 'text', inputmode: 'url', value: f ? f.url : '', maxlength: 2000, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '구글 드라이브 링크', placeholder: '구글 드라이브 링크' });
      r.note = h('p', { class: 'note', role: 'status', hidden: true });
      r.url.addEventListener('input', () => tell(r, '')); r.url.addEventListener('change', () => tell(r, r.url.value.trim() && !L.driveUrl(r.url.value) ? WRONG : ''));
      r.el = h('div', { class: 'filerow' }); rows.push(r); box.insertBefore(r.el, more); draw(r); return r;
    }
    const drop = r => { rows.splice(rows.indexOf(r), 1); r.el.remove(); };
    const draw = r => r.el.replaceChildren(...(r.gone ? [h('p', { class: 'dim' }, `'${r.was.name}' 링크는 저장하면 지워져요`), h('button', { class: 'textlink', type: 'button', onclick: () => { r.gone = false; draw(r); } }, '지우지 않기')]
      : [r.name, r.url, r.note, h('button', { class: 'textlink', type: 'button', onclick: () => { if (!r.was) return drop(r); r.gone = true; draw(r); } }, '삭제')]));
    box.append(more); now().forEach(add);
    return {
      el: box, rows, add, dirty: () => rows.some(dirty),
      /* 상대방이 고치면 내가 안 건드린 것만 새 내용으로 */
      watch() {
        const l = now();
        for (const r of [...rows]) { const f = l.find(f => f.id === r.id); if (!r.was || dirty(r)) continue; if (!f) drop(r); else { r.was = f; r.name.value = f.name; r.url.value = f.url; } }
        for (const f of l) if (!rows.some(r => r.id === f.id)) add(f);
      },
      collect(to) {
        const ch = {}; let bad = null;
        for (const r of rows) {
          if (!dirty(r)) continue; const p = `files/${to || owner}/${r.id}`; if (r.gone) { ch[p] = null; continue; }
          const url = L.driveUrl(r.url.value); if (!url) { tell(r, r.url.value.trim() ? WRONG : '구글 드라이브 링크를 넣어주세요'); bad = bad || r; continue; }
          ch[p] = { name: r.name.value.trim() || '예약 파일', url, by: app.me || null, at: Date.now() };
        }
        if (bad) { bad.url.focus({ preventScroll: true }); bad.el.scrollIntoView({ block: 'center' }); return null; }
        return ch;
      },
    };
  }
  const HELP = '파일은 구글 드라이브에 두고 링크만 저장해요';
  /* 예약 파일만 고치는 창 */
  function edit(app, owner, name, back) {
    const ed = editor(app, owner); if (!ed.rows.length) ed.add(null);
    const mount = () => sheet('예약 파일', () => [[h('h2', null, '예약 파일'), h('p', { class: 'how' }, `${name}. ${HELP}`), h('div', { class: 'f' }, ed.el)], h('button', { class: 'btn', onclick: done }, '저장')],
      { watch: ed.watch, left: () => ed.dirty() && toast('저장하지 않고 닫았어요', '이어서 고치기', mount) });
    const done = () => { const ch = ed.collect(); if (!ch) return; if (Object.keys(ch).length) { const undo = Edit.save(app, ch); toast('예약 파일을 저장했어요', '되돌리기', undo); } back(); };
    mount();
  }
  const row = (app, owner, name, l, back) => h('div', { class: 'info' }, h('dt', null, '예약 파일'), h('dd', null, l.length ? list(l) : h('p', { class: 'dim' }, '아직 안 넣었어요'), h('button', { class: 'textlink', onclick: () => edit(app, owner, name, back) }, l.length ? '링크 고치기' : '링크 넣기')));

  /* 전체 탭의 예약 파일 모아보기: 날짜순, 오늘 쓸 것은 맨 위 */
  function all(app, today) {
    const t = app.trip, WD = ['일', '월', '화', '수', '목', '금', '토'], ds = Object.keys(t.days).sort(), head = d => `${L.md(d)} ${WD[new Date(d + 'T00:00:00Z').getUTCDay()]}`;
    const rows = ds.flatMap(d => [...L.eventsOf(t, d).filter(e => e.files).map(e => ({ d, l: e.files, name: `${e.time} ${e.name}`, go: () => Detail.event(app, e.id) })),
      ...Object.entries(t.stays).filter(([id, s]) => s.files && ds.find(x => t.days[x].stay === id) === d).map(([id, s]) => ({ d, l: s.files, name: `숙소 ${s.label || s.name}`, go: () => More.stay(app, id) }))]);
    const gone = t.removed.filter(e => e.files).map(e => ({ l: e.files, name: `${L.md(e.day)} ${e.name}` }));
    const part = (title, rs, cls) => rs.length > 0 && h('section', { class: 'acity' + (cls || '') }, h('h2', { class: 'label' }, title), h('div', { class: 'group gather' }, rs.map(r => h('div', null, r.go ? h('button', { class: 'at', onclick: r.go }, h('span', { class: 'grow' }, r.name), icon('right')) : h('p', { class: 'at' }, r.name), list(r.l)))));
    const out = [part('오늘 쓸 파일', rows.filter(r => r.d === today), ' todayfiles'), ...ds.filter(d => d !== today).map(d => part(head(d), rows.filter(r => r.d === d))), part('뺀 일정', gone)].filter(Boolean);
    return out.length ? out : [h('p', { class: 'rest nospot' }, '아직 넣은 파일이 없어요. 일정을 눌러 고치기에서 구글 드라이브 링크를 넣어주세요')];
  }
  window.Files = { button, editor, edit, row, all, HELP };
})();
