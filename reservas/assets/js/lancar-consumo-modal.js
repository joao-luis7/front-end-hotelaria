/**
 * lancar-consumo-modal.js - Modal "Lançar Consumo" (protótipo 1.2)
 * Aberto pelo botão "Lançar consumo" da tela Detalhes da Hospedagem:
 *   window.lancarConsumoModal.abrir({ quarto, hospedeAtual, aoSalvar })
 * Lista os produtos ativos do catálogo com busca, filtro por categoria e contador (− / +).
 * Ao confirmar, cria um consumo por produto: POST /reservas/{reservaId}/consumos (via pedidoService.cadastrar)
 */
window.lancarConsumoModal = (function () {
    'use strict';

    // nomes das abas e etiquetas como no protótipo
    const CATEGORIAS = {
        FRIGOBAR: { aba: 'Frigobar', tag: 'Frigobar' },
        ROOM_SERVICE: { aba: 'Room Service / Cozinha', tag: 'Room Service' },
        CAFETERIA_BAR: { aba: 'Cafeteria & Bar', tag: 'Cafeteria' },
        LAVANDERIA_SERVICOS: { aba: 'Lavanderia & Serviços', tag: 'Lavanderia' }
    };

    const ICONES_CATEGORIA = {
        FRIGOBAR: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.5S3.5 6.5 3.5 9.5a4.5 4.5 0 0 0 9 0C12.5 6.5 8 1.5 8 1.5z"/></svg>',
        ROOM_SERVICE: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11.5h12M3 11.5a5 5 0 0 1 10 0M8 4.5V3M6.5 3h3M1.5 13.5h13"/></svg>',
        CAFETERIA_BAR: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5.5h9v4a4 4 0 0 1-4 4h-1a4 4 0 0 1-4-4z"/><path d="M11.5 6.5h1a2 2 0 0 1 0 4h-1.2M5 1.5v2M8 1.5v2"/></svg>',
        LAVANDERIA_SERVICOS: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 1.5L1.5 4l1.5 3 1.5-.7v8.2h7V6.3l1.5.7 1.5-3-4-2.5a2.5 2.5 0 0 1-5 0z"/></svg>'
    };

    const svg = {
        comanda: '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5h9v13l-2-1.2-2.5 1.2-2.5-1.2-2 1.2z"/><path d="M6 5h4M6 8h4M6 11h2"/></svg>',
        busca: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>',
        sacola: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h10l-.8 9H3.8z"/><path d="M5.5 5V4a2.5 2.5 0 0 1 5 0v1"/></svg>',
        carteira: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="10" rx="1.5"/><path d="M10.5 8.5h4M1.5 6h13"/></svg>',
        check: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
    };

    let contexto = null; // { quarto, hospedeAtual, aoSalvar }
    let produtos = [];
    const quantidades = new Map(); // produtoId -> quantidade
    let categoriaAtual = 'TODOS';
    let busca = '';
    let salvando = false;

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const el = id => document.getElementById(id);

    function formatarMoeda(valor) {
        return moeda.format(Number(valor) || 0);
    }

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // ignora acentos e maiúsculas na busca
    function normalizar(texto) {
        return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    }

    // o back não tem número de comanda; monta a partir do quarto e da reserva
    function identificadorComanda() {
        return `#CMD-${contexto.quarto.numero}-${String(contexto.hospedeAtual.reservaId).padStart(2, '0')}`;
    }

    const TEMPLATE = `
        <div class="modal fade" id="lc-modal" tabindex="-1" aria-labelledby="lc-titulo" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable lc-dialog">
                <div class="modal-content lc-content">
                    <div class="lc-cabecalho">
                        <span class="lc-cabecalho-icone">${svg.comanda}</span>
                        <div class="lc-cabecalho-textos">
                            <h3 class="lc-titulo" id="lc-titulo"></h3>
                            <p class="lc-subtitulo" id="lc-subtitulo"></p>
                        </div>
                        <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                    </div>

                    <div class="lc-filtros">
                        <div class="lc-busca">
                            ${svg.busca}
                            <input type="search" id="lc-busca" placeholder="Buscar produto por nome ou categoria..." aria-label="Buscar produto">
                        </div>
                        <div class="lc-abas" id="lc-abas" role="tablist" aria-label="Categorias"></div>
                    </div>

                    <div class="modal-body lc-lista" id="lc-lista"></div>

                    <div class="lc-rodape">
                        <div class="lc-resumo">
                            <div class="lc-resumo-pedido">
                                <span class="lc-resumo-icone">${svg.sacola}</span>
                                <div>
                                    <span class="lc-rotulo">RESUMO DO PEDIDO ATUAL</span>
                                    <strong id="lc-resumo-itens">Nenhum item selecionado</strong>
                                </div>
                            </div>
                            <div class="lc-resumo-forma">
                                ${svg.carteira}
                                <div>
                                    <span>Forma de Lançamento</span>
                                    <strong>Debitar na Conta do Quarto (Folio)</strong>
                                </div>
                            </div>
                            <div class="lc-resumo-total">
                                <span class="lc-rotulo">TOTAL DO LANÇAMENTO</span>
                                <strong id="lc-total">R$ 0,00</strong>
                            </div>
                        </div>
                        <div id="lc-alerta"></div>
                        <div class="lc-acoes">
                            <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                            <button type="button" class="gh-btn-salvar-modal lc-btn-confirmar" id="lc-btn-confirmar" disabled></button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    function garantirModalNoDom() {
        if (el('lc-modal')) return;
        const host = document.createElement('div');
        host.innerHTML = TEMPLATE;
        document.body.appendChild(host.firstElementChild);

        el('lc-busca').addEventListener('input', evento => {
            busca = evento.target.value;
            renderizarLista();
        });

        el('lc-abas').addEventListener('click', evento => {
            const botao = evento.target.closest('[data-categoria]');
            if (!botao) return;
            categoriaAtual = botao.dataset.categoria;
            renderizarAbas();
            renderizarLista();
        });

        el('lc-lista').addEventListener('click', evento => {
            const botao = evento.target.closest('[data-passo]');
            if (!botao || botao.disabled) return;
            alterarQuantidade(Number(botao.dataset.id), Number(botao.dataset.passo));
        });

        el('lc-lista').addEventListener('change', evento => {
            const campo = evento.target.closest('.lc-qtd-input');
            if (!campo) return;
            const valor = Math.max(0, Math.min(99, parseInt(campo.value, 10) || 0));
            quantidades.set(Number(campo.dataset.id), valor);
            renderizarLista();
            renderizarResumo();
        });

        el('lc-btn-confirmar').addEventListener('click', confirmar);

        // não deixa o modal preso se a rota mudar com ele aberto
        window.addEventListener('hashchange', () => {
            const instancia = obterModal();
            if (instancia) instancia.hide();
        });
    }

    function obterModal() {
        return el('lc-modal') && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el('lc-modal')) : null;
    }

    // ---------- Renderização ----------

    function renderizarAbas() {
        const contagem = {};
        produtos.forEach(p => { contagem[p.categoria] = (contagem[p.categoria] || 0) + 1; });

        const abas = [{ valor: 'TODOS', texto: 'Todos' }].concat(
            Object.entries(CATEGORIAS)
                .filter(([codigo]) => contagem[codigo])
                .map(([codigo, info]) => ({ valor: codigo, texto: `${info.aba} (${contagem[codigo]})` }))
        );

        el('lc-abas').innerHTML = abas.map(aba => {
            const ativa = aba.valor === categoriaAtual;
            return `<button type="button" class="lc-aba${ativa ? ' ativa' : ''}" role="tab" aria-selected="${ativa}"
                data-categoria="${aba.valor}">${escaparHtml(aba.texto)}</button>`;
        }).join('');
    }

    function produtosVisiveis() {
        const termo = normalizar(busca.trim());
        return produtos.filter(p => {
            if (categoriaAtual !== 'TODOS' && p.categoria !== categoriaAtual) return false;
            if (!termo) return true;
            const categoria = CATEGORIAS[p.categoria] ? CATEGORIAS[p.categoria].aba : '';
            return normalizar(p.nome).includes(termo) || normalizar(categoria).includes(termo);
        });
    }

    function renderizarLista() {
        const visiveis = produtosVisiveis();

        if (produtos.length === 0) {
            el('lc-lista').innerHTML = '<p class="lc-vazio">Nenhum produto ativo no catálogo.</p>';
            return;
        }
        if (visiveis.length === 0) {
            el('lc-lista').innerHTML = '<p class="lc-vazio">Nenhum produto encontrado.</p>';
            return;
        }

        el('lc-lista').innerHTML = visiveis.map(p => {
            const id = Number(p.id);
            const qtd = quantidades.get(id) || 0;
            const subtotal = Number(p.precoUnitario) * qtd;
            const tag = CATEGORIAS[p.categoria] ? CATEGORIAS[p.categoria].tag : p.categoria;
            const nome = escaparHtml(p.nome);

            return `
                <div class="lc-produto${qtd > 0 ? ' selecionado' : ''}">
                    <span class="lc-produto-icone" aria-hidden="true">${ICONES_CATEGORIA[p.categoria] || ICONES_CATEGORIA.ROOM_SERVICE}</span>
                    <div class="lc-produto-info">
                        <strong>${nome}</strong>
                        <span><span class="lc-tag">${escaparHtml(tag)}</span> • ${escaparHtml(formatarMoeda(p.precoUnitario))} un.</span>
                    </div>
                    <div class="lc-contador">
                        <button type="button" data-id="${id}" data-passo="-1" aria-label="Diminuir ${nome}"${qtd === 0 ? ' disabled' : ''}>−</button>
                        <input type="number" class="lc-qtd-input" data-id="${id}" min="0" max="99" value="${qtd}" aria-label="Quantidade de ${nome}">
                        <button type="button" data-id="${id}" data-passo="1" aria-label="Aumentar ${nome}"${qtd >= 99 ? ' disabled' : ''}>+</button>
                    </div>
                    <div class="lc-subtotal">
                        <span>Subtotal</span>
                        <strong>${escaparHtml(formatarMoeda(subtotal))}</strong>
                    </div>
                </div>
            `;
        }).join('');
    }

    function itensSelecionados() {
        return produtos
            .filter(p => (quantidades.get(Number(p.id)) || 0) > 0)
            .map(p => ({ produtoId: Number(p.id), quantidade: quantidades.get(Number(p.id)) }));
    }

    function renderizarResumo() {
        const itens = itensSelecionados();
        const unidades = itens.reduce((soma, i) => soma + i.quantidade, 0);
        const total = window.pedidoService.calcularTotal(itens, produtos);

        el('lc-resumo-itens').textContent = itens.length === 0
            ? 'Nenhum item selecionado'
            : `${itens.length} ${itens.length === 1 ? 'item selecionado' : 'itens selecionados'} (${unidades} ${unidades === 1 ? 'unidade' : 'unidades'})`;
        el('lc-total').textContent = formatarMoeda(total);

        const botao = el('lc-btn-confirmar');
        botao.disabled = itens.length === 0 || salvando;
        botao.innerHTML = salvando
            ? 'Lançando...'
            : `${svg.check} Confirmar Lançamento no Quarto (${escaparHtml(formatarMoeda(total))})`;
    }

    function alterarQuantidade(id, passo) {
        const atual = quantidades.get(id) || 0;
        quantidades.set(id, Math.max(0, Math.min(99, atual + passo)));
        renderizarLista();
        renderizarResumo();
    }

    // ---------- Salvar ----------

    async function confirmar() {
        const itens = itensSelecionados();
        if (itens.length === 0 || salvando) return;

        salvando = true;
        el('lc-alerta').innerHTML = '';
        renderizarResumo();

        try {
            await window.pedidoService.cadastrar(contexto.hospedeAtual.reservaId, itens, produtos);
            const instancia = obterModal();
            if (instancia) instancia.hide();
            if (typeof contexto.aoSalvar === 'function') contexto.aoSalvar(itens.length);
        } catch (erro) {
            el('lc-alerta').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Erro ao lançar consumo.')}</div>`;
        } finally {
            salvando = false;
            renderizarResumo();
        }
    }

    /**
     * Abre o modal para o quarto ocupado.
     * @param {{ quarto: { numero, tipo }, hospedeAtual: { nome, reservaId }, aoSalvar?: Function }} dados
     */
    async function abrir(dados) {
        if (!dados || !dados.quarto || !dados.hospedeAtual) return;

        garantirModalNoDom();
        contexto = dados;
        produtos = [];
        quantidades.clear();
        categoriaAtual = 'TODOS';
        busca = '';
        el('lc-busca').value = '';
        el('lc-alerta').innerHTML = '';

        const tipo = window.reservaService.rotularTipoQuarto(dados.quarto.tipo);
        el('lc-titulo').innerHTML =
            `Lançar Consumo • Quarto ${escaparHtml(dados.quarto.numero)} (${escaparHtml(tipo)}) <span class="lc-badge">● Ocupado</span>`;
        el('lc-subtitulo').innerHTML =
            `Titular: <strong>${escaparHtml(dados.hospedeAtual.nome)}</strong> • Identificador de Comanda: <code>${escaparHtml(identificadorComanda())}</code>`;

        el('lc-abas').innerHTML = '';
        el('lc-lista').innerHTML = '<p class="lc-vazio">Carregando produtos...</p>';
        renderizarResumo();

        const instancia = obterModal();
        if (instancia) instancia.show();

        try {
            produtos = await window.pedidoService.listarProdutosAtivos();
            renderizarAbas();
            renderizarLista();
            renderizarResumo();
        } catch (erro) {
            el('lc-lista').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Não foi possível carregar o catálogo.')}</div>`;
        }
    }

    return { abrir };
})();