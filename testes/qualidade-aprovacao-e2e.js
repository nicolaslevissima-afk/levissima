/* LEVÍSSIMA · teste: aprovação dos lançamentos da Qualidade (30/11/2026).
 * Quem tem "Os lançamentos dela na Qualidade precisam de aprovação" lança normalmente e o registro fica "aguardando
 * aprovação"; quem tem "Aprova os lançamentos da Qualidade" (mesmo com a aba "só inclui") aprova ou devolve com o motivo;
 * devolvido, quem lançou corrige e reenvia dizendo o que corrigiu. Novidades no Início e selo da aba.
 * Rodar: python3 ferramentas/construir.py && node testes/qualidade-aprovacao-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
const ABAS_INCLUI = ['abas', 'aba:qualidade', 'inclui:qualidade'];
fake.USUARIOS.push(
  { senha: 'teste-lanca', papel: 'equipe', nome: 'Lanca Exemplo', ref: 'escritorio:lanca-t', modulos: ABAS_INCLUI },
  { senha: 'teste-aprova', papel: 'equipe', nome: 'Aprova Exemplo', ref: 'escritorio:aprova-t', modulos: ABAS_INCLUI }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'lanca-t', { nome: 'Lanca Exemplo', cargo: 'analista', area: 'Qualidade', qualidade: true, qualAprovacao: true });
  doc(b, 'equipe', 'aprova-t', { nome: 'Aprova Exemplo', cargo: 'outro', area: 'Qualidade', qualidade: true, qualAprova: true });
  const erros = [];
  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1100, height: 1000 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha); await pag.click('#btn-login-submit'); await pag.waitForTimeout(1800);
    return { ctx, pag };
  }
  const aba = (pag, t) => pag.evaluate((t) => document.querySelector('#admin-tabs .seg-btn[data-tab="' + t + '"]').click(), t);
  const nc = () => (Array.from(b.docs.values()).find((d) => d.colecao === 'qualidade-ncs') || {});
  const clicar = (pag, sel) => pag.evaluate((s) => document.querySelector(s).click(), sel);

  console.log('Quem precisa de aprovação lança:');
  let { ctx, pag } = await entrar('teste-lanca');
  await aba(pag, 'qualidade'); await pag.waitForTimeout(400);
  await clicar(pag, '[data-q="nova-nc"]');
  await pag.waitForSelector('#q-sheet-overlay:not(.hidden)');
  await pag.fill('#q-desc', 'Rótulo torto na linha 1');
  await pag.click('#btn-q-submit'); await pag.waitForTimeout(800);
  let a = (nc().data || {}).aprovacao || {};
  conf(a.status === 'pendente' && a.pedidaPorId === 'lanca-t' && (a.hist || []).length === 1, 'NC salva e aguardando aprovação: ' + JSON.stringify({ status: a.status, por: a.pedidaPorId }));
  await aba(pag, 'qualidade'); await pag.evaluate(() => { const x = document.querySelector('#q-areas [data-qarea="nc"]'); x && x.click(); }); await pag.waitForTimeout(300);
  conf(/aguardando aprovação/.test(await pag.textContent('#q-conteudo')), 'na lista aparece "aguardando aprovação"');
  await ctx.close();

  console.log('Quem aprova (aba "só inclui"):');
  ({ ctx, pag } = await entrar('teste-aprova'));
  await aba(pag, 'inicio'); await pag.waitForTimeout(500);
  conf(/1 lançamento da Qualidade esperando a sua aprovação/.test(await pag.textContent('#ini-novidades').catch(() => '')), 'novidade no Início');
  await aba(pag, 'qualidade'); await pag.waitForTimeout(400);
  conf(/Para aprovar/.test(await pag.textContent('#q-conteudo')) && /Rótulo torto/.test(await pag.textContent('#q-conteudo')), 'bloco "Para aprovar" no topo da Qualidade');
  await clicar(pag, '.q-aprov [data-q="ver-nc"]');
  await pag.waitForSelector('#q-sheet-overlay:not(.hidden)');
  await clicar(pag, '#q-form-body [data-q="aprov-dev"]'); await pag.waitForTimeout(300);
  conf(/motivo da devolução/.test(await pag.textContent('#q-aprov-erro')), 'devolver pede o motivo');
  await pag.fill('#q-aprov-motivo', 'Faltou o lote e o produto');
  await clicar(pag, '#q-form-body [data-q="aprov-dev"]'); await pag.waitForTimeout(800);
  a = nc().data.aprovacao;
  conf(a.status === 'devolvida' && a.motivo === 'Faltou o lote e o produto' && a.porId === 'aprova-t', 'devolvido com o motivo, mesmo com a aba "só inclui"');
  await ctx.close();

  console.log('Quem lançou corrige e reenvia:');
  ({ ctx, pag } = await entrar('teste-lanca'));
  await aba(pag, 'inicio'); await pag.waitForTimeout(500);
  conf(/devolvido para corrigir/.test(await pag.textContent('#ini-novidades').catch(() => '')), 'novidade de devolução no Início');
  await aba(pag, 'qualidade'); await pag.waitForTimeout(400);
  conf(/Devolvidos para corrigir/.test(await pag.textContent('#q-conteudo')) && /Faltou o lote/.test(await pag.textContent('#q-conteudo')), 'bloco "Devolvidos para corrigir" com o motivo');
  await clicar(pag, '.q-aprov [data-q="ver-nc"]');
  await pag.waitForSelector('#q-sheet-overlay:not(.hidden)');
  await pag.fill('#q-aprov-corr', 'Incluí o lote 123 na observação da linha');
  await clicar(pag, '#q-form-body [data-q="aprov-reenv"]'); await pag.waitForTimeout(800);
  a = nc().data.aprovacao;
  conf(a.status === 'pendente' && (a.hist || []).some((h) => h.acao === 'corrigiu' && /lote 123/.test(h.texto)), 'reenviado para aprovação com o que corrigiu');
  await ctx.close();

  console.log('Quem aprova aprova:');
  ({ ctx, pag } = await entrar('teste-aprova'));
  await aba(pag, 'qualidade'); await pag.waitForTimeout(400);
  await clicar(pag, '.q-aprov [data-q="ver-nc"]');
  await pag.waitForSelector('#q-sheet-overlay:not(.hidden)');
  await clicar(pag, '#q-form-body [data-q="aprov-ok"]'); await pag.waitForTimeout(800);
  a = nc().data.aprovacao;
  conf(a.status === 'aprovada' && a.porId === 'aprova-t' && (a.hist || []).length === 4, 'aprovado (histórico: lançou, devolveu, corrigiu, aprovou)');
  conf(!/Para aprovar/.test(await pag.textContent('#q-conteudo')), 'sai do "Para aprovar"');
  await ctx.close();

  conf(!erros.length, 'sem erros de JavaScript' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falhas');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
