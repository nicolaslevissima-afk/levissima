/* =====================================================================
   "Só abre chamado" (pedido de 18/12/2026: líderes do retornável e o Hernandes)
   Quem tem no perfil do LEVÍSSIMA "Manutenção das máquinas: só abre chamado" (e o módulo marcado no acesso, sem
   gerenciar) vê aqui só "Abrir chamado" e "Meus chamados": os chamados que ele abriu, com o andamento (status,
   técnico, solução e o histórico). Painel, kanban, preventiva, lubrificação, equipamentos, peças, ferramentas,
   relatórios e configurações ficam fora. O banco libera só isso (migração 0071): lê os equipamentos e a
   configuração, inclui chamado em nome próprio e lê só os seus.
   ===================================================================== */
const SoCh = { on: false, vistas: ['abrir', 'meus'] };
(function () {
  const st = document.createElement('style');
  st.textContent = '.so-lista{display:grid;gap:10px}.so-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;width:100%;cursor:pointer;font:inherit;color:inherit}.so-sec{font-size:16px;margin:18px 0 8px}';
  document.head.appendChild(st);
})();
try { SoCh.on = localStorage.getItem('lev.soChamado') === '1'; } catch (e) { /* sem armazenamento */ }
document.body.classList.toggle('so-chamado', SoCh.on);
SoCh.meus = () => Store.all('chamados').filter(c => !!Store.uid && c.abertoPorId === Store.uid)
  .sort((a, b) => (b.abertoEm || 0) - (a.abertoEm || 0));
SoCh.statusPill = c => { const s = STATUS[c.status] || { nome: c.status || '—', icon: 'dot' }; return pill(c.status === 'concluido' ? 'ok' : c.status === 'cancelado' ? '' : 'warn', s.icon, s.nome); };
SoCh.card = c => '<button type="button" class="panel so-card" data-act="so-ver" data-id="' + esc(c.id) + '">'
  + '<div class="tk-head">' + prioChip(c.prioridade) + (c.parada ? pill('crit', 'stop', 'Linha parada') : '') + ltag(c.linha) + SoCh.statusPill(c) + '</div>'
  + '<b>#' + num4(c.n) + ' · ' + esc(eqNome(c)) + '</b>'
  + '<span class="small ink2">' + esc(cap(c.descricao, 140)) + '</span>'
  + '<span class="small muted">aberto ' + esc(fmtDHc(c.abertoEm)) + (c.tecnico ? ' · técnico: ' + esc(c.tecnico) : '') + (c.fechadoEm ? ' · ' + (c.status === 'cancelado' ? 'cancelado ' : 'concluído ') + esc(fmtDHc(c.fechadoEm)) : '') + '</span>'
  + '</button>';
SoCh.ver = c => {
  const sol = c.solucao || null, ev = (c.eventos || []).slice().sort((a, b) => (a.t || 0) - (b.t || 0));
  const pausa = c.status === 'aguardando' ? (c.pausas || []).filter(p => !p.fim).slice(-1)[0] : null;
  Modal.open({
    title: 'Chamado #' + num4(c.n),
    html: '<div class="stack" style="gap:10px"><div class="tk-head">' + prioChip(c.prioridade) + (c.parada ? pill('crit', 'stop', 'Linha parada') : '') + ltag(c.linha) + SoCh.statusPill(c) + '</div>'
      + '<p><b>' + esc(eqNome(c)) + '</b> · ' + esc(linhaNome(c.linha)) + '</p>'
      + '<p class="ink2">' + esc(c.tipo || '') + (c.tipo ? ': ' : '') + esc(c.descricao || '') + '</p>'
      + '<p class="small muted">Aberto em ' + esc(fmtDH(c.abertoEm)) + (c.tecnico ? ' · técnico: ' + esc(c.tecnico) : '') + '</p>'
      + (pausa ? '<p class="small"><b>Aguardando:</b> ' + esc(pausa.motivo || '') + (pausa.obs ? ' (' + esc(pausa.obs) + ')' : '') + '</p>' : '')
      + (sol ? '<div class="panel" style="padding:10px"><b>Solução</b>' + (sol.causa ? '<p class="small">Causa: ' + esc(sol.causa) + '</p>' : '') + (sol.acao ? '<p class="small">O que foi feito: ' + esc(sol.acao) + '</p>' : '')
        + (sol.provisoria ? '<p class="small"><b>Solução provisória</b></p>' : '') + (sol.obs ? '<p class="small">' + esc(sol.obs) + '</p>' : '') + '</div>' : '')
      + (c.status === 'cancelado' && c.canceladoMotivo ? '<p class="small"><b>Cancelado:</b> ' + esc(c.canceladoMotivo) + '</p>' : '')
      + (ev.length ? '<div><b class="small">Andamento</b>' + ev.map(e => '<p class="small muted">' + esc(fmtDH(e.t)) + ' · ' + esc(e.texto || e.tipo || '') + '</p>').join('') + '</div>' : '')
      + '</div>'
  });
};
VIEWS.meus = {
  mount(el) { this.el = el; this.render(); },
  update(cols) { if (this.el && this.el.isConnected && (cols.has('*') || cols.has('chamados'))) this.render(); },
  render() {
    const l = SoCh.meus(), ab = l.filter(c => !fechado(c)), fe = l.filter(fechado);
    let h = '<div class="page-head"><div><h1>Meus chamados</h1><p class="sub">Os chamados que você abriu e o andamento de cada um.</p></div>'
      + '<div class="btn-row"><button type="button" class="btn pri" data-act="go" data-v="abrir">' + ico('plus') + ' Abrir chamado</button></div></div>';
    if (!Store.loaded.has('chamados')) h += '<p class="small muted">Carregando…</p>';
    else if (!l.length) h += vazio('Nenhum chamado seu ainda', 'Quando você abrir um chamado, ele aparece aqui com o andamento.');
    else {
      h += '<h2 class="so-sec">Em andamento (' + ab.length + ')</h2>' + (ab.length ? '<div class="so-lista">' + ab.map(SoCh.card).join('') + '</div>' : '<p class="small muted">Nenhum em andamento.</p>');
      if (fe.length) h += '<h2 class="so-sec">Concluídos e cancelados</h2><div class="so-lista">' + fe.slice(0, 40).map(SoCh.card).join('') + '</div>';
    }
    this.el.innerHTML = h;
  }
};
ACT['so-ver'] = el => { const c = Store.get('chamados', el.dataset.id); if (c) SoCh.ver(c); };
{
  const goTodas = go;
  go = function (name, params) {
    if (SoCh.on && SoCh.vistas.indexOf(name) < 0) name = name === 'chamados' || name === 'painel' && Store.loaded.has('chamados') && SoCh.meus().some(c => !fechado(c)) ? 'meus' : 'abrir';
    return goTodas(name, params);
  };
  const navTodas = renderNav;
  renderNav = function () {
    if (!SoCh.on) return navTodas();
    const cur = id => id === UI.view ? ' aria-current="page"' : '';
    const n = Store.loaded.has('chamados') ? SoCh.meus().filter(c => !fechado(c)).length : 0;
    const sig = JSON.stringify(['so', UI.view, n, perfil()]);
    if (sig === _navSig) return;
    _navSig = sig;
    $('#side').innerHTML = '<div class="brand"><b>Manutenção</b><span>Levíssima</span></div>'
      + '<button type="button" class="btn pri block open-cta" data-act="go" data-v="abrir">' + ico('plus') + ' Abrir chamado</button>'
      + '<div class="navsec">Chamados</div><button type="button" class="nav" data-act="go" data-v="meus"' + cur('meus') + '>' + ico('board') + '<span>Meus chamados</span>' + nb(n ? { n, cls: '' } : null) + '</button>'
      + '<div class="who stack" style="gap:8px">' + whoHtml() + '</div>';
    $('#top').innerHTML = '<div class="brand"><b>Manutenção</b><span>Levíssima</span></div><div class="spacer"></div>' + whoHtml();
    $('#bnav').innerHTML = '<button type="button" class="fab" data-act="go" data-v="abrir"' + cur('abrir') + '>' + ico('plus', 'lg') + 'Abrir</button>'
      + '<button type="button" data-act="go" data-v="meus"' + cur('meus') + '>' + ico('board') + 'Meus chamados' + nb(n ? { n, cls: '' } : null) + '</button>';
  };
  const osTodos = ACT.os, tvTodos = ACT.tv, maisTodos = ACT.mais;
  ACT.os = el => { if (!SoCh.on) return osTodos(el); ACT['so-ver'](el); };
  ACT.tv = (...a) => { if (!SoCh.on) return tvTodos(...a); };
  ACT.mais = (...a) => { if (!SoCh.on) return maisTodos(...a); go('meus'); };
  const sucessoTodos = VIEWS.abrir.sucesso;
  VIEWS.abrir.sucesso = function (c) {
    if (!SoCh.on) return sucessoTodos.call(this, c);
    return '<div class="panel stack" style="max-width:760px;gap:16px"><div class="tk-head">' + prioChip(c.prioridade) + (c.parada ? pill('crit', 'stop', 'Linha parada') : '') + ltag(c.linha) + '</div>'
      + '<h1 style="font-family:var(--f-display);font-size:32px">Chamado #' + num4(c.n) + ' aberto</h1>'
      + '<p class="ink2">' + esc(eqNome(c)) + ' · ' + esc(c.descricao) + '</p><p>A manutenção foi acionada. Acompanhe o andamento em <b>Meus chamados</b>.</p>'
      + '<div class="btn-row"><button type="button" class="btn pri" data-act="go" data-v="meus">' + ico('board') + ' Meus chamados</button>'
      + '<button type="button" class="btn ghost" data-act="ab-novo">Abrir outro</button></div></div>';
  };
}
if (window.LEVISSIMA && typeof LEVISSIMA.soChamado === 'function') {
  LEVISSIMA.soChamado().then(on => {
    if (on === null || on === undefined) return; // não deu para conferir agora: fica como estava
    on = !!on;
    try { localStorage.setItem('lev.soChamado', on ? '1' : '0'); } catch (e) { /* sem armazenamento */ }
    const mudou = on !== SoCh.on;
    SoCh.on = on; document.body.classList.toggle('so-chamado', on);
    if (mudou) { _navSig = ''; go(on ? (UI.view === 'chamados' ? 'meus' : 'abrir') : (UI.view === 'meus' ? 'chamados' : UI.view || 'painel'), UI.params); }
  }, () => { /* sem resposta: fica como está */ });
}
