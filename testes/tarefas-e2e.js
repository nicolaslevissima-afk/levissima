/* LEVÍSSIMA · teste: aba Tarefas (30/11/2026).
 * A gestora distribui para a equipe da área dela (não para outra área); quem recebe vê no Início, confirma que leu,
 * registra o andamento e conclui; a gestora acompanha e vê a conclusão. Quem não é gestor não distribui. Documento da
 * qualidade com "Acompanham a aplicação" cria a tarefa de acompanhar a versão vigente.
 * Rodar: python3 ferramentas/construir.py && node testes/tarefas-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-gestora', papel: 'equipe', nome: 'Gestora Exemplo', ref: 'escritorio:gestora-t', modulos: ['abas', 'aba:qualidade'] },
  { senha: 'teste-val', papel: 'equipe', nome: 'Val Exemplo', ref: 'escritorio:val-t', modulos: ['abas', 'aba:qualidade', 'inclui:qualidade'] },
  { senha: 'teste-outro', papel: 'equipe', nome: 'Outro Exemplo', ref: 'escritorio:outro-t', modulos: ['abas', 'aba:cargas'] }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'gestora-t', { nome: 'Gestora Exemplo', cargo: 'gerente', area: 'Qualidade', qualidade: true, gestorDocumentos: true });
  doc(b, 'equipe', 'val-t', { nome: 'Val Exemplo', cargo: 'analista', area: 'Qualidade', qualidade: true });
  doc(b, 'equipe', 'outro-t', { nome: 'Outro Exemplo', cargo: 'assistente', area: 'Expedição' });
  const agora = new Date().toISOString();
  doc(b, 'qualidade-documentos', 'doc-1', { tipo: 'pop', codigo: 'POP-01', titulo: 'Higiene das mãos', classificacao: 'geral', revisaoMeses: 12, leituraObrigatoria: true,
    leitores: { areas: ['Produção', 'RH'], pessoas: [] }, vigente: { versao: 2, conteudo: { objetivo: 'x' }, aprovado: { nome: 'Gestora', id: 'gestora-t', em: agora }, publicadoEm: agora }, versaoAtual: 2, criadoEm: agora, atualizadoEm: agora, historico: [], copias: [] });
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
  const clicar = (pag, sel) => pag.evaluate((s) => document.querySelector(s).click(), sel);
  const tfs = () => Array.from(b.docs.values()).filter((d) => d.colecao === 'tarefas').map((d) => Object.assign({ id: d.id }, d.data));
  const prazo = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);

  console.log('Gestora distribui:');
  let { ctx, pag } = await entrar('teste-gestora');
  conf(await pag.evaluate(() => !document.querySelector('#admin-tabs .seg-btn[data-tab="tarefas"]').classList.contains('hidden')), 'aba Tarefas aparece');
  await aba(pag, 'tarefas'); await pag.waitForTimeout(300);
  await clicar(pag, '[data-tf="nova"]');
  await pag.waitForSelector('#tf-titulo');
  const quem = await pag.$$eval('#ger-form-body .tf-para', (l) => l.map((x) => x.value).sort().join(','));
  conf(quem === 'gestora-t,val-t', 'para quem: só a equipe da área dela (' + quem + ')');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(200);
  conf(/Escreva a tarefa/.test(await pag.textContent('#ger-form-error')), 'pede a tarefa');
  await pag.fill('#tf-titulo', 'Acompanhar a limpeza da linha 2');
  await pag.fill('#tf-desc', 'Conferir o checklist de limpeza todos os dias.');
  await pag.fill('#tf-prazo', prazo);
  await pag.check('#ger-form-body .tf-para[value="val-t"]');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(800);
  let t = tfs()[0] || {};
  conf(t.titulo === 'Acompanhar a limpeza da linha 2' && t.para.id === 'val-t' && t.de.id === 'gestora-t' && t.status === 'aberta' && t.prazo === prazo, 'tarefa criada para a Val');
  conf(/Acompanhar a limpeza/.test(await pag.textContent('#tf-lista')) && /Nova \(não lida\)/.test(await pag.textContent('#tf-lista')), 'em "Que distribuí", nova (não lida)');
  await ctx.close();

  console.log('Val recebe:');
  ({ ctx, pag } = await entrar('teste-val'));
  await aba(pag, 'inicio'); await pag.waitForTimeout(500);
  conf(/Tarefa nova para você: Acompanhar a limpeza da linha 2/.test(await pag.textContent('#ini-novidades').catch(() => '')), 'novidade no Início');
  conf(!(await pag.$('[data-tf="nova"]')), 'quem não é gestor não distribui');
  await aba(pag, 'tarefas'); await pag.waitForTimeout(300);
  conf(!(await pag.$('[data-tf="nova"]')), 'sem o botão "Distribuir tarefa"');
  await clicar(pag, '[data-tf="abrir"]');
  await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)');
  await clicar(pag, '#ger-form-body [data-ger="ler"]'); await pag.waitForTimeout(600);
  t = tfs()[0];
  conf(!!t.leitura, 'confirmou a leitura (com a aba Qualidade "só inclui")');
  await clicar(pag, '[data-tf="abrir"]');
  await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)');
  await clicar(pag, '#ger-form-body [data-ger="andamento"]');
  await pag.waitForSelector('#tf-and');
  await pag.fill('#tf-and', 'Conferi hoje: tudo ok');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(600);
  t = tfs()[0];
  conf(t.status === 'andamento' && (t.andamento || []).length === 1, 'andamento registrado');
  await clicar(pag, '[data-tf="abrir"]');
  await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)');
  await clicar(pag, '#ger-form-body [data-ger="concluir"]');
  await pag.waitForSelector('#tf-and');
  await pag.fill('#tf-and', 'Feito por uma semana');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(600);
  t = tfs()[0];
  conf(t.status === 'concluida' && t.conclusao && /semana/.test(t.conclusao.texto), 'concluída');
  await ctx.close();

  console.log('Gestora acompanha:');
  ({ ctx, pag } = await entrar('teste-gestora'));
  await aba(pag, 'inicio'); await pag.waitForTimeout(500);
  conf(/concluiu a tarefa nº/.test(await pag.textContent('#ini-novidades').catch(() => '')) || /concluiu a tarefa/.test(await pag.textContent('#ini-novidades').catch(() => '')), 'novidade: a Val concluiu');
  await aba(pag, 'tarefas'); await pag.waitForTimeout(300);
  await clicar(pag, '[data-tf="vista"][data-f="distribui"]'); await clicar(pag, '[data-tf="filtro"][data-f="todas"]'); await pag.waitForTimeout(200);
  conf(/Concluída/.test(await pag.textContent('#tf-lista')), 'vê a tarefa concluída');

  console.log('Documento: acompanham a aplicação:');
  await aba(pag, 'qualidade'); await pag.waitForTimeout(300);
  await pag.evaluate(() => document.querySelector('#q-areas [data-qarea="doc"]').click()); await pag.waitForTimeout(400);
  await clicar(pag, '[data-qd="sub"][data-sub="mestra"]'); await pag.waitForTimeout(400);
  await clicar(pag, '[data-qd="abrir"][data-id="doc-1"]');
  await pag.waitForSelector('#q-sheet-overlay:not(.hidden)');
  await clicar(pag, '[data-qd="dados"]'); await pag.waitForTimeout(400);
  await pag.evaluate(() => { document.querySelector('#q-form-body .qd-acomp-pessoa[value="val-t"]').closest('details').open = true; });
  await pag.check('#q-form-body .qd-acomp-pessoa[value="val-t"]');
  await pag.click('#btn-q-submit'); await pag.waitForTimeout(1200);
  const td = tfs().find((x) => x.docId === 'doc-1');
  conf(!!td && td.para.id === 'val-t' && td.docVersao === 2 && /POP-01/.test(td.titulo) && /Produção, RH/.test(td.descricao), 'tarefa de acompanhar a versão 2 criada para a Val: ' + (td && td.titulo));
  conf(JSON.stringify((b.docs.get('qualidade-documentos/doc-1').data.acompanham || []).map((p) => p.id)) === '["val-t"]', 'o documento guarda quem acompanha');
  await ctx.close();

  console.log('Outra área:');
  ({ ctx, pag } = await entrar('teste-outro'));
  await aba(pag, 'tarefas'); await pag.waitForTimeout(300);
  conf(!(await pag.$('[data-tf="nova"]')) && /Nenhuma tarefa para você/.test(await pag.textContent('#tf-conteudo')), 'assistente de outra área: sem distribuir e sem as tarefas dos outros');
  await ctx.close();

  conf(!erros.length, 'sem erros de JavaScript' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falhas');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
