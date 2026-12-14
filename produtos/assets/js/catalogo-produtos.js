/**
 * catalogo-produtos.js - Tela do Catálogo de Insumos (PB-19)
 * Reaproveita as classes visuais gh-* da tela de Hóspedes. A página é montada aqui,
 * então funciona igual com servidor HTTP ou abrindo o arquivo direto.
 */
window.catalogoProdutos = (function () {
    'use strict';

    let produtos = [];
    let filtroCategoria = '';
    let mostrarInativos = true;
    let carregando = false;
    let erroCarregamento = null;
    let feedbackTopo = null; // { tipo: 'sucesso' | 'erro', mensagem }

    const svg = {
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        editar: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.3a1.5 1.5 0 0 1 2.1 2.1L5 12.8l-3 .7.7-3 8.6-8.2z"/></svg>',
        lixeira: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4M6.5 7v4.5M9.5 7v4.5M3.8 4l.6 9.2a1.2 1.2 0 0 0 1.2 1.1h4.8a1.2 1.2 0 0 0 1.2-1.1L12.2 4"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
    };

    const el = id => document.getElementById(id);

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function ordenarPorNome(lista) {
        return [...lista].sort((a, b) =>
            String(a.nome).localeCompare(String(b.nome), 'pt-BR', { sensitivity: 'base' }));
    }

    function opcoesCategoria(primeiraOpcao) {
        const opcoes = Object.entries(window.produtoService.CATEGORIAS)
            .map(([codigo, nome]) => `<option value="${codigo}">${escaparHtml(nome)}</option>`)
            .join('');
        return `<option value="">${primeiraOpcao}</option>${opcoes}`;
    }

    function montarPagina() {
        return `
            <section class="area-conteudo" id="catalogo-produtos-view">
                <header class="gh-cabecalho">
                    <div class="gh-cabecalho-textos">
                        <h2 class="gh-titulo">Catálogo</h2>
                        <p class="gh-subtitulo">Produtos e serviços disponíveis para lançamento na conta dos hóspedes</p>
                    </div>
                    <button type="button" class="gh-btn-novo" id="cp-btn-novo-produto">
                        <span class="gh-btn-novo-icone" aria-hidden="true">${svg.mais}</span>
                        <span>Novo produto</span>
                    </button>
                </header>

                <div id="cp-feedback-topo"></div>

                <div class="cp-filtros">
                    <select id="cp-filtro-categoria" class="gh-input cp-filtro-select" aria-label="Filtrar por categoria">
                        ${opcoesCategoria('Todas as categorias')}
                    </select>
                    <label class="cp-filtro-inativos">
                        <input type="checkbox" id="cp-filtro-inativos" checked>
                        Mostrar inativos
                    </label>
                </div>

                <div id="cp-conteudo-tabela"></div>

                <div class="modal fade" id="cp-modal-produto" tabindex="-1" aria-labelledby="cp-titulo-modal-produto" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content cp-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="cp-titulo-modal-produto">Novo produto</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <form id="cp-form-produto" class="gh-modal-form" novalidate>
                                <div id="cp-alerta-modal-produto"></div>
                                <input type="hidden" id="cp-input-id">
                                <div class="gh-campo-grupo">
                                    <label for="cp-input-nome" class="gh-label">NOME</label>
                                    <input type="text" id="cp-input-nome" class="gh-input" placeholder="Ex: Água Mineral sem Gás 500ml" maxlength="150" autocomplete="off">
                                    <div class="gh-erro-campo" id="cp-erro-nome"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="cp-select-categoria" class="gh-label">CATEGORIA</label>
                                    <select id="cp-select-categoria" class="gh-input">${opcoesCategoria('Selecione...')}</select>
                                    <div class="gh-erro-campo" id="cp-erro-categoria"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="cp-input-preco" class="gh-label">PREÇO UNITÁRIO (R$)</label>
                                    <input type="text" id="cp-input-preco" class="gh-input" placeholder="0,00" inputmode="decimal" autocomplete="off">
                                    <div class="gh-erro-campo" id="cp-erro-preco"></div>
                                </div>
                                <div class="gh-modal-footer">
                                    <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                    <button type="submit" class="gh-btn-salvar-modal" id="cp-btn-salvar-produto">Salvar</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>

                <div class="modal fade" id="cp-modal-inativar" tabindex="-1" aria-labelledby="cp-titulo-modal-inativar" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content cp-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo gh-titulo-perigo" id="cp-titulo-modal-inativar">Inativar produto</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <div class="gh-modal-corpo-alerta">
                                <div id="cp-alerta-modal-inativar"></div>
                                <input type="hidden" id="cp-input-inativar-id">
                                <p class="gh-modal-subtitulo mb-3">
                                    Tem certeza de que deseja inativar <strong id="cp-nome-produto-inativar"></strong>?
                                </p>
                                <div class="gh-aviso-preservacao">
                                    O produto deixará de aparecer nas opções de novos pedidos, mas os consumos já lançados nas estadias continuam preservados.
                                </div>
                            </div>
                            <div class="gh-modal-footer">
                                <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                <button type="button" class="gh-btn-perigo-modal" id="cp-btn-confirmar-inativar">Inativar Produto</button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        `;
    }

    function renderizarFeedbackTopo() {
        const container = el('cp-feedback-topo');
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

    function montarBadge(ativo) {
        const classe = ativo ? 'gh-badge-ativo' : 'gh-badge-inativo';
        return `<span class="gh-badge ${classe}"><span class="gh-badge-ponto" aria-hidden="true"></span>${ativo ? 'Ativo' : 'Inativo'}</span>`;
    }

    function montarLinha(produto) {
        const id = Number(produto.id);
        const nome = escaparHtml(produto.nome);
        return `
            <tr data-produto-id="${id}">
                <td><span class="gh-nome-hospede">${nome}</span></td>
                <td data-label="Categoria">${escaparHtml(window.produtoService.nomeCategoria(produto.categoria))}</td>
                <td data-label="Preço">${escaparHtml(window.produtoService.formatarPreco(produto.precoUnitario))}</td>
                <td data-label="Situação">${montarBadge(produto.ativo)}</td>
                <td class="gh-col-acoes">
                    <div class="gh-acoes-grupo">
                        <button type="button" class="gh-btn-acao" data-acao="editar-produto" data-id="${id}"
                            title="Editar produto" aria-label="Editar produto ${nome}">${svg.editar}</button>
                        <button type="button" class="gh-btn-acao gh-btn-acao-inativar" data-acao="inativar-produto" data-id="${id}"
                            title="${produto.ativo ? 'Inativar produto' : 'Produto inativo'}" aria-label="Inativar produto ${nome}"
                            ${produto.ativo ? '' : 'disabled'}>${svg.lixeira}</button>
                    </div>
                </td>
            </tr>
        `;
    }

    function renderizarTabela() {
        const container = el('cp-conteudo-tabela');
        if (!container) return;

        if (carregando) {
            container.innerHTML = '<div class="gh-estado" role="status"><div class="gh-estado-titulo">Carregando catálogo...</div></div>';
            return;
        }
        if (erroCarregamento) {
            container.innerHTML = `
                <div class="gh-estado gh-estado-erro" role="alert">
                    <div class="gh-estado-titulo">Erro ao carregar o catálogo</div>
                    <div class="gh-estado-texto">${escaparHtml(erroCarregamento)}</div>
                    <button type="button" class="gh-btn gh-btn-primario mt-2" id="cp-btn-tentar-novamente">Tentar novamente</button>
                </div>
            `;
            el('cp-btn-tentar-novamente').addEventListener('click', carregarProdutos);
            return;
        }

        const visiveis = produtos.filter(p =>
            (!filtroCategoria || p.categoria === filtroCategoria) && (mostrarInativos || p.ativo));

        if (visiveis.length === 0) {
            const titulo = produtos.length === 0 ? 'Nenhum produto cadastrado.' : 'Nenhum produto para os filtros escolhidos.';
            container.innerHTML = `<div class="gh-estado"><div class="gh-estado-titulo">${titulo}</div></div>`;
            return;
        }

        container.innerHTML = `
            <div class="gh-tabela-card">
                <div class="gh-tabela-responsiva">
                    <table class="gh-tabela">
                        <thead>
                            <tr>
                                <th scope="col">NOME</th>
                                <th scope="col">CATEGORIA</th>
                                <th scope="col">PREÇO</th>
                                <th scope="col">SITUAÇÃO</th>
                                <th scope="col" class="gh-col-acoes">AÇÕES</th>
                            </tr>
                        </thead>
                        <tbody>${visiveis.map(montarLinha).join('')}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    async function carregarProdutos() {
        carregando = true;
        erroCarregamento = null;
        renderizarTabela();
        try {
            produtos = ordenarPorNome(await window.produtoService.listar());
        } catch (erro) {
            erroCarregamento = erro?.message || 'Não foi possível carregar o catálogo.';
        } finally {
            carregando = false;
            renderizarTabela();
        }
    }

    function substituirNaLista(produto) {
        const indice = produtos.findIndex(p => Number(p.id) === Number(produto.id));
        if (indice >= 0) produtos[indice] = produto; else produtos.push(produto);
        produtos = ordenarPorNome(produtos);
    }

    function modal(id) {
        return window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el(id)) : null;
    }

    const camposForm = {
        nome: { input: 'cp-input-nome', erro: 'cp-erro-nome' },
        categoria: { input: 'cp-select-categoria', erro: 'cp-erro-categoria' },
        precoUnitario: { input: 'cp-input-preco', erro: 'cp-erro-preco' }
    };

    function limparErrosForm() {
        el('cp-alerta-modal-produto').innerHTML = '';
        Object.values(camposForm).forEach(({ input, erro }) => {
            el(input).classList.remove('gh-input-invalido');
            el(erro).textContent = '';
        });
    }

    function abrirModalProduto(produto) {
        limparErrosForm();
        el('cp-titulo-modal-produto').textContent = produto ? 'Editar produto' : 'Novo produto';
        el('cp-input-id').value = produto ? produto.id : '';
        el('cp-input-nome').value = produto ? produto.nome : '';
        el('cp-select-categoria').value = produto ? produto.categoria : '';
        el('cp-input-preco').value = produto ? window.produtoService.precoParaCampo(produto.precoUnitario) : '';
        const instancia = modal('cp-modal-produto');
        if (instancia) instancia.show();
        setTimeout(() => el('cp-input-nome').focus(), 120);
    }

    async function salvarProduto(evento) {
        evento.preventDefault();
        limparErrosForm();

        const validacao = window.produtoService.validarDadosProduto({
            nome: el('cp-input-nome').value,
            categoria: el('cp-select-categoria').value,
            precoUnitario: el('cp-input-preco').value
        });
        Object.entries(validacao.erros).forEach(([campo, mensagem]) => {
            el(camposForm[campo].input).classList.add('gh-input-invalido');
            el(camposForm[campo].erro).textContent = mensagem;
        });
        if (!validacao.valido) return;

        const id = el('cp-input-id').value;
        const btnSalvar = el('cp-btn-salvar-produto');
        btnSalvar.disabled = true;
        btnSalvar.textContent = 'Salvando...';

        try {
            const salvo = id
                ? await window.produtoService.atualizar(id, validacao.payload)
                : await window.produtoService.cadastrar(validacao.payload);
            substituirNaLista(salvo);
            const instancia = modal('cp-modal-produto');
            if (instancia) instancia.hide();
            feedbackTopo = {
                tipo: 'sucesso',
                mensagem: `Produto "${salvo.nome}" ${id ? 'atualizado' : 'cadastrado'} com sucesso!`
            };
            renderizarFeedbackTopo();
            renderizarTabela();
        } catch (erro) {
            el('cp-alerta-modal-produto').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro.message || 'Erro ao salvar o produto.')}</div>`;
        } finally {
            btnSalvar.disabled = false;
            btnSalvar.textContent = 'Salvar';
        }
    }

    function abrirModalInativacao(produto) {
        el('cp-alerta-modal-inativar').innerHTML = '';
        el('cp-input-inativar-id').value = produto.id;
        el('cp-nome-produto-inativar').textContent = produto.nome;
        const instancia = modal('cp-modal-inativar');
        if (instancia) instancia.show();
    }

    async function confirmarInativacao() {
        const id = el('cp-input-inativar-id').value;
        if (!id) return;

        const btn = el('cp-btn-confirmar-inativar');
        btn.disabled = true;
        btn.textContent = 'Inativando...';

        try {
            const inativado = await window.produtoService.inativar(id);
            substituirNaLista(inativado);
            const instancia = modal('cp-modal-inativar');
            if (instancia) instancia.hide();
            feedbackTopo = { tipo: 'sucesso', mensagem: `Produto "${inativado.nome}" inativado. Histórico de consumos preservado.` };
            renderizarFeedbackTopo();
            renderizarTabela();
        } catch (erro) {
            el('cp-alerta-modal-inativar').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-3">${escaparHtml(erro.message || 'Erro ao inativar o produto.')}</div>`;
        } finally {
            btn.disabled = false;
            btn.textContent = 'Inativar Produto';
        }
    }

    function configurarEventos() {
        el('cp-btn-novo-produto').addEventListener('click', () => abrirModalProduto(null));
        el('cp-form-produto').addEventListener('submit', salvarProduto);
        el('cp-btn-confirmar-inativar').addEventListener('click', confirmarInativacao);

        el('cp-filtro-categoria').addEventListener('change', evento => {
            filtroCategoria = evento.target.value;
            renderizarTabela();
        });
        el('cp-filtro-inativos').addEventListener('change', evento => {
            mostrarInativos = evento.target.checked;
            renderizarTabela();
        });

        Object.values(camposForm).forEach(({ input, erro }) => {
            el(input).addEventListener('input', () => {
                el(input).classList.remove('gh-input-invalido');
                el(erro).textContent = '';
            });
        });

        el('cp-conteudo-tabela').addEventListener('click', evento => {
            const botao = evento.target.closest('button[data-acao]');
            if (!botao || botao.disabled) return;
            const produto = produtos.find(p => Number(p.id) === Number(botao.dataset.id));
            if (!produto) return;
            if (botao.dataset.acao === 'editar-produto') abrirModalProduto(produto);
            if (botao.dataset.acao === 'inativar-produto') abrirModalInativacao(produto);
        });
    }

    /** Chamado pelo roteador: monta a página no container e carrega o catálogo. */
    function renderizar() {
        const container = el('app-conteudo');
        if (!container) return;
        container.innerHTML = montarPagina();
        filtroCategoria = '';
        mostrarInativos = true;
        feedbackTopo = null;
        configurarEventos();
        carregarProdutos();
    }

    return { renderizar, carregarProdutos };
})();
