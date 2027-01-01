/* '예약' 화면: 급한 순서 */
(function () {
  const { h, icon, fold, opened } = UI, L = Logic; let first = true;
  window.Book = function (app, now) {
    const today = L.dateAt(now, L.phase(app.trip, now).mode === 'before' ? L.KR : L.EU), list = L.urgent(app.trip);
    const done = Object.entries(app.trip.todos).map(([id, t]) => ({ id, ...t })).filter(t => t.status === '완료');
    const item = t => h('li', null, h('button', { class: 'ev todo', onclick: () => Detail.todo(app, t.id) },
      h('span', { class: 'grow' }, h('b', null, t.name), h('small', null, t.status === '완료' ? (t.code ? '예약번호 ' + t.code : t.kind) : [t.kind + ' · ', h('span', { class: near(t) ? 'badge need' : '' }, L.dueDate(t))])), icon('right')));
    const near = t => !t.wait && Date.parse(t.due) - Date.parse(today) <= 7 * 864e5;   // 일주일 안이면 빨간 글씨
    const months = {}; list.forEach(t => { const late = t.due < today && !t.after; (months[late ? '지난 일' : +t.due.slice(5, 7) + '월'] ||= []).push(t); });
    const keys = Object.keys(months); if (first && keys[0]) { opened.add('m' + keys[0]); first = false; }
    return [
      h('section', { class: 'hero' }, h('p', { class: 'over' }, '예약과 할 일'),
        h('h1', null, list.length ? [h('em', null, list.length + '개'), ' 남았어요'] : '모두 끝냈어요'),
        list[0] && h('p', { class: 'sub' }, `가장 급한 일은 ${L.dueText(today, list[0].due)}`)),
      h('section', null, h('div', { class: 'cards' },
        keys.map(k => fold('m' + k, k, h('ol', null, months[k].map(item)), months[k].length + '개')),
        done.length > 0 && fold('done', '끝낸 일', h('ol', null, done.map(item)), done.length + '개'))),
      list[0] && h('div', { class: 'cta' }, h('button', { class: 'btn', onclick: () => Detail.todo(app, list[0].id) }, '가장 급한 일 하기'))];
  };
})();
