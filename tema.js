(function(){
  var r = document.documentElement, K = {t:'bv-tema', p:'bv-paleta'}, PAL = ['indigo','oceano','violeta','aj'];
  function get(k){ try{ return localStorage.getItem(k); }catch(_){ return null; } }
  function set(k, v){ try{ localStorage.setItem(k, v); }catch(_){} }
  function apply(){
    var t = get(K.t) || 'auto', p = get(K.p); if (PAL.indexOf(p) < 0) p = 'indigo';
    if (t === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', t);
    r.setAttribute('data-palette', p);
    document.querySelectorAll('[data-tema]').forEach(function(b){ b.setAttribute('aria-pressed', String(b.dataset.tema === t)); });
    document.querySelectorAll('[data-pal]').forEach(function(b){ b.setAttribute('aria-pressed', String(b.dataset.pal === p)); });
  }
  apply();
  document.addEventListener('DOMContentLoaded', function(){
    var btn = document.getElementById('btnTema'), pan = document.getElementById('tPanel'); if (!btn || !pan) return;
    btn.addEventListener('click', function(e){ e.stopPropagation(); pan.hidden = !pan.hidden; btn.setAttribute('aria-expanded', String(!pan.hidden)); });
    document.addEventListener('click', function(e){ if (!pan.hidden && !pan.contains(e.target)) pan.hidden = true; });
    pan.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tema) set(K.t, b.dataset.tema); if (b.dataset.pal) set(K.p, b.dataset.pal); apply();
    });
    apply();
  });
})();
