/* 구글 드라이브에 파일 올리기. 권한은 이 앱이 만든 파일만 보는 drive.file 하나예요.
   허락 토큰은 저장하지 않고 이 화면이 열려 있는 동안만 메모리에 둬요 */
(function () {
  const API = 'https://www.googleapis.com/drive/v3/', UP = 'https://www.googleapis.com/upload/drive/v3/files', FOLDER = '유럽여행 예약', DIR = 'application/vnd.google-apps.folder', LIVE = 50 * 60000;
  let tok = null, dir = null, asking = null;
  const uid = () => (Store.user || {}).uid;
  const ready = () => !!tok && !!uid() && tok.uid === uid() && tok.until > Date.now();
  const forget = () => { tok = null; dir = null; };
  const err = (say, kind) => Object.assign(new Error(say), { say, kind: kind || '' });
  const OFF = '인터넷 연결을 확인해 주세요';

  /* 구글 허락 창. 버튼을 누른 그 순간에 불러야 창이 막히지 않아요 */
  const POPUP = [[/popup-closed|cancelled-popup/, '허락 창이 닫혔어요. 다시 눌러주세요'], [/popup-blocked/, '허락 창이 막혔어요. 브라우저에서 팝업을 허용해 주세요'], [/user-mismatch/, '이 앱에 로그인한 것과 같은 구글 계정을 골라주세요'], [/user-cancelled|access.denied/, '구글 드라이브를 허락해야 올릴 수 있어요'], [/network/, OFF]];
  function allow() {
    if (ready()) return Promise.resolve();
    const me = uid();
    return asking = asking || BACKEND.driveToken().then(t => { if (!t) throw { code: 'empty' }; dir = null; tok = { t, uid: me, until: Date.now() + LIVE }; }).catch(e => {
      const c = String(e && (e.code || e.message) || ''), m = POPUP.find(x => x[0].test(c)); throw err(m ? m[1] : `구글 허락을 받지 못했어요 (${c || '알 수 없음'})`, 'auth');
    }).finally(() => { asking = null; });
  }
  const token = () => { if (!ready()) { tok = null; throw err('구글 허락 시간이 지났어요. 다시 허락해 주세요', 'auth'); } return 'Bearer ' + tok.t; };

  function explain(status, text) {
    if (status === 401) { tok = null; return err('구글 허락 시간이 지났어요. 다시 허락해 주세요', 'auth'); }
    if (/SERVICE_DISABLED|accessNotConfigured/.test(text)) return err('구글 드라이브 API가 꺼져 있어요. 방금 켰다면 몇 분 뒤에 다시 해주세요');
    if (/insufficientPermissions|SCOPE_INSUFFICIENT/.test(text)) { tok = null; return err('드라이브 허락이 빠졌어요. 허락 창에서 드라이브 칸에 체크해 주세요', 'auth'); }
    if (/storageQuotaExceeded/.test(text)) return err('구글 드라이브 저장 공간이 부족해요');
    if (status === 429 || status >= 500 || /[rR]ateLimit/.test(text)) return err('구글 드라이브가 잠깐 바빠요. 조금 뒤에 다시 해주세요');
    return Object.assign(err(`구글 드라이브에서 문제가 생겼어요 (${status})`), { status });
  }
  async function call(url, method, body, head) {
    let r; const auth = token();
    try { r = await fetch(url, { method: method || 'GET', headers: { Authorization: auth, ...(body ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}), ...head }, body: body && JSON.stringify(body) }); } catch { throw err(OFF); }
    if (!r.ok) throw Object.assign(explain(r.status, await r.text().catch(() => '')), { status: r.status });
    return r;
  }
  const json = async (...a) => (await call(...a)).json();

  /* 앱이 만든 폴더를 찾고, 없으면 만들어요 */
  function folder() {
    return dir = dir || (async () => {
      const q = `name='${FOLDER}' and mimeType='${DIR}' and trashed=false and 'me' in owners`, l = await json(API + 'files?' + new URLSearchParams({ q, fields: 'files(id)', orderBy: 'createdTime', pageSize: '1' }));
      return l.files && l.files[0] ? l.files[0].id : (await json(API + 'files?fields=id', 'POST', { name: FOLDER, mimeType: DIR })).id;
    })().catch(e => { dir = null; throw e; });
  }
  const send = (url, file, type, step) => new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('Content-Type', type);
    x.upload.onprogress = e => e.lengthComputable && step(Math.min(99, Math.round(e.loaded / e.total * 100)));
    x.onload = () => x.status >= 200 && x.status < 300 ? ok() : no(explain(x.status, x.responseText)); x.onerror = x.onabort = () => no(err(OFF)); x.send(file);
  });
  /* 파일 번호를 먼저 받아두면, 중간에 끊겨 다시 올려도 같은 파일이 두 개 생기지 않아요 */
  async function upload(job, step) {
    job.fid = job.fid || (await json(API + 'files/generateIds?count=1&space=drive')).ids[0];
    const open = async () => call(UP + '?uploadType=resumable&fields=id', 'POST', { id: job.fid, name: job.file.name || job.name, mimeType: job.type, parents: [await folder()] }, { 'X-Upload-Content-Type': job.type, 'X-Upload-Content-Length': String(job.file.size) });
    let r; try { r = await open(); } catch (e) { if (e.status === 409) return job.fid; if (e.status !== 404) throw e; dir = null; r = await open(); }   // 409는 이미 올라간 파일, 404는 폴더가 없어진 것
    const to = r.headers.get('Location'); if (!to) throw err('구글 드라이브가 올릴 곳을 알려주지 않았어요');
    try { await send(to, job.file, job.type, step); } catch (e) { if (e.status !== 409) throw e; }
    return job.fid;
  }
  /* 허용한 상대방 한 사람에게만 '보기'로 공유해요. 링크 공개는 쓰지 않아요 */
  const share = (fid, email) => call(API + `files/${encodeURIComponent(fid)}/permissions?sendNotificationEmail=false&fields=id`, 'POST', { type: 'user', role: 'reader', emailAddress: email });
  /* 완전히 지우지 않고 휴지통으로. 이미 없는 파일이면 그냥 넘어가요 */
  const trash = fid => call(API + `files/${encodeURIComponent(fid)}?fields=id,trashed`, 'PATCH', { trashed: true }).catch(e => { if (e.status !== 404) throw e; });
  const url = fid => 'https://drive.google.com/' + ['file', 'd', fid, 'view'].join('/'), idOf = u => (String(u).match(/\/d\/([\w-]+)/) || [])[1] || '';
  window.Drive = { ready, allow, forget, upload, share, trash, url, idOf, FOLDER };
})();
