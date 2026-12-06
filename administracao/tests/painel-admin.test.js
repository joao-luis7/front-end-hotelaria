'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.resolve(__dirname, '..', '..');

function carregarScriptNoContexto(caminhoRelativo, contexto) {
    const codigo = fs.readFileSync(path.join(RAIZ, caminhoRelativo), 'utf8');
    vm.runInContext(codigo, contexto, { filename: caminhoRelativo });
}

function clonar(valor) {
    return JSON.parse(JSON.stringify(valor));
}

function criarElementoMock(id = '', tagName = 'DIV') {
    const ouvintes = new Map();
    const classes = new Set();
    const atributos = new Map();
    let texto = '';
    let html = '';

    const elemento = {
        id,
        tagName: tagName.toUpperCase(),
        value: '',
        disabled: false,
        hidden: false,
        dataset: {},
        style: {},
        classList: {
            add: (...nomes) => nomes.forEach(n => classes.add(n)),
            remove: (...nomes) => nomes.forEach(n => classes.delete(n)),
            toggle: (nome, forca) => {
                if (forca === undefined) {
                    if (classes.has(nome)) {
                        classes.delete(nome);
                        return false;
                    }
                    classes.add(nome);
                    return true;
                }
                if (forca) classes.add(nome);
                else classes.delete(nome);
                return Boolean(forca);
            },
            contains: nome => classes.has(nome)
        },
        setAttribute: (chave, valor) => {
            atributos.set(chave, String(valor));
        },
        getAttribute: chave => atributos.get(chave) ?? null,
        addEventListener: (tipo, fn) => {
            if (!ouvintes.has(tipo)) ouvintes.set(tipo, []);
            ouvintes.get(tipo).push(fn);
        },
        dispatchEvent: async (evento) => {
            const lista = ouvintes.get(evento.type) || [];
            for (const fn of lista) {
                await fn(evento);
            }
        },
        get textContent() {
            return texto;
        },
        set textContent(valor) {
            texto = String(valor ?? '');
        },
        get innerHTML() {
            return html;
        },
        set innerHTML(valor) {
            html = String(valor ?? '');
        }
    };

    return elemento;
}

function criarContextoAdminService({ perfil = 'Dono', apiClient = {} } = {}) {
    const chamadas = [];
    const windowMock = {
        apiClient: {
            get: async (rota) => {
                chamadas.push({ metodo: 'GET', rota });
                if (typeof apiClient.get === 'function') {
                    return apiClient.get(rota);
                }
                return {};
            }
        },
        sessaoUsuario: {
            obterPerfil: () => perfil,
            obter: () => ({ id: 1, nome: 'Ricardo Almeida', perfil })
        }
    };

    const contexto = vm.createContext({
        window: windowMock,
        Intl,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        Date,
        Error,
        Math,
        Promise,
        encodeURIComponent
    });

    carregarScriptNoContexto('administracao/assets/js/admin-service.js', contexto);
    return { service: windowMock.adminService, chamadas, windowMock };
}

function criarContextoPainelAdmin({ apiGet, nomeUsuario = 'Ricardo Almeida', perfil = 'Dono' } = {}) {
    const chamadas = [];
    let impressoes = 0;

    const elementos = new Map();
    const registrar = (id, tag = 'DIV', dataset = {}) => {
        const el = criarElementoMock(id, tag);
        el.dataset = dataset;
        elementos.set(id, el);
        return el;
    };

    registrar('pa-impressao-periodo', 'SPAN');
    registrar('pa-impressao-emissao', 'SPAN');
    registrar('pa-impressao-responsavel', 'SPAN');
    registrar('pa-btn-imprimir', 'BUTTON');
    registrar('pa-form-periodo', 'FORM');
    registrar('pa-input-inicio', 'INPUT');
    registrar('pa-input-fim', 'INPUT');
    registrar('pa-btn-filtrar', 'BUTTON');
    registrar('pa-feedback-topo', 'DIV');
    registrar('pa-painel-dashboard', 'DIV');
    registrar('pa-painel-relatorio', 'DIV');

    const tabDashboard = registrar('pa-tab-dashboard', 'BUTTON', { aba: 'dashboard' });
    tabDashboard.classList.add('ativa');
    const tabRelatorio = registrar('pa-tab-relatorio', 'BUTTON', { aba: 'relatorio' });

    const btn7 = registrar('atalho-7', 'BUTTON', { atalho: '7-dias' });
    const btn30 = registrar('atalho-30', 'BUTTON', { atalho: '30-dias' });
    const btnMes = registrar('atalho-mes', 'BUTTON', { atalho: 'mes-atual' });
    btnMes.classList.add('ativo');

    const botoesAtalho = [btn7, btn30, btnMes];
    const abas = [tabDashboard, tabRelatorio];

    // Mapeia botões dinâmicos criados via innerHTML (tentar novamente / fechar alerta)
    const documentMock = {
        getElementById: (id) => {
            if (elementos.has(id)) return elementos.get(id);
            const painelDash = elementos.get('pa-painel-dashboard').innerHTML;
            const painelRel = elementos.get('pa-painel-relatorio').innerHTML;
            const feedback = elementos.get('pa-feedback-topo').innerHTML;
            if (painelDash.includes(`id="${id}"`) || painelRel.includes(`id="${id}"`) || feedback.includes(`id="${id}"`)) {
                return registrar(id, 'BUTTON');
            }
            return null;
        },
        querySelectorAll: (seletor) => {
            if (seletor === '.pa-btn-atalho[data-atalho]') return botoesAtalho;
            if (seletor === '.pa-aba[data-aba]') return abas;
            return [];
        }
    };

    const windowMock = {
        apiClient: {
            get: async (rota) => {
                chamadas.push(rota);
                if (typeof apiGet === 'function') {
                    return await apiGet(rota, chamadas.length);
                }
                return {};
            }
        },
        sessaoUsuario: {
            obterPerfil: () => perfil,
            obter: () => ({ id: 1, nome: nomeUsuario, perfil })
        },
        print: () => {
            impressoes += 1;
        }
    };

    const contexto = vm.createContext({
        window: windowMock,
        document: documentMock,
        Intl,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        Date,
        Error,
        Math,
        Promise,
        encodeURIComponent
    });

    carregarScriptNoContexto('administracao/assets/js/admin-service.js', contexto);
    carregarScriptNoContexto('administracao/assets/js/painel-admin.js', contexto);

    return {
        painel: windowMock.painelAdmin,
        service: windowMock.adminService,
        elementos,
        chamadas,
        obterImpressoes: () => impressoes,
        botoesAtalho,
        abas
    };
}

function aguardarMicrotasks() {
    return new Promise(resolve => setImmediate(resolve));
}

const DASHBOARD_EXEMPLO = {
    taxaOcupacaoPercentual: 66.67,
    totalQuartos: 12,
    quartosLivres: 3,
    quartosOcupados: 8,
    quartosManutencao: 1,
    checkInsNoPeriodo: 15,
    checkOutsNoPeriodo: 11,
    receitaDiarias: 5400.00,
    receitaConsumos: 890.50,
    faturamentoTotal: 6290.50
};

const RELATORIO_EXEMPLO = {
    dataInicio: '2026-12-01',
    dataFim: '2026-12-14',
    faturamentoTotal: 6290.50,
    totaisPorFormaPagamento: [
        { formaPagamento: 'PIX', valorTotal: 3100.00 },
        { formaPagamento: 'CARTAO', valorTotal: 2690.50 },
        { formaPagamento: 'DINHEIRO', valorTotal: 500.00 }
    ],
    itensMaisConsumidos: [
        {
            nomeProduto: 'Água Mineral sem Gás 500ml',
            categoria: 'FRIGOBAR',
            quantidadeTotal: 42,
            receitaGerada: 273.00
        }
    ]
};

test('admin-service: expõe constantes congeladas, rótulos e verificação de perfil Dono', () => {
    const { service } = criarContextoAdminService({ perfil: 'Dono' });
    assert.equal(Object.isFrozen(service.FORMAS_PAGAMENTO), true);
    assert.equal(Object.isFrozen(service.CATEGORIAS_PRODUTO), true);
    assert.equal(service.rotularFormaPagamento('PIX'), 'Pix');
    assert.equal(service.rotularFormaPagamento('CARTAO'), 'Cartão');
    assert.equal(service.rotularCategoria('FRIGOBAR'), 'Frigobar');
    assert.equal(service.ehPerfilDono(), true);

    const recep = criarContextoAdminService({ perfil: 'Recepcionista' });
    assert.equal(recep.service.ehPerfilDono(), false);
});

test('admin-service: calcula períodos locais e valida intervalos corretamente', () => {
    const { service } = criarContextoAdminService();
    const referencia = new Date(2026, 11, 14, 23, 30, 0);

    const mesAtual = clonar(service.obterPeriodoMesAtual(referencia));
    assert.deepEqual(mesAtual, { inicio: '2026-12-01', fim: '2026-12-14' });

    const seteDias = clonar(service.obterPeriodoUltimosDias(7, referencia));
    assert.deepEqual(seteDias, { inicio: '2026-12-08', fim: '2026-12-14' });

    const trintaDias = clonar(service.obterPeriodoUltimosDias(30, referencia));
    assert.deepEqual(trintaDias, { inicio: '2026-11-15', fim: '2026-12-14' });

    assert.equal(service.validarPeriodo('2026-12-01', '2026-12-14').valido, true);
    assert.equal(service.validarPeriodo('2026-12-15', '2026-12-14').valido, false);
    assert.equal(service.validarPeriodo('2026-02-31', '2026-12-14').valido, false);
    assert.equal(service.validarPeriodo('', '2026-12-14').valido, false);
});

test('admin-service: formata moeda, percentuais, datas, escape XSS e normalização de pagamentos', () => {
    const { service } = criarContextoAdminService();

    assert.match(service.formatarMoeda(6290.5), /6\.290,50/);
    assert.equal(service.formatarPercentual(66.67), '66,67%');
    assert.equal(service.formatarDataBr('2026-12-01'), '01/12/2026');
    assert.equal(service.calcularPercentual(50, 0), 0);
    assert.equal(service.calcularPercentual(150, 100), 100);
    assert.equal(service.escaparHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

    assert.deepEqual(clonar(service.normalizarTotaisPagamento([])), []);

    const normalizado = clonar(service.normalizarTotaisPagamento([
        { formaPagamento: 'DINHEIRO', valorTotal: 500 },
        { formaPagamento: 'PIX', valorTotal: 3100 }
    ]));
    assert.deepEqual(normalizado, [
        { formaPagamento: 'PIX', valorTotal: 3100 },
        { formaPagamento: 'DINHEIRO', valorTotal: 500 },
        { formaPagamento: 'CARTAO', valorTotal: 0 }
    ]);
});

test('admin-service: carrega dashboard e relatório em paralelo via apiClient e tolera falha parcial', async () => {
    const { service, chamadas } = criarContextoAdminService({
        apiClient: {
            get: async (rota) => {
                if (rota.startsWith('/admin/dashboard')) return DASHBOARD_EXEMPLO;
                throw new Error('Falha no relatório');
            }
        }
    });

    const resultado = await service.carregarDadosConsolidados('2026-12-01', '2026-12-14');

    assert.equal(chamadas.length, 2);
    assert.equal(chamadas[0].rota, '/admin/dashboard?inicio=2026-12-01&fim=2026-12-14');
    assert.equal(chamadas[1].rota, '/admin/relatorio-financeiro?inicio=2026-12-01&fim=2026-12-14');
    assert.equal(resultado.dashboard.faturamentoTotal, 6290.5);
    assert.equal(resultado.erroDashboard, null);
    assert.equal(resultado.relatorio, null);
    assert.equal(resultado.erroRelatorio, 'Falha no relatório');
});

test('painel-admin: renderiza KPIs, distribuição de quartos, tabelas, abas e impressão', async () => {
    const ctx = criarContextoPainelAdmin({
        apiGet: async (rota) => {
            if (rota.startsWith('/admin/dashboard')) return DASHBOARD_EXEMPLO;
            return RELATORIO_EXEMPLO;
        }
    });

    ctx.painel.renderizar();
    await aguardarMicrotasks();

    assert.equal(ctx.chamadas.length, 2);
    assert.equal(ctx.elementos.get('pa-btn-imprimir').disabled, false);

    const htmlDash = ctx.elementos.get('pa-painel-dashboard').innerHTML;
    assert.match(htmlDash, /66,67%/);
    assert.match(htmlDash, /6\.290,50/);
    assert.match(htmlDash, /5\.400,00/);
    assert.match(htmlDash, /890,50/);
    assert.match(htmlDash, /15/);
    assert.match(htmlDash, /11/);

    const htmlRel = ctx.elementos.get('pa-painel-relatorio').innerHTML;
    assert.match(htmlRel, /Pix/);
    assert.match(htmlRel, /Cartão/);
    assert.match(htmlRel, /Dinheiro/);
    assert.match(htmlRel, /Água Mineral sem Gás 500ml/);

    // Alternância de abas
    assert.equal(ctx.elementos.get('pa-painel-dashboard').hidden, false);
    assert.equal(ctx.elementos.get('pa-painel-relatorio').hidden, true);
    ctx.painel.selecionarAba('relatorio');
    assert.equal(ctx.elementos.get('pa-painel-dashboard').hidden, true);
    assert.equal(ctx.elementos.get('pa-painel-relatorio').hidden, false);
    assert.equal(ctx.elementos.get('pa-tab-relatorio').getAttribute('aria-selected'), 'true');

    // Impressão
    ctx.painel.imprimirRelatorio();
    assert.equal(ctx.obterImpressoes(), 1);
    assert.equal(ctx.elementos.get('pa-impressao-responsavel').textContent, 'Ricardo Almeida');
    assert.notEqual(ctx.elementos.get('pa-impressao-periodo').textContent, '-');
});

test('painel-admin: valida período inválido no formulário e aplica atalhos rápidos', async () => {
    const ctx = criarContextoPainelAdmin({
        apiGet: async (rota) => (rota.startsWith('/admin/dashboard') ? DASHBOARD_EXEMPLO : RELATORIO_EXEMPLO)
    });

    ctx.painel.renderizar();
    await aguardarMicrotasks();
    const chamadasIniciais = ctx.chamadas.length;

    // Intervalo inválido: início > fim
    ctx.elementos.get('pa-input-inicio').value = '2026-12-20';
    ctx.elementos.get('pa-input-fim').value = '2026-12-01';
    await ctx.elementos.get('pa-form-periodo').dispatchEvent({
        type: 'submit',
        preventDefault: () => {}
    });

    assert.equal(ctx.chamadas.length, chamadasIniciais);
    assert.match(ctx.elementos.get('pa-feedback-topo').innerHTML, /não pode ser posterior/);

    // Atalho 7 dias
    ctx.painel.aplicarAtalho('7-dias');
    await aguardarMicrotasks();
    assert.equal(ctx.chamadas.length, chamadasIniciais + 2);
    assert.equal(ctx.botoesAtalho[0].classList.contains('ativo'), true);
    assert.equal(ctx.botoesAtalho[2].classList.contains('ativo'), false);
});

test('painel-admin: protege contra race condition descartando resposta antiga', async () => {
    let resolverPrimeira;
    const primeiraPromessa = new Promise(resolve => {
        resolverPrimeira = resolve;
    });

    let lote = 0;
    const ctx = criarContextoPainelAdmin({
        apiGet: async (rota) => {
            if (rota.startsWith('/admin/dashboard')) lote += 1;
            if (lote === 1) {
                await primeiraPromessa;
                return { ...DASHBOARD_EXEMPLO, faturamentoTotal: 111.11 };
            }
            return rota.startsWith('/admin/dashboard')
                ? { ...DASHBOARD_EXEMPLO, faturamentoTotal: 9999.99 }
                : { ...RELATORIO_EXEMPLO, faturamentoTotal: 9999.99 };
        }
    });

    ctx.painel.renderizar();
    ctx.painel.aplicarAtalho('7-dias');
    await aguardarMicrotasks();

    resolverPrimeira();
    await aguardarMicrotasks();

    const htmlDash = ctx.elementos.get('pa-painel-dashboard').innerHTML;
    assert.match(htmlDash, /9\.999,99/);
    assert.doesNotMatch(htmlDash, /111,11/);
});

test('painel-admin: preserva período exibido na impressão ao submeter intervalo inválido', async () => {
    const ctx = criarContextoPainelAdmin();
    ctx.painel.renderizar();
    await aguardarMicrotasks();

    const inputInicio = ctx.elementos.get('pa-input-inicio');
    const inputFim = ctx.elementos.get('pa-input-fim');
    const periodoValidoInicio = inputInicio.value;
    const periodoValidoFim = inputFim.value;

    inputInicio.value = '2026-12-20';
    inputFim.value = '2026-12-10';
    await ctx.elementos.get('pa-form-periodo').dispatchEvent({ type: 'submit', preventDefault() {} });

    assert.match(ctx.elementos.get('pa-feedback-topo').innerHTML, /posterior/);
    ctx.painel.imprimirRelatorio();
    assert.equal(
        ctx.elementos.get('pa-impressao-periodo').textContent,
        `${ctx.service.formatarDataBr(periodoValidoInicio)} a ${ctx.service.formatarDataBr(periodoValidoFim)}`
    );
});

test('painel-admin: trata empty states, zero quartos, erro da API e escape XSS', async () => {
    const ctx = criarContextoPainelAdmin({
        apiGet: async (rota) => {
            if (rota.startsWith('/admin/dashboard')) {
                return {
                    taxaOcupacaoPercentual: 0,
                    totalQuartos: 0,
                    quartosLivres: 0,
                    quartosOcupados: 0,
                    quartosManutencao: 0,
                    checkInsNoPeriodo: 0,
                    checkOutsNoPeriodo: 0,
                    receitaDiarias: 0,
                    receitaConsumos: 0,
                    faturamentoTotal: 0
                };
            }
            return {
                dataInicio: '2026-12-01',
                dataFim: '2026-12-14',
                faturamentoTotal: 0,
                totaisPorFormaPagamento: [],
                itensMaisConsumidos: []
            };
        }
    });

    ctx.painel.renderizar();
    await aguardarMicrotasks();

    const htmlDash = ctx.elementos.get('pa-painel-dashboard').innerHTML;
    assert.match(htmlDash, /Nenhum quarto cadastrado no sistema/);
    assert.doesNotMatch(htmlDash, /NaN/);

    const htmlRel = ctx.elementos.get('pa-painel-relatorio').innerHTML;
    assert.match(htmlRel, /Nenhum pagamento registrado no período selecionado/);
    assert.match(htmlRel, /Nenhum item consumido no período selecionado/);

    const ctxErro = criarContextoPainelAdmin({
        apiGet: async (rota) => {
            if (rota.startsWith('/admin/dashboard')) {
                throw new Error('Falha de rede no dashboard');
            }
            return {
                ...RELATORIO_EXEMPLO,
                itensMaisConsumidos: [
                    {
                        nomeProduto: '<img src=x onerror=alert(1)>',
                        categoria: 'FRIGOBAR',
                        quantidadeTotal: 1,
                        receitaGerada: 10
                    }
                ]
            };
        }
    });

    ctxErro.painel.renderizar();
    await aguardarMicrotasks();

    const htmlErroDash = ctxErro.elementos.get('pa-painel-dashboard').innerHTML;
    assert.match(htmlErroDash, /Erro ao carregar o dashboard/);
    assert.match(htmlErroDash, /Falha de rede no dashboard/);
    assert.ok(ctxErro.elementos.get('pa-btn-tentar-dashboard'));

    const htmlXssRel = ctxErro.elementos.get('pa-painel-relatorio').innerHTML;
    assert.match(htmlXssRel, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(htmlXssRel, /<img src=x/);
});

test('painel-admin: bloqueia renderizar e carregarDados para perfil não-Dono e diferencia resposta nula de loading', async () => {
    const ctxRecep = criarContextoPainelAdmin({
        perfil: 'Recepcionista',
        apiGet: async () => DASHBOARD_EXEMPLO
    });

    ctxRecep.painel.renderizar();
    await ctxRecep.painel.carregarDados();
    await aguardarMicrotasks();

    assert.equal(ctxRecep.chamadas.length, 0);
    assert.equal(ctxRecep.elementos.get('pa-btn-imprimir').disabled, true);
    assert.match(ctxRecep.elementos.get('pa-painel-dashboard').innerHTML, /Acesso restrito/);
    assert.match(ctxRecep.elementos.get('pa-painel-relatorio').innerHTML, /Acesso restrito/);

    const ctxNulo = criarContextoPainelAdmin({
        apiGet: async () => null
    });

    ctxNulo.painel.renderizar();
    await aguardarMicrotasks();

    const htmlDashNulo = ctxNulo.elementos.get('pa-painel-dashboard').innerHTML;
    const htmlRelNulo = ctxNulo.elementos.get('pa-painel-relatorio').innerHTML;
    assert.match(htmlDashNulo, /Nenhum dado de dashboard disponível/);
    assert.doesNotMatch(htmlDashNulo, /Aguarde enquanto consolidamos/);
    assert.match(htmlRelNulo, /Nenhum dado financeiro disponível/);
    assert.doesNotMatch(htmlRelNulo, /Aguarde enquanto consolidamos/);
    assert.equal(ctxNulo.elementos.get('pa-btn-imprimir').disabled, true);
});

test('auditoria de conformidade: kebab-case, apiClient exclusivo, RBAC e @media print', () => {
    const arquivosAdmin = [];
    function coletar(dir) {
        for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
            const completo = path.join(dir, entrada.name);
            assert.match(entrada.name, /^[a-z0-9.-]+$/, `Nome fora do padrão kebab-case: ${entrada.name}`);
            if (entrada.isDirectory()) coletar(completo);
            else arquivosAdmin.push(completo);
        }
    }
    coletar(path.join(RAIZ, 'administracao'));
    assert.ok(arquivosAdmin.length >= 5);

    const arquivosJs = arquivosAdmin.filter(a => a.endsWith('.js') && !a.includes(`${path.sep}tests${path.sep}`));
    for (const arquivo of arquivosJs) {
        const conteudo = fs.readFileSync(arquivo, 'utf8');
        assert.doesNotMatch(conteudo, /\bfetch\s*\(/, `Chamada direta a fetch() proibida em ${arquivo}`);
    }

    const roteador = fs.readFileSync(path.join(RAIZ, 'infrastructure/assets/js/roteador.js'), 'utf8');
    assert.match(roteador, /'administracao'\s*:\s*\{[\s\S]*perfisPermitidos:\s*\[\s*'Dono'\s*\]/);

    const indexHtml = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
    assert.match(indexHtml, /data-route="administracao"/);
    assert.match(indexHtml, /painel-admin-print\.css/);

    const printCss = fs.readFileSync(path.join(RAIZ, 'administracao/assets/css/painel-admin-print.css'), 'utf8');
    assert.match(printCss, /@page\s*\{/);
    assert.match(printCss, /@media\s+print\s*\{/);
    assert.match(printCss, /\.sidebar/);
    assert.match(printCss, /\.pa-painel-aba\[hidden\]/);
});
