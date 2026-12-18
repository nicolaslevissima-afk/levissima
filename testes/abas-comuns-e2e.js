/* LEVÍSSIMA · teste: abas de todos que dá para esconder por pessoa e a Manutenção "só abre chamado" (18/12/2026).
 * Perfil com Minha agenda, Chat, Solicitações, Tarefas e TI escondidas: essas abas somem (fica a Manutenção predial);
 * a pessoa não aparece para os outros no Chat. Senha mestre muda pelo perfil e pelo Painel de permissões.
 * Manutenção das máquinas "só abre chamado": o módulo mostra só "Abrir chamado" e "Meus chamados"; abre o chamado
 * e vê só os seus; o técnico continua vendo tudo.
 * Rodar: python3 ferramentas/construir.py --modulos && node testes/abas-comuns-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
function mod(b, caminho, id, dados) { b.mod.set('manutencao/' + caminho + '/' + id, { modulo: 'manutencao', caminho, id, dados }); }
fake.USUARIOS.push(
  { senha: 'teste-lider', papel: 'equipe', nome: 'Líder Teste', ref: 'escritorio:lider-t', modulos: ['abas', 'garrafoes', 'manutencao'] },
  { senha: 'teste-colega', papel: 'equipe', nome: 'Colega Teste', ref: 'escritorio:colega-t', modulos: ['abas', 'aba:cargas'] },
  { senha: 'teste-tecnico', papel: 'equipe', nome: 'Técnico Teste', ref: 'escritorio:tec-t', modulos: ['abas', 'manutencao'] }
);
const OCULTAS = ['minhaagenda', 'chat', 'solicitacoes', 'tarefas', 'ti'];

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'lider-t', { nome: 'Líder Teste', area: 'Produção', temPin: true, abasOcultas: OCULTAS.slice(), manutSoChamado: true });
  doc(b, 'equipe', 'colega-t', { nome: 'Colega Teste', temPin: true });
  doc(b, 'equipe', 'tec-t', { nome: 'Técnico Teste', temPin: true });
  mod(b, 'equipamentos', 'eq1', { nome: 'Enchedora retornável', linha: 'L1R', tag: 'ENC-1' });
  mod(b, 'config', 'contador', { chamado: 7 });
  mod(b, 'chamados', 'chA', { n: 6, linha: 'L1R', equipId: 'eq1', equipNome: 'Enchedora retornável', prioridade: 2, tipo: 'Mecânica', descricao: 'Bico pingando (do líder)', status: 'atendimento', tecnico: 'Técnico Teste', abertoEm: Date.now() - 864e5, abertoPorId: 'uid-escritoriolidert', eventos: [{ t: Date.now() - 864e5, tipo: 'abertura', texto: 'Chamado aberto' }] });
  mod(b, 'chamados', 'chB', { n: 7, linha: 'L1', equipNome: 'Rotuladora', prioridade: 3, descricao: 'Chamado de outra pessoa', status: 'aberto', abertoEm: Date.now() - 3600e3, abertoPorId: 'uid-outro' });
  mod(b, 'preventivas', 'pv1', { titulo: 'Troca de óleo' });

  const erros = [];
  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1200, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha);
    await pag.click('#btn-login-submit');
    await pag.waitForTimeout(1800);
    return { ctx, pag };
  }
  const abas = (pag) => pag.evaluate(() => Array.from(document.querySelectorAll('#admin-tabs .seg-btn[data-tab]')).filter((x) => !x.classList.contains('hidden') && x.offsetParent !== null).map((x) => x.dataset.tab));

  // ---------- quem tem as abas escondidas ----------
  console.log('Pessoa com as abas escondidas:');
  let { ctx, pag } = await entrar('teste-lider');
  let l = await abas(pag);
  conf(OCULTAS.every((a) => l.indexOf(a) < 0), 'não vê Minha agenda, Chat, Solicitações, Tarefas nem TI: ' + l.join(','));
  conf(l.indexOf('inicio') >= 0 && l.indexOf('predial') >= 0, 'continua com o Início e a Manutenção predial');
  const tituloMod = await pag.evaluate(() => { const x = document.querySelector('#admin-tabs .mod-tab[data-mod="manutencao"]'); return x ? x.getAttribute('title') || x.textContent : ''; });
  conf(/abrir chamado/i.test(tituloMod), 'o módulo aparece como "Manutenção (abrir chamado)": ' + tituloMod.trim().slice(0, 60));
  const atalhos = await pag.textContent('#ini-atalhos').catch(() => '');
  conf(!/Chamado para a TI|Distribuir tarefa/.test(atalhos || ''), 'o Início não oferece atalho para as abas escondidas');
  // ---------- módulo Manutenção: só abre chamado ----------
  console.log('Manutenção "só abre chamado":');
  const pm = await ctx.newPage();
  pm.on('pageerror', (e) => erros.push('módulo: ' + String(e)));
  await pm.goto(amb.url + '/modulos/manutencao.html');
  await pm.waitForSelector('#f-abrir', { timeout: 15000 });
  await pm.waitForTimeout(1500);
  const nav = await pm.evaluate(() => ({ side: Array.from(document.querySelectorAll('#side [data-act="go"]')).map((x) => x.dataset.v), bnav: Array.from(document.querySelectorAll('#bnav [data-act]')).map((x) => x.dataset.v || x.dataset.act), view: UI.view }));
  conf(nav.view === 'abrir' && nav.side.join(',') === 'abrir,meus' && nav.bnav.join(',') === 'abrir,meus', 'só "Abrir chamado" e "Meus chamados": ' + JSON.stringify(nav));
  await pm.evaluate(() => go('preventiva'));
  conf(await pm.evaluate(() => UI.view) !== 'preventiva', 'não abre a Preventiva');
  await pm.evaluate(() => go('abrir'));
  await pm.waitForSelector('#f-abrir');
  await pm.click('[data-act="ab-linha"][data-l="L1R"]');
  await pm.waitForSelector('[data-act="ab-eq"][data-id="eq1"]', { timeout: 5000 });
  await pm.click('[data-act="ab-eq"][data-id="eq1"]');
  await pm.click('[data-act="ab-prio"][data-p="2"]');
  await pm.fill('#f-abrir textarea[name="descricao"]', 'Vazamento na válvula de saída');
  await pm.click('#f-abrir button[type="submit"]');
  await pm.waitForTimeout(1500);
  const novo = Array.from(b.mod.values()).find((r) => r.caminho === 'chamados' && /Vazamento na válvula/.test(r.dados.descricao || ''));
  conf(novo && novo.dados.abertoPorId === 'uid-escritoriolidert' && novo.dados.status === 'aberto' && novo.dados.n === 8, 'chamado aberto em nome dele (nº 8): ' + JSON.stringify(novo && { n: novo.dados.n, por: novo.dados.abertoPorId }));
  conf(/Meus chamados/.test(await pm.textContent('#view')) && !/kanban/i.test(await pm.textContent('#view')), 'depois de abrir: leva a "Meus chamados" (sem kanban)');
  await pm.evaluate(() => go('meus'));
  await pm.waitForTimeout(400);
  const meus = await pm.textContent('#view');
  conf(/Bico pingando/.test(meus) && /Vazamento na válvula/.test(meus) && !/Chamado de outra pessoa/.test(meus) && /Em atendimento/.test(meus), 'Meus chamados: os dois dele, com o status, e não o de outra pessoa');
  await pm.click('[data-act="so-ver"][data-id="chA"]');
  await pm.waitForTimeout(300);
  conf(/Chamado #0006/.test(await pm.textContent('body')) && /Técnico Teste/.test(await pm.textContent('body')), 'abre o chamado para acompanhar (técnico e andamento)');
  await ctx.close();

  // ---------- o técnico continua vendo tudo ----------
  console.log('Técnico (sem a marca):');
  ({ ctx, pag } = await entrar('teste-tecnico'));
  l = await abas(pag);
  conf(OCULTAS.every((a) => l.indexOf(a) >= 0), 'vê todas as abas de todos');
  const pt = await ctx.newPage();
  await pt.goto(amb.url + '/modulos/manutencao.html');
  await pt.waitForTimeout(2500);
  const navT = await pt.evaluate(() => Array.from(document.querySelectorAll('#side [data-act="go"]')).map((x) => x.dataset.v));
  conf(navT.indexOf('preventiva') >= 0 && navT.indexOf('chamados') >= 0, 'no módulo: o menu completo');
  await ctx.close();

  // ---------- quem não tem as abas escondidas: o Chat não oferece quem não vê o Chat ----------
  console.log('Colega:');
  ({ ctx, pag } = await entrar('teste-colega'));
  await pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="chat"]').click());
  await pag.waitForTimeout(1200);
  const chatTxt = await pag.textContent('#chat-conteudo');
  conf(/Técnico/.test(chatTxt) && !/Líder/.test(chatTxt), 'no Chat não aparece quem está com o Chat escondido: ' + chatTxt.replace(/\s+/g, ' ').slice(0, 300));
  await ctx.close();

  // ---------- senha mestre: perfil e painel ----------
  console.log('Senha mestre:');
  ({ ctx, pag } = await entrar('teste-nicolas'));
  await pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="cadastros"]').click());
  await pag.waitForSelector('#pp-tabela .pp-mat', { timeout: 8000 });
  const cel = await pag.evaluate(() => { const e = document.querySelector('[data-pp="cel"][data-id="lider-t"][data-col="comum:chat"]'); const e2 = document.querySelector('[data-pp="cel"][data-id="lider-t"][data-col="comum:predial"]'); return e && e2 ? [e.textContent, e2.textContent] : null; });
  conf(cel && cel[0] === '—' && cel[1] === '✓', 'Painel de permissões: Chat escondido (—) e Manutenção predial (✓) do líder: ' + JSON.stringify(cel));
  await pag.evaluate(() => document.querySelector('[data-pp="cel"][data-id="lider-t"][data-col="comum:predial"]').click());
  await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)');
  await pag.check('#ger-form-body input[name="pp-op"][value=""]');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(800);
  const d1 = b.docs.get('equipe/lider-t').data;
  const h1 = Array.from(b.docs.values()).filter((x) => x.colecao === 'permissoes-historico').map((x) => x.data).find((x) => x.pessoaId === 'lider-t');
  conf(d1.abasOcultas.indexOf('predial') >= 0 && h1 && /Manutenção predial/.test(JSON.stringify(h1.mudancas)), 'pelo painel: esconde a Manutenção predial e registra no histórico');
  const celM = await pag.evaluate(() => { const e = document.querySelector('[data-pp="cel"][data-id="lider-t"][data-col="mod:manutencao"]'); return e ? e.getAttribute('title') : ''; });
  conf(/Só abre chamado/.test(celM || ''), 'no painel, o módulo Manutenção do líder aparece como "Só abre chamado"');
  // perfil
  await pag.evaluate(() => { const x = document.querySelector('#equipe-list [data-action="reset-membro"][data-id="lider-t"]'); if (x) x.click(); });
  await pag.waitForSelector('#f-equipe-comuns .f-equipe-comum', { timeout: 5000 });
  const marc = await pag.evaluate(() => Array.from(document.querySelectorAll('#f-equipe-comuns .f-equipe-comum')).map((x) => x.value + ':' + (x.checked ? 1 : 0)).join(','));
  conf(marc === 'minhaagenda:0,chat:0,solicitacoes:0,tarefas:0,ti:0,predial:0' && await pag.isChecked('#f-equipe-manut-chamado'), 'perfil mostra as abas escondidas e "só abre chamado": ' + marc);
  await pag.evaluate(() => { document.querySelector('#f-equipe-comuns .f-equipe-comum[value="predial"]').checked = true; document.querySelector('#f-equipe-comuns .f-equipe-comum[value="chat"]').checked = true; const f = document.getElementById('equipe-form'); if (f.requestSubmit) f.requestSubmit(); });
  await pag.waitForTimeout(1000);
  const d2 = b.docs.get('equipe/lider-t').data;
  conf(JSON.stringify(d2.abasOcultas) === JSON.stringify(['minhaagenda', 'solicitacoes', 'tarefas', 'ti']) && d2.manutSoChamado === true, 'pelo perfil: volta o Chat e a Manutenção predial: ' + JSON.stringify(d2.abasOcultas));
  await ctx.close();

  conf(erros.length === 0, 'sem erros na página' + (erros.length ? ': ' + erros.slice(0, 4).join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
