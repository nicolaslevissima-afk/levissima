/* LEVÍSSIMA · teste: "Cadastra motoristas e transportadoras" (16/12/2026).
 * Quem tem a marca no perfil vê na aba Cargas o botão "Motoristas e transportadoras": inclui e edita motoristas e
 * transportadoras (sem o campo da senha do motorista e sem excluir), mesmo com a aba Cargas só para ver.
 * Sem a marca, o botão não aparece. A senha mestre marca no perfil.
 * Rodar: python3 ferramentas/construir.py && node testes/cadastra-motoristas-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-cad', papel: 'equipe', nome: 'Cadastra Teste', ref: 'escritorio:cad-t', modulos: ['abas', 'aba:cargas', 'aba:fretes'] },
  { senha: 'teste-cadver', papel: 'equipe', nome: 'Cadastra Ver', ref: 'escritorio:cadver-t', modulos: ['abas', 'aba:cargas', 'ver:cargas'], so_ver: true },
  { senha: 'teste-semcad', papel: 'equipe', nome: 'Sem Cadastro', ref: 'escritorio:semcad-t', modulos: ['abas', 'aba:cargas'] }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  doc(b, 'equipe', 'cad-t', { nome: 'Cadastra Teste', temPin: true, cadastraMotoristas: true });
  doc(b, 'equipe', 'cadver-t', { nome: 'Cadastra Ver', temPin: true, cadastraMotoristas: true });
  doc(b, 'equipe', 'semcad-t', { nome: 'Sem Cadastro', temPin: true });
  doc(b, 'motoristas', 'm1', { nome: 'Motorista Antigo', telefone: '(19) 90000-0001', veiculoTipo: 'truck', capacidadePaletes: 16 });
  doc(b, 'transportadoras', 'tr-exemplo', { nome: 'Transportadora Exemplo', dono: 'Dono Exemplo' });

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
    await pag.evaluate(() => { const t = document.querySelector('#admin-tabs [data-tab="cargas"]'); if (t) t.click(); });
    await pag.waitForTimeout(500);
    return { ctx, pag };
  }
  const botaoVisivel = (pag) => pag.evaluate(() => { const x = document.getElementById('btn-cargas-motoristas'); return !!x && !x.classList.contains('hidden') && x.offsetParent !== null; });
  const lista = (pag) => pag.textContent('#ger-form-body');
  async function abrirLista(pag) { await pag.click('#btn-cargas-motoristas'); await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)'); await pag.waitForTimeout(200); }
  const motPorNome = (nome) => Array.from(b.docs.values()).find((d) => d.colecao === 'motoristas' && d.data.nome === nome);

  // ---------- com a marca ----------
  console.log('Com a marca (Cargas edita, tem Fretes):');
  let { ctx, pag } = await entrar('teste-cad');
  conf(await botaoVisivel(pag), 'o botão "Motoristas e transportadoras" aparece na aba Cargas');
  await abrirLista(pag);
  let txt = await lista(pag);
  conf(/Transportadora Exemplo/.test(txt) && /Motorista Antigo/.test(txt) && /Truck/i.test(txt), 'a lista mostra a transportadora e os motoristas');
  conf(!(await pag.$('#ger-form-body [data-ger*="remov"], #ger-form-body .danger')), 'sem botão de excluir');
  // novo motorista
  await pag.click('#ger-form-body [data-ger="mot-novo"]');
  await pag.waitForSelector('#driver-sheet-overlay:not(.hidden)');
  conf(!(await pag.isVisible('#f-driver-senha')) && await pag.isVisible('#driver-senha-mestre') && await pag.isVisible('#f-driver-transp'), 'formulário sem a senha do motorista (aviso da senha mestre) e com a transportadora');
  await pag.fill('#f-driver-nome', 'Motorista Novo Teste');
  await pag.fill('#f-driver-tel', '19900000002');
  await pag.selectOption('#f-driver-veiculo', 'carreta').catch(() => {});
  await pag.fill('#f-driver-cap', '30');
  await pag.selectOption('#f-driver-transp', 'tr-exemplo');
  await pag.click('#driver-form button[type="submit"]');
  await pag.waitForTimeout(900);
  let mn = motPorNome('Motorista Novo Teste');
  conf(mn && mn.data.capacidadePaletes === 30 && mn.data.transportadoraId === 'tr-exemplo' && /90000-0002/.test(mn.data.telefone || ''), 'motorista novo gravado (30 paletes, na transportadora): ' + JSON.stringify(mn && mn.data));
  conf(!b.log.some((l) => l.acesso), 'nenhuma senha de motorista foi criada');
  await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)', { timeout: 3000 }).catch(() => {});
  conf(/Motorista Novo Teste/.test(await lista(pag)), 'depois de salvar, volta para a lista com o motorista novo');
  // editar o antigo: liga à transportadora
  await pag.click('#ger-form-body [data-ger="mot-editar"][data-id="m1"]');
  await pag.waitForSelector('#driver-sheet-overlay:not(.hidden)');
  conf(/Editar — Motorista Antigo/.test(await pag.textContent('#driver-sheet-title')), 'edita o motorista antigo');
  await pag.fill('#f-driver-cap', '18');
  await pag.click('#driver-form button[type="submit"]');
  await pag.waitForTimeout(900);
  conf(b.docs.get('motoristas/m1').data.capacidadePaletes === 18 && b.docs.get('motoristas/m1').data.nome === 'Motorista Antigo', 'editou a capacidade (18 paletes)');
  // nova transportadora
  await pag.waitForSelector('#ger-sheet-overlay:not(.hidden)', { timeout: 3000 }).catch(() => {});
  await pag.click('#ger-form-body [data-ger="tp-novo"]');
  await pag.waitForSelector('#tp-nome');
  await pag.fill('#tp-nome', 'Transportadora Nova Teste');
  await pag.fill('#tp-dono', 'Responsável Teste');
  await pag.click('#btn-ger-submit');
  await pag.waitForTimeout(900);
  const tn = Array.from(b.docs.values()).find((d) => d.colecao === 'transportadoras' && d.data.nome === 'Transportadora Nova Teste');
  conf(!!tn && tn.data.dono === 'Responsável Teste', 'transportadora nova gravada');
  await pag.waitForTimeout(300);
  conf(/Transportadora Nova Teste/.test(await lista(pag)), 'e volta para a lista com ela');
  await pag.evaluate(() => { const x = document.getElementById('btn-ger-cancel') || document.querySelector('#ger-sheet-overlay [data-ger-fechar], #ger-sheet-overlay .icon-btn'); if (x) x.click(); });
  await pag.waitForTimeout(300);
  // atalho "+ Novo motorista" dentro do formulário da carga
  await pag.click('#btn-new-carga');
  await pag.waitForSelector('#carga-form', { state: 'visible' });
  await pag.waitForTimeout(300);
  conf(await pag.isVisible('#btn-cg-mot-novo'), 'no formulário da carga aparece "+ Novo motorista"');
  await pag.check('#cg-retira'); await pag.waitForTimeout(100);
  conf(!(await pag.isVisible('#btn-cg-mot-novo')), 'com "caminhão do cliente" o atalho some');
  await pag.uncheck('#cg-retira'); await pag.waitForTimeout(100);
  await pag.click('#btn-cg-mot-novo');
  await pag.waitForSelector('#driver-sheet-overlay:not(.hidden)');
  const naFrente = await pag.evaluate(() => { const r = document.getElementById('f-driver-nome').getBoundingClientRect(); const el = document.elementFromPoint(r.left + 10, r.top + r.height / 2); return !!el && !!el.closest('#driver-sheet-overlay'); });
  conf(naFrente, 'o cadastro do motorista abre na frente da carga');
  await pag.fill('#f-driver-nome', 'Motorista Da Carga Teste');
  await pag.click('#driver-form button[type="submit"]');
  await pag.waitForTimeout(900);
  const escolhido = await pag.evaluate(() => document.getElementById('cg-motorista').value);
  conf(!!motPorNome('Motorista Da Carga Teste') && escolhido === 'Motorista Da Carga Teste' && await pag.isVisible('#carga-form'), 'motorista cadastrado e já escolhido na carga, que continua aberta (' + escolhido + ')');
  conf(!(await pag.isVisible('#ger-sheet-overlay')), 'não abre a lista de motoristas por cima da carga');
  await ctx.close();

  // ---------- com a marca e a aba Cargas só para ver ----------
  console.log('Com a marca e Cargas "só vê":');
  ({ ctx, pag } = await entrar('teste-cadver'));
  conf(await botaoVisivel(pag), 'o botão aparece');
  await abrirLista(pag);
  await pag.click('#ger-form-body [data-ger="mot-novo"]');
  await pag.waitForSelector('#driver-sheet-overlay:not(.hidden)');
  await pag.fill('#f-driver-nome', 'Motorista Ver Teste');
  await pag.click('#driver-form button[type="submit"]');
  await pag.waitForTimeout(900);
  conf(!!motPorNome('Motorista Ver Teste'), 'inclui o motorista mesmo com Cargas só para ver');
  await ctx.close();

  // ---------- sem a marca ----------
  console.log('Sem a marca:');
  ({ ctx, pag } = await entrar('teste-semcad'));
  conf(!(await botaoVisivel(pag)), 'o botão não aparece');
  await pag.click('#btn-new-carga');
  await pag.waitForSelector('#carga-form', { state: 'visible' });
  await pag.waitForTimeout(300);
  conf(!(await pag.isVisible('#btn-cg-mot-novo')), 'sem a marca: o formulário da carga não tem "+ Novo motorista"');
  await ctx.close();

  // ---------- senha mestre: a marca no perfil ----------
  console.log('Senha mestre:');
  ({ ctx, pag } = await entrar('teste-nicolas'));
  conf(!(await botaoVisivel(pag)), 'a senha mestre usa Cadastros (sem o botão na aba Cargas)');
  await pag.click('#btn-new-carga');
  await pag.waitForSelector('#carga-form', { state: 'visible' });
  await pag.waitForTimeout(300);
  conf(await pag.isVisible('#btn-cg-mot-novo'), 'senha mestre: o formulário da carga tem "+ Novo motorista"');
  await pag.evaluate(() => { const x = document.getElementById('btn-carga-cancel'); if (x) x.click(); });
  await pag.waitForTimeout(300);
  await pag.evaluate(() => { const t = document.querySelector('#admin-tabs [data-tab="cadastros"]'); if (t) t.click(); });
  await pag.waitForTimeout(500);
  await pag.evaluate(() => { const x = document.querySelector('#equipe-list [data-action="reset-membro"][data-id="semcad-t"]'); if (x) x.click(); });
  await pag.waitForSelector('#f-equipe-cad-mot', { state: 'attached', timeout: 5000 });
  conf(!(await pag.isChecked('#f-equipe-cad-mot')), 'perfil sem a marca');
  await pag.evaluate(() => { document.getElementById('f-equipe-cad-mot').checked = true; const f = document.getElementById('equipe-form'); if (f.requestSubmit) f.requestSubmit(); });
  await pag.waitForTimeout(1000);
  conf((b.docs.get('equipe/semcad-t').data || {}).cadastraMotoristas === true, 'a senha mestre marcou "Cadastra motoristas e transportadoras"');
  await ctx.close();

  conf(erros.length === 0, 'sem erros na página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
