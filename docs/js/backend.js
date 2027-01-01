/* Firebase와 이야기하는 부분 */
(function () {
  const c = window.FIREBASE_CONFIG;
  if (!c || window.BACKEND) return;
  firebase.initializeApp(c);
  const auth = firebase.auth(), db = firebase.database(); let refs = [];
  auth.languageCode = 'ko';
  window.BACKEND = {
    start(on) {
      db.ref('.info/connected').on('value', s => on.online(!!s.val()));
      auth.onAuthStateChanged(u => {
        refs.forEach(r => r.off()); refs = [];
        on.user(u); if (!u) return;
        const deny = () => on.denied(), t = db.ref('trip'), l = db.ref('live');
        refs = [t, l];
        t.on('value', s => on.trip(s.val()), deny); l.on('value', s => on.live(s.val()), deny);
      });
    },
    write: (path, v) => db.ref('live/' + path).set(v),
    login() { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return auth.signInWithPopup(p); },
    /* 드라이브 허락. 이 앱이 만든 파일만 보는 권한만 더 받고, 토큰은 돌려주기만 하고 저장하지 않아요 */
    driveToken() { const p = new firebase.auth.GoogleAuthProvider(), u = auth.currentUser; if (!u) return Promise.reject({ code: 'no-user' }); p.addScope('https://www.googleapis.com/auth/drive.file'); p.setCustomParameters({ login_hint: u.email || '' }); return u.reauthenticateWithPopup(p).then(r => r.credential && r.credential.accessToken); },
    logout: () => auth.signOut(),
    sleep: () => db.goOffline(), wake: () => db.goOnline(),
  };
})();
