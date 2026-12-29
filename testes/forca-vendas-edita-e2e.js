/* LEVÍSSIMA · teste: força de vendas, editar e excluir com motivo (29/12/2026).
 * Com a marca "Força de vendas: edita e exclui" (Cadastros › Equipe), a pessoa edita e exclui os clientes novos em
 * análise e os pedidos dos representantes, sempre com o motivo, mesmo com a aba Cargas "só inclui" ou "só visualiza".
 * As aprovações continuam valendo depois da edição. Aprovar (clientes novos: comercial, financeiro, reprovar; pedidos:
 * ok do financeiro) também vale com a aba Cargas "só inclui" ou "só visualiza". Sem a marca: sem editar/excluir.
 * Rodar: python3 ferramentas/construir.py && node testes/forca-vendas-edita-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-fvp', papel: 'equipe', nome: 'Pri Teste', ref: 'escritorio:fvp-t', modulos: ['abas', 'aba:cargas', 'inclui:cargas'] },
  { senha: 'teste-fvm', papel: 'equipe', nome: 'Ma Teste', ref: 'escritorio:fvm-t', modulos: ['abas', 'aba:cargas', 'ver:cargas'] },
  { senha: 'teste-fvx', papel: 'equipe', nome: 'Xis Teste', ref: 'escritorio:fvx-t', modulos: ['abas', 'aba:cargas', 'ver:cargas'] },
  { senha: 'teste-rep', papel: 'representante', nome: 'Representante Exemplo', ref: 'representante:rep-x', modulos: [] }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  const agora = Date.now(), hoje = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10);
  doc(b, 'equipe', 'fvp-t', { nome: 'Pri Teste', area: 'Financeiro', temPin: true, financeiro: true, aprovaCliente: true, fvEditaExclui: true });
  doc(b, 'equipe', 'fvm-t', { nome: 'Ma Teste', area: 'Financeiro', temPin: true, aprovaCliente: true, fvEditaExclui: true });
  doc(b, 'equipe', 'fvx-t', { nome: 'Xis Teste', area: 'Financeiro', temPin: true, financeiro: true });
  doc(b, 'equipe', 'outra-t', { nome: 'Outra Pessoa', area: 'Comercial', temPin: true, aprovaCliente: true });
  doc(b, 'produtos', 'p510', { nome: 'Água 510ml natural', unidade: 'fardos', unidadesPorPalete: 150, ordem: 1 });
  doc(b, 'motoristas', 'm1', { nome: 'Motorista Teste' });
  const okCom = { ok: true, por: 'Outra Pessoa', porId: 'outra-t', em: new Date(agora - 7200e3).toISOString() };
  const cn = (id, extra) => doc(b, 'clientes-novos', id, Object.assign({ status: 'analise', razao: 'Mercado Exemplo ' + id, documento: '00.000.000/0001-0' + id.slice(-1), cep: '12940-000', endereco: 'Rua Exemplo, 1', bairro: 'Centro', cidade: 'Atibaia', uf: 'SP', telefone: '(11) 0000-0000', contato: 'Comprador', representanteRef: 'representante:rep-x', representanteNome: 'Representante Exemplo', criadoEm: new Date(agora - 3600e3).toISOString() }, extra || {}));
  cn('cn1', { documento: '11.222.333/0001-81', comercial: okCom });
  cn('cn2');
  cn('cn3', { comercial: okCom });
  cn('cn4');
  cn('cn5');
  const carga = (id, extra) => doc(b, 'cargas', id, Object.assign({ status: 'aberta', motorista: '', data: hoje, hora: '',
    clientes: [{ cliente: 'Mercado Exemplo', destino: 'Campinas', itens: [{ produtoId: 'p510', produtoNome: 'Água 510ml natural', quantidade: 150, unidade: 'fardos', paletes: 1, chapatex: 1 }] }],
    totalPaletes: 1, totalChapatex: 1, criadoEm: new Date(agora - 5 * 3600e3).toISOString(),
    origem: 'representante', representanteRef: 'representante:rep-x', representanteNome: 'Representante Exemplo', financeiroOk: false, logisticaOk: false }, extra || {}));
  carga('p1', { financeiroOk: true, financeiroPor: 'Outra Pessoa', financeiroPorId: 'outra-t', financeiroEm: new Date(agora - 3600e3).toISOString() });
  carga('p2');
  carga('p3');
  carga('c9', { origem: '', representanteRef: '', representanteNome: '', motorista: 'Motorista Teste' });
  doc(b, 'registros', 'r2', { cargaId: 'p2', status: 'aguardando', cliente: 'Mercado Exemplo', criadoEm: new Date(agora - 3600e3).toISOString() });

  const erros = [];
  async function entrar(senha) {
    const ctx = await amb.contexto({ viewport: { width: 1200, height: 1000 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    const pag = await ctx.newPage();
    pag.on('pageerror', (e) => erros.push(senha + ': ' + String(e)));
    await pag.goto(amb.url + '/index.html');
    await pag.waitForSelector('#lock-login-form:not(.hidden)', { timeout: 15000 });
    await pag.fill('#login-senha', senha); await pag.click('#btn-login-submit'); await pag.waitForTimeout(2000);
    if (senha !== 'teste-rep') { await pag.evaluate(() => document.querySelector('#admin-tabs [data-tab="cargas"]').click()); await pag.waitForTimeout(600); }
    return { ctx, pag };
  }
  const d = (col, id) => (b.docs.get(col + '/' + id) || {}).data;
  const esperar = async (fn) => { for (let i = 0; i < 30 && !fn(); i++) await new Promise((r) => setTimeout(r, 150)); };
  const tem = (pag, sel) => pag.evaluate((s) => !!document.querySelector(s), sel);
  const clicar = (pag, sel) => pag.evaluate((s) => { const x = document.querySelector(s); if (x) x.click(); return !!x; }, sel);
  const erroForm = (pag) => pag.evaluate(() => { const e = document.getElementById('ger-form-error'); return e && !e.classList.contains('hidden') ? e.textContent : ''; });
  const abrirDetalhe = async (pag, id) => { await clicar(pag, '.carga-card[data-id="' + id + '"] .carga-card-head'); await pag.waitForTimeout(400); };

  // ---------- com a marca e a aba Cargas "só inclui" ----------
  console.log('Com a marca, aba Cargas "só inclui":');
  let { ctx, pag } = await entrar('teste-fvp');
  conf(await tem(pag, '#cn-painel [data-cn="editar"][data-id="cn1"]') && await tem(pag, '#cn-painel [data-cn="excluir"][data-id="cn1"]'), 'clientes novos: botões Editar e Excluir');
  // aprovar (financeiro) vale com a aba "só inclui"
  await clicar(pag, '#cn-painel [data-cn="ok-financeiro"][data-id="cn3"]');
  await esperar(() => (d('clientes-novos', 'cn3').financeiro || {}).ok);
  conf(d('clientes-novos', 'cn3').status === 'aprovado' && d('clientes-novos', 'cn3').financeiro.por === 'Pri', 'aprovação do financeiro gravada com a aba "só inclui" (cliente aprovado)');
  // editar: motivo obrigatório; o que mudou fica registrado; a aprovação continua
  await clicar(pag, '#cn-painel [data-cn="editar"][data-id="cn1"]'); await pag.waitForTimeout(300);
  conf(await pag.inputValue('#cn-razao') === 'Mercado Exemplo cn1' && await pag.inputValue('#cn-documento') === '11.222.333/0001-81', 'a edição abre com o cadastro preenchido');
  await pag.fill('#cn-telefone', '(11) 4444-5555');
  await pag.fill('#cn-razao', 'Mercado Exemplo Um Ltda');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(300);
  conf(/motivo/.test(await erroForm(pag)), 'sem o motivo: não salva');
  await pag.fill('#cn-motivo-ed', 'Razão social e telefone corrigidos');
  await pag.click('#btn-ger-submit');
  await esperar(() => (d('clientes-novos', 'cn1').edicoes || []).length);
  const c1 = d('clientes-novos', 'cn1'), ed = (c1.edicoes || [])[0] || {};
  conf(c1.razao === 'Mercado Exemplo Um Ltda' && c1.telefone === '(11) 4444-5555' && ed.motivo === 'Razão social e telefone corrigidos' && ed.por === 'Pri' && (ed.mudancas || []).length === 2 && ed.mudancas.some((x) => x.campo === 'Telefone' && x.de === '(11) 0000-0000' && x.para === '(11) 4444-5555'), 'edição gravada com o motivo, quem e o que mudou (de → para)');
  conf(c1.comercial && c1.comercial.ok && c1.status === 'analise', 'a aprovação do comercial continua valendo');
  await pag.waitForTimeout(300);
  conf(/Editado por Pri .*: Razão social e telefone corrigidos \(Razão social, Telefone\)/.test(await pag.textContent('#cn-painel')), 'o quadro mostra a edição');
  // pedido da força de vendas: editar com motivo, os oks continuam
  await abrirDetalhe(pag, 'p1');
  await clicar(pag, '[data-action="edit-carga"][data-id="p1"]'); await pag.waitForTimeout(400);
  conf(await pag.isVisible('#cg-fv-motivo'), 'pedido: a edição pede o motivo');
  await pag.fill('#cg-obs', 'Entregar pela manhã');
  await pag.click('#btn-carga-submit'); await pag.waitForTimeout(300);
  conf(/motivo/.test(await pag.textContent('#carga-form-error')), 'pedido sem o motivo: não salva');
  await pag.fill('#cg-fv-motivo', 'Cliente pediu entrega pela manhã');
  await pag.click('#btn-carga-submit');
  await esperar(() => (d('cargas', 'p1').edicoesFv || []).length);
  const p1 = d('cargas', 'p1');
  conf(p1.obs === 'Entregar pela manhã' && (p1.edicoesFv || [])[0] && p1.edicoesFv[0].motivo === 'Cliente pediu entrega pela manhã' && p1.edicoesFv[0].por === 'Pri' && p1.financeiroOk === true && p1.origem === 'representante', 'pedido editado com a aba "só inclui": motivo registrado, o ok do financeiro continua');
  await abrirDetalhe(pag, 'p1');
  conf(/Editado\s*Pri em .*: Cliente pediu entrega pela manhã/.test(await pag.textContent('#carga-detail-body, #carga-detail-sheet, body')), 'o detalhe do pedido mostra a edição');
  await pag.keyboard.press('Escape'); await pag.evaluate(() => { const x = document.getElementById('btn-close-carga-detail'); if (x) x.click(); }); await pag.waitForTimeout(200);
  // ok do financeiro no pedido, com a aba "só inclui"
  await abrirDetalhe(pag, 'p3');
  await clicar(pag, '[data-action="fin-ok"][data-id="p3"]');
  await esperar(() => d('cargas', 'p3').financeiroOk);
  conf(d('cargas', 'p3').financeiroOk === true && d('cargas', 'p3').financeiroPor === 'Pri', 'pedido: ok do financeiro gravado com a aba "só inclui"');
  await pag.evaluate(() => { const x = document.getElementById('btn-close-carga-detail'); if (x) x.click(); }); await pag.waitForTimeout(200);
  // excluir pedido com motivo: some, com as entregas pendentes
  await abrirDetalhe(pag, 'p2');
  await clicar(pag, '[data-action="delete-carga"][data-id="p2"]'); await pag.waitForTimeout(300);
  conf(await tem(pag, '#fv-motivo-ex'), 'pedido: excluir pede o motivo');
  await pag.click('#btn-ger-submit'); await pag.waitForTimeout(300);
  conf(/motivo/.test(await erroForm(pag)) && !!d('cargas', 'p2'), 'sem o motivo: não exclui');
  await pag.fill('#fv-motivo-ex', 'Pedido em duplicidade');
  await pag.click('#btn-ger-submit');
  await esperar(() => !d('cargas', 'p2'));
  conf(!d('cargas', 'p2') && !d('registros', 'r2'), 'pedido excluído (e a entrega pendente dele)');
  // carga que não é da força de vendas: a marca não libera
  await abrirDetalhe(pag, 'c9');
  await clicar(pag, '[data-action="delete-carga"][data-id="c9"]'); await pag.waitForTimeout(300);
  await clicar(pag, '[data-action="confirm-delete-carga"][data-id="c9"]'); await pag.waitForTimeout(800);
  conf(!!d('cargas', 'c9'), 'carga comum: a marca não libera excluir (continua o nível da aba)');
  await ctx.close();

  // ---------- com a marca e a aba Cargas "só visualiza" ----------
  console.log('Com a marca, aba Cargas "só visualiza":');
  ({ ctx, pag } = await entrar('teste-fvm'));
  await clicar(pag, '#cn-painel [data-cn="excluir"][data-id="cn2"]'); await pag.waitForTimeout(300);
  await pag.fill('#cn-motivo-ex', 'Cadastro em duplicidade');
  await pag.click('#btn-ger-submit');
  await esperar(() => d('clientes-novos', 'cn2').status === 'excluido');
  const c2 = d('clientes-novos', 'cn2');
  conf(c2.status === 'excluido' && c2.motivoExclusao === 'Cadastro em duplicidade' && c2.excluidoPor === 'Ma' && !!c2.excluidoEm, 'cliente novo excluído, com o motivo, quem e quando (fica registrado)');
  await pag.waitForTimeout(300);
  conf(!(await tem(pag, '#cn-painel [data-id="cn2"]')), 'sai da lista em análise');
  await clicar(pag, '#cn-painel [data-cn="ok-comercial"][data-id="cn4"]');
  await esperar(() => (d('clientes-novos', 'cn4').comercial || {}).ok);
  conf((d('clientes-novos', 'cn4').comercial || {}).por === 'Ma', 'aprovação do comercial gravada com a aba "só visualiza"');
  await ctx.close();

  // ---------- sem a marca ----------
  console.log('Sem a marca (aba Cargas "só visualiza"):');
  ({ ctx, pag } = await entrar('teste-fvx'));
  conf(!(await tem(pag, '#cn-painel [data-cn="editar"]')) && !(await tem(pag, '#cn-painel [data-cn="excluir"]')), 'sem Editar e Excluir nos clientes novos');
  await clicar(pag, '#cn-painel [data-cn="ok-financeiro"][data-id="cn4"]');
  await esperar(() => (d('clientes-novos', 'cn4').financeiro || {}).ok);
  conf(d('clientes-novos', 'cn4').status === 'aprovado', 'quem aprova aprova mesmo com a aba "só visualiza" (cliente aprovado)');
  await clicar(pag, '#cn-painel [data-cn="reprovar"][data-id="cn5"]'); await pag.waitForTimeout(300);
  await pag.fill('#cn-motivo', 'Restrição no CNPJ');
  await pag.click('#btn-ger-submit');
  await esperar(() => d('clientes-novos', 'cn5').status === 'reprovado');
  conf(d('clientes-novos', 'cn5').status === 'reprovado', 'reprovar também vale para quem aprova');
  await abrirDetalhe(pag, 'p1');
  await clicar(pag, '[data-action="edit-carga"][data-id="p1"]'); await pag.waitForTimeout(400);
  conf(!(await pag.isVisible('#cg-fv-motivo')), 'sem a marca: a edição do pedido não tem o motivo (e o nível da aba vale)');
  await ctx.close();

  // ---------- o representante vê a exclusão ----------
  console.log('Representante:');
  ({ ctx, pag } = await entrar('teste-rep'));
  conf(/Excluído pelo escritório: Cadastro em duplicidade/.test(await pag.textContent('#rep-clientes')), 'vê o cadastro excluído com o motivo');
  await ctx.close();

  conf(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
