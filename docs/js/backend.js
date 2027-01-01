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
    logout: () => auth.signOut(),
    sleep: () => db.goOffline(), wake: () => db.goOnline(),
  };
})();
