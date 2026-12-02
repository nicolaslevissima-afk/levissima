/* LEVÍSSIMA · teste (02/12/2026): Compras — a tela de edição pausada não grava a quantidade antiga por cima, quem
 * autoriza cancela e desfaz a autorização com a aba Compras "só inclui"; Matéria-prima — as marcas "edita Fornecedores"
 * e "edita Laudos" liberam essas áreas com a aba "só visualiza".
 * Rodar: python3 ferramentas/construir.py && node testes/compras-desfazer-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push({ senha: 'teste-gq', papel: 'equipe', nome: 'Gestora Qualidade', ref: 'escritorio:gq-t', modulos: ['abas', 'aba:compras', 'inclui:compras'], so_inclui: true });
fake.USUARIOS.push({ senha: 'teste-an', papel: 'equipe', nome: 'Analista Producao', ref: 'escritorio:ap-t', modulos: ['abas', 'aba:compras', 'inclui:compras'], so_inclui: true });
fake.USUARIOS.push({ senha: 'teste-mpa', papel: 'equipe', nome: 'Analista MP', ref: 'escritorio:mpa-t', modulos: ['abas', 'aba:materia', 'aba:qualidade', 'ver:materia', 'inclui:qualidade'], so_inclui: true });
fake.USUARIOS.push({ senha: 'teste-mpv', papel: 'equipe', nome: 'Leitora MP', ref: 'escritorio:mpv-t', modulos: ['abas', 'aba:materia', 'aba:qualidade', 'ver:materia', 'inclui:qualidade'], so_inclui: true });

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  const agora = new Date().toISOString();
  doc(b, 'equipe', 'gq-t', { nome: 'Gestora Qualidade', cargo: 'gerente', area: 'Qualidade' });
  doc(b, 'equipe', 'ap-t', { nome: 'Analista Producao', cargo: 'analista', area: 'Produção' });
  doc(b, 'equipe', 'ana-t', { nome: 'Ana Exemplo', cargo: 'analista', area: 'Qualidade' });
  doc(b, 'equipe', 'mpa-t', { nome: 'Analista MP', cargo: 'analista', area: 'Qualidade', mpEditaForn: true, mpEditaLaudos: true });
  doc(b, 'equipe', 'mpv-t', { nome: 'Leitora MP', cargo: 'analista', area: 'Qualidade' });
  const ana = { nome: 'Ana', id: 'ana-t', ref: 'escritorio:ana-t', em: agora };
  const itens = (q) => [{ descricao: 'Guarda-chuva', quantidade: q, unidade: 'un', aplicacao: 'Equipe', link: '', fotos: [] }];
  const coord = { nome: 'Gestora Qualidade', id: 'gq-t', ref: 'escritorio:gq-t', em: agora, decisao: 'aprovado' };
  doc(b, 'compras-ordens', 'oc40', { numero: 40, status: 'pedido', setor: 'Qualidade', urgencia: 'normal', itens: itens(1), obs: '', pedido: ana, criadoEm: agora, atualizadoEm: agora });
  doc(b, 'compras-ordens', 'oc41', { numero: 41, status: 'cotacao', setor: 'Qualidade', urgencia: 'normal', itens: itens(1), obs: '', pedido: ana, coord, criadoEm: agora, atualizadoEm: agora });
  doc(b, 'compras-ordens', 'oc42', { numero: 42, status: 'cotacao', setor: 'Qualidade', urgencia: 'normal', itens: itens(1), obs: '', pedido: ana, coord, criadoEm: agora, atualizadoEm: agora });
  doc(b, 'compras-ordens', 'oc43', { numero: 43, status: 'cotacao', setor: 'Qualidade', urgencia: 'normal', itens: itens(1), obs: '', pedido: ana, coord, cotacao: { nome: 'Compras', cotacoes: [] }, criadoEm: agora, atualizadoEm: agora });
  doc(b, 'compras-ordens', 'oc44', { numero: 44, status: 'cotacao', setor: 'Produção', urgencia: 'normal', itens: itens(1), obs: '', pedido: { nome: 'Analista Producao', id: 'ap-t', ref: 'escritorio:ap-t', em: agora }, coord: { nome: 'Outro', id: 'outro', em: agora, decisao: 'aprovado' }, criadoEm: agora, atualizadoEm: agora });
  doc(b, 'fornecedores', 'f1', { nome: 'Fornecedor Um', situacao: 'homologado', insumos: [] });
  doc(b, 'fornecedores-laudos', 'l1', { fornecedorId: 'f1', fornecedorNome: 'Fornecedor Um', tipo: 'migracao', validade: '2027-01-01', avisarDias: 30, enviadoEm: agora, enviadoPor: 'Alguém' });
  doc(b, 'fornecedores-laudos', 'l2', { fornecedorId: 'f1', fornecedorNome: 'Fornecedor Um', tipo: 'potabilidade', validade: '2027-02-01', avisarDias: 30, enviadoEm: agora, enviadoPor: 'Alguém' });
  const st = (col, id) => (b.docs.get(col + '/' + id) || {}).data;

  async function entrar(senha) {
    const ctx = await amb.contexto();
    const pag = await ctx.newPage();
    const erros = [];
    pag.on('pageerror', (e) => erros.push(String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha);
    await pag.click('#btn-login-submit');
    await pag.waitForSelector('#admin-view:not(.hidden)', { timeout: 15000 });
    await pag.waitForTimeout(700);
    const clicar = async (sel) => { await pag.waitForSelector(sel, { state: 'attached', timeout: 8000 }); await pag.evaluate((s) => document.querySelector(s).click(), sel); await pag.waitForTimeout(400); };
    const aba = async (t) => { await pag.evaluate((x) => document.querySelector('#admin-tabs .seg-btn[data-tab="' + x + '"]').click(), t); await pag.waitForTimeout(500); };
    const erroTela = () => pag.$eval('#ger-form-error', (e) => e.classList.contains('hidden') ? '' : e.textContent).catch(() => '');
    const toast = () => pag.$eval('#toast', (e) => e.textContent).catch(() => '');
    return { ctx, pag, erros, clicar, aba, erroTela, toast };
  }

  console.log('Gestora do setor, aba Compras "só inclui":');
  let u = await entrar('teste-gq');
  await u.aba('compras');
  // a tela de edição aberta e pausada (tocar fora) volta com a quantidade antiga: não pode gravar por cima
  await u.clicar('[data-oc="editar"][data-id="oc40"]');
  await u.pag.fill('#oc-edit-motivo', 'um não é o suficiente');
  await u.pag.evaluate(() => document.getElementById('ger-sheet-overlay').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await u.pag.waitForTimeout(400);
  conf(!!(await u.pag.$('[data-tela-voltar]')), 'tocar fora pausa a tela de edição');
  await u.clicar('[data-oc="editar"][data-id="oc40"]');
  await u.pag.fill('#oc-itens .oc-qtd', '2');
  await u.pag.fill('#oc-edit-motivo', 'um não é o suficiente para a equipe');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  conf(st('compras-ordens', 'oc40').itens[0].quantidade === 2, 'a outra edição gravou 2');
  await u.clicar('[data-tela-voltar]');
  const qPausada = await u.pag.$eval('#oc-itens .oc-qtd', (e) => e.value);
  conf(qPausada === '1', 'a tela pausada voltou com a quantidade antiga (1)');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  conf(st('compras-ordens', 'oc40').itens[0].quantidade === 2, 'salvar a tela antiga NÃO volta a quantidade para 1 (' + st('compras-ordens', 'oc40').itens[0].quantidade + ')');
  conf(/foi alterado depois que esta tela foi aberta/.test(await u.erroTela()), 'avisa que o pedido mudou (' + (await u.erroTela()).slice(0, 80) + ')');
  conf(await u.pag.$eval('#oc-itens .oc-qtd', (e) => e.value) === '2', 'a tela passa a mostrar 2');
  await u.pag.fill('#oc-itens .oc-qtd', '3');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  conf(st('compras-ordens', 'oc40').itens[0].quantidade === 3 && (st('compras-ordens', 'oc40').edicoes || []).length === 2, 'conferido, salva por cima do valor certo (3)');
  // autorizar com a tela aberta antes de uma alteração: não assina às cegas
  await u.clicar('[data-oc="coord"][data-id="oc40"]');
  await u.pag.fill('#oc-dec-obs', 'ok');
  await u.pag.evaluate(() => document.getElementById('ger-sheet-overlay').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await u.pag.waitForTimeout(400);
  await u.clicar('[data-oc="editar"][data-id="oc40"]');
  await u.pag.fill('#oc-itens .oc-qtd', '5');
  await u.pag.fill('#oc-edit-motivo', 'cinco unidades');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  await u.clicar('[data-tela-voltar]');
  await u.clicar('#ger-form-body [data-ger="aprovado"]');
  await u.pag.waitForTimeout(500);
  conf(/foi alterado/.test(await u.erroTela()) && st('compras-ordens', 'oc40').status === 'pedido', 'autorizar pela tela aberta antes da alteração: pede para abrir de novo (' + (await u.erroTela()).slice(0, 60) + ')');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  u = await entrar('teste-gq');
  await u.aba('compras');
  // cancelar a OC autorizada (em cotação)
  conf(!!(await u.pag.$('[data-oc="cancelar"][data-id="oc41"]')), 'quem autorizou vê "Cancelar" na OC em cotação');
  await u.clicar('[data-oc="cancelar"][data-id="oc41"]');
  await u.pag.fill('#oc-canc-motivo', 'algo deu errado, vamos fazer a solicitação de novo');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  conf(st('compras-ordens', 'oc41').status === 'cancelada' && st('compras-ordens', 'oc41').cancelamento.id === 'gq-t', 'cancelou com o motivo e o nome dela');
  conf(!/só inclui/.test(await u.toast()), 'sem o aviso "só inclui" (' + (await u.toast()).trim() + ')');
  // desfazer a autorização
  conf(!!(await u.pag.$('[data-oc="desfazer"][data-id="oc42"]')), 'aparece "Desfazer a autorização" na OC autorizada sem cotação');
  conf(!(await u.pag.$('[data-oc="desfazer"][data-id="oc43"]')), 'com a cotação lançada, não aparece');
  await u.clicar('[data-oc="desfazer"][data-id="oc42"]');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(300);
  conf(/motivo/.test(await u.erroTela()) && st('compras-ordens', 'oc42').status === 'cotacao', 'sem motivo não desfaz');
  await u.pag.fill('#oc-desf-motivo', 'a quantidade estava errada');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  const d42 = st('compras-ordens', 'oc42');
  conf(d42.status === 'pedido' && d42.coord === null && d42.autorizacaoDesfeita && d42.autorizacaoDesfeita.autorizou.id === 'gq-t' && (d42.desfeitas || []).length === 1, 'voltou para "pedido", guardando quem tinha autorizado');
  conf(!!(await u.pag.$('[data-oc="editar"][data-id="oc42"]')), 'agora dá para editar');
  const txt42 = await u.pag.$eval('[data-oc="editar"][data-id="oc42"]', (e) => e.closest('.oc-card').textContent);
  conf(/Autorização desfeita por Gestora/.test(txt42), 'o cartão mostra quem desfez');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  console.log('Quem não autoriza o setor:');
  u = await entrar('teste-an');
  await u.aba('compras');
  conf(!!(await u.pag.$('[data-oc="ver"][data-id="oc44"]')), 'vê o próprio pedido (oc44)');
  conf(!!(await u.pag.$('[data-oc="cancelar"][data-id="oc44"]')), 'quem pediu cancela o próprio pedido');
  conf(!(await u.pag.$('[data-oc="desfazer"][data-id="oc44"]')), 'quem pediu não desfaz a autorização de outro');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  console.log('Matéria-prima "só visualiza" com as marcas "edita Fornecedores" e "edita Laudos":');
  u = await entrar('teste-mpa');
  await u.aba('materia');
  await u.clicar('#mp-area-tabs [data-area="producao"]');
  conf(await u.pag.evaluate(() => document.body.classList.contains('nivel-ver')), 'na área Produção: só visualiza');
  await u.clicar('#mp-area-tabs [data-area="fornecedores"]');
  conf(!(await u.pag.evaluate(() => document.body.classList.contains('nivel-ver'))), 'na área Fornecedores: edita');
  conf(!!(await u.pag.$('[data-sup="forn-editar"][data-id="f1"]')), 'vê "Editar" no fornecedor');
  conf(!(await u.pag.$('[data-sup="ag-forn"][data-id="f1"]')), 'não vê "Agendar entrega" (Recebimentos é só visualiza)');
  await u.clicar('[data-sup="forn-ativo"][data-id="f1"]');
  await u.pag.waitForTimeout(500);
  conf(st('fornecedores', 'f1').ativo === false && !/só visualiza|só inclui/.test(await u.toast()), 'desativa o fornecedor (' + (await u.toast()).trim() + ')');
  await u.clicar('#mp-area-tabs [data-area="laudos"]');
  conf(!!(await u.pag.$('[data-sup="laudo-corrigir"][data-id="l1"]')) && !!(await u.pag.$('[data-sup="laudo-excluir"][data-id="l1"]')), 'nos laudos: Corrigir e Excluir');
  await u.clicar('[data-sup="laudo-corrigir"][data-id="l1"]');
  conf((await u.pag.$eval('#la-validade', (e) => e.value)) === '2027-01-01', 'a correção abre com a validade do laudo');
  await u.pag.fill('#la-validade', '2027-03-15');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(800);
  const l1 = st('fornecedores-laudos', 'l1');
  conf(l1.validade === '2027-03-15' && l1.corrigidoPor && (l1.correcoes || []).length === 1 && l1.correcoes[0].antes.validade === '2027-01-01' && l1.enviadoPor === 'Alguém', 'corrigiu a validade e guardou como estava');
  await u.clicar('[data-sup="laudo-excluir"][data-id="l2"]');
  await u.clicar('[data-sup="laudo-excluir-ok"][data-id="l2"]');
  await u.pag.waitForTimeout(600);
  conf(!b.docs.get('fornecedores-laudos/l2'), 'excluiu o laudo (' + (await u.toast()).trim() + ')');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  console.log('Matéria-prima "só visualiza" sem as marcas:');
  u = await entrar('teste-mpv');
  await u.aba('materia');
  await u.clicar('#mp-area-tabs [data-area="fornecedores"]');
  conf(await u.pag.evaluate(() => document.body.classList.contains('nivel-ver')), 'Fornecedores: só visualiza');
  conf(!(await u.pag.$('[data-sup="forn-editar"]')) && !(await u.pag.$('[data-sup="forn-ativo"]')), 'sem Editar e Desativar');
  await u.clicar('#mp-area-tabs [data-area="laudos"]');
  conf(!(await u.pag.$('[data-sup="laudo-corrigir"]')) && !(await u.pag.$('[data-sup="laudo-excluir"]')) && !(await u.pag.$('[data-sup="laudo-renovar"]')), 'Laudos: sem Corrigir, Excluir e Renovar');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falhas');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
