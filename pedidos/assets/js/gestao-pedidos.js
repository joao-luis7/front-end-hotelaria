/**
 * gestao-pedidos.js - Tela de Pedidos (room service)
 * Reaproveita as classes gh-* (Hóspedes/Catálogo); as classes pd-* são só desta tela.
 * Chamado pelo roteador: window.gestaoPedidos.renderizar()
 */
window.gestaoPedidos = (function () {
    'use strict';

    let pedidos = [];
    let abaAtual = 'TODOS'; // 'TODOS' | 'PENDENTE' | 'ENTREGUE'
    let carregando = false;
    let erroCarregamento = null;
    let feedbackTopo = null; // { tipo: 'sucesso' | 'erro', mensagem }
    const idsEntregando = new Set();

    // dados do modal de novo pedido
    let hospedagens = []; // quartos ocupados com reservaId
    let produtosAtivos = [];

    const svg = {
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
        entregue: '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5 8.2l2 2 4-4.4" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        remover: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4h11M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4M3.8 4l.6 9.2a1.2 1.2 0 0 0 1.2 1.1h4.8a1.2 1.2 0 0 0 1.2-1.1L12.2 4"/></svg>',
        pendente: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 1.5h8M4 14.5h8M4.5 1.5c0 3 3.5 4 3.5 6.5S4.5 11.5 4.5 14.5M11.5 1.5c0 3-3.5 4-3.5 6.5s3.5 3.5 3.5 6.5"/></svg>'
    };

    const el = id => document.getElementById(id);

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // mais recentes primeiro
    function ordenar(lista) {
        return [...lista].sort((a, b) => String(b.dataPedido ?? '').localeCompare(String(a.dataPedido ?? '')));
    }

    function montarPagina() {
        return `
            <section class="area-conteudo" id="gestao-pedidos-view">
                <header class="gh-cabecalho">
                    <div class="gh-cabecalho-textos">
                        <h2 class="gh-titulo">Pedidos</h2>
                        <p class="gh-subtitulo">Gestão de solicitações e room service das acomodações</p>
                    </div>
                    <button type="button" class="gh-btn-novo" id="pd-btn-novo-pedido">
                        <span class="gh-btn-novo-icone" aria-hidden="true">${svg.mais}</span>
                        <span>Novo pedido</span>
                    </button>
                </header>

                <div id="pd-feedback-topo"></div>

                <div class="pd-abas" id="pd-abas" role="tablist" aria-label="Filtrar pedidos por status"></div>

                <div id="pd-conteudo-tabela"></div>

                <div class="modal fade" id="pd-modal-novo" tabindex="-1" aria-labelledby="pd-titulo-modal-novo" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content pd-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="pd-titulo-modal-novo">Novo pedido</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <p class="gh-modal-subtitulo">Registre um pedido de room service para um quarto ocupado.</p>
                            <form id="pd-form-novo" class="gh-modal-form" novalidate>
                                <div id="pd-alerta-modal" class="w-100"></div>
                                <div class="gh-campo-grupo">
                                    <label for="pd-select-quarto" class="gh-label">QUARTO</label>
                                    <select id="pd-select-quarto" class="gh-input"></select>
                                    <div class="gh-erro-campo" id="pd-erro-quarto"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <span class="gh-label">ITENS</span>
                                    <div class="pd-itens" id="pd-itens"></div>
                                    <button type="button" class="pd-btn-add-item" id="pd-btn-add-item">${svg.mais} Adicionar item</button>
                                    <div class="gh-erro-campo" id="pd-erro-itens"></div>
                                </div>
                                <div class="pd-total-previsto">
                                    <span>Valor total</span>
                                    <strong id="pd-total-previsto">R$ 0,00</strong>
                                </div>
                                <div class="gh-modal-footer">
                                    <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                    <button type="submit" class="gh-btn-salvar-modal" id="pd-btn-salvar">Registrar pedido</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </section>
        `;
    }

    function renderizarFeedbackTopo() {
        const container = el('pd-feedback-topo');
        if (!container) return;
        if (!feedbackTopo) {
            container.innerHTML = '';
            return;
        }
        const classe = feedbackTopo.tipo === 'sucesso' ? 'gh-alerta-sucesso' : 'gh-alerta-erro';
        container.innerHTML = `
            <div class="gh-alerta ${classe}" role="alert">
                <span>${escaparHtml(feedbackTopo.mensagem)}</span>
                <button type="button" class="gh-alerta-fechar" aria-label="Fechar aviso">&times;</button>
            </div>
        `;
        container.querySelector('.gh-alerta-fechar').addEventListener('click', () => {
            feedbackTopo = null;
            renderizarFeedbackTopo();
        });
    }

    function renderizarAbas() {
        const container = el('pd-abas');
        if (!container) return;

        const c = window.pedidoService.contarPorStatus(pedidos);
        const abas = [
            { valor: 'TODOS', texto: 'Todos', qtd: c.todos },
            { valor: 'PENDENTE', texto: 'Pendentes', qtd: c.pendentes },
            { valor: 'ENTREGUE', texto: 'Entregues', qtd: c.entregues }
        ];

        container.innerHTML = abas.map(aba => {
            const ativa = aba.valor === abaAtual;
            return `<button type="button" class="pd-aba${ativa ? ' ativa' : ''}" role="tab"
                aria-selected="${ativa}" data-aba="${aba.valor}">${aba.texto} (${aba.qtd})</button>`;
        }).join('');
    }

    function montarBadge(status) {
        const meta = window.pedidoService.obterMetaStatus(status);
        const icone = status === 'ENTREGUE' ? svg.entregue : svg.pendente;
        return `<span class="pd-badge pd-badge-${meta.classe}">${icone}${escaparHtml(meta.rotulo)}</span>`;
    }

    function montarLinha(pedido) {
        const s = window.pedidoService;
        const id = Number(pedido.id);
        const quarto = escaparHtml(s.descreverQuarto(pedido));

        let acao = '<span class="pd-concluido">Concluído</span>';
        if (pedido.status === 'PENDENTE') {
            const entregando = idsEntregando.has(id);
            acao = `<button type="button" class="pd-btn-entregar" data-acao="entregar" data-id="${id}"
                aria-label="Marcar pedido de ${quarto} como entregue"${entregando ? ' disabled' : ''}>
                ${entregando ? 'Salvando...' : 'Marcar como entregue'}</button>`;
        }

        return `
            <tr>
                <td><span class="gh-nome-hospede">${quarto}</span></td>
                <td data-label="Itens" class="pd-col-itens">${escaparHtml(s.descreverItens(pedido))}</td>
                <td data-label="Horário">${escaparHtml(s.formatarHorario(pedido.dataPedido))}</td>
                <td data-label="Valor"><strong class="pd-valor">${escaparHtml(s.formatarMoeda(pedido.valorTotal))}</strong></td>
                <td data-label="Status">${montarBadge(pedido.status)}</td>
                <td class="gh-col-acoes">${acao}</td>
            </tr>
        `;
    }

    function renderizarTabela() {
        const container = el('pd-conteudo-tabela');
        if (!container) return;

        if (carregando) {
            container.innerHTML = '<div class="gh-estado" role="status"><div class="gh-estado-titulo">Carregando pedidos...</div></div>';
            return;
        }
        if (erroCarregamento) {
            container.innerHTML = `
                <div class="gh-estado gh-estado-erro" role="alert">
                    <div class="gh-estado-titulo">Erro ao carregar os pedidos</div>
                    <div class="gh-estado-texto">${escaparHtml(erroCarregamento)}</div>
                    <button type="button" class="gh-btn gh-btn-primario mt-2" id="pd-btn-tentar-novamente">Tentar novamente</button>
                </div>
            `;
            el('pd-btn-tentar-novamente').addEventListener('click', carregarPedidos);
            return;
        }

        const visiveis = abaAtual === 'TODOS' ? pedidos : pedidos.filter(p => p.status === abaAtual);

        if (visiveis.length === 0) {
            const titulos = {
                TODOS: 'Nenhum pedido registrado.',
                PENDENTE: 'Nenhum pedido pendente.',
                ENTREGUE: 'Nenhum pedido entregue.'
            };
            container.innerHTML = `<div class="gh-estado"><div class="gh-estado-titulo">${titulos[abaAtual]}</div></div>`;
            return;
        }

        container.innerHTML = `
            <div class="gh-tabela-card">
                <div class="gh-tabela-responsiva">
                    <table class="gh-tabela pd-tabela">
                        <thead>
                            <tr>
                                <th scope="col">QUARTO</th>
                                <th scope="col">ITENS</th>
                                <th scope="col">HORÁRIO</th>
                                <th scope="col">VALOR</th>
                                <th scope="col">STATUS</th>
                                <th scope="col" class="gh-col-acoes">AÇÃO</th>
                            </tr>
                        </thead>
                        <tbody>${visiveis.map(montarLinha).join('')}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderizarTudo() {
        renderizarAbas();
        renderizarTabela();
    }

    async function carregarPedidos() {
        carregando = true;
        erroCarregamento = null;
        renderizarTudo();
        try {
            pedidos = ordenar(await window.pedidoService.listar());
        } catch (erro) {
            erroCarregamento = erro?.message || 'Não foi possível carregar os pedidos.';
        } finally {
            carregando = false;
            renderizarTudo();
        }
    }

    // o back não manda o número do quarto no consumo, então mantém o que já estava na lista
    function substituirNaLista(pedido, numeroQuarto) {
        const indice = pedidos.findIndex(p => Number(p.id) === Number(pedido.id));
        if (indice >= 0) {
            pedidos[indice] = { ...pedido, numeroQuarto: pedidos[indice].numeroQuarto };
        } else {
            pedidos.push({ ...pedido, numeroQuarto: numeroQuarto || null });
        }
        pedidos = ordenar(pedidos);
    }

    async function marcarComoEntregue(id) {
        if (!id || idsEntregando.has(id)) return;

        idsEntregando.add(id);
        renderizarTabela();

        try {
            const atualizado = await window.pedidoService.marcarComoEntregue(id);
            substituirNaLista(atualizado);
            const pedido = pedidos.find(p => Number(p.id) === id);
            feedbackTopo = { tipo: 'sucesso', mensagem: `Pedido de ${window.pedidoService.descreverQuarto(pedido)} marcado como entregue.` };
        } catch (erro) {
            feedbackTopo = { tipo: 'erro', mensagem: erro?.message || 'Não foi possível atualizar o pedido.' };
        } finally {
            idsEntregando.delete(id);
            renderizarFeedbackTopo();
            renderizarTudo();
        }
    }

    // ---------- Modal Novo pedido ----------

    function modal() {
        return window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el('pd-modal-novo')) : null;
    }

    function limparErrosForm() {
        el('pd-alerta-modal').innerHTML = '';
        el('pd-select-quarto').classList.remove('gh-input-invalido');
        el('pd-erro-quarto').textContent = '';
        el('pd-erro-itens').textContent = '';
    }

    function preencherSelectQuarto() {
        el('pd-select-quarto').innerHTML = hospedagens.length === 0
            ? '<option value="">Nenhum quarto ocupado</option>'
            : '<option value="">Selecione...</option>' + hospedagens.map(h => {
                const hospede = h.hospede ? ` — ${escaparHtml(h.hospede)}` : '';
                return `<option value="${Number(h.quartoId)}">Quarto ${escaparHtml(h.numero)}${hospede}</option>`;
            }).join('');
    }

    function opcoesProduto() {
        const s = window.pedidoService;
        if (produtosAtivos.length === 0) return '<option value="">Nenhum item ativo no catálogo</option>';
        return '<option value="">Selecione o produto...</option>' + produtosAtivos.map(p =>
            `<option value="${Number(p.id)}">${escaparHtml(p.nome)} (${escaparHtml(s.formatarMoeda(p.precoUnitario))})</option>`
        ).join('');
    }

    // cada linha = um select de produto + quantidade + botão remover
    function adicionarLinhaItem() {
        const linha = document.createElement('div');
        linha.className = 'pd-item-linha';
        linha.innerHTML = `
            <select class="gh-input pd-item-produto" aria-label="Produto">${opcoesProduto()}</select>
            <input type="number" class="gh-input pd-item-qtd" min="1" step="1" value="1" inputmode="numeric" aria-label="Quantidade">
            <button type="button" class="pd-btn-remover-item" title="Remover item" aria-label="Remover item">${svg.remover}</button>
        `;
        el('pd-itens').appendChild(linha);
        atualizarBotoesRemover();
        atualizarTotalPrevisto();
    }

    // sempre fica pelo menos uma linha
    function atualizarBotoesRemover() {
        const botoes = el('pd-itens').querySelectorAll('.pd-btn-remover-item');
        botoes.forEach(b => { b.disabled = botoes.length === 1; });
    }

    function lerItensDoForm() {
        return Array.from(el('pd-itens').querySelectorAll('.pd-item-linha')).map(linha => ({
            produtoId: linha.querySelector('.pd-item-produto').value,
            quantidade: linha.querySelector('.pd-item-qtd').value
        }));
    }

    function atualizarTotalPrevisto() {
        const total = window.pedidoService.calcularTotal(lerItensDoForm(), produtosAtivos);
        el('pd-total-previsto').textContent = window.pedidoService.formatarMoeda(total);
    }

    async function abrirModalNovo() {
        limparErrosForm();
        el('pd-form-novo').reset();
        el('pd-select-quarto').innerHTML = '<option value="">Carregando...</option>';
        el('pd-itens').innerHTML = '';
        produtosAtivos = [];
        el('pd-btn-add-item').disabled = true;
        el('pd-btn-salvar').disabled = true;
        atualizarTotalPrevisto();

        const instancia = modal();
        if (instancia) instancia.show();

        try {
            [hospedagens, produtosAtivos] = await Promise.all([
                window.pedidoService.listarHospedagensAtivas(),
                window.pedidoService.listarProdutosAtivos()
            ]);
            preencherSelectQuarto();
            adicionarLinhaItem();
            el('pd-btn-add-item').disabled = produtosAtivos.length === 0;
            el('pd-btn-salvar').disabled = hospedagens.length === 0 || produtosAtivos.length === 0;
        } catch (erro) {
            hospedagens = [];
            produtosAtivos = [];
            preencherSelectQuarto();
            el('pd-alerta-modal').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Não foi possível carregar quartos e itens.')}</div>`;
        }
    }

    async function salvarPedido(evento) {
        evento.preventDefault();
        limparErrosForm();

        const validacao = window.pedidoService.validarNovoPedido({
            quartoId: el('pd-select-quarto').value,
            itens: lerItensDoForm()
        });
        if (validacao.erros.quartoId) {
            el('pd-select-quarto').classList.add('gh-input-invalido');
            el('pd-erro-quarto').textContent = validacao.erros.quartoId;
        }
        if (validacao.erros.itens) {
            el('pd-erro-itens').textContent = validacao.erros.itens;
        }
        if (!validacao.valido) return;

        const btnSalvar = el('pd-btn-salvar');
        btnSalvar.disabled = true;
        btnSalvar.textContent = 'Registrando...';

        const hospedagem = hospedagens.find(h => Number(h.quartoId) === validacao.payload.quartoId);

        try {
            // um consumo por item (é assim que o back guarda)
            const criados = await window.pedidoService.cadastrar(hospedagem.reservaId, validacao.payload.itens, produtosAtivos);
            const instancia = modal();
            if (instancia) instancia.hide();

            criados.forEach(c => substituirNaLista(c, hospedagem.numero));
            feedbackTopo = { tipo: 'sucesso', mensagem: `Pedido registrado para o quarto ${hospedagem.numero}.` };
            renderizarFeedbackTopo();
            renderizarTudo();
        } catch (erro) {
            el('pd-alerta-modal').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Erro ao registrar o pedido.')}</div>`;
            // se algum item já foi salvo antes do erro, recarrega pra lista ficar certa
            carregarPedidos();
        } finally {
            btnSalvar.disabled = false;
            btnSalvar.textContent = 'Registrar pedido';
        }
    }

    function configurarEventos() {
        el('pd-btn-novo-pedido').addEventListener('click', abrirModalNovo);
        el('pd-form-novo').addEventListener('submit', salvarPedido);
        el('pd-btn-add-item').addEventListener('click', adicionarLinhaItem);

        el('pd-select-quarto').addEventListener('change', () => {
            el('pd-select-quarto').classList.remove('gh-input-invalido');
            el('pd-erro-quarto').textContent = '';
        });

        // linhas de item são criadas dinamicamente, então os eventos ficam no container
        el('pd-itens').addEventListener('input', () => {
            el('pd-erro-itens').textContent = '';
            atualizarTotalPrevisto();
        });
        el('pd-itens').addEventListener('change', atualizarTotalPrevisto);
        el('pd-itens').addEventListener('click', evento => {
            const botao = evento.target.closest('.pd-btn-remover-item');
            if (!botao || botao.disabled) return;
            botao.closest('.pd-item-linha').remove();
            atualizarBotoesRemover();
            atualizarTotalPrevisto();
        });

        // trocar de aba só filtra em memória, sem nova requisição
        el('pd-abas').addEventListener('click', evento => {
            const botao = evento.target.closest('[data-aba]');
            if (!botao) return;
            abaAtual = botao.dataset.aba;
            renderizarTudo();
        });

        el('pd-conteudo-tabela').addEventListener('click', evento => {
            const botao = evento.target.closest('button[data-acao="entregar"]');
            if (!botao || botao.disabled) return;
            marcarComoEntregue(Number(botao.dataset.id));
        });
    }

    /** Chamado pelo roteador: monta a página e carrega os pedidos. */
    function renderizar() {
        const container = el('app-conteudo');
        if (!container) return;
        container.innerHTML = montarPagina();
        abaAtual = 'TODOS';
        feedbackTopo = null;
        configurarEventos();
        carregarPedidos();
    }

    return { renderizar, carregarPedidos };
})();