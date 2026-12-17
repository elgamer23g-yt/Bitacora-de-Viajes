import { firebaseConfig, ADMIN_EMAIL } from './config.js';
const V = '11.10.0', G = `https://www.gstatic.com/firebasejs/${V}/`;
const $ = s => document.querySelector(s);
const ov = $('#auth'), msg = $('#authMsg');
const say = (t, bad) => { msg.textContent = t || ''; msg.className = 'authmsg' + (bad ? ' bad' : ''); };
const views = { login:'#authLogin', verify:'#authVerify', denied:'#authDenied' };
const view = n => { ov.hidden = false; for (const [k, s] of Object.entries(views)) $(s).hidden = k !== n; };
let resolveReady; const ready = new Promise(r => { resolveReady = r; });
const asDataUrl = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });

window.claude = { use: async n => {
  if (n === 'db'){ await ready; return dbApi; }
  if (n === 'user'){ const s = await ready; return userApi(s); }
  if (n === 'sample') return sampleApi;
  if (n === 'downloads') return downloadsApi;
  if (n === 'assets'){ await ready; return assetsApi; }
  return null;
} };

let app, auth, fs, M = {}, session = null, dbApi = null, assetsApi = null;
async function shrink(blob){
  try{
    const bm = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return out || blob;
  }catch(_){ return blob; }
}
const sampleApi = {
  limits: async () => ({ images:true }),
  json: async (prompt, opts = {}) => {
    let mod; try{ mod = await import(G + 'firebase-ai.js'); }catch(_){ throw { code:'not_declared' }; }
    const ai = mod.getAI(app, { backend:new mod.GoogleAIBackend() });
    const img = await shrink(opts.images), b64 = (await asDataUrl(img)).split(',')[1];
    let res = null, msg = '', errs = [];
    for (const name of ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-flash-lite-latest']){
      try{
        const cfg = { responseMimeType:'application/json', temperature:0 };
        if (name === 'gemini-2.5-flash') cfg.thinkingConfig = { thinkingBudget:0 };
        const model = mod.getGenerativeModel(ai, { model:name, generationConfig:cfg });
        res = await Promise.race([
          model.generateContent([prompt, { inlineData:{ mimeType:img.type || 'image/jpeg', data:b64 } }]),
          new Promise((_, rej) => setTimeout(() => rej(new Error('Tiempo agotado (35 s)')), 35000))
        ]);
        break;
      }catch(e){
        console.error('IA', name, e); msg = String((e && e.message) || e);
        errs.push(name + ': ' + msg.replace(/^.*?\[/, '[').slice(0, 90));
        if (/App Check|403|PERMISSION|API key|has not been used|not enabled/i.test(msg)) break;
      }
    }
    if (!res) throw { code: /429|quota|RESOURCE_EXHAUSTED/i.test(msg) ? 'rate_limited' : (/403|PERMISSION|has not been used|not enabled/i.test(msg) ? 'not_granted' : 'upstream_error'), detail:errs.join(' | ') || msg };
    if (opts.signal && opts.signal.aborted) throw { code:'cancelled' };
    const t = res.response.text().trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try{ return JSON.parse(t); }catch(_){ throw { code:'upstream_error' }; }
  }
};
const downloadsApi = { save: async ({ filename, data }) => {
  const type = /\.pdf$/i.test(filename) ? 'application/pdf' : /\.jpe?g$/i.test(filename) ? 'image/jpeg' : /\.csv$/i.test(filename) ? 'text/csv;charset=utf-8' : 'application/octet-stream';
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
} };
const PERM_DEF = {
  admin:{ verTodos:true, registrar:true, gastos:true, editar:true, exportar:true },
  conductor:{ verTodos:false, registrar:true, gastos:true, editar:false, exportar:true },
  contador:{ verTodos:true, registrar:false, gastos:false, editar:false, exportar:true }
};
const permOf = (rol, p) => ({ ...(PERM_DEF[rol] || PERM_DEF.conductor), ...(rol === 'admin' ? {} : (p || {})) });
const userApi = s => ({
  me: async () => ({ id:s.uid, name:s.nombre, canEdit:!!s.perm.verTodos, rol:s.rol, perm:s.perm, readOnly:!s.perm.registrar && !s.perm.gastos && !s.perm.editar,
    rolLabel:{ admin:'Administrador', contador:'Contador', conductor:'Conductor' }[s.rol] }),
  can: async () => !!(s.perm.registrar || s.perm.gastos)
});

if (/^PEGAR/.test(firebaseConfig.apiKey)){
  view('denied'); say('Falta configurar Firebase: completa el archivo config.js (ver README).', true);
} else {
  const [A, F, Au] = await Promise.all([import(G + 'firebase-app.js'), import(G + 'firebase-firestore.js'), import(G + 'firebase-auth.js')]);
  M = { ...F, ...Au };
  app = A.initializeApp(firebaseConfig); auth = M.getAuth(app); fs = M.getFirestore(app);
  dbApi = {
    doc: p => { const r = M.doc(fs, p); return { set: d => M.setDoc(r, d), update: d => M.setDoc(r, d, { merge:true }), delete: () => M.deleteDoc(r) }; },
    collection: p => {
      const c = M.collection(fs, p);
      const mk = q => ({
        orderBy: (f, d) => mk(M.query(q, M.orderBy(f, d))), limit: n => mk(M.query(q, M.limit(n))),
        onSnapshot: (ok, err) => M.onSnapshot(q, s => ok({ docs:s.docs.map(d => ({ id:d.id, data:() => d.data() })) }), err),
        doc: () => { const r = M.doc(c); return { set: d => M.setDoc(r, d) }; }
      });
      return mk(c);
    }
  };
  assetsApi = {
    upload: async blob => { const id = crypto.randomUUID().replace(/-/g, ''); await M.setDoc(M.doc(fs, 'fotos', id), { uid:session.uid, data:await asDataUrl(blob), createdAt:new Date().toISOString() }); return { id }; },
    delete: id => M.deleteDoc(M.doc(fs, 'fotos', id))
  };
  window.fotoBlob = async id => { const s = await M.getDoc(M.doc(fs, 'fotos', id)); if (!s.exists()) throw new Error('foto'); return await (await fetch(s.data().data)).blob(); };

  let mode = 'login';
  const setMode = m => {
    mode = m; $('#authNomWrap').hidden = m !== 'signup'; $('#aGo').textContent = m === 'signup' ? 'Crear cuenta' : 'Entrar';
    $('#aSwitch').textContent = m === 'signup' ? 'Ya tengo cuenta' : 'Crear cuenta'; $('#a-pass').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    say(m === 'signup' ? 'Usa el mismo correo con el que el administrador te agregó.' : '');
  };
  const errText = e => { const c = (e && e.code) || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'Correo o contraseña incorrectos.';
    if (/email-already/.test(c)) return 'Ese correo ya tiene cuenta. Usa «Ya tengo cuenta».';
    if (/weak-password/.test(c)) return 'La contraseña debe tener al menos 6 caracteres.';
    if (/too-many/.test(c)) return 'Demasiados intentos. Espera unos minutos.';
    if (/network/.test(c)) return 'Sin conexión. Revisa tu internet.';
    return 'No se pudo completar. Revisa los datos e intenta de nuevo.'; };
  $('#aSwitch').addEventListener('click', () => setMode(mode === 'signup' ? 'login' : 'signup'));
  $('#authLogin').addEventListener('submit', async e => {
    e.preventDefault(); const mail = $('#a-mail').value.trim(), pass = $('#a-pass').value; say('Un momento…');
    try{
      if (mode === 'signup'){
        const cr = await M.createUserWithEmailAndPassword(auth, mail, pass);
        const nom = $('#a-nom').value.trim(); if (nom) await M.updateProfile(cr.user, { displayName:nom });
        await M.sendEmailVerification(cr.user);
      } else await M.signInWithEmailAndPassword(auth, mail, pass);
    }catch(err){ say(errText(err), true); }
  });
  $('#aReset').addEventListener('click', async () => {
    const mail = $('#a-mail').value.trim(); if (!mail){ say('Escribe tu correo arriba y vuelve a tocar «Olvidé mi contraseña».', true); return; }
    try{ await M.sendPasswordResetEmail(auth, mail); say('Te enviamos un mensaje para crear una contraseña nueva.'); }catch(err){ say(errText(err), true); }
  });
  $('#aResend').addEventListener('click', async () => { try{ await M.sendEmailVerification(auth.currentUser); say('Mensaje reenviado. Revisa también el correo no deseado.'); }catch(err){ say(errText(err), true); } });
  $('#aDone').addEventListener('click', () => location.reload());
  const out = async () => { await M.signOut(auth); location.reload(); };
  for (const id of ['#aOut1', '#aOut2', '#btnOut']) $(id).addEventListener('click', out);

  M.onAuthStateChanged(auth, async u => {
    if (!u){ session = null; view('login'); setMode('login'); return; }
    await u.reload().catch(() => {});
    if (!u.emailVerified){ view('verify'); say('Te enviamos un mensaje para confirmar tu correo. Ábrelo y toca el enlace; después vuelve aquí.'); return; }
    const email = (u.email || '').toLowerCase(); let rol = null, nombre = '', pm = null, activo = true;
    if (email === ADMIN_EMAIL.toLowerCase()) rol = 'admin';
    else { try{ const s = await M.getDoc(M.doc(fs, 'acceso', email)); if (s.exists()){ const x = s.data(); rol = x.rol; nombre = x.nombre || ''; pm = x.permisos || null; activo = x.activo !== false; } }catch(_){} }
    if (!rol){
      view('denied');
      try{ await M.setDoc(M.doc(fs, 'solicitudes', email), { uid:u.uid, nombre:u.displayName || '', createdAt:new Date().toISOString() }); say('Tu solicitud de acceso fue enviada. El administrador debe aprobarla; luego vuelve a entrar.'); }
      catch(_){ say('Tu correo aún no tiene acceso. Pide al administrador que te apruebe.', true); }
      return;
    }
    if (!activo){ view('denied'); say('Tu acceso está suspendido. Habla con el administrador.', true); return; }
    session = { uid:u.uid, email, rol, nombre: nombre || u.displayName || '', perm: permOf(rol, pm) };
    ov.hidden = true; $('#btnOut').hidden = false; resolveReady(session); if (rol === 'admin') adminTools();
  });

  function adminTools(){
    const list = $('#pList');
    const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
    const PL = { verTodos:'Ver los viajes de todos', registrar:'Registrar viajes', gastos:'Registrar gastos', editar:'Editar/eliminar viajes de otros', exportar:'Descargar PDF y CSV' };
    M.onSnapshot(M.collection(fs, 'solicitudes'), snap => {
      const box = $('#pReq'); box.replaceChildren();
      const docs = snap.docs.sort((a, b) => a.id.localeCompare(b.id));
      const bd = $('#pBadge'); bd.textContent = docs.length ? String(docs.length) : ''; bd.hidden = !docs.length;
      if (!docs.length){ box.append(el('p', 'muted', 'No hay solicitudes pendientes.')); return; }
      docs.forEach(d => {
        const x = d.data(), row = el('div', 'prow'), left = el('div'), acts = el('div', 'pacts');
        left.append(el('span', 'pm', d.id), el('small', '', (x.nombre ? x.nombre + ' · ' : '') + 'quiere registrarse'));
        const ok = (rol, t) => { const b = el('button', 'btn sm pri', t); b.type = 'button'; b.addEventListener('click', async () => { await M.setDoc(M.doc(fs, 'acceso', d.id), { rol, nombre:x.nombre || '', activo:true }); await M.deleteDoc(d.ref); }); return b; };
        const no = el('button', 'btn sm del', 'Rechazar'); no.type = 'button'; no.addEventListener('click', () => M.deleteDoc(d.ref));
        acts.append(ok('conductor', 'Aprobar conductor'), ok('contador', 'Aprobar contador'), no); row.append(left, acts); box.append(row);
      });
    });
    M.onSnapshot(M.collection(fs, 'acceso'), snap => {
      const list = $('#pList'); if (list.contains(document.activeElement)) return; list.replaceChildren();
      snap.docs.sort((a, b) => a.id.localeCompare(b.id)).forEach(d => {
        const x = d.data(), rol = x.rol === 'contador' ? 'contador' : 'conductor', pr = permOf(rol, x.permisos);
        const card = el('div', 'pcard'), head = el('div', 'prow'), left = el('div');
        left.append(el('span', 'pm', d.id), el('small', '', x.nombre || ''));
        const sel = el('select'); [['conductor', 'Conductor'], ['contador', 'Contador']].forEach(([v, t]) => { const o = el('option', '', t); o.value = v; if (v === rol) o.selected = true; sel.append(o); });
        head.append(left, sel); card.append(head);
        const chk = {};
        const grid = el('div', 'pperms');
        for (const k of Object.keys(PL)){ const lb = el('label', 'pchk'), c = el('input'); c.type = 'checkbox'; c.checked = !!pr[k]; chk[k] = c; lb.append(c, document.createTextNode(' ' + PL[k])); grid.append(lb); }
        const lb2 = el('label', 'pchk'), act = el('input'); act.type = 'checkbox'; act.checked = x.activo !== false; lb2.append(act, document.createTextNode(' Acceso activo')); grid.append(lb2);
        card.append(grid);
        sel.addEventListener('change', () => { const dft = PERM_DEF[sel.value]; for (const k in chk) chk[k].checked = !!dft[k]; });
        const acts = el('div', 'pacts'), sv = el('button', 'btn sm pri', 'Guardar permisos'), b = el('button', 'btn sm del', 'Quitar');
        sv.type = 'button'; b.type = 'button';
        sv.addEventListener('click', async () => { const p = {}; for (const k in chk) p[k] = chk[k].checked; await M.setDoc(d.ref, { rol:sel.value, nombre:x.nombre || '', activo:act.checked, permisos:p }); sv.textContent = 'Guardado ✓'; setTimeout(() => sv.textContent = 'Guardar permisos', 1800); });
        b.addEventListener('click', () => { if (b.dataset.sure){ M.deleteDoc(d.ref); } else { b.dataset.sure = '1'; b.textContent = 'Confirmar'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Quitar'; }, 3500); } });
        acts.append(sv, b); card.append(acts); list.append(card);
      });
      if (!snap.docs.length) list.append(el('p', 'muted', 'Todavía no hay personas agregadas.'));
    });
    $('#pForm').addEventListener('submit', async e => {
      e.preventDefault(); const mail = $('#p-mail').value.trim().toLowerCase(); if (!mail) return;
      await M.setDoc(M.doc(fs, 'acceso', mail), { rol:$('#p-rol').value, nombre:$('#p-nom').value.trim() });
      $('#pForm').reset();
    });
    $('#pImport').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      try{
        const arr = JSON.parse(await f.text()); if (!Array.isArray(arr) || arr.length > 500) throw 0;
        await M.setDoc(M.doc(fs, 'trips', 'importados'), { conductor:'Importados', updatedAt:new Date().toISOString() });
        for (const r of arr){ const rec = { ...r, conductorId:'importados' }; delete rec.scanId; await M.setDoc(M.doc(M.collection(fs, 'trips/importados/items')), rec); }
      }catch(_){}
      location.reload();
    });
  }
}
