/* LEVÍSSIMA · teste: clientes novos da força de vendas (21/12/2026).
 * Quem tem a marca "Aprova cliente novo da força de vendas" vê todos os cadastros em análise (aba Cargas e aviso no
 * Início) e aprova a etapa do comercial direto, identificado pelo usuário (sem a senha de 4 números, desde 21/12);
 * o financeiro aprova a dele; com as duas, o cliente fica aprovado. Cada um só vê o botão da sua etapa; a senha
 * mestre vê os dois e aprova com a senha de quem aprova. Os textos falam "comercial" (não um nome de pessoa).
 * Rodar: python3 ferramentas/construir.py && node testes/clientes-novos-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-com', papel: 'equipe', nome: 'Ana Exemplo', ref: 'escritorio:com-t', modulos: ['abas', 'aba:cargas'] },
  { senha: 'teste-fin', papel: 'equipe', nome: 'Financeiro Exemplo', ref: 'escritorio:fin-t', modulos: ['abas', 'aba:cargas'] },
  { senha: 'teste-rep', papel: 'representante', nome: 'Representante Exemplo', ref: 'representante:rep-x', modulos: [] }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'com-t', { nome: 'Ana Exemplo', area: 'Comercial', temPin: true, aprovaCliente: true });
  doc(b, 'equipe', 'fin-t', { nome: 'Financeiro Exemplo', area: 'Financeiro', temPin: true, financeiro: true });
  b.pins = { '1234': 'com-t', '5678': 'fin-t' };
  for (let i = 1; i <= 3; i++) doc(b, 'clientes-novos', 'cn' + i, { status: 'analise', razao: 'Mercado Exemplo ' + i, documento: '00.000.000/0001-0' + i, cidade: 'Atibaia', uf: 'SP', telefone: '(11) 0000-000' + i, contato: 'Comprador', representanteRef: 'representante:rep-x', representanteNome: 'Representante Exemplo', criadoEm: new Date(Date.now() - i * 3600e3).toISOString() });

  const erros = [];
  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1200, height: 900 } });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha); await pag.click('#btn-login-submit'); await pag.waitForTimeout(2000);
    return { ctx, pag };
  }
  async function aprovar(pag, id, k, pin) {
    await pag.click('#cn-painel [data-cn="' + k + '"][data-id="' + id + '"]');
    if (pin) { await pag.waitForSelector('#pin-input', { state: 'visible' }); await pag.fill('#pin-input', pin); }
    for (let i = 0; i < 30; i++) { await pag.waitForTimeout(150); const d = (amb.banco.b.docs.get('clientes-novos/' + id) || {}).data || {}; if ((d[k === 'ok-comercial' ? 'comercial' : 'financeiro'] || {}).ok) break; }
    await pag.waitForTimeout(400);
  }

  console.log('Comercial (marca "Aprova cliente novo"):');
  let { ctx, pag } = await entrar('teste-com');
  conf(/3 clientes novos da força de vendas esperam a sua análise/.test(await pag.textContent('#tab-inicio')), 'o Início avisa dos 3 cadastros');
  await pag.evaluate(() => document.querySelector('#admin-tabs [data-tab="cargas"]').click()); await pag.waitForTimeout(500);
  const painel = await pag.textContent('#cn-painel');
  conf((await pag.$$('#cn-painel .frete-item')).length === 3 && /Mercado Exemplo 1/.test(painel) && /Mercado Exemplo 3/.test(painel), 'a aba Cargas mostra todos os cadastros em análise');
  conf(/Aprovar \(comercial\)/.test(painel) && !/Leonardo/.test(painel), 'o botão diz "Aprovar (comercial)", sem nome de pessoa');
  conf(!/Aprovar \(financeiro\)/.test(painel), 'o comercial não vê o botão do financeiro');
  await aprovar(pag, 'cn1', 'ok-comercial', '');
  conf(!(await pag.isVisible('#pin-input')), 'aprova sem pedir a senha de 4 números');
  const d1 = b.docs.get('clientes-novos/cn1').data;
  conf(d1.comercial && d1.comercial.ok && d1.comercial.por === 'Ana' && d1.status === 'analise', 'aprovou a etapa do comercial, identificado pelo usuário: ' + JSON.stringify(d1.comercial) + ' ' + (await pag.textContent('#pin-error').catch(() => '')));
  conf(/Comercial: ok \(Ana\)/.test(await pag.textContent('#cn-painel')), 'o quadro mostra quem aprovou pelo comercial');
  await ctx.close();

  console.log('Financeiro:');
  ({ ctx, pag } = await entrar('teste-fin'));
  await pag.evaluate(() => document.querySelector('#admin-tabs [data-tab="cargas"]').click()); await pag.waitForTimeout(500);
  conf(!/Aprovar \(comercial\)/.test(await pag.textContent('#cn-painel')), 'o financeiro não vê o botão do comercial');
  await aprovar(pag, 'cn1', 'ok-financeiro', '');
  const d2 = b.docs.get('clientes-novos/cn1').data;
  conf(d2.status === 'aprovado' && d2.financeiro && d2.financeiro.ok, 'com o financeiro, o cliente fica aprovado');
  await ctx.close();

  console.log('Senha mestre:');
  ({ ctx, pag } = await entrar('teste-nicolas'));
  await pag.evaluate(() => document.querySelector('#admin-tabs [data-tab="cargas"]').click()); await pag.waitForTimeout(500);
  const pm = await pag.textContent('#cn-painel');
  conf(/Aprovar \(comercial\)/.test(pm) && /Aprovar \(financeiro\)/.test(pm), 'a senha mestre vê os dois botões');
  await aprovar(pag, 'cn2', 'ok-comercial', '1234');
  conf((b.docs.get('clientes-novos/cn2').data.comercial || {}).porId === 'com-t', 'na senha mestre, aprova com a senha de 4 números de quem aprova');
  await ctx.close();

  console.log('Representante:');
  ({ ctx, pag } = await entrar('teste-rep'));
  await pag.waitForTimeout(800);
  const rep = await pag.textContent('#rep-clientes');
  conf(/Aprovado: pode lançar pedidos/.test(rep) && /falta o comercial e financeiro/.test(rep) && !/Leonardo/.test(rep), 'o representante vê "falta o comercial e financeiro" e o aprovado');
  await ctx.close();

  conf(erros.length === 0, 'sem erros na página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
