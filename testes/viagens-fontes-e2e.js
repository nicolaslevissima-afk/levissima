/* LEVÍSSIMA · teste: viagens das fontes nos fretes (22/12/2026).
 * Na produção na fonte e na transferência para a nossa unidade (Produções externas) quem lança escolhe o motorista e
 * os paletes da viagem (calculados pelos fardos). A viagem entra nos fretes do motorista (aba Fretes), com o valor da
 * tabela de fretes para a cidade da fonte, no mesmo fluxo das cargas (a confirmar, a pagar, pago). Lançamentos de antes
 * de 01/12/2026 não entram; os sem paletes informados ficam a confirmar; a correção continua no mesmo frete.
 * Quem tem a marca "Cadastra motoristas e transportadoras" tem o atalho "+ Novo motorista" no lançamento.
 * Rodar: python3 ferramentas/construir.py && node testes/viagens-fontes-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-pxv', papel: 'equipe', nome: 'Lança Viagem', ref: 'escritorio:pxv-t', modulos: ['abas', 'aba:cargas', 'ver:cargas'], so_inclui: true },
  { senha: 'teste-fin', papel: 'equipe', nome: 'Fin Teste', ref: 'escritorio:fin-t', modulos: ['abas', 'aba:fretes'] },
  { senha: 'teste-pxs', papel: 'equipe', nome: 'Lança Sem', ref: 'escritorio:pxs-t', modulos: ['abas', 'aba:cargas', 'ver:cargas'], so_inclui: true }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  const agora = Date.now();
  const dia = (n) => new Date(agora - n * 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
  doc(b, 'equipe', 'pxv-t', { nome: 'Lança Viagem', temPin: true, veProdExternas: true, pxCorrigeLanc: true, cadastraMotoristas: true });
  doc(b, 'equipe', 'pxs-t', { nome: 'Lança Sem', temPin: true, veProdExternas: true });
  doc(b, 'equipe', 'fin-t', { nome: 'Fin Teste', temPin: true });
  doc(b, 'motoristas', 'm1', { nome: 'Motorista Um', veiculoTipo: 'truck', capacidadePaletes: 16 });
  doc(b, 'motoristas', 'm2', { nome: 'Motorista Dois', veiculoTipo: 'truck', capacidadePaletes: 18 });
  doc(b, 'produtos', 'p1500', { nome: '1,5L natural', unidadesPorPalete: 112 });
  doc(b, 'produtos', 'p510', { nome: '510ml com gás', unidadesPorPalete: 150 });
  doc(b, 'fretes-tabela', 'atual', { paletesBase: 16, linhas: [{ destino: 'ATIBAIA', v16: 1200, v18: 1350 }] });
  const eu = { por: 'Lança Viagem', porRef: 'escritorio:pxv-t' };
  // já lançada (motorista ligado depois, sem os paletes): entra a confirmar, com os paletes estimados pelos fardos
  doc(b, 'prodext-movs', 'e1', Object.assign({ fonteId: 'atibaia', tipo: 'producao', data: dia(3), itens: [{ item: 'p:1500-natural', qtd: 1792 }], consumo: [], efeitos: [{ item: 'p:1500-natural', local: 'fonte', qtd: 1792 }], freteiro: { id: 'm1', nome: 'Motorista Um' }, obs: 'Motorista, 8:00', em: new Date(agora - 3 * 864e5).toISOString() }, eu));
  // já lançada com 16 paletes estimados (outro motorista): a confirmar mesmo dando 16
  doc(b, 'prodext-movs', 'e3', Object.assign({ fonteId: 'atibaia', tipo: 'producao', data: dia(1), itens: [{ item: 'p:1500-natural', qtd: 1792 }], efeitos: [{ item: 'p:1500-natural', local: 'fonte', qtd: 1792 }], freteiro: { id: 'm2', nome: 'Motorista Dois' }, em: new Date(agora - 864e5).toISOString() }, eu));
  // de antes de 01/12/2026: não entra nos fretes
  doc(b, 'prodext-movs', 'e0', Object.assign({ fonteId: 'atibaia', tipo: 'producao', data: '2026-11-20', itens: [{ item: 'p:1500-natural', qtd: 1792 }], efeitos: [{ item: 'p:1500-natural', local: 'fonte', qtd: 1792 }], freteiro: { id: 'm1', nome: 'Motorista Um' }, em: '2026-11-20T12:00:00.000Z' }, eu));
  // motorista fora do cadastro: não entra
  doc(b, 'prodext-movs', 'e2', Object.assign({ fonteId: 'atibaia', tipo: 'producao', data: dia(2), itens: [{ item: 'p:1500-natural', qtd: 224 }], efeitos: [{ item: 'p:1500-natural', local: 'fonte', qtd: 224 }], freteiro: { id: '', nome: 'Alguém de Fora' }, em: new Date(agora - 2 * 864e5).toISOString() }, eu));

  const erros = [];
  async function entrar(senha, aba) {
    const ctx = await amb.contexto({ viewport: { width: 1100, height: 1000 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha);
    await pag.click('#btn-login-submit');
    await pag.waitForTimeout(1800);
    await pag.evaluate((a) => document.querySelector('#admin-tabs [data-tab="' + a + '"]').click(), aba);
    await pag.waitForTimeout(500);
    return { ctx, pag };
  }
  const mov = (id) => Object.assign({ id }, (b.docs.get('prodext-movs/' + id) || {}).data);
  const movs = () => Array.from(b.docs.values()).filter((d) => d.colecao === 'prodext-movs').map((d) => Object.assign({ id: d.id }, d.data));
  const clicar = (pag, sel) => pag.evaluate((s) => { const x = document.querySelector(s); if (x) x.click(); return !!x; }, sel);
  const tem = (pag, sel) => pag.evaluate((s) => !!document.querySelector(s), sel);
  const val = (pag, id) => pag.evaluate((i) => { const e = document.getElementById(i); return e ? e.value : null; }, id);
  const erroForm = (pag) => pag.evaluate(() => { const e = document.getElementById('ger-form-error'); return e && !e.classList.contains('hidden') ? e.textContent : ''; });
  const escolher = (pag, id, v) => pag.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const digitar = (pag, sel, v) => pag.evaluate(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);

  // ---------- quem lança ----------
  console.log('Quem lança (Produções externas):');
  let { ctx, pag } = await entrar('teste-pxv', 'prodexternas');
  const area = async (f) => { await clicar(pag, '[data-px="area"][data-f="' + f + '"]'); await pag.waitForTimeout(250); };
  await clicar(pag, '[data-px="fonte"][data-f="atibaia"]'); await pag.waitForTimeout(250);
  await area('estoque');
  await clicar(pag, '[data-px="mov"][data-tipo="producao"]'); await pag.waitForTimeout(300);
  conf(await tem(pag, '#pxm-viagem-box #pxm-fr') && await tem(pag, '#pxm-pal-viagem'), 'produção na fonte: tem o motorista e os paletes da viagem');
  const opcoes = await pag.evaluate(() => Array.from(document.querySelectorAll('#pxm-fr option')).map((o) => o.textContent));
  conf(opcoes[0] === 'sem motorista' && opcoes.some((t) => /Motorista Um/.test(t)) && opcoes.some((t) => /Outro/.test(t)), 'a lista traz os motoristas do cadastro e "Outro": ' + opcoes.join(' | '));
  await digitar(pag, '.pxm-q[data-item="p:1500-natural"]', '1568');
  await digitar(pag, '.pxm-q[data-item="p:510-gas"]', '300');
  conf(await val(pag, 'pxm-pal-viagem') === '16', 'paletes calculados pelos fardos (1568 ÷ 112 + 300 ÷ 150 = 16): ' + await val(pag, 'pxm-pal-viagem'));
  await escolher(pag, 'pxm-fr', '_outro');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(300);
  conf(/nome do motorista/.test(await erroForm(pag)), '"Outro" sem o nome: não salva');
  conf(/fora do cadastro/.test(await pag.textContent('#pxm-viagem-hint')), 'motorista fora do cadastro: avisa que o frete não entra');
  await escolher(pag, 'pxm-fr', 'm1');
  await digitar(pag, '#pxm-pal-viagem', '');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(300);
  conf(/paletes/.test(await erroForm(pag)), 'com o motorista e sem os paletes: não salva');
  await digitar(pag, '#pxm-pal-viagem', '16');
  await pag.fill('#pxm-placa', 'abc1d23');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(900);
  const n1 = movs().find((m) => m.tipo === 'producao' && m.paletesViagem && !m.corrige);
  conf(n1 && n1.freteiro && n1.freteiro.id === 'm1' && n1.freteiro.nome === 'Motorista Um' && n1.paletesViagem === 16 && n1.placa === 'ABC1D23', 'gravou o motorista, os paletes e a placa: ' + JSON.stringify(n1 && { fr: n1.freteiro, p: n1.paletesViagem, placa: n1.placa }));
  await area('lanc');
  const lista = await pag.textContent('#px-conteudo');
  conf(/motorista Motorista Um · placa ABC1D23 · 16 paletes na viagem/.test(lista), 'a lista mostra o motorista e os paletes da viagem');
  conf(/motorista Alguém de Fora \(fora do cadastro\)/.test(lista), 'e marca o motorista fora do cadastro');
  // transferência também tem o motorista; sem motorista salva como antes
  await area('estoque');
  await clicar(pag, '[data-px="mov"][data-tipo="transferencia"]'); await pag.waitForTimeout(300);
  conf(await tem(pag, '#pxm-viagem-box #pxm-fr'), 'transferência para a nossa unidade: tem o motorista');
  await digitar(pag, '.pxm-q[data-item="p:1500-natural"]', '112');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(900);
  const t1 = movs().find((m) => m.tipo === 'transferencia');
  conf(t1 && !t1.freteiro && !t1.paletesViagem, 'sem motorista: salva como antes (sem frete)');
  // "+ Novo motorista": cadastra por cima do lançamento e já fica escolhido
  await area('estoque');
  await clicar(pag, '[data-px="mov"][data-tipo="producao"]'); await pag.waitForTimeout(300);
  conf(await pag.isVisible('[data-ger="px-mot-novo"]'), 'com a marca: o lançamento tem "+ Novo motorista"');
  await pag.click('[data-ger="px-mot-novo"]'); await pag.waitForTimeout(300);
  const naFrente = await pag.evaluate(() => { const r = document.getElementById('f-driver-nome').getBoundingClientRect(); const el = document.elementFromPoint(r.left + 10, r.top + r.height / 2); return !!el && !!el.closest('#driver-sheet-overlay'); });
  conf(naFrente, 'o cadastro do motorista abre por cima do lançamento');
  await pag.fill('#f-driver-nome', 'Motorista Três');
  await pag.selectOption('#f-driver-veiculo', 'truck').catch(() => {});
  await pag.click('#driver-form button[type="submit"]'); await pag.waitForTimeout(900);
  const m3 = Array.from(b.docs.values()).find((d) => d.colecao === 'motoristas' && d.data.nome === 'Motorista Três');
  const esc = await pag.evaluate(() => { const s = document.getElementById('pxm-fr'); return { v: s.value, t: s.options[s.selectedIndex].textContent, aberto: !document.getElementById('ger-sheet-overlay').classList.contains('hidden') }; });
  conf(m3 && esc.v === m3.id && /Motorista Três/.test(esc.t) && esc.aberto, 'motorista cadastrado e já escolhido no lançamento: ' + JSON.stringify(esc));
  await digitar(pag, '.pxm-q[data-item="p:1500-natural"]', '224');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(900);
  const n3 = movs().find((m) => m.freteiro && m.freteiro.nome === 'Motorista Três');
  conf(n3 && m3 && n3.freteiro.id === m3.id && n3.paletesViagem === 2, 'o lançamento grava o motorista novo (2 paletes)');
  // saída e perda: sem o bloco da viagem
  await area('estoque');
  await clicar(pag, '[data-px="mov"][data-tipo="perda"]'); await pag.waitForTimeout(300);
  conf(!(await tem(pag, '#pxm-viagem-box')), 'perda: sem o bloco da viagem');
  await pag.evaluate(() => { const x = document.querySelector('#ger-sheet-overlay [data-action="ger-fechar"], #btn-ger-cancelar'); if (x) x.click(); });
  await pag.keyboard.press('Escape'); await pag.waitForTimeout(300);
  // corrigir a já lançada: vem com o motorista e os paletes estimados; os paletes informados ficam gravados
  await area('lanc');
  await clicar(pag, '[data-px="mov-corrigir"][data-id="e1"]');
  await pag.waitForSelector('#px-corr-motivo');
  conf(await val(pag, 'pxm-fr') === 'm1' && await val(pag, 'pxm-pal-viagem') === '16', 'corrigir: abre com o motorista e os paletes calculados (' + await val(pag, 'pxm-fr') + ', ' + await val(pag, 'pxm-pal-viagem') + ')');
  await digitar(pag, '#pxm-pal-viagem', '15');
  await pag.fill('#px-corr-motivo', 'Vieram 15 paletes');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(900);
  const c1 = movs().find((m) => m.corrige && m.corrige.id === 'e1');
  conf(c1 && c1.corrige.raiz === 'e1' && c1.paletesViagem === 15 && c1.freteiro.id === 'm1' && mov('e1').cancelado === true, 'correção gravada (raiz = o original, 15 paletes)');
  await ctx.close();

  // sem a marca: sem o atalho
  ({ ctx, pag } = await entrar('teste-pxs', 'prodexternas'));
  await clicar(pag, '[data-px="fonte"][data-f="atibaia"]'); await pag.waitForTimeout(250);
  await clicar(pag, '[data-px="area"][data-f="estoque"]'); await pag.waitForTimeout(250);
  await clicar(pag, '[data-px="mov"][data-tipo="producao"]'); await pag.waitForTimeout(300);
  conf(await tem(pag, '#pxm-fr') && !(await tem(pag, '[data-ger="px-mot-novo"]')), 'sem a marca: escolhe o motorista, mas sem "+ Novo motorista"');
  await ctx.close();

  // ---------- aba Fretes (quem não vê Produções externas) ----------
  console.log('Aba Fretes:');
  ({ ctx, pag } = await entrar('teste-fin', 'fretes'));
  conf(!(await tem(pag, '#admin-tabs [data-tab="prodexternas"]:not(.hidden)')), 'não vê a aba Produções externas');
  const resumo = await pag.textContent('#fretes-resumo-list');
  conf(/Motorista Um/.test(resumo) && /R\$\s?1\.200,00 a pagar/.test(resumo) && /1 frete a confirmar/.test(resumo), 'o resumo do motorista traz as viagens da fonte: ' + resumo.replace(/\s+/g, ' ').slice(0, 220));
  await clicar(pag, '[data-action="fretes-abrir-mot"][data-id="m1"]'); await pag.waitForTimeout(500);
  const itens = await pag.evaluate(() => Array.from(document.querySelectorAll('.frete-item')).map((x) => x.textContent.replace(/\s+/g, ' ')));
  conf(itens.length === 2, '2 viagens (a de novembro e a do motorista de fora não entram): ' + itens.length);
  const nova = itens.find((t) => /16 paletes/.test(t)), corr = itens.find((t) => /15 paletes/.test(t));
  conf(nova && /viagem da Fonte Atibaia/.test(nova) && /A pagar/.test(nova) && /R\$\s?1\.200,00/.test(nova) && /Fonte Atibaia → nossa unidade \(Atibaia\)/.test(nova) && /ATIBAIA · 16 paletes/.test(nova), 'nova (16 paletes): a pagar R$ 1.200,00 pela linha ATIBAIA');
  conf(corr && /A confirmar/.test(corr) && /R\$\s?1\.125,00/.test(corr) && /proporcional/.test(corr), 'corrigida (15 paletes): a confirmar, proporcional R$ 1.125,00');
  // confirmar e pagar, como nas cargas
  await clicar(pag, '[data-action="frete-confirmar"][data-id="px-e1"]'); await pag.waitForTimeout(700);
  const f1 = (b.docs.get('fretes/px-e1') || {}).data || {};
  conf(f1.confirmado && Number(f1.valor) === 1125 && f1.origem === 'prodext' && f1.pxMovId === c1.id && f1.fonteId === 'atibaia' && f1.motorista === 'Motorista Um', 'confirmado: o frete grava na chave do lançamento original, com a origem');
  await clicar(pag, '[data-action="frete-pagar"][data-id="px-' + n1.id + '"]'); await pag.waitForTimeout(300);
  await pag.evaluate(() => { const x = document.querySelector('[data-action="frete-pagar-ok"]'); if (x) x.click(); });
  await pag.waitForTimeout(700);
  const f2 = (b.docs.get('fretes/px-' + n1.id) || {}).data || {};
  conf(!!f2.pagoEm && Number(f2.valor) === 1200, 'marcado como pago (R$ 1.200,00)');
  const depois = await pag.evaluate(() => Array.from(document.querySelectorAll('.frete-item')).map((x) => x.textContent.replace(/\s+/g, ' ')));
  conf(depois.length === 1 && /A pagar/.test(depois[0]) && /15 paletes/.test(depois[0]), 'na lista "a pagar e a confirmar" fica só a de 15 paletes, a pagar');
  await clicar(pag, '[data-action="fretes-abrir-mot"][data-id="m2"]'); await pag.waitForTimeout(500);
  const est = await pag.evaluate(() => Array.from(document.querySelectorAll('.frete-item')).map((x) => x.textContent.replace(/\s+/g, ' ')));
  conf(est.length === 1 && /A confirmar/.test(est[0]) && /16 paletes \(estimados pelos fardos: confira\)/.test(est[0]) && /R\$\s?1\.200,00/.test(est[0]), 'paletes estimados (lançamento antigo): a confirmar mesmo com 16 paletes: ' + (est[0] || '').slice(0, 200));
  await ctx.close();

  conf(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
