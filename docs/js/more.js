/* '더보기' 화면 */
(function () {
  const { h, icon, sheet, close, ask, choose, keypad, fold } = UI, L = Logic, won = n => Money.won(n);
  const tel = s => 'tel:' + s.replace(/[^\d+]/g, ''), digits = s => /\d/.test(s || '');
  const notes = l => (l || []).map(x => h('p', { class: 'foot' }, x));
  const edit = (app, path, title, cur, back, type) => ask({ title, type, current: cur, save: v => { if (v !== (cur() || '')) app.set(path, v || null); back(); } });

  function stay(app, id) {
    sheet('숙소 주소', () => {
      const s = app.trip.stays[id], e = Object.values(app.trip.events).find(e => e.kind === '호텔' && e.name === s.name && e.map), me = () => stay(app, id);
      const map = e ? e.map : s.addr && 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.addr);
      return [[h('p', { class: 'kind' }, `${s.name} · ${s.when}`), s.addr ? h('p', { class: 'addr' }, s.addr) : h('h2', null, '주소를 아직 안 적었어요'),
        s.memo && h('p', { class: 'how' }, s.memo), s.guess && h('p', { class: 'how' }, '지도에는 아직 정확한 위치가 없어요. 아래에서 정해주세요'), digits(s.tel) && Detail.link(tel(s.tel), '전화 ' + s.tel, 'textlink'),
        s.night && h('div', { class: 'two' }, Detail.text('이름 고치기', () => ask({ title: '숙소 이름을 적어주세요', current: () => /미정/.test(app.raw.events[s.night].name) && s.name === app.raw.stays[id].name ? '' : app.trip.stays[id].name, save: v => { if (v && v !== app.trip.stays[id].name) Edit.nameStay(app, app.trip.stays[id].night, v); me(); } }), 'soft'),
          Detail.text('지도 위치 정하기', () => Edit.open(app, s.night), 'soft')),
        h('div', { class: 'two bare' }, Detail.text(s.addr ? '주소 고치기' : '주소 적기', () => edit(app, `stay/${id}/addr`, '주소를 적어주세요', () => app.trip.stays[id].addr, me), 'soft'),
          Detail.text(s.tel ? '전화 고치기' : '전화 적기', () => edit(app, `stay/${id}/tel`, '전화번호를 적어주세요', () => app.trip.stays[id].tel, me, 'tel'), 'soft'))],
      map ? Detail.link(map, '지도 열기') : h('button', { class: 'btn', onclick: close }, '확인했어요')];
    }, { live: true });
  }
  const showStay = stay, stays = app => choose({ title: '어느 숙소인가요?', options: Object.entries(app.trip.stays).map(([id, s]) => ({ value: id, label: `${s.name} (${s.when})`, icon: '호텔' })), pick: id => stay(app, id) });

  function sos(app) {
    sheet('비상 전화', () => {
      const l = Object.entries(app.trip.sos);
      return [[h('h2', null, '비상 전화'), l.map(([id, s]) => h('div', { class: 'info' }, h('p', { class: 'strong' }, s.name), h('p', null, s.what), s.memo && h('p', { class: 'dim' }, s.memo),
        s.tel ? Detail.link(tel(s.tel), s.tel, 'textlink') : Detail.text('번호 적기', () => edit(app, `sos/${id}/tel`, s.name + ' 번호를 적어주세요', () => app.trip.sos[id].tel, () => sos(app), 'tel')))), notes(app.trip.notes.sos)],
      Detail.link('tel:112', '112에 전화하기')];
    }, { live: true });
  }
  function pack(app) {
    sheet('준비물', () => {
      const P = Object.entries(app.trip.pack), on = id => app.packed[id] != null ? app.packed[id] : !!app.trip.pack[id].done, left = P.filter(([id]) => !on(id)).length;
      return [[h('h2', null, left ? left + '개 남았어요' : '다 챙겼어요'), [...new Set(P.map(([, p]) => p.group))].map(g => [h('h3', null, g), P.filter(([, p]) => p.group === g).map(([id, p]) =>
        h('button', { class: 'packrow', role: 'checkbox', 'aria-checked': String(on(id)), onclick: () => app.set('pack/' + id, !on(id)) }, h('span', { class: 'check' + (on(id) ? ' on' : '') }, h('i', null, icon('check', 18))),
          h('span', { class: 'grow' }, h('b', null, p.name), h('small', null, [p.when, p.memo].filter(Boolean).join(' · ')))))])],
      h('button', { class: 'btn', onclick: close }, '닫기')];
    }, { live: true });
  }
  function rides(app) {
    const t = app.trip, total = L.sum(t.rides.map(r => +r.won || 0));
    sheet('교통표', () => [[h('h2', null, '교통표'), h('p', { class: 'how' }, `둘이 합쳐 약 ${won(total)}이에요`),
      h('div', { class: 'choices' }, t.rides.map(r => h('button', { onclick: () => ride(app, r) }, h('span', { class: 'grow' }, r.city), h('small', null, won(+r.won)), icon('right')))), notes(t.notes.rides)], null]);
  }
  const ride = (app, r) => sheet(r.city, () => [[h('p', { class: 'kind' }, `둘이 합쳐 약 ${won(+r.won)}`), h('h2', null, r.city),
    h('dl', null, Detail.row('추천', h('p', null, r.ride)), Detail.row('살 표와 가격', h('p', null, r.fare)), Detail.row('사는 곳', h('p', null, r.buy)), Detail.row('주의할 점', h('p', null, r.warn)))],
    h('button', { class: 'btn plain', onclick: () => rides(app) }, '다른 도시 보기')]);
  function rates(app) {
    sheet('환율', () => [[h('h2', null, '환율'), h('p', { class: 'how' }, '고치면 적어둔 경비도 새 환율로 다시 계산해요'),
      h('div', { class: 'choices' }, [['EUR', '1유로'], ['CZK', '1코루나']].map(([k, n]) => h('button', { onclick: () => keypad({ title: n + '는 몇 원인가요?', value: app.trip.rates[k], cur: k, format: s => s + '원', cta: '저장하기', save: v => { app.set('rates/' + k, v); rates(app); } }) },
        h('span', { class: 'grow' }, n), h('b', null, won(+app.trip.rates[k])), icon('right')))), notes(app.trip.notes.rates)], h('button', { class: 'btn', onclick: close }, '닫기')], { live: true });
  }
  function account(app) {
    sheet('계정', () => [[h('h2', null, '로그아웃할까요?'), h('p', { class: 'how' }, app.store.pending ? `아직 저장되지 않은 내용이 ${app.store.pending}개 있어요. 지금 로그아웃하면 사라져요` : '이 휴대폰에 저장된 여행 내용도 지워져요. 다시 로그인하면 볼 수 있어요')],
      [h('button', { class: 'btn plain', onclick: () => { close(); app.store.logout(); } }, '로그아웃'), h('button', { class: 'quiet', onclick: close }, '취소')]]);
  }
  window.More = Object.assign(function (app, now) {
    const t = app.trip, p = L.phase(t, now), id = p.day ? t.days[p.day].stay : t.days[Object.keys(t.days).sort()[0]].stay, s = t.stays[id];
    const row = (name, side, f) => h('button', { class: 'menu', onclick: f }, h('span', { class: 'grow' }, name), side && h('small', null, side), icon('right'));
    const P = Object.keys(t.pack), got = P.filter(k => app.packed[k] != null ? app.packed[k] : t.pack[k].done).length;
    return [
      h('section', { class: 'hero' }, h('p', { class: 'over' }, p.day ? '오늘 숙소' : '첫 숙소'), h('h1', null, s ? s.name : '비행기에서 자요'), s && h('p', { class: 'sub' }, s.when)),
      h('section', null, h('div', { class: 'group' }, row('바꾼 일정', Edit.list(app).length ? Edit.list(app).length + '개' : '', () => Edit.all(app)), row('숙소 주소', '', () => stays(app)), row('비상 전화', '', () => sos(app)), row('준비물', `${got}/${P.length}`, () => pack(app)), row('교통표', '', () => rides(app)), row('지도 키', app.store.live.mapsKey ? '넣었어요' : '', () => MapView.keyIn(app)), row('환율', `1유로 ${won(+t.rates.EUR)}`, () => rates(app)))),
      h('section', null, h('div', { class: 'group' }, row('앱 버전', app.version, () => app.update()), row('로그아웃', '', () => account(app)))),
      s && h('div', { class: 'cta' }, h('button', { class: 'btn', onclick: () => stay(app, id) }, '주소 크게 보기'))];
  }, { stay: showStay });
})();
