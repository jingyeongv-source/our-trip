/* 일정 그림. 직접 그린 간단한 그림이고, 내 사진으로 바꿀 수 있어요 */
(function () {
  const { h, toast } = UI, NS = 'http://www.w3.org/2000/svg';
  // a: 진한 파랑, b: 연한 파랑, w: 밝은 색
  const PIC = {
    관광: [['b', 'M41 20a6 6 0 1 1-12 0 6 6 0 0 1 12 0z'], ['b', 'M0 46c9-9 17-9 26 0s20 6 30-4v14H0z'], ['a', 'M12 26 24 16l12 10v3H12zM14 31h4v13h-4zM22 31h4v13h-4zM30 31h4v13h-4zM11 45h26v4H11z']],
    밥집: [['b', 'M20 20c-3-3 3-5 0-9M28 20c-3-3 3-5 0-9M36 20c-3-3 3-5 0-9', 1], ['a', 'M11 27h34c0 10-6 17-13 18v3h-8v-3c-7-1-13-8-13-18z'], ['w', 'M16 31c1 5 4 8 7 9', 1]],
    호텔: [['b', 'M43 13a8 8 0 1 0 2 12 7 7 0 0 1-2-12z'], ['a', 'M9 22h4v13h30a5 5 0 0 1 5 5v8h-4v-4H13v4H9z'], ['b', 'M16 26h9a4 4 0 0 1 4 4v3H16z']],
    이동: [['b', 'M22 19v-5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v5', 1], ['a', 'M17 19h22a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4V23a4 4 0 0 1 4-4z'], ['w', 'M21 25v14M35 25v14', 1], ['a', 'M18 46h4v3h-4zM34 46h4v3h-4z']],
    비행기: [['b', 'M6 40c8-6 14-2 20-5s14-5 24 0v21H6z'], ['a', 'M46 13c2 2 1 4-1 6l-7 7 3 15-4 3-7-13-7 6 1 6-3 2-4-7-7-4 2-3 6 1 6-7-13-7 3-4 15 3 7-7c2-2 5-3 7-1z']],
    기차: [['b', 'M8 47h40v3H8z'], ['a', 'M19 10h18a6 6 0 0 1 6 6v19a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6zM18 42h5l-4 6h-5zM33 42h5l4 6h-5z'], ['w', 'M18 17h20v10H18zM18 32h5v4h-5zM33 32h5v4h-5z']],
    배: [['b', 'M4 45c4-4 8-4 12 0s8 4 12 0 8-4 12 0 8 4 12 0v11H4z'], ['a', 'M10 31h36l-6 12c-4-2-7-2-11 1-5-4-9-4-13-1zM17 20h20v9H17zM25 12h5v7h-5z'], ['w', 'M21 23h4v3h-4zM29 23h4v3h-4z']],
  };
  const which = e => e.kind !== '이동' ? e.kind : /✈|비행기/.test(e.name) ? '비행기' : /기차/.test(e.name) ? '기차' : /페리|배로/.test(e.name) ? '배' : '이동';
  function photo(app, e) {
    const src = app.store.live.photo && app.store.live.photo[e.id];
    return typeof src === 'string' && /^data:image\/(jpeg|webp|png);base64,/.test(src) ? h('span', { class: 'art' }, h('img', { src, alt: '' })) : null;
  }
  function view(app, e) {
    const p = photo(app, e); if (p) return p;
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 56 56'); s.setAttribute('aria-hidden', 'true');
    for (const [c, d, line] of PIC[which(e)] || PIC.이동) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', (line ? 's' : 'f') + c); s.append(p); }
    return h('span', { class: 'art' }, s);
  }
  /* 사진을 작게 줄여서 저장해요. 찍은 장소 같은 숨은 정보는 이 과정에서 빠져요 */
  function pick(app, id) {
    const f = h('input', { type: 'file', accept: 'image/*' });
    f.addEventListener('change', async () => {
      try {
        const b = await createImageBitmap(f.files[0], { imageOrientation: 'from-image' }), n = Math.min(b.width, b.height), c = h('canvas', { width: 224, height: 224 });
        c.getContext('2d').drawImage(b, (b.width - n) / 2, (b.height - n) / 2, n, n, 0, 0, 224, 224);
        app.set('photo/' + id, c.toDataURL('image/jpeg', .75)); toast('사진을 바꿨어요');
      } catch { toast('이 사진은 열 수 없어요. 다른 사진을 골라주세요'); }
    });
    f.click();
  }
  window.Art = { view, photo, pick };
})();
