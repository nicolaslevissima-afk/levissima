/* LEVÍSSIMA · teste: Produções externas, corrigir e cancelar lançamento com motivo (18/12/2026).
 * Quem tem a marca "corrige e cancela os lançamentos que fez" (login "só inclui") corrige e cancela só os PRÓPRIOS
 * lançamentos das fontes e do CD; o motivo é obrigatório; o original fica registrado como corrigido/cancelado (quem,
 * quando, motivo) e a correção entra ligada a ele. Sem a marca e "só inclui": sem os botões. Senha mestre: em todos.
 * Rodar: python3 ferramentas/construir.py && node testes/prodext-corrige-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-px', papel: 'equipe', nome: 'Lança Teste', ref: 'escritorio:px-t', modulos: ['abas', 'aba:cargas', 'ver:cargas', 'aba:compras', 'inclui:compras'], so_inclui: true },
  { senha: 'teste-pxsem', papel: 'equipe', nome: 'Sem Marca', ref: 'escritorio:pxsem-t', modulos: ['abas', 'aba:cargas', 'ver:cargas'], so_inclui: true }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  const agora = Date.now();
  const dia = (n) => new Date(agora - n * 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
  doc(b, 'equipe', 'px-t', { nome: 'Lança Teste', temPin: true, veProdExternas: true, pxCorrigeLanc: true });
  doc(b, 'equipe', 'pxsem-t', { nome: 'Sem Marca', temPin: true, veProdExternas: true });
  doc(b, 'motoristas', 'm1', { nome: 'Freteiro Um' });
  const eu = { por: 'Lança Teste', porRef: 'escritorio:px-t' };
  doc(b, 'prodext-movs', 'pm1', Object.assign({ fonteId: 'pedra-bela', tipo: 'producao', data: dia(5), itens: [{ item: 'p:510-natural', qtd: 100 }], consumo: [], efeitos: [{ item: 'p:510-natural', local: 'fonte', qtd: 100 }], lote: 'L1', em: new Date(agora - 5 * 864e5).toISOString() }, eu));
  doc(b, 'prodext-movs', 'pm2', Object.assign({ fonteId: 'pedra-bela', tipo: 'transferencia', data: dia(4), itens: [{ item: 'p:510-natural', qtd: 20 }], efeitos: [{ item: 'p:510-natural', local: 'fonte', qtd: -20 }, { item: 'p:510-natural', local: 'unidade', qtd: 20 }], nf: 'R-7', em: new Date(agora - 4 * 864e5).toISOString() }, eu));
  doc(b, 'prodext-movs', 'pm3', { fonteId: 'pedra-bela', tipo: 'producao', data: dia(3), itens: [{ item: 'p:510-gas', qtd: 40 }], efeitos: [{ item: 'p:510-gas', local: 'fonte', qtd: 40 }], por: 'Outra Pessoa', porRef: 'escritorio:outra', em: new Date(agora - 3 * 864e5).toISOString() });
  doc(b, 'prodext-movs', 'cd1', Object.assign({ fonteId: 'cd-renan', tipo: 'cd-entrada', data: dia(3), origem: 'pedra-bela', freteiro: { id: 'm1', nome: 'Freteiro Um' }, placa: 'ABC1D23', nf: 'N1', itens: [{ item: 'p:510-natural', qtd: 30 }],
    paletes: { entrou: 2, saiu: 0 }, chapas: { entrou: 2, saiu: 0 }, efeitos: [{ k: 'e|pedra-bela|p:510-natural', qtd: 30 }, { k: 'pal|cd', qtd: 2 }, { k: 'cha|cd', qtd: 2 }], em: new Date(agora - 3 * 864e5).toISOString() }, eu));
  doc(b, 'prodext-movs', 'cd2', Object.assign({ fonteId: 'cd-renan', tipo: 'cd-saida', data: dia(2), cliente: 'Mercado Teste', cidade: 'Atibaia', freteiro: { id: 'm1', nome: 'Freteiro Um' }, nf: 'S1', itens: [{ origem: 'pedra-bela', item: 'p:510-natural', qtd: 10 }],
    paletes: { saiu: 0, entrou: 0 }, chapas: { saiu: 0, entrou: 0 }, efeitos: [{ k: 'e|pedra-bela|p:510-natural', qtd: -10 }], em: new Date(agora - 2 * 864e5).toISOString() }, eu));

  const erros = [];
  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1100, height: 1000 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha);
    await pag.click('#btn-login-submit');
    await pag.waitForTimeout(1800);
    await pag.evaluate(() => document.querySelector('#admin-tabs [data-tab="prodexternas"]').click());
    await pag.waitForTimeout(400);
    return { ctx, pag };
  }
  const mov = (id) => Object.assign({ id }, (b.docs.get('prodext-movs/' + id) || {}).data);
  const movs = () => Array.from(b.docs.values()).filter((d) => d.colecao === 'prodext-movs').map((d) => Object.assign({ id: d.id }, d.data));
  const clicar = (pag, sel) => pag.evaluate((s) => { const x = document.querySelector(s); if (x) x.click(); return !!x; }, sel);
  const tem = (pag, sel) => pag.evaluate((s) => !!document.querySelector(s), sel);
  const erroForm = (pag) => pag.evaluate(() => { const e = document.getElementById('ger-form-error'); return e && !e.classList.contains('hidden') ? e.textContent : ''; });
  async function fonteLanc(pag, f) {
    await clicar(pag, '[data-px="fonte"][data-f="' + f + '"]'); await pag.waitForTimeout(250);
    if (f === 'cd-renan') await clicar(pag, '[data-px="cd-area"][data-f="lanc"]'); else await clicar(pag, '[data-px="area"][data-f="lanc"]');
    await pag.waitForTimeout(250);
  }

  // ---------- com a marca ----------
  console.log('Com a marca (login só inclui):');
  let { ctx, pag } = await entrar('teste-px');
  await fonteLanc(pag, 'pedra-bela');
  conf(await tem(pag, '[data-px="mov-corrigir"][data-id="pm1"]') && await tem(pag, '[data-px="mov-cancelar"][data-id="pm1"]'), 'nos lançamentos dele: Corrigir e Cancelar');
  conf(!(await tem(pag, '[data-px="mov-corrigir"][data-id="pm3"]')) && !(await tem(pag, '[data-px="mov-cancelar"][data-id="pm3"]')), 'no lançamento de outra pessoa: nenhum botão');
  // corrigir a produção
  await clicar(pag, '[data-px="mov-corrigir"][data-id="pm1"]');
  await pag.waitForSelector('#px-corr-motivo');
  const pre = await pag.evaluate(() => ({ tit: document.getElementById('ger-sheet-title').textContent, q: (document.querySelector('.pxm-q[data-item="p:510-natural"]') || {}).value, lote: document.getElementById('pxm-lote').value, data: document.getElementById('pxm-data').value }));
  conf(/^Corrigir · Produção na fonte/.test(pre.tit) && pre.q === '100' && pre.lote === 'L1' && pre.data === dia(5), 'abre a produção já preenchida (100 fardos, lote, data): ' + JSON.stringify(pre));
  await pag.fill('.pxm-q[data-item="p:510-natural"]', '120');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(400);
  conf(/motivo da correção/.test(await erroForm(pag)), 'sem o motivo não salva');
  await pag.fill('#px-corr-motivo', 'Eram 120 fardos, não 100');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(900);
  const o1 = mov('pm1'), n1 = movs().find((m) => m.corrige && m.corrige.id === 'pm1');
  conf(o1.cancelado === true && o1.corrigidoPor && o1.motivoCancel === 'Eram 120 fardos, não 100' && o1.canceladoPor && o1.canceladoEm && o1.canceladoPorRef === 'escritorio:px-t', 'original registrado como corrigido (motivo, quem, quando)');
  conf(n1 && n1.id === o1.corrigidoPor && n1.itens[0].qtd === 120 && n1.efeitos.some((e) => e.qtd === 120) && n1.porRef === 'escritorio:px-t' && n1.lote === 'L1' && n1.data === dia(5), 'correção gravada com 120 fardos, ligada ao original');
  const lista = await pag.textContent('#px-conteudo');
  conf(/Corrigido/.test(lista) && /corrigido por .*: Eram 120 fardos, não 100/.test(lista) && /correção do lançamento de/.test(lista), 'a lista mostra o corrigido e a correção, com o motivo');
  // cancelar a transferência
  await clicar(pag, '[data-px="mov-cancelar"][data-id="pm2"]');
  await pag.waitForSelector('#px-motivo');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(300);
  conf(/motivo/i.test(await erroForm(pag)), 'cancelar também pede o motivo');
  await pag.fill('#px-motivo', 'Transferência lançada em dobro');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(800);
  const o2 = mov('pm2');
  conf(o2.cancelado === true && o2.motivoCancel === 'Transferência lançada em dobro' && o2.canceladoPorRef === 'escritorio:px-t' && !o2.corrigidoPor, 'transferência cancelada com o motivo (não apagada)');
  conf(/cancelado por .* em \d\d\/\d\d\/\d{4} às \d\dh\d\d: Transferência lançada em dobro/.test(await pag.textContent('#px-conteudo')), 'mostra quem cancelou, quando e o motivo');
  // CD: corrigir a saída
  await fonteLanc(pag, 'cd-renan');
  conf(await tem(pag, '[data-px="mov-corrigir"][data-id="cd2"]'), 'no CD também tem Corrigir');
  await clicar(pag, '[data-px="mov-corrigir"][data-id="cd2"]');
  await pag.waitForSelector('#px-corr-motivo');
  const pre2 = await pag.evaluate(() => ({ cli: document.getElementById('cdm-cliente').value, cid: document.getElementById('cdm-cidade').value, fr: document.getElementById('cdm-fr').value, q: (document.querySelector('.cdm-q[data-k="e|pedra-bela|p:510-natural"]') || {}).value }));
  conf(pre2.cli === 'Mercado Teste' && pre2.cid === 'Atibaia' && pre2.fr === 'm1' && pre2.q === '10', 'saída do CD preenchida: ' + JSON.stringify(pre2));
  await pag.fill('.cdm-q[data-k="e|pedra-bela|p:510-natural"]', '12');
  await pag.fill('#px-corr-motivo', 'Saíram 12 fardos');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(900);
  const n2 = movs().find((m) => m.corrige && m.corrige.id === 'cd2');
  conf(mov('cd2').cancelado === true && n2 && n2.itens[0].qtd === 12 && n2.cliente === 'Mercado Teste' && n2.efeitos.some((e) => e.qtd === -12), 'saída corrigida para 12 fardos (erro: ' + (await erroForm(pag)) + ')');
  // CD: corrigir a entrada (origem, freteiro, paletes)
  await clicar(pag, '[data-px="mov-corrigir"][data-id="cd1"]');
  await pag.waitForSelector('#px-corr-motivo');
  const pre3 = await pag.evaluate(() => ({ o: document.getElementById('cdm-origem').value, fr: document.getElementById('cdm-fr').value, placa: document.getElementById('cdm-placa').value, q: (document.querySelector('.cdm-q[data-item="p:510-natural"]') || {}).value, pa: document.getElementById('cdm-pal-a').value }));
  conf(pre3.o === 'pedra-bela' && pre3.fr === 'm1' && pre3.placa === 'ABC1D23' && pre3.q === '30' && pre3.pa === '2', 'entrada do CD preenchida: ' + JSON.stringify(pre3));
  await pag.click('#btn-ger-cancel'); await pag.waitForTimeout(300);
  conf(!mov('cd1').cancelado, 'fechar sem salvar não muda nada');
  await ctx.close();

  // ---------- sem a marca (só inclui) ----------
  console.log('Sem a marca (só inclui):');
  ({ ctx, pag } = await entrar('teste-pxsem'));
  await fonteLanc(pag, 'pedra-bela');
  conf(!(await tem(pag, '[data-px="mov-corrigir"]')) && !(await tem(pag, '[data-px="mov-cancelar"]')), 'nenhum botão de corrigir ou cancelar');
  await ctx.close();

  // ---------- senha mestre ----------
  console.log('Senha mestre:');
  ({ ctx, pag } = await entrar('teste-nicolas'));
  await fonteLanc(pag, 'pedra-bela');
  conf(await tem(pag, '[data-px="mov-corrigir"][data-id="pm3"]') && await tem(pag, '[data-px="mov-cancelar"][data-id="pm3"]'), 'corrige e cancela o de qualquer pessoa');
  await pag.evaluate(() => { const t = document.querySelector('#admin-tabs [data-tab="cadastros"]'); if (t) t.click(); });
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { const x = document.querySelector('#equipe-list [data-action="reset-membro"][data-id="pxsem-t"]'); if (x) x.click(); });
  await pag.waitForSelector('#f-equipe-px-corrige', { state: 'attached', timeout: 5000 });
  await pag.evaluate(() => { document.getElementById('f-equipe-px-corrige').checked = true; const f = document.getElementById('equipe-form'); if (f.requestSubmit) f.requestSubmit(); });
  await pag.waitForTimeout(900);
  conf((b.docs.get('equipe/pxsem-t').data || {}).pxCorrigeLanc === true, 'a marca "corrige e cancela os lançamentos que fez" grava no perfil');
  await ctx.close();

  conf(erros.length === 0, 'sem erros na página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
