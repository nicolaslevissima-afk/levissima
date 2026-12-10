/* LEVÍSSIMA · teste: "Nas cargas, só estas marcas" (10/12/2026, acesso da recepção que digita as cargas).
 * Quem tem marcas escolhidas no perfil vê e lança nas cargas só os produtos delas (formulário, voz e nota fiscal);
 * um produto de outra marca que já estava na carga continua (pode ser editado). Sem marcas: todas.
 * O perfil tem as caixas das marcas; o acesso sugerido do cadastro já vem marcado para só criar a senha.
 * Rodar: python3 ferramentas/construir.py && node testes/cargas-marcas-e2e.js
 */
'use strict';
const fake = require('./banco-fake');
let ok = 0, falhou = 0;
function conf(c, m) { if (c) { ok++; console.log('  ✓ ' + m); } else { falhou++; console.log('  ✗ FALHOU: ' + m); } }
function doc(b, col, id, data) { b.docs.set(col + '/' + id, { colecao: col, id, data }); }
fake.USUARIOS.push(
  { senha: 'teste-recep', papel: 'equipe', nome: 'Recepção Teste', ref: 'escritorio:recep-t', modulos: ['abas', 'aba:cargas', 'inclui:cargas'], so_inclui: true },
  { senha: 'teste-todas', papel: 'equipe', nome: 'Todas Teste', ref: 'escritorio:todas-t', modulos: ['abas', 'aba:cargas'] }
);

(async () => {
  const amb = await fake.criar();
  const b = amb.banco.b;
  const agora = Date.now();
  const hoje = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10);
  doc(b, 'equipe', 'recep-t', { nome: 'Recepção Teste', area: 'Recepção', temPin: true, cargasMarcas: ['levissima', 'colina-azul'] });
  doc(b, 'equipe', 'todas-t', { nome: 'Todas Teste', temPin: true });
  doc(b, 'equipe', 'novo-t', { nome: 'Novo Teste', area: 'Recepção', cargasMarcas: ['levissima'], acessoSugerido: ['abas', 'aba:cargas', 'inclui:cargas'] });
  const P = [['padrao-05-510ml-natural', '510ml natural', 1], ['padrao-08-6l', '6L', 2], ['marca-colina-azul-510ml-natural', 'Colina Azul 510ml natural', 3],
    ['marca-betel-510ml-natural', 'Betel 510ml natural', 4], ['marca-casa-de-mae-6l', 'Casa de Mãe 6L', 5]];
  P.forEach(([id, nome, ordem]) => doc(b, 'produtos', id, { nome, unidade: 'fardos', unidadesPorPalete: 100, ordem }));
  doc(b, 'motoristas', 'm1', { nome: 'Motorista Teste' });
  doc(b, 'config', 'nf-produtos', { mapa: { 'B510': { produtoId: 'marca-betel-510ml-natural', fator: 1 }, 'L510': { produtoId: 'padrao-05-510ml-natural', fator: 1 } } });
  // carga antiga com um produto de outra marca (lançada por outra pessoa)
  doc(b, 'cargas', 'cOld', { status: 'aberta', motorista: 'Motorista Teste', data: hoje, hora: '05:00',
    clientes: [{ cliente: 'Mercado Antigo', destino: 'Campinas', itens: [
      { produtoId: 'marca-betel-510ml-natural', produtoNome: 'Betel 510ml natural', quantidade: 100, unidade: 'fardos', paletes: 1, chapatex: 1 },
      { produtoId: 'padrao-05-510ml-natural', produtoNome: '510ml natural', quantidade: 100, unidade: 'fardos', paletes: 1, chapatex: 1 }] }],
    totalPaletes: 2, totalChapatex: 2, criadoEm: new Date(agora - 5 * 3600e3).toISOString(), criadoPor: 'Outra Pessoa' });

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
    return { ctx, pag };
  }
  const nomesNoForm = (pag) => pag.evaluate(() => Array.from(document.querySelectorAll('#cg-clientes-list .pt-row .pt-txt')).map((e) => e.firstChild ? e.firstChild.textContent.trim() : ''));
  async function novaCarga(pag) {
    await pag.evaluate(() => { const t = document.querySelector('#admin-tabs [data-tab="cargas"]'); if (t) t.click(); });
    await pag.waitForTimeout(400);
    await pag.click('#btn-new-carga');
    await pag.waitForSelector('#carga-form', { state: 'visible', timeout: 5000 });
    await pag.waitForTimeout(300);
  }
  const fechar = (pag) => pag.evaluate(() => { const x = document.getElementById('btn-carga-cancel'); if (x) x.click(); });

  // ---------- recepção: Levíssima e Colina Azul ----------
  console.log('Recepção (Levíssima e Colina Azul):');
  let { ctx, pag } = await entrar('teste-recep');
  await novaCarga(pag);
  let nomes = await nomesNoForm(pag);
  conf(nomes.includes('510ml natural') && nomes.includes('6L') && nomes.includes('Colina Azul 510ml natural'), 'vê os produtos Levíssima e Colina Azul: ' + nomes.join(' | '));
  conf(!nomes.some((n) => /Betel|Casa de Mãe/.test(n)), 'não vê Betel nem Casa de Mãe');
  // voz (leitura simples, sem a IA no teste): um produto de outra marca não entra e avisa
  await pag.evaluate(() => { document.getElementById('cg-voz-painel').classList.remove('hidden'); document.getElementById('cg-voz-texto').value = 'Mercado Voz 100 fardos betel 510 ml natural 200 fardos 510 ml natural'; });
  await pag.click('#btn-cg-voz-montar');
  await pag.waitForTimeout(1200);
  const vozSt = (await pag.textContent('#cg-voz-status')) || '';
  nomes = await nomesNoForm(pag);
  conf(/1 cliente e 1 produto no formulário/.test(vozSt) && /Betel 510ml natural não entrou/.test(vozSt) && !nomes.some((n) => /Betel/.test(n)), 'voz: o Betel não entrou e o aviso aparece: ' + vozSt.trim().slice(0, 160));
  const qtd510 = await pag.evaluate(() => Array.from(document.querySelectorAll('#cg-clientes-list .pt-row.has-qtd .pt-txt')).map((e) => e.firstChild.textContent.trim()));
  conf(qtd510.length === 1 && qtd510[0] === '510ml natural', 'o 510ml natural entrou com quantidade: ' + qtd510.join(' | '));
  // nota fiscal com um item de outra marca: aparece (para tirar) e salvar é recusado
  const xml = '<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe35000000000000000000550010000012341000012345"><ide><nNF>1234</nNF><serie>1</serie><dhEmi>' + hoje + 'T08:00:00-03:00</dhEmi></ide>' +
    '<dest><CNPJ>00000000000191</CNPJ><xNome>Mercado Nota</xNome><enderDest><xMun>Campinas</xMun><UF>SP</UF></enderDest></dest>' +
    '<det nItem="1"><prod><cProd>B510</cProd><xProd>BETEL 510</xProd><uCom>FD</uCom><qCom>100</qCom></prod></det>' +
    '<det nItem="2"><prod><cProd>L510</cProd><xProd>LEVISSIMA 510</xProd><uCom>FD</uCom><qCom>100</qCom></prod></det></infNFe></NFe></nfeProc>';
  await pag.setInputFiles('#cg-nf-file', { name: 'nota-1234.xml', mimeType: 'text/xml', buffer: Buffer.from(xml) });
  await pag.waitForTimeout(1200);
  nomes = await nomesNoForm(pag);
  conf(nomes.some((n) => /Betel/.test(n)), 'nota fiscal: o Betel da nota aparece no formulário (para tirar)');
  await pag.selectOption('#cg-motorista', { label: 'Motorista Teste' }).catch(() => pag.fill('#cg-motorista', 'Motorista Teste').catch(() => {}));
  const antes = Array.from(b.docs.keys()).filter((k) => k.startsWith('cargas/')).length;
  await pag.click('#btn-carga-submit'); await pag.waitForTimeout(900);
  const errTxt = ((await pag.textContent('#carga-form-error')) || '').trim();
  const depois = Array.from(b.docs.keys()).filter((k) => k.startsWith('cargas/')).length;
  conf(/Seu acesso lança nas cargas só Levíssima, Colina Azul: tire Betel 510ml natural/.test(errTxt) && depois === antes, 'salvar com Betel é recusado: ' + errTxt.slice(0, 140));
  // tira o Betel e salva
  await pag.evaluate(() => {
    Array.from(document.querySelectorAll('#cg-clientes-list .pt-row')).forEach((row) => {
      if (/Betel/.test(row.textContent)) { const i = row.querySelector('input[type="number"]'); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } }
    });
  });
  await pag.waitForTimeout(300);
  await pag.click('#btn-carga-submit'); await pag.waitForTimeout(1200);
  const novas = Array.from(b.docs.values()).filter((d) => d.colecao === 'cargas' && d.id !== 'cOld');
  const itensNovos = novas.flatMap((d) => (d.data.clientes || []).flatMap((c) => c.itens || []));
  conf(novas.length === 1 && itensNovos.length > 0 && itensNovos.every((it) => !/betel/.test(it.produtoId)), 'sem o Betel, a carga é salva só com Levíssima: ' + itensNovos.map((it) => it.produtoNome + ' ' + it.quantidade).join(', ') + ' (erro: ' + ((await pag.textContent('#carga-form-error').catch(() => '')) || '').trim() + ')');
  await ctx.close();

  // ---------- quem não tem marcas: vê todas ----------
  console.log('Sem marcas no perfil:');
  ({ ctx, pag } = await entrar('teste-todas'));
  await novaCarga(pag);
  nomes = await nomesNoForm(pag);
  conf(nomes.some((n) => /Betel/.test(n)) && nomes.some((n) => /Casa de Mãe/.test(n)) && nomes.some((n) => /Bom Coração/.test(n)), 'vê todas as marcas (' + nomes.length + ' produtos)');
  await fechar(pag);
  await ctx.close();

  // ---------- senha mestre: perfil e acesso sugerido ----------
  console.log('Senha mestre (perfil):');
  ({ ctx, pag } = await entrar('teste-nicolas'));
  await pag.evaluate(() => { const t = document.querySelector('#admin-tabs [data-tab="cadastros"]'); if (t) t.click(); });
  await pag.waitForTimeout(600);
  await pag.evaluate(() => { const x = document.querySelector('#equipe-list [data-action="reset-membro"][data-id="recep-t"]'); if (x) x.click(); });
  await pag.waitForSelector('#f-equipe-cmarcas .f-equipe-cm', { timeout: 5000 });
  const marcadas = await pag.evaluate(() => Array.from(document.querySelectorAll('#f-equipe-cmarcas .f-equipe-cm:checked')).map((x) => x.value));
  const opcoes = await pag.evaluate(() => Array.from(document.querySelectorAll('#f-equipe-cmarcas .f-equipe-cm')).map((x) => x.value));
  conf(marcadas.join(',') === 'levissima,colina-azul' && opcoes[0] === 'levissima' && opcoes.length >= 7, 'perfil mostra as marcas e as escolhidas: ' + marcadas.join(', ') + ' de ' + opcoes.length);
  // troca: tira Colina Azul, põe Betel e salva
  await pag.evaluate(() => {
    document.querySelector('#f-equipe-cmarcas .f-equipe-cm[value="colina-azul"]').checked = false;
    document.querySelector('#f-equipe-cmarcas .f-equipe-cm[value="betel"]').checked = true;
  });
  await pag.evaluate(() => { const f = document.getElementById('equipe-form'); if (f && f.requestSubmit) f.requestSubmit(); else document.querySelector('#equipe-form [type="submit"]').click(); });
  await pag.waitForTimeout(1000);
  const salvo = (b.docs.get('equipe/recep-t') || {}).data || {};
  conf(JSON.stringify(salvo.cargasMarcas) === '["levissima","betel"]' && salvo.nome === 'Recepção Teste', 'salvou as marcas no perfil: ' + JSON.stringify(salvo.cargasMarcas));
  // cadastro novo sem acesso: o acesso sugerido já vem marcado (só Cargas, só inclui)
  await pag.evaluate(() => { const x = document.querySelector('#equipe-list [data-action="reset-membro"][data-id="novo-t"]'); if (x) x.click(); });
  await pag.waitForTimeout(1200);
  const ac = await pag.evaluate(() => ({
    abas: Array.from(document.querySelectorAll('#equipe-acesso-checks [data-acesso^="aba:"]:checked')).map((x) => x.dataset.acesso),
    nivel: (document.querySelector('#equipe-acesso-checks [data-acesso-nivel="cargas"]') || {}).value,
    visivel: !document.getElementById('equipe-acesso-set').classList.contains('hidden')
  }));
  conf(ac.visivel && ac.abas.join(',') === 'aba:cargas' && ac.nivel === 'inclui', 'cadastro sem acesso: já vem só Cargas e "Só inclui": ' + JSON.stringify(ac));
  await ctx.close();

  conf(erros.length === 0, 'sem erros na página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await amb.fechar();
  console.log('\n' + ok + ' ok, ' + falhou + ' falharam');
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
