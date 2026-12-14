/**
 * gestao-equipe.js - Painel Admin: gestão de funcionários (PB-33), exclusivo do Dono.
 * Reaproveita as classes visuais gh-* da tela de Hóspedes.
 */
window.gestaoEquipe = (function () {
    'use strict';

    let funcionarios = [];
    let carregando = false;
    let erroCarregamento = null;
    let feedbackTopo = null;

    const svg = {
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        editar: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.3a1.5 1.5 0 0 1 2.1 2.1L5 12.8l-3 .7.7-3 8.6-8.2z"/></svg>',
        lixeira: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4M6.5 7v4.5M9.5 7v4.5M3.8 4l.6 9.2a1.2 1.2 0 0 0 1.2 1.1h4.8a1.2 1.2 0 0 0 1.2-1.1L12.2 4"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
    };

    const el = id => document.getElementById(id);
    const servico = () => window.funcionarioService;

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function ordenarPorNome(lista) {
        return [...lista].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR', { sensitivity: 'base' }));
    }

    function opcoes(mapa) {
        return '<option value="">Selecione...</option>' +
            Object.entries(mapa).map(([codigo, nome]) => `<option value="${codigo}">${escaparHtml(nome)}</option>`).join('');
    }

    function campo(id, rotulo, controle) {
        return `
            <div class="gh-campo-grupo">
                <label for="eq-${id}" class="gh-label">${rotulo}</label>
                ${controle}
                <div class="gh-erro-campo" id="eq-erro-${id.replace(/^(input|select)-/, '')}"></div>
            </div>
        `;
    }

    function montarPagina() {
        return `
            <section class="area-conteudo" id="gestao-equipe-view">
                <header class="gh-cabecalho">
                    <div class="gh-cabecalho-textos">
                        <h2 class="gh-titulo">Equipe</h2>
                        <p class="gh-subtitulo">Funcionários com acesso ao sistema e seus perfis</p>
                    </div>
                    <button type="button" class="gh-btn-novo" id="eq-btn-novo">
                        <span class="gh-btn-novo-icone" aria-hidden="true">${svg.mais}</span>
                        <span>Novo funcionário</span>
                    </button>
                </header>

                <div id="eq-feedback-topo"></div>
                <div id="eq-conteudo-tabela"></div>

                <div class="modal fade" id="eq-modal-funcionario" tabindex="-1" aria-labelledby="eq-titulo-modal" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content eq-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="eq-titulo-modal">Novo funcionário</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <form id="eq-form" class="gh-modal-form" novalidate>
                                <div id="eq-alerta-modal"></div>
                                <input type="hidden" id="eq-input-id">
                                ${campo('input-nome', 'NOME', '<input type="text" id="eq-input-nome" class="gh-input" maxlength="150" autocomplete="off">')}
                                ${campo('input-email', 'E-MAIL', '<input type="email" id="eq-input-email" class="gh-input" maxlength="150" autocomplete="off">')}
                                ${campo('input-cargo', 'CARGO', '<input type="text" id="eq-input-cargo" class="gh-input" maxlength="80" placeholder="Ex: Recepcionista" autocomplete="off">')}
                                <div class="eq-linha">
                                    ${campo('select-turno', 'TURNO', `<select id="eq-select-turno" class="gh-input">${opcoes(servico().TURNOS)}</select>`)}
                                    ${campo('select-perfil', 'PERFIL', `<select id="eq-select-perfil" class="gh-input">${opcoes(servico().PERFIS)}</select>`)}
                                </div>
                                ${campo('input-senha', 'SENHA <span class="gh-opcional" id="eq-dica-senha"></span>', '<input type="password" id="eq-input-senha" class="gh-input" maxlength="72" autocomplete="new-password">')}
                                <div class="gh-modal-footer">
                                    <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                    <button type="submit" class="gh-btn-salvar-modal" id="eq-btn-salvar">Salvar</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>

                <div class="modal fade" id="eq-modal-inativar" tabindex="-1" aria-labelledby="eq-titulo-inativar" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content eq-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo gh-titulo-perigo" id="eq-titulo-inativar">Inativar funcionário</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <div class="gh-modal-corpo-alerta">
                                <div id="eq-alerta-inativar"></div>
                                <input type="hidden" id="eq-input-inativar-id">
                                <p class="gh-modal-subtitulo mb-3">Tem certeza de que deseja inativar <strong id="eq-nome-inativar"></strong>?</p>
                                <div class="gh-aviso-preservacao">O funcionário perde o acesso ao sistema imediatamente. O cadastro e o histórico continuam preservados.</div>
                            </div>
                            <div class="gh-modal-footer">
                                <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                <button type="button" class="gh-btn-perigo-modal" id="eq-btn-confirmar-inativar">Inativar Funcionário</button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        `;
    }

    function renderizarFeedbackTopo() {
        const container = el('eq-feedback-topo');
        if (!container) return;
        container.innerHTML = feedbackTopo
            ? `<div class="gh-alerta gh-alerta-sucesso" role="alert"><span>${escaparHtml(feedbackTopo)}</span>
               <button type="button" class="gh-alerta-fechar" aria-label="Fechar aviso">&times;</button></div>`
            : '';
        const fechar = container.querySelector('.gh-alerta-fechar');
        if (fechar) fechar.addEventListener('click', () => { feedbackTopo = null; renderizarFeedbackTopo(); });
    }

    function montarLinha(f) {
        const id = Number(f.id);
        const nome = escaparHtml(f.nome);
        const ehVoce = Number(window.sessaoUsuario.obter()?.id) === id;
        const badge = f.ativo
            ? '<span class="gh-badge gh-badge-ativo"><span class="gh-badge-ponto" aria-hidden="true"></span>Ativo</span>'
            : '<span class="gh-badge gh-badge-inativo"><span class="gh-badge-ponto" aria-hidden="true"></span>Inativo</span>';
        const tituloInativar = ehVoce ? 'Você não pode inativar a própria conta' : (f.ativo ? 'Inativar funcionário' : 'Funcionário inativo');
        return `
            <tr data-funcionario-id="${id}">
                <td>
                    <span class="gh-nome-hospede">${nome}${ehVoce ? ' <span class="gh-opcional">(você)</span>' : ''}</span>
                    <span class="gh-email-hospede">${escaparHtml(f.email)}</span>
                </td>
                <td data-label="Cargo">${escaparHtml(f.cargo)}</td>
                <td data-label="Turno">${escaparHtml(servico().TURNOS[f.turno] || f.turno)}</td>
                <td data-label="Perfil">${escaparHtml(servico().PERFIS[f.perfil] || f.perfil)}</td>
                <td data-label="Situação">${badge}</td>
                <td class="gh-col-acoes">
                    <div class="gh-acoes-grupo">
                        <button type="button" class="gh-btn-acao" data-acao="editar-funcionario" data-id="${id}"
                            title="Editar funcionário" aria-label="Editar funcionário ${nome}">${svg.editar}</button>
                        <button type="button" class="gh-btn-acao gh-btn-acao-inativar" data-acao="inativar-funcionario" data-id="${id}"
                            title="${tituloInativar}" aria-label="Inativar funcionário ${nome}"
                            ${f.ativo && !ehVoce ? '' : 'disabled'}>${svg.lixeira}</button>
                    </div>
                </td>
            </tr>
        `;
    }

    function renderizarTabela() {
        const container = el('eq-conteudo-tabela');
        if (!container) return;

        if (carregando) {
            container.innerHTML = '<div class="gh-estado" role="status"><div class="gh-estado-titulo">Carregando equipe...</div></div>';
            return;
        }
        if (erroCarregamento) {
            container.innerHTML = `
                <div class="gh-estado gh-estado-erro" role="alert">
                    <div class="gh-estado-titulo">Erro ao carregar a equipe</div>
                    <div class="gh-estado-texto">${escaparHtml(erroCarregamento)}</div>
                    <button type="button" class="gh-btn gh-btn-primario mt-2" id="eq-btn-tentar">Tentar novamente</button>
                </div>
            `;
            el('eq-btn-tentar').addEventListener('click', carregar);
            return;
        }

        container.innerHTML = `
            <div class="gh-tabela-card">
                <div class="gh-tabela-responsiva">
                    <table class="gh-tabela">
                        <thead>
                            <tr>
                                <th scope="col">NOME</th>
                                <th scope="col">CARGO</th>
                                <th scope="col">TURNO</th>
                                <th scope="col">PERFIL</th>
                                <th scope="col">SITUAÇÃO</th>
                                <th scope="col" class="gh-col-acoes">AÇÕES</th>
                            </tr>
                        </thead>
                        <tbody>${funcionarios.map(montarLinha).join('')}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    async function carregar() {
        carregando = true;
        erroCarregamento = null;
        renderizarTabela();
        try {
            funcionarios = ordenarPorNome(await servico().listar());
        } catch (erro) {
            erroCarregamento = erro?.message || 'Não foi possível carregar a equipe.';
        } finally {
            carregando = false;
            renderizarTabela();
        }
    }

    function substituirNaLista(f) {
        const i = funcionarios.findIndex(x => Number(x.id) === Number(f.id));
        if (i >= 0) funcionarios[i] = f; else funcionarios.push(f);
        funcionarios = ordenarPorNome(funcionarios);
    }

    function modal(id) {
        return window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el(id)) : null;
    }

    const campos = {
        nome: 'eq-input-nome', email: 'eq-input-email', cargo: 'eq-input-cargo',
        turno: 'eq-select-turno', perfil: 'eq-select-perfil', senha: 'eq-input-senha'
    };

    function limparErros() {
        el('eq-alerta-modal').innerHTML = '';
        Object.entries(campos).forEach(([nome, input]) => {
            el(input).classList.remove('gh-input-invalido');
            el(`eq-erro-${nome}`).textContent = '';
        });
    }

    function abrirModal(f) {
        limparErros();
        el('eq-titulo-modal').textContent = f ? 'Editar funcionário' : 'Novo funcionário';
        el('eq-dica-senha').textContent = f ? '(deixe em branco para manter)' : '';
        el('eq-input-id').value = f ? f.id : '';
        el('eq-input-nome').value = f ? f.nome : '';
        el('eq-input-email').value = f ? f.email : '';
        el('eq-input-cargo').value = f ? f.cargo : '';
        el('eq-select-turno').value = f ? f.turno : '';
        el('eq-select-perfil').value = f ? f.perfil : '';
        el('eq-input-senha').value = '';
        const instancia = modal('eq-modal-funcionario');
        if (instancia) instancia.show();
        setTimeout(() => el('eq-input-nome').focus(), 120);
    }

    async function salvar(evento) {
        evento.preventDefault();
        limparErros();
        const id = el('eq-input-id').value;
        const dados = Object.fromEntries(Object.entries(campos).map(([nome, input]) => [nome, el(input).value]));
        const validacao = servico().validarDadosFuncionario(dados, Boolean(id));

        Object.entries(validacao.erros).forEach(([nome, mensagem]) => {
            el(campos[nome]).classList.add('gh-input-invalido');
            el(`eq-erro-${nome}`).textContent = mensagem;
        });
        if (!validacao.valido) return;

        const botao = el('eq-btn-salvar');
        botao.disabled = true;
        botao.textContent = 'Salvando...';
        try {
            const salvo = id ? await servico().atualizar(id, validacao.payload) : await servico().cadastrar(validacao.payload);
            substituirNaLista(salvo);
            const instancia = modal('eq-modal-funcionario');
            if (instancia) instancia.hide();
            feedbackTopo = `Funcionário "${salvo.nome}" ${id ? 'atualizado' : 'cadastrado'} com sucesso!`;
            renderizarFeedbackTopo();
            renderizarTabela();
        } catch (erro) {
            el('eq-alerta-modal').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro.message || 'Erro ao salvar o funcionário.')}</div>`;
        } finally {
            botao.disabled = false;
            botao.textContent = 'Salvar';
        }
    }

    function abrirModalInativar(f) {
        el('eq-alerta-inativar').innerHTML = '';
        el('eq-input-inativar-id').value = f.id;
        el('eq-nome-inativar').textContent = f.nome;
        const instancia = modal('eq-modal-inativar');
        if (instancia) instancia.show();
    }

    async function confirmarInativacao() {
        const id = el('eq-input-inativar-id').value;
        if (!id) return;
        const botao = el('eq-btn-confirmar-inativar');
        botao.disabled = true;
        botao.textContent = 'Inativando...';
        try {
            const inativado = await servico().inativar(id);
            substituirNaLista(inativado);
            const instancia = modal('eq-modal-inativar');
            if (instancia) instancia.hide();
            feedbackTopo = `Funcionário "${inativado.nome}" inativado e desconectado do sistema.`;
            renderizarFeedbackTopo();
            renderizarTabela();
        } catch (erro) {
            el('eq-alerta-inativar').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-3">${escaparHtml(erro.message || 'Erro ao inativar o funcionário.')}</div>`;
        } finally {
            botao.disabled = false;
            botao.textContent = 'Inativar Funcionário';
        }
    }

    function configurarEventos() {
        el('eq-btn-novo').addEventListener('click', () => abrirModal(null));
        el('eq-form').addEventListener('submit', salvar);
        el('eq-btn-confirmar-inativar').addEventListener('click', confirmarInativacao);
        Object.entries(campos).forEach(([nome, input]) => {
            el(input).addEventListener('input', () => {
                el(input).classList.remove('gh-input-invalido');
                el(`eq-erro-${nome}`).textContent = '';
            });
        });
        el('eq-conteudo-tabela').addEventListener('click', evento => {
            const botao = evento.target.closest('button[data-acao]');
            if (!botao || botao.disabled) return;
            const f = funcionarios.find(x => Number(x.id) === Number(botao.dataset.id));
            if (!f) return;
            if (botao.dataset.acao === 'editar-funcionario') abrirModal(f);
            if (botao.dataset.acao === 'inativar-funcionario') abrirModalInativar(f);
        });
    }

    /** Chamado pelo roteador (rota #equipe, só Dono). */
    function renderizar() {
        const container = el('app-conteudo');
        if (!container) return;
        container.innerHTML = montarPagina();
        feedbackTopo = null;
        configurarEventos();
        carregar();
    }

    return { renderizar, carregar };
})();
