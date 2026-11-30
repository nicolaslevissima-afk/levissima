/* LEVÍSSIMA · teste: Qualidade › Documentos (pedido de 30/11/2026).
 * 1. Requisitos normativos: no formulário do documento, buscar na lista e incluir referências novas (várias com “;”),
 *    que vão na hora para a lista do banco (qd_normas_incluir_0066) e já ficam marcadas — também com o acesso “só inclui”.
 * 2. “Marcar todos / Desmarcar todos” nas caixas de Distribuição (setores e pessoas) e de Reciclagem no RH (funções).
 * 3. Quem revisa e aprova documentos edita a lista inteira (agora até 300, colando a lista).
 * Rodar: python3 ferramentas/construir.py && node testes/requisitos-todos-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-quali', papel: 'equipe', nome: 'Ana Quali', ref: 'escritorio:quali-t', modulos: ['abas', 'aba:qualidade', 'inclui:qualidade'], so_inclui: true },
  { senha: 'teste-ver', papel: 'equipe', nome: 'Vera Leitura', ref: 'escritorio:ver-t', modulos: ['abas', 'aba:qualidade', 'ver:qualidade'] },
  { senha: 'teste-gestora', papel: 'equipe', nome: 'Gabi Gestora', ref: 'escritorio:gestora-t', modulos: ['abas', 'aba:qualidade'] }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'quali-t', { nome: 'Ana', nomeCompleto: 'Ana Quali', cargo: 'analista', area: 'Qualidade' });
  doc(b, 'equipe', 'ver-t', { nome: 'Vera', nomeCompleto: 'Vera Leitura', cargo: 'assistente', area: 'Produção' });
  doc(b, 'equipe', 'gestora-t', { nome: 'Gabi', nomeCompleto: 'Gabi Gestora', cargo: 'coordenador', area: 'Qualidade', gestorDocumentos: true });
  b.rhFuncoes = ['Administrativo', 'Eletricista', 'Empilhadeirista', 'Mecânico', 'Operador(a) de produção', 'Vigia'];
  const cfg = () => ((b.docs.get('qualidade-doc-config/config') || {}).data || {});
  const erros = [];
  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1100, height: 1000 } });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha); await pag.click('#btn-login-submit');
    await pag.waitForSelector('#admin-view:not(.hidden)', { timeout: 15000 }); await pag.waitForTimeout(900);
    await pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="qualidade"]').click()); await pag.waitForTimeout(300);
    await pag.evaluate(() => document.querySelector('#q-areas .seg-btn[data-qarea="doc"]').click()); await pag.waitForTimeout(400);
    return { ctx, pag };
  }
  const visiveis = (pag) => pag.$$eval('#qd-normas-lista .check', (l) => l.filter((x) => !x.classList.contains('hidden')).map((x) => x.textContent.trim()));
  const marcadas = (pag, cls) => pag.$$eval('#q-form-body .' + cls, (l) => l.filter((x) => x.checked).map((x) => x.value));
  const total = (pag, cls) => pag.$$eval('#q-form-body .' + cls, (l) => l.length);
  const btnTxt = (pag, cls) => pag.$eval('[data-qd-todos="' + cls + '"]', (x) => x.textContent.trim());

  console.log('Quem elabora (acesso “só inclui”, como na foto):');
  let { ctx, pag } = await entrar('teste-quali');
  await pag.evaluate(() => document.querySelector('[data-qd="novo"]').click());
  await pag.waitForSelector('#q-sheet-overlay:not(.hidden)');
  await pag.waitForTimeout(400);
  conf(await pag.isVisible('#qd-norma-nova') && await pag.isVisible('[data-qd-f="norma-incluir"]'), 'campo “Buscar ou incluir outra referência” com o botão + Incluir');
  // busca
  await pag.fill('#qd-norma-nova', 'rdc');
  let v = await visiveis(pag);
  conf(v.length === 2 && v.every((t) => /RDC/.test(t)), 'busca “rdc” mostra só as RDC: ' + v.join(' | '));
  await pag.fill('#qd-norma-nova', 'portaria');
  conf((await visiveis(pag)).length === 0 && await pag.isVisible('#qd-norma-nada'), 'sem resultado: avisa para tocar em + Incluir');
  // incluir várias, com uma que já existe (sem acento/maiúsculas diferentes)
  await pag.fill('#qd-norma-nova', 'Portaria  326/1997; NBR 14725 ; iso 22000:2018');
  await pag.press('#qd-norma-nova', 'Enter');
  await pag.waitForTimeout(700);
  const n1 = cfg().normas || [];
  conf(n1.length === 8 && n1[6] === 'Portaria 326/1997' && n1[7] === 'NBR 14725', 'Enter inclui as 2 novas no banco (fica o padrão + as novas): ' + JSON.stringify(n1));
  let m = await marcadas(pag, 'qd-norma');
  conf(m.indexOf('Portaria 326/1997') >= 0 && m.indexOf('NBR 14725') >= 0 && m.indexOf('ISO 22000:2018') >= 0 && m.length === 3, 'as novas e a que já existia ficam marcadas: ' + m.join(' | '));
  conf((await pag.inputValue('#qd-norma-nova')) === '' && (await visiveis(pag)).length === 8, 'campo limpa e a lista volta inteira');
  conf(!(await pag.isVisible('#pin-overlay')), 'não pede senha');
  // repetida
  await pag.fill('#qd-norma-nova', 'nbr 14725'); await pag.click('[data-qd-f="norma-incluir"]'); await pag.waitForTimeout(400);
  conf((cfg().normas || []).length === 8, 'repetida não entra de novo');
  // curta demais
  await pag.fill('#qd-norma-nova', 'x'); await pag.click('[data-qd-f="norma-incluir"]'); await pag.waitForTimeout(300);
  conf(/de 2 a 120 letras/.test(await pag.textContent('#q-form-error')), 'texto curto demais: avisa');
  await pag.fill('#qd-norma-nova', '');

  // marcar todos
  conf(await pag.isVisible('[data-qd-todos="qd-ler-area"]') && (await btnTxt(pag, 'qd-ler-area')) === '☑ Marcar todos', 'Distribuição: botão “☑ Marcar todos” nos setores');
  await pag.click('[data-qd-todos="qd-ler-area"]');
  conf((await marcadas(pag, 'qd-ler-area')).length === await total(pag, 'qd-ler-area') && (await btnTxt(pag, 'qd-ler-area')) === '☐ Desmarcar todos', 'marca todos os setores (' + await total(pag, 'qd-ler-area') + ') e vira “Desmarcar todos”');
  await pag.click('#q-form-body .qd-ler-area[value="RH"]');
  conf((await btnTxt(pag, 'qd-ler-area')) === '☑ Marcar todos', 'desmarcou um à mão: volta para “Marcar todos”');
  await pag.click('[data-qd-todos="qd-ler-area"]'); await pag.click('[data-qd-todos="qd-ler-area"]');
  conf((await marcadas(pag, 'qd-ler-area')).length === 0, 'Desmarcar todos limpa os setores');
  await pag.click('[data-qd-todos="qd-ler-area"]');
  // pessoas
  await pag.evaluate(() => { const d = document.querySelector('#q-form-body details'); if (d) d.open = true; });
  await pag.click('[data-qd-todos="qd-ler-pessoa"]');
  conf((await marcadas(pag, 'qd-ler-pessoa')).length === await total(pag, 'qd-ler-pessoa') && (await total(pag, 'qd-ler-pessoa')) >= 3, 'Pessoas: marca todas (' + await total(pag, 'qd-ler-pessoa') + ')');
  await pag.click('[data-qd-todos="qd-ler-pessoa"]');
  // funções (carregadas do RH depois)
  conf(await pag.isVisible('[data-qd-todos="qd-funcao"]') && (await total(pag, 'qd-funcao')) === 6, 'Reciclagem: botão aparece com as funções do RH');
  await pag.click('[data-qd-todos="qd-funcao"]');
  conf((await marcadas(pag, 'qd-funcao')).length === 6 && (await btnTxt(pag, 'qd-funcao')) === '☐ Desmarcar todos', 'Reciclagem: marca as 6 funções');
  const shot = '/tmp/requisitos-form.png';
  await pag.evaluate(() => document.getElementById('qd-fs-normas').scrollIntoView());
  await pag.screenshot({ path: shot });

  // salvar o documento com tudo
  await pag.fill('#qd-titulo', 'Higienização dos reservatórios');
  await pag.fill('#qd-c-objetivo', 'Garantir a higiene.'); await pag.fill('#qd-c-responsaveis', 'Operador'); await pag.fill('#qd-c-frequencia', 'Semanal');
  await pag.fill('#qd-c-procedimento', 'Passo a passo.'); await pag.fill('#qd-c-monitoramento', 'Qualidade confere.'); await pag.fill('#qd-c-acoes', 'Refazer.');
  await pag.click('#btn-q-submit'); await pag.waitForTimeout(1200);
  const salvo = Array.from(b.docs.values()).filter((d) => d.colecao === 'qualidade-documentos').map((d) => d.data)[0] || {};
  conf((salvo.normas || []).length === 3 && (salvo.normas || []).indexOf('Portaria 326/1997') >= 0, 'documento salvo com os requisitos marcados: ' + JSON.stringify(salvo.normas));
  conf((salvo.leitores && salvo.leitores.areas || []).length === 14 && (salvo.funcoesRH || []).length === 6 && (salvo.leitores.pessoas || []).length === 0, 'documento salvo com todos os setores e todas as funções (pessoas desmarcadas)');
  // próximo documento já vem com as novas na lista
  await pag.click('#btn-close-q-sheet').catch(() => {});
  await pag.waitForTimeout(300);
  await pag.evaluate(() => { const o = document.getElementById('q-sheet-overlay'); if (o && !o.classList.contains('hidden')) document.getElementById('btn-close-q-sheet').click(); });
  await pag.evaluate(() => document.querySelector('[data-qd="novo"]').click());
  await pag.waitForSelector('#qd-normas-lista');
  const lista2 = await pag.$$eval('#qd-normas-lista .qd-norma', (l) => l.map((x) => x.value));
  conf(lista2.indexOf('NBR 14725') >= 0 && lista2.length === 8, 'novo documento já mostra as referências incluídas');
  await ctx.close();

  console.log('Outra pessoa (vê a lista nova em tempo real):');
  ({ ctx, pag } = await entrar('teste-gestora'));
  await pag.evaluate(() => { const b = Array.from(document.querySelectorAll('[data-qd="sub"]')).find((x) => x.dataset.sub === 'mestra'); b.click(); });
  await pag.waitForTimeout(300);
  await pag.evaluate(() => document.querySelector('[data-qd="normas"]').click());
  await pag.waitForSelector('#qd-normas');
  const txt = await pag.inputValue('#qd-normas');
  conf(txt.split('\n').length === 8 && /NBR 14725/.test(txt) && /Requisitos \(8\)/.test(await pag.textContent('#q-form-body')), 'quem aprova vê a lista completa (8) para tirar ou corrigir');
  const muitos = Array.from({ length: 120 }, (_, i) => 'Norma ' + (i + 1)).join('\n');
  await pag.fill('#qd-normas', muitos + '\nnorma 1\nNORMA 2');
  await pag.click('#btn-q-submit'); await pag.waitForTimeout(800);
  conf((cfg().normas || []).length === 120, 'cola 120 de uma vez (antes parava em 60) e tira as repetidas: ' + (cfg().normas || []).length);
  await ctx.close();

  console.log('Antes da migração 0066 no servidor (função ainda não existe):');
  b.semRpc0066 = true;
  ({ ctx, pag } = await entrar('teste-quali'));
  await pag.evaluate(() => document.querySelector('[data-qd="novo"]').click());
  await pag.waitForSelector('#qd-norma-nova');
  await pag.fill('#qd-norma-nova', 'Portaria 2914/2011'); await pag.press('#qd-norma-nova', 'Enter'); await pag.waitForTimeout(600);
  conf(/ainda não está liberado/.test(await pag.textContent('#q-form-error')) && (cfg().normas || []).length === 120 && (await pag.inputValue('#qd-norma-nova')) === 'Portaria 2914/2011', 'só inclui: avisa que ainda não está liberado e não perde o texto');
  await ctx.close();
  ({ ctx, pag } = await entrar('teste-gestora'));
  await pag.evaluate(() => document.querySelector('[data-qd="novo"]').click());
  await pag.waitForSelector('#qd-norma-nova');
  await pag.fill('#qd-norma-nova', 'Portaria 2914/2011'); await pag.press('#qd-norma-nova', 'Enter'); await pag.waitForTimeout(700);
  const n3 = cfg().normas || [];
  conf(n3.length === 121 && n3[120] === 'Portaria 2914/2011' && (await marcadas(pag, 'qd-norma')).indexOf('Portaria 2914/2011') >= 0, 'quem aprova documentos inclui mesmo assim (grava a lista direto, como antes)');
  await ctx.close();
  b.semRpc0066 = false;

  console.log('Quem só visualiza a Qualidade:');
  ({ ctx, pag } = await entrar('teste-ver'));
  conf(!(await pag.$('[data-qd="novo"]')), 'não tem “+ Novo documento” (não chega no campo)');
  await ctx.close();

  const todosErros = erros.concat(amb.erros.filter((e) => !/sem storage|timeout/.test(e)));
  conf(todosErros.length === 0, 'sem erros na página' + (todosErros.length ? ': ' + todosErros.join(' / ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam. Foto: ' + shot);
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
