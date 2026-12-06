/**
 * painel-admin.js - Controlador do Painel Administrativo:
 * Dashboard Gerencial (PB-35), Relatório Financeiro (PB-36) e Impressão (@media print).
 */
window.painelAdmin = (function () {
    'use strict';

    let abaAtiva = 'dashboard';
    let periodoInicio = '';
    let periodoFim = '';
    let atalhoAtivo = 'mes-atual';
    let dashboard = null;
    let relatorio = null;
    let carregando = false;
    let erroDashboard = null;
    let erroRelatorio = null;
    let erroValidacao = null;
    let sequenciaConsulta = 0;

    const el = id => document.getElementById(id);
    const servico = () => window.adminService;

    function obterClasseBadgePagamento(codigo) {
        const chave = String(codigo ?? '').trim().toUpperCase();
        if (chave === 'PIX') return 'pa-badge-pix';
        if (chave === 'CARTAO') return 'pa-badge-cartao';
        if (chave === 'DINHEIRO') return 'pa-badge-dinheiro';
        return 'pa-badge-categoria';
    }

    function obterClasseBarraPagamento(codigo) {
        const chave = String(codigo ?? '').trim().toUpperCase();
        if (chave === 'PIX') return 'pa-barra-pix';
        if (chave === 'CARTAO') return 'pa-barra-cartao';
        if (chave === 'DINHEIRO') return 'pa-barra-dinheiro';
        return '';
    }

    function atualizarBotaoImprimir() {
        const botao = el('pa-btn-imprimir');
        if (!botao) return;
        botao.disabled = carregando || !dashboard || !relatorio;
    }

    function atualizarDestaqueAtalhos() {
        const botoes = document.querySelectorAll('.pa-btn-atalho[data-atalho]');
        botoes.forEach(botao => {
            const ativo = botao.dataset.atalho === atalhoAtivo;
            botao.classList.toggle('ativo', ativo);
            botao.setAttribute('aria-pressed', String(ativo));
        });
    }

    function renderizarFeedbackTopo() {
        const container = el('pa-feedback-topo');
        if (!container) return;

        if (!erroValidacao) {
            container.innerHTML = '';
            return;
        }

        const s = servico();
        container.innerHTML = `
            <div class="pa-alerta" role="alert">
                <span>${s.escaparHtml(erroValidacao)}</span>
                <button type="button" class="pa-alerta-fechar" id="pa-btn-fechar-alerta" aria-label="Fechar aviso">&times;</button>
            </div>
        `;

        const botaoFechar = el('pa-btn-fechar-alerta');
        if (botaoFechar) {
            botaoFechar.addEventListener('click', () => {
                erroValidacao = null;
                renderizarFeedbackTopo();
            });
        }
    }

    function renderizarEstadoCarregando(texto) {
        const s = servico();
        return `
            <div class="pa-estado" role="status">
                <div class="pa-estado-titulo">${s.escaparHtml(texto)}</div>
                <div class="pa-estado-texto">Aguarde enquanto consolidamos os dados do período.</div>
            </div>
        `;
    }

    function renderizarEstadoVazio(titulo, subtitulo) {
        const s = servico();
        return `
            <div class="pa-estado" role="status">
                <div class="pa-estado-titulo">${s.escaparHtml(titulo)}</div>
                <div class="pa-estado-texto">${s.escaparHtml(subtitulo)}</div>
            </div>
        `;
    }

    function renderizarEstadoErro(titulo, mensagem, idBotao) {
        const s = servico();
        return `
            <div class="pa-estado pa-estado-erro" role="alert">
                <div class="pa-estado-titulo">${s.escaparHtml(titulo)}</div>
                <div class="pa-estado-texto">${s.escaparHtml(mensagem)}</div>
                <button type="button" class="pa-btn-tentar" id="${idBotao}">Tentar novamente</button>
            </div>
        `;
    }

    function renderizarDashboard() {
        const container = el('pa-painel-dashboard');
        if (!container) return;

        const s = servico();
        const tituloImpressao = '<h3 class="pa-titulo-secao-impressao">1. Dashboard Gerencial e Ocupação</h3>';

        if (carregando) {
            container.innerHTML = tituloImpressao + renderizarEstadoCarregando('Carregando indicadores gerenciais...');
            return;
        }

        if (erroDashboard) {
            container.innerHTML = tituloImpressao + renderizarEstadoErro(
                'Erro ao carregar o dashboard',
                erroDashboard,
                'pa-btn-tentar-dashboard'
            );
            const botao = el('pa-btn-tentar-dashboard');
            if (botao) botao.addEventListener('click', carregarDados);
            return;
        }

        if (!dashboard) {
            container.innerHTML = tituloImpressao + renderizarEstadoVazio(
                'Nenhum dado de dashboard disponível.',
                'Selecione um período e clique em "Aplicar período" para consultar os indicadores.'
            );
            return;
        }

        const totalQuartos = s.converterNumero(dashboard.totalQuartos);
        const livres = s.converterNumero(dashboard.quartosLivres);
        const ocupados = s.converterNumero(dashboard.quartosOcupados);
        const manutencao = s.converterNumero(dashboard.quartosManutencao);
        const taxaOcupacao = Math.min(100, Math.max(0, s.converterNumero(dashboard.taxaOcupacaoPercentual)));

        const receitaDiarias = s.converterNumero(dashboard.receitaDiarias);
        const receitaConsumos = s.converterNumero(dashboard.receitaConsumos);
        const faturamentoTotal = s.converterNumero(dashboard.faturamentoTotal);
        const somaReceitas = receitaDiarias + receitaConsumos;
        const baseReceita = faturamentoTotal > 0 ? faturamentoTotal : somaReceitas;

        const pctDiarias = s.calcularPercentual(receitaDiarias, baseReceita);
        const pctConsumos = s.calcularPercentual(receitaConsumos, baseReceita);

        const pctLivres = s.calcularPercentual(livres, totalQuartos);
        const pctOcupados = s.calcularPercentual(ocupados, totalQuartos);
        const pctManutencao = s.calcularPercentual(manutencao, totalQuartos);

        const barraQuartos = totalQuartos > 0
            ? `
                <div class="pa-barra-segmentada" aria-label="Distribuição percentual dos quartos">
                    <div class="pa-segmento-livre" style="width: ${pctLivres}%"></div>
                    <div class="pa-segmento-ocupado" style="width: ${pctOcupados}%"></div>
                    <div class="pa-segmento-manutencao" style="width: ${pctManutencao}%"></div>
                </div>
            `
            : '<div class="pa-estado-texto">Nenhum quarto cadastrado no sistema.</div>';

        container.innerHTML = `
            ${tituloImpressao}
            <div class="pa-grid-kpis">
                <article class="pa-card-kpi pa-card-kpi-ocupacao">
                    <span class="pa-kpi-rotulo">Taxa de ocupação atual</span>
                    <div class="pa-kpi-valor" id="pa-kpi-ocupacao">${s.formatarPercentual(taxaOcupacao)}</div>
                    <div class="pa-barra-progresso" aria-hidden="true">
                        <div class="pa-barra-preenchimento" style="width: ${taxaOcupacao}%"></div>
                    </div>
                    <span class="pa-kpi-legenda">${s.formatarInteiro(ocupados)} de ${s.formatarInteiro(totalQuartos)} quartos ocupados</span>
                </article>

                <article class="pa-card-kpi pa-card-kpi-faturamento">
                    <span class="pa-kpi-rotulo">Faturamento acumulado</span>
                    <div class="pa-kpi-valor" id="pa-kpi-faturamento">${s.formatarMoeda(faturamentoTotal)}</div>
                    <span class="pa-kpi-legenda">Diárias + consumos no período</span>
                </article>

                <article class="pa-card-kpi pa-card-kpi-composicao">
                    <span class="pa-kpi-rotulo">Diárias vs. consumos</span>
                    <div class="pa-kpi-detalhes">
                        <div class="pa-kpi-linha">
                            <span><span class="pa-ponto-cor pa-cor-diarias" aria-hidden="true"></span>Diárias</span>
                            <strong id="pa-kpi-diarias">${s.formatarMoeda(receitaDiarias)}</strong>
                        </div>
                        <div class="pa-kpi-linha">
                            <span><span class="pa-ponto-cor pa-cor-consumos" aria-hidden="true"></span>Consumos</span>
                            <strong id="pa-kpi-consumos">${s.formatarMoeda(receitaConsumos)}</strong>
                        </div>
                    </div>
                    <div class="pa-barra-segmentada" aria-hidden="true">
                        <div class="pa-segmento-diarias" style="width: ${pctDiarias}%"></div>
                        <div class="pa-segmento-consumos" style="width: ${pctConsumos}%"></div>
                    </div>
                    <div class="pa-legenda-proporcao">
                        <span>Diárias: ${s.formatarPercentual(pctDiarias)}</span>
                        <span>Consumos: ${s.formatarPercentual(pctConsumos)}</span>
                    </div>
                </article>

                <article class="pa-card-kpi pa-card-kpi-movimentacao">
                    <span class="pa-kpi-rotulo">Movimentação no período</span>
                    <div class="pa-kpi-detalhes">
                        <div class="pa-kpi-linha">
                            <span>Check-ins realizados</span>
                            <strong id="pa-kpi-checkins">${s.formatarInteiro(dashboard.checkInsNoPeriodo)}</strong>
                        </div>
                        <div class="pa-kpi-linha">
                            <span>Check-outs concluídos</span>
                            <strong id="pa-kpi-checkouts">${s.formatarInteiro(dashboard.checkOutsNoPeriodo)}</strong>
                        </div>
                    </div>
                    <span class="pa-kpi-legenda">Período: ${s.formatarDataBr(periodoInicio)} a ${s.formatarDataBr(periodoFim)}</span>
                </article>
            </div>

            <section class="pa-secao-card">
                <div class="pa-secao-cabecalho">
                    <div>
                        <h3 class="pa-secao-titulo">Distribuição de quartos</h3>
                        <p class="pa-secao-subtitulo">Situação operacional atual das acomodações</p>
                    </div>
                    <div class="pa-legenda-proporcao">
                        <span><span class="pa-ponto-cor pa-cor-livre" aria-hidden="true"></span>Livres</span>
                        <span><span class="pa-ponto-cor pa-cor-ocupado" aria-hidden="true"></span>Ocupados</span>
                        <span><span class="pa-ponto-cor pa-cor-manutencao" aria-hidden="true"></span>Manutenção</span>
                    </div>
                </div>

                ${barraQuartos}

                <div class="pa-grid-quartos">
                    <div class="pa-quarto-item pa-quarto-total">
                        <div class="pa-quarto-rotulo">Total</div>
                        <div class="pa-quarto-numero" id="pa-quartos-total">${s.formatarInteiro(totalQuartos)}</div>
                        <div class="pa-quarto-percentual">100,00% do inventário</div>
                    </div>
                    <div class="pa-quarto-item pa-quarto-livre">
                        <div class="pa-quarto-rotulo">Livres</div>
                        <div class="pa-quarto-numero" id="pa-quartos-livres">${s.formatarInteiro(livres)}</div>
                        <div class="pa-quarto-percentual">${s.formatarPercentual(pctLivres)}</div>
                    </div>
                    <div class="pa-quarto-item pa-quarto-ocupado">
                        <div class="pa-quarto-rotulo">Ocupados</div>
                        <div class="pa-quarto-numero" id="pa-quartos-ocupados">${s.formatarInteiro(ocupados)}</div>
                        <div class="pa-quarto-percentual">${s.formatarPercentual(pctOcupados)}</div>
                    </div>
                    <div class="pa-quarto-item pa-quarto-manutencao">
                        <div class="pa-quarto-rotulo">Manutenção</div>
                        <div class="pa-quarto-numero" id="pa-quartos-manutencao">${s.formatarInteiro(manutencao)}</div>
                        <div class="pa-quarto-percentual">${s.formatarPercentual(pctManutencao)}</div>
                    </div>
                </div>
            </section>
        `;
    }

    function renderizarTabelaPagamentos(totais, faturamentoTotal) {
        const s = servico();
        const normalizados = s.normalizarTotaisPagamento(totais);

        if (normalizados.length === 0) {
            return `
                <div class="pa-secao-card">
                    <h3 class="pa-secao-titulo">Receita por forma de pagamento</h3>
                    <div class="pa-estado-texto mt-2">Nenhum pagamento registrado no período selecionado.</div>
                </div>
            `;
        }

        const baseTotal = s.converterNumero(faturamentoTotal) > 0
            ? s.converterNumero(faturamentoTotal)
            : normalizados.reduce((acumulador, item) => acumulador + s.converterNumero(item.valorTotal), 0);

        const linhas = normalizados.map(item => {
            const valor = s.converterNumero(item.valorTotal);
            const percentual = s.calcularPercentual(valor, baseTotal);
            const codigo = s.escaparHtml(item.formaPagamento);
            const rotulo = s.escaparHtml(s.rotularFormaPagamento(item.formaPagamento));
            const classeBadge = obterClasseBadgePagamento(item.formaPagamento);
            const classeBarra = obterClasseBarraPagamento(item.formaPagamento);

            return `
                <tr data-forma-pagamento="${codigo}">
                    <td>
                        <span class="pa-badge-pagamento ${classeBadge}">${rotulo}</span>
                    </td>
                    <td>
                        <div class="pa-participacao">
                            <div class="pa-barra-progresso" aria-hidden="true">
                                <div class="pa-barra-preenchimento ${classeBarra}" style="width: ${percentual}%"></div>
                            </div>
                            <span class="pa-participacao-texto">${s.formatarPercentual(percentual)}</span>
                        </div>
                    </td>
                    <td class="pa-col-valor">${s.formatarMoeda(valor)}</td>
                </tr>
            `;
        }).join('');

        return `
            <div class="pa-tabela-card">
                <div class="pa-tabela-topo">
                    <h3 class="pa-secao-titulo">Receita por forma de pagamento</h3>
                    <span class="pa-secao-subtitulo">Consolidação de Pix, Cartão e Dinheiro</span>
                </div>
                <div class="pa-tabela-responsiva">
                    <table class="pa-tabela" id="pa-tabela-pagamentos">
                        <thead>
                            <tr>
                                <th scope="col">FORMA DE PAGAMENTO</th>
                                <th scope="col">PARTICIPAÇÃO</th>
                                <th scope="col" class="pa-col-valor">VALOR ARRECADADO</th>
                            </tr>
                        </thead>
                        <tbody>${linhas}</tbody>
                        <tfoot>
                            <tr>
                                <td colspan="2">Total Arrecadado</td>
                                <td class="pa-col-valor" id="pa-total-pagamentos">${s.formatarMoeda(baseTotal)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        `;
    }

    function renderizarTabelaItens(itens) {
        const s = servico();

        if (!Array.isArray(itens) || itens.length === 0) {
            return `
                <div class="pa-secao-card">
                    <h3 class="pa-secao-titulo">Itens mais consumidos no período</h3>
                    <div class="pa-estado-texto mt-2">Nenhum item consumido no período selecionado.</div>
                </div>
            `;
        }

        const linhas = itens.map((item, indice) => {
            const nomeProduto = s.escaparHtml(item.nomeProduto);
            const categoria = s.escaparHtml(s.rotularCategoria(item.categoria));
            const quantidade = s.formatarInteiro(item.quantidadeTotal);
            const receita = s.formatarMoeda(item.receitaGerada);

            return `
                <tr>
                    <td class="pa-col-posicao">${indice + 1}º</td>
                    <td>${nomeProduto}</td>
                    <td><span class="pa-badge-categoria">${categoria}</span></td>
                    <td class="pa-col-qtd">${quantidade}</td>
                    <td class="pa-col-valor">${receita}</td>
                </tr>
            `;
        }).join('');

        return `
            <div class="pa-tabela-card">
                <div class="pa-tabela-topo">
                    <h3 class="pa-secao-titulo">Itens mais consumidos no período</h3>
                    <span class="pa-secao-subtitulo">Ranking de produtos e serviços lançados nas estadias</span>
                </div>
                <div class="pa-tabela-responsiva">
                    <table class="pa-tabela" id="pa-tabela-itens">
                        <thead>
                            <tr>
                                <th scope="col" class="pa-col-posicao">#</th>
                                <th scope="col">ITEM / PRODUTO</th>
                                <th scope="col">CATEGORIA</th>
                                <th scope="col" class="pa-col-qtd">QUANTIDADE</th>
                                <th scope="col" class="pa-col-valor">RECEITA GERADA</th>
                            </tr>
                        </thead>
                        <tbody>${linhas}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderizarRelatorio() {
        const container = el('pa-painel-relatorio');
        if (!container) return;

        const s = servico();
        const tituloImpressao = '<h3 class="pa-titulo-secao-impressao">2. Relatório Financeiro por Período</h3>';

        if (carregando) {
            container.innerHTML = tituloImpressao + renderizarEstadoCarregando('Carregando relatório financeiro...');
            return;
        }

        if (erroRelatorio) {
            container.innerHTML = tituloImpressao + renderizarEstadoErro(
                'Erro ao carregar o relatório financeiro',
                erroRelatorio,
                'pa-btn-tentar-relatorio'
            );
            const botao = el('pa-btn-tentar-relatorio');
            if (botao) botao.addEventListener('click', carregarDados);
            return;
        }

        if (!relatorio) {
            container.innerHTML = tituloImpressao + renderizarEstadoVazio(
                'Nenhum dado financeiro disponível.',
                'Selecione um período e clique em "Aplicar período" para consultar o relatório.'
            );
            return;
        }

        const inicioExibicao = s.formatarDataBr(relatorio.dataInicio || periodoInicio);
        const fimExibicao = s.formatarDataBr(relatorio.dataFim || periodoFim);
        const faturamentoTotal = s.converterNumero(relatorio.faturamentoTotal);

        container.innerHTML = `
            ${tituloImpressao}
            <div class="pa-resumo-periodo">
                <span>Período analisado: <strong>${inicioExibicao}</strong> a <strong>${fimExibicao}</strong></span>
                <span>Faturamento total no período: <strong id="pa-relatorio-faturamento">${s.formatarMoeda(faturamentoTotal)}</strong></span>
            </div>
            ${renderizarTabelaPagamentos(relatorio.totaisPorFormaPagamento, faturamentoTotal)}
            ${renderizarTabelaItens(relatorio.itensMaisConsumidos)}
        `;
    }

    function renderizarEstadoAcessoRestrito() {
        const s = servico();
        const titulo = s.escaparHtml('Acesso restrito');
        const mensagem = s.escaparHtml('Apenas usuários com perfil Dono podem acessar o Painel Administrativo.');
        return `
            <div class="pa-estado pa-estado-erro" role="alert">
                <div class="pa-estado-titulo">${titulo}</div>
                <div class="pa-estado-texto">${mensagem}</div>
            </div>
        `;
    }

    function renderizarAcessoRestrito() {
        dashboard = null;
        relatorio = null;
        erroDashboard = null;
        erroRelatorio = null;
        erroValidacao = null;
        carregando = false;

        renderizarFeedbackTopo();

        const containerDashboard = el('pa-painel-dashboard');
        const containerRelatorio = el('pa-painel-relatorio');
        const bloco = renderizarEstadoAcessoRestrito();

        if (containerDashboard) {
            containerDashboard.innerHTML = '<h3 class="pa-titulo-secao-impressao">1. Dashboard Gerencial e Ocupação</h3>' + bloco;
        }
        if (containerRelatorio) {
            containerRelatorio.innerHTML = '<h3 class="pa-titulo-secao-impressao">2. Relatório Financeiro por Período</h3>' + bloco;
        }
        atualizarBotaoImprimir();
    }

    function renderizarVisoes() {
        renderizarFeedbackTopo();
        renderizarDashboard();
        renderizarRelatorio();
        atualizarBotaoImprimir();
    }

    async function carregarDados() {
        const s = servico();
        if (!s.ehPerfilDono()) {
            renderizarAcessoRestrito();
            return;
        }

        const validacao = s.validarPeriodo(periodoInicio, periodoFim);

        if (!validacao.valido) {
            erroValidacao = validacao.erro;
            renderizarFeedbackTopo();
            return;
        }

        const idConsulta = ++sequenciaConsulta;
        erroValidacao = null;
        erroDashboard = null;
        erroRelatorio = null;
        carregando = true;
        renderizarVisoes();

        try {
            const resultado = await s.carregarDadosConsolidados(periodoInicio, periodoFim);
            if (idConsulta !== sequenciaConsulta) return;

            dashboard = resultado.dashboard;
            erroDashboard = resultado.erroDashboard;
            relatorio = resultado.relatorio;
            erroRelatorio = resultado.erroRelatorio;
        } catch (erro) {
            if (idConsulta !== sequenciaConsulta) return;
            erroValidacao = erro?.message || 'Não foi possível consultar os dados do período.';
        } finally {
            if (idConsulta === sequenciaConsulta) {
                carregando = false;
                renderizarVisoes();
            }
        }
    }

    function selecionarAba(aba) {
        abaAtiva = aba === 'relatorio' ? 'relatorio' : 'dashboard';

        const abaDashboard = el('pa-tab-dashboard');
        const abaRelatorio = el('pa-tab-relatorio');
        const painelDashboard = el('pa-painel-dashboard');
        const painelRelatorio = el('pa-painel-relatorio');

        const ehDashboard = abaAtiva === 'dashboard';

        if (abaDashboard) {
            abaDashboard.classList.toggle('ativa', ehDashboard);
            abaDashboard.setAttribute('aria-selected', String(ehDashboard));
        }
        if (abaRelatorio) {
            abaRelatorio.classList.toggle('ativa', !ehDashboard);
            abaRelatorio.setAttribute('aria-selected', String(!ehDashboard));
        }
        if (painelDashboard) painelDashboard.hidden = !ehDashboard;
        if (painelRelatorio) painelRelatorio.hidden = ehDashboard;
    }

    function aplicarAtalho(atalho) {
        const s = servico();
        let periodo;

        if (atalho === '7-dias') {
            periodo = s.obterPeriodoUltimosDias(7);
        } else if (atalho === '30-dias') {
            periodo = s.obterPeriodoUltimosDias(30);
        } else {
            atalho = 'mes-atual';
            periodo = s.obterPeriodoMesAtual();
        }

        atalhoAtivo = atalho;
        periodoInicio = periodo.inicio;
        periodoFim = periodo.fim;

        const inputInicio = el('pa-input-inicio');
        const inputFim = el('pa-input-fim');
        if (inputInicio) inputInicio.value = periodoInicio;
        if (inputFim) inputFim.value = periodoFim;

        atualizarDestaqueAtalhos();
        carregarDados();
    }

    function atualizarMetadadosImpressao() {
        const s = servico();
        const sessao = window.sessaoUsuario && typeof window.sessaoUsuario.obter === 'function'
            ? window.sessaoUsuario.obter()
            : null;

        const elPeriodo = el('pa-impressao-periodo');
        const elEmissao = el('pa-impressao-emissao');
        const elResponsavel = el('pa-impressao-responsavel');

        if (elPeriodo) {
            elPeriodo.textContent = `${s.formatarDataBr(periodoInicio)} a ${s.formatarDataBr(periodoFim)}`;
        }
        if (elEmissao) {
            elEmissao.textContent = s.formatarDataHoraBr(new Date());
        }
        if (elResponsavel) {
            elResponsavel.textContent = (sessao && sessao.nome) ? sessao.nome : 'Administrador';
        }
    }

    function imprimirRelatorio() {
        atualizarMetadadosImpressao();
        if (typeof window.print === 'function') {
            window.print();
        }
    }

    function configurarEventos() {
        const form = el('pa-form-periodo');
        const inputInicio = el('pa-input-inicio');
        const inputFim = el('pa-input-fim');
        const botaoImprimir = el('pa-btn-imprimir');

        if (form) {
            form.addEventListener('submit', evento => {
                evento.preventDefault();
                const inicioCandidato = inputInicio ? inputInicio.value : '';
                const fimCandidato = inputFim ? inputFim.value : '';
                const validacao = servico().validarPeriodo(inicioCandidato, fimCandidato);

                if (!validacao.valido) {
                    erroValidacao = validacao.erro;
                    renderizarFeedbackTopo();
                    return;
                }

                periodoInicio = inicioCandidato;
                periodoFim = fimCandidato;
                carregarDados();
            });
        }

        const aoAlterarDataManual = () => {
            atalhoAtivo = 'personalizado';
            atualizarDestaqueAtalhos();
        };

        if (inputInicio) inputInicio.addEventListener('input', aoAlterarDataManual);
        if (inputFim) inputFim.addEventListener('input', aoAlterarDataManual);

        document.querySelectorAll('.pa-btn-atalho[data-atalho]').forEach(botao => {
            botao.addEventListener('click', () => aplicarAtalho(botao.dataset.atalho));
        });

        document.querySelectorAll('.pa-aba[data-aba]').forEach(aba => {
            aba.addEventListener('click', () => selecionarAba(aba.dataset.aba));
        });

        if (botaoImprimir) {
            botaoImprimir.addEventListener('click', imprimirRelatorio);
        }
    }

    /** Chamado pelo roteador (rota #administracao, restrita ao perfil Dono). */
    function renderizar() {
        const s = servico();
        if (!s.ehPerfilDono()) {
            renderizarAcessoRestrito();
            return;
        }

        const periodoPadrao = s.obterPeriodoMesAtual();

        abaAtiva = 'dashboard';
        atalhoAtivo = 'mes-atual';
        periodoInicio = periodoPadrao.inicio;
        periodoFim = periodoPadrao.fim;
        dashboard = null;
        relatorio = null;
        erroDashboard = null;
        erroRelatorio = null;
        erroValidacao = null;

        const inputInicio = el('pa-input-inicio');
        const inputFim = el('pa-input-fim');
        if (inputInicio) inputInicio.value = periodoInicio;
        if (inputFim) inputFim.value = periodoFim;

        selecionarAba('dashboard');
        atualizarDestaqueAtalhos();
        configurarEventos();
        carregarDados();
    }

    return {
        renderizar,
        carregarDados,
        selecionarAba,
        aplicarAtalho,
        imprimirRelatorio
    };
})();
