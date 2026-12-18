/* LEVÍSSIMA · ponte dos módulos
 *
 * Liga os programas da fábrica (Manutenção, Checklist de empilhadeiras, Uniformes e EPI, Estoque de garrafões)
 * ao login e ao banco do LEVÍSSIMA (Supabase). Cada programa continua usando o mesmo jeito de guardar dados
 * que já usava (window.claude.use('db' | 'user' | 'downloads')); aqui esse pedido é atendido pelo Supabase:
 *   - só entra quem fez login no LEVÍSSIMA com uma senha que tem este módulo (ou a senha mestre);
 *   - os dados ficam na tabela modulo_docs, separados por módulo e protegidos pelas regras do banco;
 *   - as telas se atualizam sozinhas quando outra pessoa grava (tempo real).
 *
 * Uso na página do módulo, antes de qualquer outro script:
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
 *   <script src="ponte.js" data-modulo="manutencao"></script>
 */
(function () {
  'use strict';

  var CONFIG = { url: "https://lzsvtwwpthjncrhznfez.supabase.co", anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx6c3Z0d3dwdGhqbmNyaHpuZmV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE3NTQ5MjgsImV4cCI6MjEwNzMzMDkyOH0.W446lxCtvIVPn45yQqgr8Gj77s_n-t5E1Q-YYeWFN2E" };
  var NOMES = {
    manutencao: 'Manutenção',
    empilhadeiras: 'Checklist de empilhadeiras',
    uniformes: 'Uniformes e EPI',
    garrafoes: 'Estoque de garrafões'
  };
  var script = document.currentScript;
  var MODULO = (script && script.getAttribute('data-modulo')) || '';
  var RAIZ = (script && script.getAttribute('data-raiz')) || '../';
  var NOME_MODULO = NOMES[MODULO] || 'Módulo';

  // Dentro do app (pedido de 09/11/2026): o escritório abre o módulo como uma aba do LEVÍSSIMA (num quadro dentro do
  // app). Aí o "‹ LEVÍSSIMA" e o "– Minimizar" só escondem o módulo (ele continua aberto por trás, com tudo como
  // estava), o "✕ Fechar" encerra, e a senha e o tempo sem uso ficam por conta do app (o uso aqui conta como uso do app).
  var APP = null;
  try { if (window.parent && window.parent !== window && window.parent.LEV_EMBUTIR) APP = window.parent.LEV_EMBUTIR; } catch (e) { APP = null; }
  // no app do celular, o quadro usa os recursos do app (salvar e compartilhar planilhas e PDFs)
  if (APP && !window.Capacitor) { try { if (window.parent.Capacitor) window.Capacitor = window.parent.Capacitor; } catch (e) {} }
  // o endereço com # (ex.: o QR de uma máquina: #equip=<id>) volta depois da senha (pedido de 21/10/2026)
  var VOLTA_HASH = 'levissima-volta-' + MODULO;
  function irParaLogin() {
    try { if (location.hash && location.hash.length > 1) sessionStorage.setItem(VOLTA_HASH, location.hash); } catch (e) {}
    if (APP) { try { APP.login(MODULO); return; } catch (e) {} }
    location.replace(RAIZ + 'index.html#ir=' + encodeURIComponent(MODULO));
  }
  (function voltarComHash() {
    var h = ''; try { h = sessionStorage.getItem(VOLTA_HASH) || ''; sessionStorage.removeItem(VOLTA_HASH); } catch (e) {}
    if (h && (!location.hash || location.hash.length < 2) && /^#[A-Za-z0-9=._-]{1,120}$/.test(h)) {
      try { history.replaceState(null, '', location.pathname + location.search + h); } catch (e) {}
    }
  })();
  function voltarAoInicio() { if (APP) { try { APP.minimizar(MODULO); return; } catch (e) {} } location.href = RAIZ + 'index.html'; }

  // ---------- quem está logado (vem do token do login) ----------
  function lerToken(t) {
    try {
      var p = String(t || '').split('.')[1] || '';
      p = p.replace(/-/g, '+').replace(/_/g, '/');
      while (p.length % 4) p += '=';
      var txt = decodeURIComponent(Array.prototype.map.call(atob(p), function (c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      return JSON.parse(txt) || {};
    } catch (e) { return {}; }
  }
  // 'gerir' | 'usar' | '' (sem acesso)
  function nivelNoModulo(meta, m) {
    meta = meta || {};
    if (meta.papel === 'mestre') return 'gerir';
    if (meta.papel !== 'equipe' && meta.papel !== 'setor') return '';
    var l = Array.isArray(meta.modulos) ? meta.modulos : [];
    if (l.indexOf(m + ':gerir') >= 0) return 'gerir';
    if (l.indexOf(m) >= 0) return 'usar';
    return '';
  }

  // ---------- sessão: senha de novo depois de 30 min sem uso e ao abrir o app de novo (pedido de 20/10/2026) ----------
  // Mesma conta do app principal (index.html): o horário do último uso fica no aparelho e a marca de "aberto" vive só
  // enquanto o app (ou a aba do navegador) está aberto. Quem sai por tempo volta à tela de senha do LEVÍSSIMA.
  var SESSAO_LIMITE_MS = 30 * 60 * 1000;
  var SESSAO_USO = 'levissima-ultimo-uso', SESSAO_ABERTO = 'levissima-aberto', SESSAO_MOTIVO = 'levissima-saida-motivo';
  var usoGravadoEm = 0, saindo = false, canalSessao = null;
  function ultimoUso() { try { return Number(localStorage.getItem(SESSAO_USO)) || 0; } catch (e) { return 0; } }
  // no app (Android/iOS) minimizar não pede a senha (23/10/2026): os 30 min sem uso valem só no navegador
  function sessaoParada() { if (appNativo() || APP) return false; var u = ultimoUso(); return !!u && Date.now() - u > SESSAO_LIMITE_MS; }
  function gravarUso(forcar) {
    var agora = Date.now();
    if (!forcar && agora - usoGravadoEm < 2000) return; // no máximo uma gravação a cada 2 s
    usoGravadoEm = agora;
    if (!forcar && agora - ultimoUso() < 10000) return;
    try { localStorage.setItem(SESSAO_USO, String(agora)); } catch (e) {}
  }
  function estavaAberto() { try { return sessionStorage.getItem(SESSAO_ABERTO) === '1'; } catch (e) { return false; } }
  function marcarAberto() { try { sessionStorage.setItem(SESSAO_ABERTO, '1'); } catch (e) {} gravarUso(true); }
  function appNativo() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  try { if (window.BroadcastChannel) canalSessao = new BroadcastChannel('levissima-sessao'); } catch (e) { canalSessao = null; }
  if (canalSessao) canalSessao.addEventListener('message', function (ev) {
    if (ev.data === 'alguem-aberto?' && ident && !saindo && estavaAberto() && !sessaoParada()) canalSessao.postMessage('aberto');
  });
  function outraAbaAberta() {
    if (!canalSessao || appNativo()) return Promise.resolve(false);
    return new Promise(function (ok) {
      var fim = false;
      function ouvir(ev) { if (ev.data === 'aberto' && !fim) { fim = true; clearTimeout(t); canalSessao.removeEventListener('message', ouvir); ok(true); } }
      var t = setTimeout(function () { if (!fim) { fim = true; canalSessao.removeEventListener('message', ouvir); ok(false); } }, 400);
      canalSessao.addEventListener('message', ouvir);
      canalSessao.postMessage('alguem-aberto?');
    });
  }
  function conferirSessaoAoAbrir() {
    if (APP) return Promise.resolve(''); // dentro do app: quem confere a sessão é o app
    var parada = sessaoParada();
    if (estavaAberto()) return Promise.resolve(parada ? 'tempo' : '');
    return outraAbaAberta().then(function (sim) { return !sim ? 'fechado' : parada ? 'tempo' : ''; });
  }
  function sairDaSessao(motivo) {
    if (saindo) return;
    saindo = true;
    try { sessionStorage.setItem(SESSAO_MOTIVO, motivo); } catch (e) {}
    try { sb.auth.signOut({ scope: 'local' }).then(irParaLogin, irParaLogin); } catch (e) { irParaLogin(); }
  }
  // ---------- app instalado parado (29/10/2026): pede a senha de novo e continua no módulo ----------
  // O tempo vem do app principal (Cadastros › Segurança), guardado neste aparelho ao entrar.
  var travaAberta = false;
  function travaMin() { var n = 0; try { n = Number(localStorage.getItem('levissima-trava-min')) || 0; } catch (e) {} return n || 30; }
  function travaParada() { if (APP || !appNativo() || !ident || saindo || travaAberta) return false; var u = ultimoUso(); return !!u && Date.now() - u > travaMin() * 60000; }
  function travaAbrir() {
    if (travaAberta) return;
    travaAberta = true;
    var min = travaMin();
    var ov = document.createElement('div');
    ov.id = 'lev-trava';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'App bloqueado');
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#fff;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;color:#1C2A2E';
    ov.innerHTML = '<form style="max-width:360px;width:100%" novalidate><p style="font-weight:700;font-size:1.15rem;margin:0 0 8px">🔒 App bloqueado</p>' +
      '<p style="margin:0 0 12px;color:#545869">Ficou mais de ' + (min >= 60 ? (min / 60) + (min === 60 ? ' hora' : ' horas') : min + ' minutos') + ' sem uso. Digite a senha de acesso para continuar de onde parou.</p>' +
      '<input type="password" autocomplete="current-password" aria-label="Senha" style="width:100%;box-sizing:border-box;font-size:1rem;padding:10px 12px;border:1px solid #D6D5DE;border-radius:8px" />' +
      '<p class="lev-trava-erro" style="color:#A8412E;margin:8px 0 0;display:none"></p>' +
      '<button type="submit" style="margin-top:12px;width:100%;padding:11px;border:0;border-radius:8px;background:#702082;color:#fff;font-size:1rem;font-weight:600">Continuar</button>' +
      '<button type="button" class="lev-trava-sair" style="margin-top:8px;width:100%;padding:9px;border:0;background:none;color:#702082;font-weight:600">Sair (entrar com outra senha)</button></form>';
    document.body.appendChild(ov);
    var input = ov.querySelector('input'), err = ov.querySelector('.lev-trava-erro'), btn = ov.querySelector('button[type="submit"]');
    setTimeout(function () { input.focus(); }, 50);
    function falhou(msg) { btn.disabled = false; err.textContent = msg; err.style.display = 'block'; input.value = ''; input.focus(); }
    ov.querySelector('.lev-trava-sair').addEventListener('click', function () { travaAberta = false; sairDaSessao('tempo'); });
    ov.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!input.value || btn.disabled) return;
      btn.disabled = true; err.style.display = 'none';
      sb.functions.invoke('acesso', { body: { acao: 'conferir', senha: input.value } }).then(function (r) {
        if (!r.error && r.data && r.data.ok) { travaAberta = false; ov.remove(); gravarUso(true); return; }
        if (!r.error) return falhou('Senha errada.');
        var ctx = r.error.context;
        return (ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (j) {
          if (j && j.erro === 'login') { travaAberta = false; sairDaSessao('tempo'); return; }
          falhou(j && j.erro === 'tentativas' ? 'Muitas tentativas erradas. Espere alguns minutos.' : 'Sem conexão para conferir agora. Tente de novo.');
        });
      }, function () { falhou('Sem conexão para conferir agora. Tente de novo.'); });
    });
  }
  function aoUsar(e) {
    if (!ident || saindo || travaAberta) return;
    if (travaParada()) {
      if (e && e.cancelable && (e.type === 'pointerdown' || e.type === 'click' || e.type === 'keydown')) { e.preventDefault(); e.stopPropagation(); }
      travaAbrir();
      return;
    }
    if (sessaoParada()) {
      if (e && e.cancelable && (e.type === 'pointerdown' || e.type === 'click' || e.type === 'keydown')) { e.preventDefault(); e.stopPropagation(); }
      sairDaSessao('tempo');
      return;
    }
    gravarUso(false);
  }
  ['pointerdown', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, aoUsar, true); });
  ['wheel', 'scroll', 'input', 'touchmove'].forEach(function (ev) { document.addEventListener(ev, aoUsar, { capture: true, passive: true }); });
  setInterval(function () { if (ident && sessaoParada()) sairDaSessao('tempo'); else if (travaParada()) travaAbrir(); }, 15000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && ident) { if (sessaoParada()) sairDaSessao('tempo'); else if (travaParada()) travaAbrir(); } });
  window.addEventListener('focus', function () { if (ident) { if (sessaoParada()) sairDaSessao('tempo'); else if (travaParada()) travaAbrir(); } });

  var sb = null;
  var ident = null; // { uid, nome, papel, nivel }
  var prontoResolver, prontoRejeitar;
  var pronto = new Promise(function (ok, falha) { prontoResolver = ok; prontoRejeitar = falha; });
  pronto.catch(function () {});

  function iniciar() {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      mostrarAviso('Não foi possível carregar o LEVÍSSIMA. Verifique a internet e tente de novo.', true);
      prontoRejeitar({ code: 'unavailable', message: 'sem supabase' });
      return;
    }
    sb = window.supabase.createClient(CONFIG.url, CONFIG.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'levissima-login' }
    });
    sb.auth.onAuthStateChange(function (ev, s) {
      if (ev === 'SIGNED_OUT') { irParaLogin(); return; }
      if (s && s.access_token && sb.realtime && sb.realtime.setAuth) sb.realtime.setAuth(s.access_token);
    });
    sb.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session;
      if (!s || !s.access_token) { irParaLogin(); return; }
      // app aberto de novo, ou 30 min sem uso: volta para a senha
      return conferirSessaoAoAbrir().then(function (motivo) {
        if (motivo) { sairDaSessao(motivo); return; }
        marcarAberto();
        seguirComLogin(s);
      });
    }).catch(function (e) {
      console.error('login', e);
      mostrarAviso('Não foi possível conferir o seu login agora. Verifique a internet e tente de novo.', true);
      prontoRejeitar({ code: 'unavailable', message: 'login' });
    });
  }
  function seguirComLogin(s) {
    var claims = lerToken(s.access_token);
    var meta = claims.app_metadata || (s.user && s.user.app_metadata) || {};
    var nivel = nivelNoModulo(meta, MODULO);
    ident = { uid: claims.sub || (s.user && s.user.id) || '', nome: meta.nome || '', papel: meta.papel || '', nivel: nivel, ref: meta.ref || '', soInclui: meta.so_inclui === true };
    // acesso que exige o rosto: só entra no módulo quem passou pelo rosto neste uso do app (pedido de 18/10/2026)
    if (meta.biometria === true) {
      var rostoOk = ''; try { rostoOk = sessionStorage.getItem('levissima-rosto-ok') || ''; } catch (e) {}
      if (rostoOk !== ident.uid) { irParaLogin(); return; }
    }
    montarBarra();
    if (!nivel) {
      mostrarAviso('A sua senha não abre o módulo ' + NOME_MODULO + '. Peça à diretoria para liberar este módulo para você.', true);
      prontoRejeitar({ code: 'not_granted', message: 'sem acesso ao módulo' });
      return;
    }
    if (sb.realtime && sb.realtime.setAuth) sb.realtime.setAuth(s.access_token);
    carregarQuem().then(carregarSoChamado).then(function () { prontoResolver(true); });
  }

  // ---------- Manutenção "só abre chamado" (18/12/2026): marca no perfil do LEVÍSSIMA, conferida no banco (0071) ----------
  function carregarSoChamado() {
    if (MODULO !== 'manutencao' || !ident || ident.nivel !== 'usar' || String(ident.ref || '').indexOf('escritorio:') !== 0) { if (ident) ident.soChamado = false; return Promise.resolve(); }
    var limite = new Promise(function (ok) { setTimeout(function () { ok(null); }, 4000); });
    return Promise.race([sb.rpc('manut_so_chamado_0071').then(function (r) { return r && !r.error ? r.data === true : null; }, function () { return null; }), limite])
      .then(function (v) { if (v !== null) ident.soChamado = v; });
  }

  // ---------- quem está usando, pelo próprio acesso: nome, função e turno (pedido de 17/10/2026) ----------
  // A função vem do cargo no organograma (Cadastros › Equipe) ou do cadastro de funcionários (RH); o turno, do RH.
  // Fica em window.LEV_QUEM antes de o módulo carregar os dados, para ninguém precisar digitar quem é.
  var quem = null;
  function carregarQuem() {
    var base = { nome: (ident && ident.nome) || '', papel: (ident && ident.papel) || '', funcao: '', turno: '', setor: '', cargo: '' };
    var limite = new Promise(function (ok) { setTimeout(function () { ok(null); }, 4000); });
    return Promise.race([sb.rpc('minha_identificacao').then(function (r) { return r && !r.error ? r.data : null; }, function () { return null; }), limite])
      .then(function (d) {
        // ref (quem é: 'mestre' = Nicolas) vem do login, não da identificação
        quem = Object.freeze(Object.assign(base, d && typeof d === 'object' ? d : {}, { ref: (ident && ident.ref) || '', soInclui: !!(ident && ident.soInclui) }));
        window.LEV_QUEM = quem.nome ? quem : null;
      });
  }

  // ---------- fotos tiradas nos módulos: bucket privado "modulos-fotos", pasta <módulo>/ ----------
  var BUCKET_FOTOS = 'modulos-fotos';
  // reduz a foto do celular (até 1600 px, JPEG) antes de enviar
  function prepararFoto(arquivo, max) {
    max = max || 1600;
    return new Promise(function (ok, falha) {
      if (!arquivo || !/^image\//.test(arquivo.type || '')) { falha({ code: 'invalid_argument', message: 'não é uma foto' }); return; }
      var url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = function () {
        var e = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * e)); c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * e));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) ok(b); else falha({ code: 'unavailable', message: 'foto' }); }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); falha({ code: 'invalid_argument', message: 'não foi possível ler a foto' }); };
      img.src = url;
    });
  }
  function enviarFoto(blob, pasta) {
    return pronto.then(function () {
      var caminho = MODULO + '/' + String(pasta || 'fotos').replace(/[^a-z0-9-]/gi, '') + '/' + new Date().toISOString().slice(0, 7) + '/' + novoId() + '.jpg';
      return sb.storage.from(BUCKET_FOTOS).upload(caminho, blob, { contentType: 'image/jpeg', upsert: false }).then(function (r) {
        if (r.error) throw erroDe(r.error, 'envio da foto');
        return caminho;
      });
    });
  }
  var urlsFotos = {};
  function urlFoto(caminho) {
    if (!urlsFotos[caminho]) {
      urlsFotos[caminho] = pronto.then(function () {
        return sb.storage.from(BUCKET_FOTOS).createSignedUrl(caminho, 3600).then(function (r) { if (r.error) throw r.error; return r.data.signedUrl; });
      });
      urlsFotos[caminho].catch(function () { delete urlsFotos[caminho]; });
    }
    return urlsFotos[caminho];
  }
  function verFoto(url) {
    var o = document.createElement('div');
    o.className = 'lev-foto-tela';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Foto');
    o.innerHTML = '<img alt="Foto do ocorrido"><button type="button" aria-label="Fechar">×</button>';
    o.querySelector('img').src = url;
    o.addEventListener('click', function () { document.body.removeChild(o); });
    document.body.appendChild(o);
  }
  // <img data-lev-foto="caminho"> vira a foto (link que vale 1 hora); tocar abre grande
  function resolverFotos() {
    Array.prototype.forEach.call(document.querySelectorAll('img[data-lev-foto]:not([data-lev-ok])'), function (img) {
      img.setAttribute('data-lev-ok', '1');
      urlFoto(img.getAttribute('data-lev-foto')).then(function (u) {
        img.src = u;
        img.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); verFoto(u); });
      }, function () { img.alt = 'Foto indisponível'; img.classList.add('lev-foto-erro'); });
    });
  }
  // ---------- documentos em PDF (manuais, diagramas elétricos): bucket privado "modulos-docs", pasta <módulo>/ ----------
  var BUCKET_DOCS = 'modulos-docs', DOC_MAX = 30 * 1024 * 1024;
  function enviarDoc(arquivo, pasta) {
    return pronto.then(function () {
      if (!arquivo || !(/pdf$/i.test(arquivo.type || '') || /\.pdf$/i.test(arquivo.name || ''))) throw { code: 'invalid_argument', message: 'Escolha um arquivo PDF.' };
      if (arquivo.size > DOC_MAX) throw { code: 'invalid_argument', message: 'O PDF tem mais de 30 MB. Diminua o arquivo e tente de novo.' };
      var caminho = MODULO + '/' + String(pasta || 'docs').replace(/[^a-z0-9-]/gi, '') + '/' + novoId() + '.pdf';
      return sb.storage.from(BUCKET_DOCS).upload(caminho, arquivo, { contentType: 'application/pdf', upsert: false }).then(function (r) {
        if (r.error) throw erroDe(r.error, 'envio do PDF');
        return caminho;
      });
    });
  }
  function urlDoc(caminho) {
    return pronto.then(function () {
      return sb.storage.from(BUCKET_DOCS).createSignedUrl(caminho, 3600).then(function (r) { if (r.error) throw erroDe(r.error, 'abrir o PDF'); return r.data.signedUrl; });
    });
  }
  function apagarDoc(caminho) {
    return pronto.then(function () { return sb.storage.from(BUCKET_DOCS).remove([caminho]).then(function (r) { return !r.error; }, function () { return false; }); });
  }

  var fotosTimer = null;
  function ligarFotos() {
    var css = document.createElement('style');
    css.textContent = '.lev-fotos{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}' +
      '.lev-fotos img,.lev-ft img{width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid #dde3ea;background:#f3f5f8;cursor:zoom-in}' +
      '.lev-foto-erro{cursor:default!important}' +
      '.lev-ft{position:relative;display:inline-block}' +
      '.lev-ft-x{position:absolute;top:-8px;right:-8px;width:28px;height:28px;border-radius:50%;border:0;background:#B3261E;color:#fff;font:700 18px/28px system-ui;cursor:pointer}' +
      '.lev-ft-add{min-height:48px}' +
      '.lev-ab-fotos{display:flex;flex-wrap:wrap;gap:12px;align-items:center}' +
      '.lev-quem{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline;padding:12px 14px;border:1px solid #dde3ea;border-radius:12px;background:#f7f9fb}' +
      '.lev-quem b{font-size:16px}.lev-quem span{color:#5b6b80}' +
      '.lev-foto-tela{position:fixed;inset:0;z-index:9999;background:rgba(10,14,20,.88);display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.lev-foto-tela img{max-width:100%;max-height:100%;border-radius:8px}' +
      '.lev-foto-tela button{position:absolute;top:12px;right:12px;width:44px;height:44px;border-radius:50%;border:0;background:#fff;color:#122657;font:700 26px/44px system-ui;cursor:pointer}';
    document.head.appendChild(css);
    new MutationObserver(function () { clearTimeout(fotosTimer); fotosTimer = setTimeout(resolverFotos, 60); })
      .observe(document.body, { childList: true, subtree: true });
    resolverFotos();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarFotos); else ligarFotos();

  // ---------- barra do LEVÍSSIMA no alto da página ----------
  var CSS = '' +
    '#lev-barra{--lb-bg:#ffffff;--lb-ink:#122657;--lb-muted:#5b6b80;--lb-line:#dde3ea;--lb-hover:#eef3f9;' +
    'position:relative;z-index:50;display:flex;align-items:center;gap:10px;min-height:46px;padding:6px 14px;' +
    'background:var(--lb-bg);color:var(--lb-ink);border-bottom:1px solid var(--lb-line);' +
    'font:500 14px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-sizing:border-box}' +
    '#lev-barra *{box-sizing:border-box}' +
    // faixa com as quatro cores da marca (verde 361, roxo 2603, azul Reflex Blue, laranja 1645)
    '#lev-barra::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;pointer-events:none;' +
    'background:linear-gradient(90deg,#43B02A 0 25%,#702082 25% 50%,#001489 50% 75%,#FF6A13 75% 100%)}' +
    '#lev-barra{padding-top:10px}' +
    '#lev-barra a,#lev-barra button{font:inherit;color:inherit;text-decoration:none;background:none;border:0;cursor:pointer;' +
    'display:inline-flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;min-height:36px}' +
    '#lev-barra a:hover,#lev-barra button:hover{background:var(--lb-hover)}' +
    '#lev-barra a:focus-visible,#lev-barra button:focus-visible{outline:2px solid #702082;outline-offset:1px}' +
    '#lev-barra .lb-logo{height:24px;width:auto;display:block}' +
    '#lev-barra .lb-logo-esc{display:none}' +
    '#lev-barra .lb-seta{font-size:20px;line-height:1;margin-right:-2px}' +
    '#lev-barra .lb-mod{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}' +
    '#lev-barra .lb-sep{width:1px;align-self:stretch;margin:6px 2px;background:var(--lb-line)}' +
    '#lev-barra .lb-esp{flex:1}' +
    '#lev-barra .lb-quem{color:var(--lb-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:30vw}' +
    '#lev-barra .lb-sair{color:var(--lb-muted);font-weight:600}' +
    '#lev-barra .lb-min,#lev-barra .lb-fechar{font-weight:700;border:1px solid var(--lb-line)}' +
    '#lev-barra .lb-min{color:#702082}' +
    '#lev-barra .lb-cheia{font-weight:700;border:1px solid var(--lb-line)}' +
    '#lev-barra .lb-cheia svg{display:block;flex:none}' +
    '@media (max-width:560px){#lev-barra .lb-fechar span,#lev-barra .lb-cheia span{display:none}#lev-barra .lb-min,#lev-barra .lb-fechar,#lev-barra .lb-cheia{padding:6px 10px}}' +
    '@media (max-width:560px){#lev-barra .lb-quem{display:none}#lev-barra .lb-logo{height:20px}}' +
    '@media (prefers-color-scheme:dark){#lev-barra{--lb-bg:#0f1720;--lb-ink:#e3ebf5;--lb-muted:#93a4b8;--lb-line:#23303d;--lb-hover:#1a2531}' +
    '#lev-barra .lb-logo-cla{display:none}#lev-barra .lb-logo-esc{display:block}}' +
    '#lev-aviso{max-width:560px;margin:48px auto;padding:24px;border:1px solid #dde3ea;border-radius:14px;background:#fff;color:#122657;' +
    'font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}' +
    '#lev-aviso a{display:inline-block;margin-top:14px;padding:10px 18px;border-radius:10px;background:#702082;color:#fff;text-decoration:none;font-weight:600}' +
    '@media (prefers-color-scheme:dark){#lev-aviso{background:#0f1720;color:#e3ebf5;border-color:#23303d}}';

  function quandoPronto(fn) {
    if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn);
  }

  // ---------- tela cheia (23/11/2026) ----------
  // Dentro do app: o app cobre tudo com o módulo (some o menu do app) e põe o aparelho em tela cheia. Página do módulo
  // aberta sozinha (senha de setor, QR): a tela cheia do aparelho. Sai pelo mesmo botão ou pelo Voltar.
  var ICONE_CHEIA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  var ICONE_SAIR_CHEIA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';
  var cheiaBtn = null, cheiaLocal = false, cheiaPularPop = false, cheiaOuvindo = false;
  function pluginDoApp(nome) { return appNativo() && window.Capacitor.Plugins ? window.Capacitor.Plugins[nome] : null; }
  function mostrarCheia(ativa) {
    if (!cheiaBtn) return;
    cheiaBtn.innerHTML = ativa ? ICONE_SAIR_CHEIA + '<span>Sair da tela cheia</span>' : ICONE_CHEIA + '<span>Tela cheia</span>';
    cheiaBtn.title = ativa ? 'Sair da tela cheia (ou toque em Voltar)' : 'Tela cheia: o módulo ocupa a tela toda';
    cheiaBtn.setAttribute('aria-label', ativa ? 'Sair da tela cheia' : 'Tela cheia');
    cheiaBtn.setAttribute('aria-pressed', ativa ? 'true' : 'false');
  }
  function cheiaAtiva() {
    if (APP && APP.emTelaCheia) { try { return !!APP.emTelaCheia(MODULO); } catch (e) {} }
    return cheiaLocal;
  }
  function telaCheiaLocal(quer) {
    if (quer === cheiaLocal) return;
    cheiaLocal = quer;
    var t = pluginDoApp('Tela');
    if (t && t.cheia) {
      if (quer && !cheiaOuvindo && t.addListener) {
        cheiaOuvindo = true;
        try { t.addListener('saiu', function () { if (cheiaLocal) telaCheiaLocal(false); }); } catch (e) {}
      }
      t.cheia({ ativa: quer }).catch(function () {});
    } else if (quer && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      try { var pr = document.documentElement.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    }
    if (!quer && document.fullscreenElement && document.exitFullscreen) { try { var px = document.exitFullscreen(); if (px && px.catch) px.catch(function () {}); } catch (e) {} }
    if (quer) { try { history.pushState({ levTelaCheia: MODULO }, ''); } catch (e) {} }
    else if (history.state && history.state.levTelaCheia) { cheiaPularPop = true; try { history.back(); } catch (e) { cheiaPularPop = false; } }
    mostrarCheia(quer);
  }
  if (!APP) {
    window.addEventListener('popstate', function () {
      if (cheiaPularPop) { cheiaPularPop = false; return; }
      if (cheiaLocal && !(history.state && history.state.levTelaCheia)) telaCheiaLocal(false);
    });
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && cheiaLocal && !pluginDoApp('Tela')) telaCheiaLocal(false); });
  }
  function alternarCheia() {
    var quer = !cheiaAtiva();
    if (APP && APP.telaCheia) {
      try { if (APP.telaCheia(MODULO, quer, mostrarCheia) !== false) mostrarCheia(quer); return; } catch (e) {}
    }
    telaCheiaLocal(quer);
  }
  function botaoCheia() {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'lb-cheia';
    cheiaBtn = b;
    mostrarCheia(cheiaAtiva());
    b.addEventListener('click', alternarCheia);
    return b;
  }
  function montarBarra() {
    quandoPronto(function () {
      if (document.getElementById('lev-barra')) return;
      var st = document.createElement('style');
      st.textContent = CSS;
      document.head.appendChild(st);
      var b = document.createElement('div');
      b.id = 'lev-barra';
      b.setAttribute('role', 'navigation');
      b.setAttribute('aria-label', 'LEVÍSSIMA');
      var a = document.createElement('a');
      a.href = RAIZ + 'index.html';
      a.title = 'Voltar ao início do LEVÍSSIMA';
      a.innerHTML = '<span class="lb-seta" aria-hidden="true">‹</span>' +
        '<img class="lb-logo lb-logo-cla" src="' + RAIZ + 'marca/levissima-horizontal.svg" alt="LEVÍSSIMA">' +
        '<img class="lb-logo lb-logo-esc" src="' + RAIZ + 'marca/levissima-horizontal-escuro.svg" alt="LEVÍSSIMA">';
      var sep = document.createElement('span'); sep.className = 'lb-sep';
      var mod = document.createElement('span'); mod.className = 'lb-mod'; mod.textContent = NOME_MODULO;
      var esp = document.createElement('span'); esp.className = 'lb-esp';
      var quem = document.createElement('span'); quem.className = 'lb-quem';
      quem.textContent = ident && ident.nome ? ident.nome : '';
      if (APP) {
        // dentro do app: voltar e minimizar só escondem o módulo; fechar encerra; sair fica no app
        a.title = 'Voltar ao LEVÍSSIMA (o módulo continua aberto)';
        a.addEventListener('click', function (e) { e.preventDefault(); voltarAoInicio(); });
        var min = document.createElement('button'); min.type = 'button'; min.className = 'lb-min';
        min.title = 'Minimizar: vai para o resto do app e volta depois com tudo como estava';
        min.innerHTML = '– <span>Minimizar</span>';
        min.setAttribute('aria-label', 'Minimizar ' + NOME_MODULO);
        min.addEventListener('click', function () { voltarAoInicio(); });
        var fechar = document.createElement('button'); fechar.type = 'button'; fechar.className = 'lb-fechar';
        fechar.title = 'Fechar o módulo';
        fechar.innerHTML = '✕ <span>Fechar</span>';
        fechar.setAttribute('aria-label', 'Fechar ' + NOME_MODULO);
        fechar.addEventListener('click', function () { try { APP.fechar(MODULO); } catch (e) {} });
        b.appendChild(a); b.appendChild(sep); b.appendChild(mod); b.appendChild(esp); b.appendChild(quem); b.appendChild(botaoCheia()); b.appendChild(min); b.appendChild(fechar);
        document.body.insertBefore(b, document.body.firstChild);
        return;
      }
      var sair = document.createElement('button'); sair.type = 'button'; sair.className = 'lb-sair'; sair.textContent = 'Sair';
      sair.addEventListener('click', function () {
        sair.disabled = true;
        var fim = function () { location.replace(RAIZ + 'index.html'); };
        try { sb.auth.signOut({ scope: 'local' }).then(fim, fim); } catch (e) { fim(); }
      });
      b.appendChild(a); b.appendChild(sep); b.appendChild(mod); b.appendChild(esp); b.appendChild(quem); b.appendChild(botaoCheia()); b.appendChild(sair);
      document.body.insertBefore(b, document.body.firstChild);
    });
  }
  function mostrarAviso(texto, esconderApp) {
    quandoPronto(function () {
      if (!document.getElementById('lev-barra')) {
        var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      }
      if (esconderApp) {
        Array.prototype.forEach.call(document.body.children, function (el) {
          if (el.id !== 'lev-barra' && el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE') el.style.display = 'none';
        });
      }
      var av = document.getElementById('lev-aviso');
      if (!av) {
        av = document.createElement('div');
        av.id = 'lev-aviso';
        av.setAttribute('role', 'alert');
        document.body.appendChild(av);
      }
      av.innerHTML = '';
      var p = document.createElement('p'); p.style.margin = '0'; p.textContent = texto;
      var a = document.createElement('a'); a.href = RAIZ + 'index.html'; a.textContent = 'Voltar ao LEVÍSSIMA';
      if (APP) a.addEventListener('click', function (e) { e.preventDefault(); try { APP.fechar(MODULO); } catch (x) {} });
      av.appendChild(p); av.appendChild(a);
      av.style.display = '';
    });
  }

  // ---------- erros no formato que os programas já entendem ----------
  function erroDe(e, contexto) {
    if (e && e.code && typeof e.code === 'string' && /^(unavailable|not_found|not_granted|invalid_argument|internal)$/.test(e.code)) return e;
    var msg = String((e && (e.message || e.msg || e.error_description)) || e || '');
    var code = e && e.code ? String(e.code) : '';
    var st = e && (e.status || e.statusCode);
    var r;
    if (code === 'P0002') r = { code: 'not_found', message: 'Registro não encontrado.' };
    else if (code === '42501' || st === 401 || st === 403 || /row-level security|permission denied|JWT/i.test(msg)) r = { code: 'not_granted', message: 'Sem permissão para gravar neste módulo.' };
    else if (st === 413 || /too large|payload/i.test(msg) || code === '54000') r = { code: 'invalid_argument', message: 'O registro ficou grande demais para gravar.' };
    else if (/fetch|network|Load failed|timeout|ECONN|Failed/i.test(msg) || st === 0 || st >= 500 || !navigator.onLine) r = { code: 'unavailable', message: 'Sem conexão com o banco agora.' };
    else r = { code: 'internal', message: msg || 'Erro ao gravar.' };
    if (contexto) console.warn('LEVÍSSIMA · ' + contexto, e);
    return r;
  }

  // ---------- banco do módulo (mesmo jeito do banco que os programas já usavam) ----------
  function copia(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function novoId() {
    var c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', out = '';
    var r = crypto.getRandomValues(new Uint8Array(20));
    for (var i = 0; i < 20; i++) out += c[r[i] % c.length];
    return out;
  }
  function campo(obj, caminho) {
    var partes = String(caminho).split('.'), v = obj;
    for (var i = 0; i < partes.length; i++) { if (v == null) return undefined; v = v[partes[i]]; }
    return v;
  }
  function compara(a, b) {
    if (a === b) return 0;
    if (a === undefined || a === null) return -1;
    if (b === undefined || b === null) return 1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a) < String(b) ? -1 : 1;
  }
  function confere(d, f) {
    var v = campo(d, f.campo), x = f.valor;
    switch (f.op) {
      case '==': case 'eq': return JSON.stringify(v) === JSON.stringify(x);
      case '!=': case 'ne': return JSON.stringify(v) !== JSON.stringify(x);
      case '<': case 'lt': return v != null && compara(v, x) < 0;
      case '<=': case 'lte': return v != null && compara(v, x) <= 0;
      case '>': case 'gt': return v != null && compara(v, x) > 0;
      case '>=': case 'gte': return v != null && compara(v, x) >= 0;
      case 'in': return Array.isArray(x) && x.some(function (y) { return JSON.stringify(y) === JSON.stringify(v); });
      case 'not-in': return Array.isArray(x) && !x.some(function (y) { return JSON.stringify(y) === JSON.stringify(v); });
      case 'array-contains': return Array.isArray(v) && v.some(function (y) { return JSON.stringify(y) === JSON.stringify(x); });
      default: return false;
    }
  }
  function dividir(caminho) {
    var p = String(caminho || '').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    return p;
  }

  function criarBanco() {
    var cache = {};      // caminho -> { id -> dados }
    var carregando = {}; // caminho -> Promise
    var pendentes = {};  // caminho -> mudanças que chegaram durante a primeira leitura
    var ouvintes = [];   // { caminho, consulta, cb, pronto } ou { caminho, id, cb, pronto }
    var canal = null, jaConectou = false;

    function snapDoc(caminho, id, dados) {
      var d = dados !== undefined ? dados : (cache[caminho] ? cache[caminho][id] : undefined);
      var existe = d !== undefined && d !== null;
      return {
        id: id, exists: existe, ref: docRef(caminho, id), metadata: { fromCache: false, hasPendingWrites: false },
        data: function () { return existe ? copia(d) : undefined; },
        get: function (f) { return existe ? copia(campo(d, f)) : undefined; }
      };
    }
    function snapConsulta(caminho, q) {
      var mapa = cache[caminho] || {};
      var ids = Object.keys(mapa).filter(function (id) {
        return (q.filtros || []).every(function (f) { return confere(mapa[id], f); });
      });
      if (q.ordem && q.ordem.length) {
        ids.sort(function (a, b) {
          for (var i = 0; i < q.ordem.length; i++) {
            var o = q.ordem[i];
            var c = compara(campo(mapa[a], o.campo), campo(mapa[b], o.campo));
            if (c) return o.dir === 'desc' ? -c : c;
          }
          return a < b ? -1 : a > b ? 1 : 0;
        });
      }
      if (q.limite != null) ids = ids.slice(0, q.limite);
      var docs = ids.map(function (id) { return snapDoc(caminho, id); });
      return {
        docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false },
        forEach: function (fn) { docs.forEach(fn); }
      };
    }
    function avisar(caminho, id) {
      ouvintes.slice().forEach(function (o) {
        if (o.caminho !== caminho || !o.pronto) return;
        try {
          if (o.id !== undefined) { if (id == null || o.id === id) o.cb(snapDoc(caminho, o.id)); }
          else o.cb(snapConsulta(caminho, o.consulta));
        } catch (e) { console.error(e); }
      });
    }
    function aplicar(caminho, id, dados) { // dados null = apagado
      if (!cache[caminho]) return;
      if (dados == null) delete cache[caminho][id]; else cache[caminho][id] = dados;
      avisar(caminho, id);
    }
    function lerTudo(caminho) {
      var out = [], passo = 1000;
      function pagina(de) {
        return sb.from('modulo_docs').select('id,dados').eq('modulo', MODULO).eq('caminho', caminho)
          .order('id').range(de, de + passo - 1).then(function (r) {
            if (r.error) throw r.error;
            out = out.concat(r.data || []);
            return (r.data || []).length === passo ? pagina(de + passo) : out;
          });
      }
      return pagina(0);
    }
    function recarregar(caminho) {
      return lerTudo(caminho).then(function (rows) {
        cache[caminho] = {};
        rows.forEach(function (r) { cache[caminho][r.id] = r.dados || {}; });
        avisar(caminho, null);
      }).catch(function (e) { console.warn('LEVÍSSIMA · releitura', e); });
    }
    function buscarUm(caminho, id) {
      return sb.from('modulo_docs').select('dados').eq('modulo', MODULO).eq('caminho', caminho).eq('id', id).maybeSingle()
        .then(function (r) {
          if (r.error) throw r.error;
          return r.data ? (r.data.dados || {}) : null;
        });
    }
    function mudou(p) {
      var row = p.eventType === 'DELETE' ? p.old : p['new'];
      if (!row || row.modulo !== MODULO || !row.caminho || !row.id) return;
      var caminho = row.caminho, id = row.id;
      if (!cache[caminho] && !pendentes[caminho]) return; // ninguém está olhando esta coleção
      if (p.eventType === 'DELETE') {
        if (pendentes[caminho]) pendentes[caminho].push([id, null]); else aplicar(caminho, id, null);
        return;
      }
      if (row.dados && typeof row.dados === 'object') {
        if (pendentes[caminho]) pendentes[caminho].push([id, row.dados]); else aplicar(caminho, id, row.dados);
        return;
      }
      buscarUm(caminho, id).then(function (d) { // registro grande: o aviso veio sem os dados
        if (pendentes[caminho]) pendentes[caminho].push([id, d]); else aplicar(caminho, id, d);
      }).catch(function () {});
    }
    function ligarTempoReal() {
      if (canal) return;
      canal = sb.channel('lev-modulo-' + MODULO + '-' + novoId().slice(0, 6))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'modulo_docs', filter: 'modulo=eq.' + MODULO }, mudou)
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'modulo_docs' }, mudou)
        .subscribe(function (status) {
          if (status === 'SUBSCRIBED') { if (jaConectou) Object.keys(cache).forEach(recarregar); jaConectou = true; }
        });
    }
    var escondidoEm = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { escondidoEm = Date.now(); return; }
      if (escondidoEm && Date.now() - escondidoEm > 60000) Object.keys(cache).forEach(recarregar);
    });
    window.addEventListener('online', function () { Object.keys(cache).forEach(recarregar); });

    function carregar(caminho) {
      if (!carregando[caminho]) {
        ligarTempoReal();
        pendentes[caminho] = [];
        carregando[caminho] = lerTudo(caminho).then(function (rows) {
          cache[caminho] = {};
          rows.forEach(function (r) { cache[caminho][r.id] = r.dados || {}; });
          var fila = pendentes[caminho] || [];
          delete pendentes[caminho];
          fila.forEach(function (m) { if (m[1] == null) delete cache[caminho][m[0]]; else cache[caminho][m[0]] = m[1]; });
        }).catch(function (e) { delete carregando[caminho]; delete pendentes[caminho]; throw erroDe(e, 'leitura de ' + caminho); });
      }
      return carregando[caminho];
    }
    function rpc(nome, params) {
      return sb.rpc(nome, params).then(function (r) { if (r.error) throw r.error; return r.data; });
    }
    function limpo(dados) {
      if (dados == null || typeof dados !== 'object' || Array.isArray(dados)) throw { code: 'invalid_argument', message: 'Os dados precisam ser um objeto.' };
      return JSON.parse(JSON.stringify(dados));
    }
    function assinar(o, carregarP, err) {
      ouvintes.push(o);
      carregarP.then(function () {
        if (ouvintes.indexOf(o) < 0) return;
        o.pronto = true;
        try { o.cb(o.id !== undefined ? snapDoc(o.caminho, o.id) : snapConsulta(o.caminho, o.consulta)); } catch (e) { console.error(e); }
      }).catch(function (e) { if (err) { try { err(erroDe(e)); } catch (x) { console.error(x); } } });
      return function () { var i = ouvintes.indexOf(o); if (i >= 0) ouvintes.splice(i, 1); };
    }
    function semPronto() { return pronto; }

    function docRef(caminho, id) {
      id = id || novoId();
      return {
        id: id, path: caminho + '/' + id,
        parent: { id: dividir(caminho).slice(-1)[0], path: caminho },
        collection: function (sub) { return colRef(caminho + '/' + id + '/' + sub); },
        get: function () {
          return semPronto().then(function () { return buscarUm(caminho, id); })
            .then(function (d) { return snapDoc(caminho, id, d); }, function (e) { throw erroDe(e, 'leitura'); });
        },
        set: function (dados, opts) {
          var corpo;
          try { corpo = limpo(dados); } catch (e) { return Promise.reject(e); }
          return semPronto().then(function () {
            return rpc('modulo_gravar', { p_modulo: MODULO, p_caminho: caminho, p_id: id, p_dados: corpo, p_mesclar: !!(opts && opts.merge) });
          }).then(function (novo) { aplicar(caminho, id, novo || {}); }, function (e) { throw erroDe(e, 'gravação'); });
        },
        update: function (patch) {
          var corpo;
          try { corpo = limpo(patch); } catch (e) { return Promise.reject(e); }
          return semPronto().then(function () {
            return rpc('modulo_atualizar', { p_modulo: MODULO, p_caminho: caminho, p_id: id, p_dados: corpo });
          }).then(function (novo) { aplicar(caminho, id, novo || {}); }, function (e) { throw erroDe(e, 'alteração'); });
        },
        'delete': function () {
          return semPronto().then(function () {
            return sb.from('modulo_docs').delete().eq('modulo', MODULO).eq('caminho', caminho).eq('id', id).select('id');
          }).then(function (r) {
            if (r && r.error) throw r.error;
            // nada apagado: ou já não existia, ou a regra do banco não deixa (ex.: chamado, só a senha mestre apaga)
            if (r && Array.isArray(r.data) && !r.data.length) {
              return sb.from('modulo_docs').select('id').eq('modulo', MODULO).eq('caminho', caminho).eq('id', id).then(function (v) {
                if (v && Array.isArray(v.data) && v.data.length) throw { code: 'not_granted', message: 'O seu acesso não pode apagar este registro.' };
                aplicar(caminho, id, null);
              });
            }
            aplicar(caminho, id, null);
          }).catch(function (e) { throw erroDe(e, 'exclusão'); });
        },
        onSnapshot: function (cb, err) {
          if (typeof cb === 'object' && cb && cb.next) { err = cb.error; cb = cb.next; }
          return assinar({ caminho: caminho, id: id, cb: cb, pronto: false }, semPronto().then(function () { return carregar(caminho); }), err);
        },
        // trava curta: só uma pessoa por vez mexe neste registro (numeração, saldo de estoque)
        acquire: function (o) {
          o = o || {};
          return semPronto().then(function () {
            return rpc('modulo_travar', { p_modulo: MODULO, p_chave: caminho + '/' + id, p_dono: String(o.holder || 'pagina'), p_ms: Math.round(o.ttlMs || 3000) });
          }).then(function (r) {
            return { acquired: !!(r && r.acquired), expiresAt: r && r.expiresAt ? new Date(r.expiresAt).toISOString() : null };
          }, function (e) { throw erroDe(e, 'trava'); });
        },
        release: function (o) {
          o = o || {};
          return semPronto().then(function () {
            return rpc('modulo_soltar', { p_modulo: MODULO, p_chave: caminho + '/' + id, p_dono: String(o.holder || 'pagina') });
          }).then(function (r) { return { released: !!r }; }, function (e) { throw erroDe(e, 'trava'); });
        }
      };
    }
    function consulta(caminho, q) {
      function com(mud) {
        return consulta(caminho, {
          filtros: (q.filtros || []).concat(mud.filtros || []),
          ordem: (q.ordem || []).concat(mud.ordem || []),
          limite: mud.limite != null ? mud.limite : q.limite
        });
      }
      return {
        where: function (c, op, v) { return com({ filtros: [{ campo: c, op: op, valor: v }] }); },
        orderBy: function (c, dir) { return com({ ordem: [{ campo: c, dir: dir === 'desc' ? 'desc' : 'asc' }] }); },
        limit: function (n) { return com({ limite: Math.max(0, n | 0) }); },
        get: function () {
          return semPronto().then(function () { return carregar(caminho); })
            .then(function () { return snapConsulta(caminho, q); }, function (e) { throw erroDe(e); });
        },
        onSnapshot: function (cb, err) {
          if (typeof cb === 'object' && cb && cb.next) { err = cb.error; cb = cb.next; }
          return assinar({ caminho: caminho, consulta: q, cb: cb, pronto: false }, semPronto().then(function () { return carregar(caminho); }), err);
        }
      };
    }
    function colRef(caminho) {
      var p = dividir(caminho).join('/');
      var q = consulta(p, { filtros: [], ordem: [], limite: null });
      q.id = dividir(p).slice(-1)[0];
      q.path = p;
      q.doc = function (id) { return docRef(p, id); };
      q.add = function (dados) { var ref = docRef(p); return ref.set(dados).then(function () { return ref; }); };
      return q;
    }
    return Object.freeze({
      collection: function (caminho) { return colRef(caminho); },
      doc: function (caminho) {
        var p = dividir(caminho);
        if (p.length < 2) throw { code: 'invalid_argument', message: 'Caminho de documento inválido: ' + caminho };
        return docRef(p.slice(0, -1).join('/'), p[p.length - 1]);
      },
      // funções do banco usadas pelos módulos novos (ex.: checklist que abre chamado na Manutenção)
      rpc: function (nome, params) {
        return semPronto().then(function () { return rpc(nome, params || {}); }).catch(function (e) { throw erroDe(e, nome); });
      }
    });
  }

  // ---------- quem está usando ----------
  function criarUsuario() {
    return Object.freeze({
      id: function () { return pronto.then(function () { return ident.uid; }); },
      me: function () { return pronto.then(function () { return { id: ident.uid, name: ident.nome || '', guest: false }; }); },
      can: function (nome) { return pronto.then(function () { return nome === 'data.write' ? true : null; }); },
      canEdit: function () { return pronto.then(function () { return ident.nivel === 'gerir'; }); },
      isOwner: function () { return pronto.then(function () { return ident.papel === 'mestre'; }); },
      profiles: function () { return Promise.resolve({}); },
      search: function () { return Promise.resolve([]); },
      // extras do LEVÍSSIMA (os módulos novos usam)
      nivel: function () { return pronto.then(function () { return ident.nivel; }); },
      nome: function () { return pronto.then(function () { return ident.nome || ''; }); },
      papel: function () { return pronto.then(function () { return ident.papel; }); }
    });
  }

  // ---------- arquivos (planilhas, PDF): baixa no navegador; no app do celular, salva e abre o "compartilhar" ----------
  function appNativo() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  function pluginNativo(nome) { return appNativo() && window.Capacitor.Plugins ? window.Capacitor.Plugins[nome] : null; }
  function paraBlob(dados, nome) {
    if (dados instanceof Blob) return dados;
    var tipo = /\.csv$/i.test(nome) ? 'text/csv;charset=utf-8' : /\.json$/i.test(nome) ? 'application/json'
      : /\.pdf$/i.test(nome) ? 'application/pdf' : /\.xlsx$/i.test(nome) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : /\.(txt|md)$/i.test(nome) ? 'text/plain;charset=utf-8' : 'application/octet-stream';
    return new Blob([dados], { type: tipo });
  }
  function blobBase64(blob) {
    return new Promise(function (ok, falha) {
      var fr = new FileReader();
      fr.onload = function () { ok(String(fr.result).split(',')[1] || ''); };
      fr.onerror = falha;
      fr.readAsDataURL(blob);
    });
  }
  function criarDownloads() {
    return Object.freeze({
      save: function (o) {
        o = o || {};
        var nome = String(o.filename || 'arquivo').replace(/[\\/:*?"<>|]+/g, '-');
        var blob;
        try { blob = paraBlob(o.data, nome); } catch (e) { return Promise.reject({ code: 'invalid_argument', message: 'arquivo inválido' }); }
        var Fs = pluginNativo('Filesystem'), Sh = pluginNativo('Share');
        if (Fs && Sh) {
          return blobBase64(blob).then(function (b64) {
            return Fs.writeFile({ path: nome, data: b64, directory: 'CACHE' });
          }).then(function (res) {
            return Sh.share({ title: nome, url: res.uri, dialogTitle: 'Salvar ou enviar' });
          }).then(function () { return { saved: true }; }, function (e) {
            if (e && /cancel/i.test(String(e.message || e))) throw { code: 'declined', message: 'cancelado' };
            throw { code: 'unavailable', message: 'não foi possível salvar o arquivo' };
          });
        }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = nome; a.style.display = 'none';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        return Promise.resolve({ saved: true });
      }
    });
  }

  var banco = null, usuario = null, downloads = null;
  window.claude = Object.freeze({
    use: function (nome) {
      if (nome === 'db') return pronto.then(function () { return banco || (banco = criarBanco()); });
      if (nome === 'user') return pronto.then(function () { return usuario || (usuario = criarUsuario()); });
      if (nome === 'downloads') return Promise.resolve(downloads || (downloads = criarDownloads()));
      return Promise.resolve(null);
    }
  });
  window.LEVISSIMA = Object.freeze({
    modulo: MODULO, nomeModulo: NOME_MODULO, raiz: RAIZ, voltar: voltarAoInicio,
    quem: function () { return pronto.then(function () { return quem; }); },
    soChamado: function () { return pronto.then(function () { return ident && typeof ident.soChamado === 'boolean' ? ident.soChamado : null; }); },
    fotos: Object.freeze({ preparar: prepararFoto, enviar: enviarFoto, url: urlFoto, ver: verFoto }),
    docs: Object.freeze({ enviar: enviarDoc, url: urlDoc, apagar: apagarDoc })
  });

  iniciar();
})();
