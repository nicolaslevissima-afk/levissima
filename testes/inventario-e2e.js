/* LEVÍSSIMA · teste (07/12/2026): carregar o inventário geral (PDF ou Excel) pelo app.
 * Gera dois PDFs no formato dos inventários (produtos acabados e insumos), carrega pela tela do Estoque com a marca
 * "Carrega o inventário geral", confere a prévia (mapa, "não entra", rolos em kg, momento "antes de iniciar a
 * produção") e o que foi gravado; o Excel é lido pelo mesmo caminho (leitor de planilhas simulado).
 * Rodar: python3 ferramentas/construir.py && node testes/inventario-e2e.js
 * (opcional, fora do repositório: INV_REAL_PROD=... INV_REAL_INS=... compara a leitura dos PDFs de verdade)
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
const PDFJS = [].concat((process.env.NODE_PATH || '').split(path.delimiter), [path.join(process.env.HOME || '/root', '.npm-global/lib/node_modules'), '/home/claude/.npm-global/lib/node_modules', '/opt/npm-tools/node_modules'])
  .filter(Boolean).map((d) => path.join(d, 'pdfjs-dist/build')).find((d) => fs.existsSync(path.join(d, 'pdf.min.mjs')));
fake.USUARIOS.push({ senha: 'teste-inv', papel: 'equipe', nome: 'Expedicao Teste', ref: 'escritorio:inv-t', modulos: ['abas', 'aba:cargas', 'aba:estoque', 'aba:materia', 'inclui:estoque', 'inclui:materia'] });
fake.USUARIOS.push({ senha: 'teste-sem', papel: 'equipe', nome: 'Sem Marca', ref: 'escritorio:sem-t', modulos: ['abas', 'aba:estoque', 'aba:materia', 'inclui:estoque', 'inclui:materia'] });

// PDF no formato do inventário: título, locais, cabeçalho e linhas (seq · empresa · material · números)
async function gerarPdf(arq, titulo, locais, linhas) {
  const pdf = await PDFDocument.create(), pg = pdf.addPage([842, 595]), f = await pdf.embedFont(StandardFonts.Helvetica);
  const t = (s, x, y) => pg.drawText(String(s), { x, y, size: 8, font: f });
  t('LEVISSIMA', 30, 560); t(titulo, 300, 560);
  const x0 = 330, dx = 46;
  locais.forEach((l, i) => t(l, x0 + i * dx, 535));
  t('SEQ', 30, 522); t('EMPRESA', 60, 522); t('MATERIAL', 150, 522);
  locais.forEach((l, i) => { if (i < locais.length - 1) t('06/dez', x0 + i * dx, 522); });
  linhas.forEach((r, j) => {
    const y = 505 - j * 14;
    t(r[0], 34, y); t(r[1], 60, y); t(r[2], 150, y);
    r.slice(3).forEach((v, i) => t(v, x0 + i * dx + 8, y));
  });
  fs.writeFileSync(arq, await pdf.save());
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-'));
  const pProd = path.join(tmp, 'Inventario_de_produtos_acabados_06-12.pdf'), pIns = path.join(tmp, 'INVENTARIO_DE_INSUMOS_06-12.pdf');
  await gerarPdf(pProd, 'INVENTÁRIO GERAL DE PRODUTOS ACABADOS', ['EXPD', 'FT.PR', 'SKM1', 'SKM2', 'SKMDC', 'TTL PLT'], [
    ['1', 'LEVISSIMA', 'COPO 200ML ( 48 UNID.)', '2', '130', '0', '0', '0', '132'],
    ['2', 'LEVISSIMA', '510ML NATURAL', '379', '0', '0', '261', '0', '640'],
    ['3', 'COLINA', '1,5L COM GAS', '4,8', '0', '0', '0', '0', '4,8'],
    ['4', 'LEVISSIMA', '10L NATURAL', '1', '0', '0', '0', '0', '1']]);
  await gerarPdf(pIns, 'INVENTÁRIO GERAL DE INSUMOS', ['MESAN.', 'EXPEDIÇÃO', 'FT.PRICILA', 'SKM1', 'SKM2', 'FT. CLEMENTINA', 'F.T KATIA', 'GALAO', 'QTD INT', 'VOLUME CX', 'TTL'], [
    ['32', 'LEVISSIMA', 'TAMPA CHIUSO AZUL 1.8', '42', '0', '0', '0', '0', '0', '0', '0', '42', '7000', '294.000'],
    ['33', 'LEVISSIMA', 'TAMPA INNOVA LILAS', '80', '0', '0', '264', '0', '0', '0', '0', '344', '6700', '2.304.800'],
    ['34', 'LEVISSIMA', 'ROTULO LEVISSIMA 10L', '7', '0', '0', '0', '0', '0', '0', '0', '7', '4000', '28.000'],
    ['35', 'LEVISSIMA', 'ROLO STRETCH', '0', '85', '0', '240', '0', '0', '0', '0', '325', '1', '325'],
    ['36', 'LEVISSIMA', 'TAMPA ESPECIAL TOP SPILL', '0', '0', '0', '0', '0', '0', '0', '1', '1', '1000', '1.000'],
    ['37', 'LEVISSIMA', 'ROTULO LEVISSIMA 10L', '0', '0', '0', '0', '0', '3.000', '3.000', '500', '6500', '0', '6.500']]);

  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'inv-t', { nome: 'Expedicao Teste', cargo: 'analista', area: 'Expedição', carregaInventario: true });
  doc(b, 'equipe', 'sem-t', { nome: 'Sem Marca', cargo: 'analista', area: 'Expedição' });
  [['padrao-01-copo-200ml', 'Copo 200ml (48 un)', 96, 'caixas', 1], ['padrao-05-510ml-natural', '510ml natural', 150, 'fardos', 5], ['marca-colina-azul-1500ml-gas', 'Colina Azul 1,5L com gás', 112, 'fardos', 20], ['padrao-09-10l', '10L', 90, 'galões', 9]]
    .forEach(([id, nome, upp, un, ordem]) => doc(b, 'produtos', id, { nome, unidade: un, unidadesPorPalete: upp, ordem }));
  [['ins-tp-28-nat', 'Tampa 28mm água natural', 'un', 'producao'], ['ins-rt-levissima-09-10l', 'Rótulo Levíssima 10L', 'un', 'producao'], ['ins-g-rt-g10-levissima', 'Rótulo garrafão 10L Levíssima', 'un', 'garrafoes'], ['ins-stretch', 'Filme stretch (paletes)', 'kg', 'producao']]
    .forEach(([id, nome, un, area]) => doc(b, 'mp-insumos', id, { nome, unidade: un, area }));
  doc(b, 'mp-config', 'turnos', { turnos: [{ nome: 'Desc 1', faixas: [{ dias: [1], entrada: '03:06', saida: '13:15' }, { dias: [2, 3, 4, 5, 6], entrada: '05:20', saida: '13:15' }] }] });
  doc(b, 'inventario-config', 'mapa', { produtos: { 'levissima copo 200ml (48 unid.)': 'padrao-01-copo-200ml', 'levissima 510ml natural': 'padrao-05-510ml-natural', 'colina 1,5l com gas': 'marca-colina-azul-1500ml-gas' },
    insumos: { 'levissima tampa chiuso azul 1.8': 'ins-tp-28-nat', 'levissima tampa innova lilas': 'ins-tp-28-nat', 'levissima rotulo levissima 10l': 'ins-rt-levissima-09-10l', 'levissima rotulo levissima 10l|g': 'ins-g-rt-g10-levissima', 'levissima rolo stretch': 'ins-stretch', 'levissima tampa especial top spill': '' },
    motivos: { 'levissima tampa especial top spill': 'sem cadastro no app' }, kgRolo: {} });
  const st = (col, id) => (b.docs.get(col + '/' + id) || {}).data;
  const ids = (col, pre) => Array.from(b.docs.values()).filter((d) => d.colecao === col && d.id.indexOf(pre) === 0).map((d) => d.id);

  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1400, height: 1100 } });
    const pag = await ctx.newPage();
    const erros = [];
    pag.on('pageerror', (e) => erros.push(String(e)));
    const cors = { 'access-control-allow-origin': '*' };
    await pag.route(/pdf\.js\/[\d.]+\/pdf\.min\.mjs/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', headers: cors, body: fs.readFileSync(path.join(PDFJS, 'pdf.min.mjs'), 'utf8') }));
    await pag.route(/pdf\.js\/[\d.]+\/pdf\.worker\.min\.mjs/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', headers: cors, body: fs.readFileSync(path.join(PDFJS, 'pdf.worker.min.mjs'), 'utf8') }));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha);
    await pag.click('#btn-login-submit');
    await pag.waitForSelector('#admin-view:not(.hidden)', { timeout: 15000 });
    await pag.waitForTimeout(800);
    await pag.evaluate(() => document.querySelector('#admin-tabs .seg-btn[data-tab="estoque"]').click());
    await pag.waitForTimeout(600);
    return { ctx, pag, erros };
  }
  const texto = (pag) => pag.$eval('#ger-form-body', (e) => e.innerText).catch(() => '');
  const erroTela = (pag) => pag.$eval('#ger-form-error', (e) => e.classList.contains('hidden') ? '' : e.textContent).catch(() => '');
  const escolher = async (pag, k, v) => { await pag.selectOption('#ger-form-body select[data-k="' + k + '"]', v); await pag.waitForTimeout(250); };

  console.log('1. Sem a marca: não aparece');
  let u = await entrar('teste-sem');
  conf(!(await u.pag.$('[data-est="inventario"]')), 'sem a marca "Carrega o inventário geral": sem o botão');
  await u.ctx.close();

  console.log('2. Carregar os dois PDFs');
  u = await entrar('teste-inv');
  conf(!!(await u.pag.$('[data-est="inventario"]')), 'com a marca: botão "Carregar inventário (PDF ou Excel)"');
  await u.pag.evaluate(() => document.querySelector('[data-est="inventario"]').click()); await u.pag.waitForTimeout(400);
  await u.pag.setInputFiles('#inv-arq', [pProd, pIns]);
  await u.pag.waitForSelector('#inv-prev .inv-tab', { timeout: 20000 }).catch(() => {});
  await u.pag.waitForTimeout(500);
  let t = await texto(u.pag);
  conf((await u.pag.$$('#inv-prev .inv-tab')).length === 2, 'prévia com as duas tabelas');
  conf((await u.pag.$eval('#inv-data', (e) => e.value)).slice(5) === '12-06', 'o dia vem do arquivo (06/dez)');
  conf((await u.pag.$eval('#inv-hora', (e) => e.value)) === '23:59', 'domingo sem turno: "antes de iniciar a produção" = 23h59');
  await u.pag.fill('#inv-data', '2026-12-07'); await u.pag.dispatchEvent('#inv-data', 'change'); await u.pag.waitForTimeout(200);
  await u.pag.evaluate(() => document.querySelector('#ger-form-body [data-ger="inv-antes"]').click()); await u.pag.waitForTimeout(200);
  conf((await u.pag.$eval('#inv-hora', (e) => e.value)) === '03:05', 'segunda: 1 minuto antes do primeiro turno (03:06)');
  await u.pag.fill('#inv-data', '2026-12-06'); await u.pag.dispatchEvent('#inv-data', 'change'); await u.pag.waitForTimeout(200);
  await u.pag.fill('#inv-hora', '12:00'); await u.pag.dispatchEvent('#inv-hora', 'change'); await u.pag.waitForTimeout(200);
  t = await texto(u.pag);
  conf(/COLINA 1,5L COM GAS/.test(t) && /538 fardos/.test(t), 'Colina 1,5L com gás: 4,8 paletes = 538 fardos');
  conf(/12\.672 caixas/.test(t) && /96\.000 fardos/.test(t), 'copo 200ml e 510ml convertidos pelo padrão');
  conf(/Não entram:.*TAMPA ESPECIAL TOP SPILL: sem cadastro no app/.test(t), 'Top Spill: "não entra" com o motivo');
  conf(/no garrafão/.test(t), 'o rótulo 10L do garrafão aparece separado');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(300);
  conf(/Escolha o produto ou o insumo.*linhas 4/.test(await erroTela(u.pag)), 'linha sem produto: não carrega (' + (await erroTela(u.pag)).slice(0, 70) + ')');
  await escolher(u.pag, 'p3', 'padrao-09-10l');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(300);
  conf(/peso de cada rolo/.test(await erroTela(u.pag)), 'rolo de stretch sem o peso: pede o kg por rolo');
  await u.pag.fill('#ger-form-body .inv-kg-in', '2.5'); await u.pag.dispatchEvent('#ger-form-body .inv-kg-in', 'change'); await u.pag.waitForTimeout(300);
  t = await texto(u.pag);
  conf(/812,5 kg/.test(t), '325 rolos × 2,5 kg = 812,5 kg');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(1200);
  const tag = 'inv202612061200';
  const pr = ids('estoque', tag), mi = ids('mp-movs', tag);
  conf(pr.length === 4 && mi.length === 4, 'gravou 4 contagens de produto e 4 de insumo (' + pr.length + ' e ' + mi.length + ')');
  const c510 = st('estoque', tag + '-padrao-05-510ml-natural');
  conf(c510 && c510.tipo === 'contagem' && c510.quantidade === 96000 && c510.em === new Date('2026-12-06T12:00:00-03:00').toISOString() && c510.data === '2026-12-06', '510ml: 96.000 fardos, no momento escolhido (06/12 12h)');
  conf(c510 && JSON.stringify(c510.locais.map((l) => [l.id, l.quantidade])) === JSON.stringify([['expedicao', 56850], ['skimoni-2', 39150]]), '510ml: os locais (Expedição e Skimoni 2)');
  const ctp = st('mp-movs', tag + '-ins-tp-28-nat');
  conf(ctp && ctp.quantidade === 2598800 && ctp.detalhe.length === 2 && ctp.area === 'producao', 'tampa natural: as duas linhas somadas com o detalhe');
  const cst = st('mp-movs', tag + '-ins-stretch');
  conf(cst && cst.quantidade === 812.5 && /325 rolos × 2,5 kg/.test(cst.detalhe[0].descricao), 'stretch em kg, com os rolos no detalhe');
  conf((st('mp-movs', tag + '-ins-rt-levissima-09-10l') || {}).quantidade === 28000 && (st('mp-movs', tag + '-ins-g-rt-g10-levissima') || {}).quantidade === 6500 && (st('mp-movs', tag + '-ins-g-rt-g10-levissima') || {}).area === 'garrafoes', 'rótulo 10L: mezanino no da produção, garrafão no do garrafão');
  await u.pag.waitForTimeout(500);
  const mapa = st('inventario-config', 'mapa');
  conf(mapa && mapa.produtos['levissima 10l natural'] === 'padrao-09-10l' && mapa.kgRolo['levissima rolo stretch'] === 2.5, 'o mapa guarda a escolha e o peso do rolo para a próxima vez');
  // de novo, no mesmo momento: não duplica
  await u.pag.evaluate(() => document.querySelector('[data-est="inventario"]').click()); await u.pag.waitForTimeout(400);
  await u.pag.setInputFiles('#inv-arq', [pProd]);
  await u.pag.waitForSelector('#inv-prev .inv-tab', { timeout: 20000 }).catch(() => {});
  await u.pag.fill('#inv-hora', '12:00'); await u.pag.dispatchEvent('#inv-hora', 'change'); await u.pag.waitForTimeout(200);
  t = await texto(u.pag);
  conf(!/Escolha o produto…/.test(t) && /4 produtos acabados/.test(t), 'na segunda vez a linha do 10L já vem escolhida');
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(400);
  conf(/Já há um inventário carregado em 06\/12\/2026 às 12:00/.test(await erroTela(u.pag)), 'mesmo dia e hora: não duplica');
  await u.pag.fill('#inv-hora', '18:00'); await u.pag.dispatchEvent('#inv-hora', 'change'); await u.pag.waitForTimeout(200);
  await u.pag.click('#btn-ger-submit'); await u.pag.waitForTimeout(400);
  conf(/depois de agora/.test(await erroTela(u.pag)) || ids('estoque', 'inv202612061800').length === 4, 'outra hora: carrega (ou recusa se for depois de agora)');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  console.log('3. Excel (leitor de planilhas simulado)');
  u = await entrar('teste-inv');
  await u.pag.evaluate(() => {
    const rows = [['', 'LEVISSIMA', '', 'INVENTÁRIO GERAL DE PRODUTOS ACABADOS'], ['', '', '', 'EXPD', 'FT.PR', 'SKM1', 'SKM2', 'SKMDC', 'TTL PLT'],
      ['SEQ', 'EMPRESA', 'MATERIAL', '06/dez', '06/dez', '06/dez', '06/dez', '06/dez', ''],
      [1, 'LEVISSIMA', 'COPO 200ML ( 48 UNID.)', 2, 130, '', '', '', 132], [2, 'LEVISSIMA', '510ML NATURAL', 10, '', '', 5.5, '', 15.5]];
    window.XLSX = { read: () => ({ SheetNames: ['Plan1'], Sheets: { Plan1: {} } }), utils: { sheet_to_json: () => rows } };
  });
  await u.pag.evaluate(() => document.querySelector('[data-est="inventario"]').click()); await u.pag.waitForTimeout(400);
  const xl = path.join(tmp, 'inventario.xlsx'); fs.writeFileSync(xl, 'x');
  await u.pag.setInputFiles('#inv-arq', [xl]);
  await u.pag.waitForSelector('#inv-prev .inv-tab', { timeout: 10000 }).catch(() => {});
  t = await texto(u.pag);
  conf(/2\.325 fardos/.test(t) && /12\.672 caixas/.test(t), 'Excel: as mesmas contas (15,5 paletes de 510ml = 2.325 fardos)');
  conf(!u.erros.length, 'sem erros de JavaScript' + (u.erros.length ? ': ' + u.erros.join(' | ') : ''));
  await u.ctx.close();

  if (process.env.INV_REAL_PROD && process.env.INV_REAL_INS) {
    console.log('4. PDFs de verdade (fora do repositório)');
    u = await entrar('teste-inv');
    await u.pag.evaluate(() => document.querySelector('[data-est="inventario"]').click()); await u.pag.waitForTimeout(400);
    await u.pag.setInputFiles('#inv-arq', [process.env.INV_REAL_PROD, process.env.INV_REAL_INS]);
    await u.pag.waitForSelector('#inv-prev .inv-tab', { timeout: 30000 }).catch(() => {});
    await u.pag.waitForTimeout(500);
    const linhas = await u.pag.$$eval('#inv-prev .inv-tab', (ts) => ts.map((tb) => Array.from(tb.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.children).map((td) => td.cloneNode(true)).map((td) => { td.querySelectorAll('select, label, .est-sub').forEach((x) => x.remove()); return td.innerText.trim(); }))));
    fs.writeFileSync(path.join(tmp, 'real.json'), JSON.stringify(linhas));
    console.log('   ' + path.join(tmp, 'real.json'));
    conf(linhas[0].length === 31 && linhas[1].length === 79, 'leu 31 linhas de produtos e 79 de insumos (' + linhas.map((l) => l.length).join(' e ') + ')');
    await u.ctx.close();
  }

  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falhas');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
