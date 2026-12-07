/* LEVÍSSIMA · teste (07/12/2026): encerrar sem entrada a OP que já tem produção apontada.
 * Quem conclui a OP ("Configura o PCP" e senha mestre) tira da programação a OP com produção sem dar entrada no
 * estoque nem baixar matéria-prima; ela vai para as concluídas marcada "encerrada sem entrada", com o motivo.
 * Rodar: python3 ferramentas/construir.py && node testes/op-encerrar-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push({ senha: 'teste-pcp', papel: 'equipe', nome: 'Analista PCP', ref: 'escritorio:pcp-t', modulos: ['abas', 'aba:producao', 'aba:estoque', 'ver:estoque'] });
fake.USUARIOS.push({ senha: 'teste-semp', papel: 'equipe', nome: 'Analista Sem PCP', ref: 'escritorio:semp-t', modulos: ['abas', 'aba:producao', 'aba:estoque', 'ver:estoque'] });
const TURNOS = [{ nome: 'DESC 1', inicio: '05:15', fim: '13:15', dias: [0, 1, 2, 3, 4, 5, 6], pausa: 0 }, { nome: 'DESC 2', inicio: '13:15', fim: '21:00', dias: [0, 1, 2, 3, 4, 5, 6], pausa: 0 }];

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  const agora = Date.now(), iso = (ms) => new Date(ms).toISOString();
  const hojeSP = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10), ontem = new Date(agora - 27 * 3600e3).toISOString().slice(0, 10);
  doc(b, 'equipe', 'pcp-t', { nome: 'Analista PCP', cargo: 'analista', area: 'Produção', configuraPcp: true, confirmaProducao: true });
  doc(b, 'equipe', 'semp-t', { nome: 'Analista Sem PCP', cargo: 'analista', area: 'Produção' });
  doc(b, 'produtos', 'padrao-07-1500ml-natural', { nome: '1,5L natural', unidade: 'fardos', unidadesPorPalete: 112, ordem: 7 });
  doc(b, 'produtos', 'padrao-05-510ml-natural', { nome: '510ml natural', unidade: 'fardos', unidadesPorPalete: 150, ordem: 5 });
  doc(b, 'mp-config', 'linhas-producao', { linhas: [{ id: 'l1', nome: 'Linha 1', un: 'fardos', porHora: 400, op: true, turnos: TURNOS, produtos: [], maquinas: [] }], excecoes: [] });
  const op = (id, numero, seq, qtd, pid) => doc(b, 'producao-ordens', id, { numero, status: 'aberta', linha: 'l1', seq, data: ontem, itens: [{ produtoId: pid, quantidade: qtd, unidade: 'fardos' }], finalidade: 'estoque', urgencia: 3, obs: '' });
  op('op201', 201, 10, 6000, 'padrao-07-1500ml-natural');
  op('op202', 202, 20, 3000, 'padrao-05-510ml-natural');
  const lanc = (id, q, pend) => doc(b, 'estoque', id, { tipo: 'entrada', porHora: true, origem: 'op', opId: 'op201', produtoId: 'padrao-07-1500ml-natural', produtoNome: '1,5L natural', unidade: 'fardos', quantidade: q, data: ontem, hora: '07:00', horaFim: '08:00', linha: 'l1', em: iso(agora - 26 * 3600e3), criadoEm: iso(agora - 26 * 3600e3), pendente: pend, lider: { nome: 'Analista PCP', ref: 'escritorio:pcp-t' } });
  lanc('lc1', 1082, false);
  lanc('lc2', 3487, true);
  const st = (col, id) => (b.docs.get(col + '/' + id) || {}).data;
  const conta = (col) => Array.from(b.docs.values()).filter((d) => d.colecao === col).length;
  const estoqueAntes = conta('estoque'), mpAntes = conta('mp-movs');

  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1440, height: 1200 } });
    const pag = await ctx.newPage();
    const erros = [];
    pag.on('pageerror', (e) => erros.push(String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha);
    await pag.click('#btn-login-submit');
    await pag.waitForSelector('#admin-view:not(.hidden)', { timeout: 15000 });
    await pag.waitForTimeout(800);
    return { ctx, pag, erros };
  }
  const abrirFicha = async (pag, id) => { await pag.evaluate((x) => { const c = document.querySelector('#pcp-corpo .pcp-card[data-op="' + x + '"]:not(.is-cont)') || document.querySelector('#pcp-corpo [data-op="' + x + '"]'); c.click(); }, id); await pag.waitForTimeout(400); };

  console.log('1. "Configura o PCP": encerrar sem entrada a OP com produção');
  let u = await entrar('teste-pcp');
  await u.pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="pcp"]').click());
  await u.pag.waitForTimeout(800);
  await abrirFicha(u.pag, 'op202');
  conf(!(await u.pag.$('#ger-form-body [data-ger="pcp-encerrar"]')), 'OP sem produção: não mostra "Encerrar sem entrada" (sai pela programação)');
  await u.pag.click('#btn-ger-cancel').catch(() => u.pag.keyboard.press('Escape')); await u.pag.waitForTimeout(300);
  await abrirFicha(u.pag, 'op201');
  conf(!!(await u.pag.$('#ger-form-body [data-ger="pcp-encerrar"]')), 'OP com produção apontada: mostra "Encerrar sem entrada"');
  await u.pag.evaluate(() => document.querySelector('#ger-form-body [data-ger="pcp-encerrar"]').click()); await u.pag.waitForTimeout(400);
  const tela = await u.pag.$eval('#ger-form-body', (e) => e.innerText).catch(() => '');
  conf(/Não entra produto no estoque/.test(tela) && /1\.082|4\.569/.test(tela) && /aguardando a confirmação/.test(tela), 'a tela explica, mostra o apontado e o que aguarda confirmação');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(300);
  conf(st('producao-ordens', 'op201').status === 'aberta', 'sem motivo: não encerra');
  await u.pag.fill('#op-enc-motivo', 'estoque acertado pelo inventário');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(900);
  const o = st('producao-ordens', 'op201');
  conf(o.status === 'concluida' && o.semEntrada && o.semEntrada.motivo === 'estoque acertado pelo inventário' && o.semEntrada.ref === 'escritorio:pcp-t', 'OP encerrada com o motivo e quem encerrou');
  conf(Array.isArray(o.produzido) && !o.produzido.length && Array.isArray(o.consumo) && !o.consumo.length, 'nada produzido nem consumo na OP (não baixa matéria-prima)');
  conf(conta('estoque') === estoqueAntes && conta('mp-movs') === mpAntes, 'nenhuma entrada no estoque nem movimento de matéria-prima');
  conf(st('estoque', 'lc2').pendente === true && st('estoque', 'lc1').opId === 'op201', 'os apontamentos ficam como estavam');
  // histórico
  await u.pag.evaluate(() => document.querySelector('#pcp-sub-tabs .seg-btn[data-pcp="hist"]').click()); await u.pag.waitForTimeout(500);
  const hist = await u.pag.$eval('#tab-pcp', (e) => e.innerText).catch(() => '');
  conf(/encerrada sem entrada no estoque/.test(hist) && /estoque acertado pelo inventário/.test(hist), 'histórico: "encerrada sem entrada" com o motivo');
  conf(!(await u.pag.$('[data-mp="op-concl-editar"][data-id="op201"]')), 'a encerrada não tem "Editar" de concluída');
  // confirmar o apontamento que aguardava não mexe na OP encerrada
  await u.pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="producao"]').click()); await u.pag.waitForTimeout(600);
  const btnConf = await u.pag.$('[data-mp="conf-op"][data-op="op201"]');
  if (btnConf) { await u.pag.evaluate(() => document.querySelector('[data-mp="conf-op"][data-op="op201"]').click()); await u.pag.waitForTimeout(800); }
  conf(!!btnConf && st('estoque', 'lc2').pendente === false, 'o apontamento que aguardava pode ser confirmado');
  const o2 = st('producao-ordens', 'op201');
  conf(!(o2.produzido || []).length && !(o2.consumo || []).length && !(o2.editadoAposConcluir || []).length, 'confirmar não muda a OP encerrada (sem produzido nem baixa)');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  console.log('2. Sem "Configura o PCP"');
  op('op203', 203, 30, 2000, 'padrao-07-1500ml-natural');
  doc(b, 'estoque', 'lc3', { tipo: 'entrada', porHora: true, origem: 'op', opId: 'op203', produtoId: 'padrao-07-1500ml-natural', produtoNome: '1,5L natural', unidade: 'fardos', quantidade: 500, data: ontem, hora: '09:00', horaFim: '10:00', linha: 'l1', em: iso(agora - 25 * 3600e3), criadoEm: iso(agora - 25 * 3600e3), pendente: false });
  u = await entrar('teste-semp');
  await u.pag.evaluate(() => { const t = document.querySelector('#admin-tabs .seg-btn[data-tab="pcp"]'); if (t) t.click(); });
  await u.pag.waitForTimeout(800);
  if (await u.pag.$('#pcp-corpo [data-op="op203"]')) {
    await abrirFicha(u.pag, 'op203');
    conf(!(await u.pag.$('#ger-form-body [data-ger="pcp-encerrar"]')), 'não mostra "Encerrar sem entrada"');
  } else conf(true, 'sem a programação do PCP (nada a encerrar)');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  console.log('3. Senha mestre desfaz');
  u = await entrar('teste-nicolas');
  await u.pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="pcp"]').click()); await u.pag.waitForTimeout(600);
  await u.pag.evaluate(() => document.querySelector('#pcp-sub-tabs .seg-btn[data-pcp="hist"]').click()); await u.pag.waitForTimeout(500);
  await u.pag.evaluate(() => document.querySelector('[data-mp="op-desfazer"][data-id="op201"]').click()); await u.pag.waitForTimeout(300);
  const txtD = await u.pag.$eval('#tab-pcp', (e) => e.innerText).catch(() => '');
  conf(/foi encerrada sem entrada: volta a ficar aberta/.test(txtD), 'a confirmação explica que volta a ficar aberta');
  await u.pag.evaluate(() => document.querySelector('[data-mp="op-desfazer-ok"][data-id="op201"]').click()); await u.pag.waitForTimeout(800);
  const o3 = st('producao-ordens', 'op201');
  conf(o3.status === 'aberta' && !o3.semEntrada, 'voltou a ficar aberta, sem a marca');
  conf(st('estoque', 'lc1') && st('estoque', 'lc2'), 'os apontamentos continuam');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falhas');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
