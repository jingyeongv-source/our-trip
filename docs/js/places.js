/* 장소 찾기(무료 OpenStreetMap Nominatim, 구글 API는 쓰지 않아요)와 좌표, 링크 읽기.
   '찾기'를 눌렀을 때만 찾고, 1초에 한 번 이하로 보내고, 찾은 결과는 다시 묻지 않게 이 기기에 둬요.
   사용 규칙: https://operations.osmfoundation.org/policies/nominatim/ */
(function () {
  const API = 'https://nominatim.openstreetmap.org/search', KEY = 'trip-find:', LAST = 'trip-find-at', NEAR = 40, wait = ms => new Promise(r => setTimeout(r, ms));
  let line = Promise.resolve();
  function call(p) {
    const go = async () => {
      const left = (+localStorage.getItem(LAST) || 0) + 1100 - Date.now(); if (left > 0 && left <= 1100) await wait(left);
      localStorage.setItem(LAST, Date.now());
      const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
      try { const r = await fetch(API + '?' + new URLSearchParams({ format: 'jsonv2', limit: 8, 'accept-language': 'ko,en', ...p }), { signal: c.signal }); if (!r.ok) throw 'busy'; return await r.json(); } finally { clearTimeout(t); }
    };
    return line = line.then(go, go);
  }
  /* near(그날 도시) 근처를 먼저 찾고, 없으면 도시 이름을 붙여서 한 번 더 찾아요. 가까운 순서로 돌려줘요 */
  async function find(name, city, near) {
    name = name.trim().replace(/\s+/g, ' '); city = (city || '').trim();
    const k = KEY + [name, city, near ? near.lat.toFixed(1) + ',' + near.lng.toFixed(1) : ''].join('|').toLowerCase(); try { const c = JSON.parse(localStorage.getItem(k)); if (c) return c; } catch {}
    if (navigator.onLine === false) throw 'offline';
    const seen = new Set(), out = [], add = l => { for (const x of l) { const p = { lat: +x.lat, lng: +x.lon, name: x.name || x.display_name.split(',')[0], addr: x.display_name }; if (!isFinite(p.lat) || !isFinite(p.lng)) continue;
      const id = p.name + p.lat.toFixed(3) + p.lng.toFixed(3); if (seen.has(id)) continue; seen.add(id); if (near) { p.km = Math.round(MapView.km(p, near) * 10) / 10; p.near = p.km <= NEAR; } out.push(p); } };
    if (near) add(await call({ q: name, viewbox: [near.lng - .45, near.lat + .32, near.lng + .45, near.lat - .32].map(x => x.toFixed(2)).join(',') }));
    if (!out.some(p => p.near)) add(await call({ q: [name, city].filter(Boolean).join(', ') }));
    if (near) out.sort((a, b) => a.km - b.km);
    try { localStorage.setItem(k, JSON.stringify(out.slice(0, 8))); } catch {}
    return out.slice(0, 8);
  }
  const good = (a, b, rough) => { a = +a; b = +b; return Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a || b) ? { lat: a, lng: b, ...(rough ? { rough } : {}) } : null; };
  /* 좌표나 구글 지도 링크에서 위치 읽기. 못 읽으면 null */
  function read(text) {
    let s = String(text || '').trim(); try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch {}
    const N = '(-?\\d{1,3}(?:\\.\\d+)?)', D = '(-?\\d{1,3}\\.\\d+)', all = re => [...s.matchAll(new RegExp(re, 'g'))].pop();
    if (/https?:|goo\.gl|google\./i.test(s)) {
      let m = all(`!3d${N}!4d${N}`); if (m) return good(m[1], m[2]);
      m = all(`!1d${N}!2d${N}`); if (m) return good(m[2], m[1]);
      m = all(`[?&](?:destination|query|q|ll|daddr)=(?:loc:)?${N}\\s*,\\s*${N}`) || all(`/(?:place|search)/${D}\\s*,\\s*${D}`); if (m) return good(m[1], m[2]);
      m = all(`@${D},${D}`); return m && !/\/dir\//.test(s) ? good(m[1], m[2], true) : null;
    }
    const dms = [...s.matchAll(/(\d{1,3})\s*°\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:\.\d+)?)\s*(?:["″”]|'')\s*([NSEW])/gi)];
    if (dms.length === 2) { const v = dms.map(m => (+m[1] + m[2] / 60 + m[3] / 3600) * (/[SW]/i.test(m[4]) ? -1 : 1)); return /[EW]/i.test(dms[0][4]) ? good(v[1], v[0]) : good(v[0], v[1]); }
    const m = s.match(new RegExp(`^\\(?\\s*${D}\\s*°?\\s*([NS])?\\s*[, ]\\s*${D}\\s*°?\\s*([EW])?\\s*\\)?$`, 'i'));
    return m ? good(m[1] * (/s/i.test(m[2] || '') ? -1 : 1), m[3] * (/w/i.test(m[4] || '') ? -1 : 1)) : null;
  }
  window.Places = { find, read };
})();
