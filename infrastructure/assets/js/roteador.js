/**
 * roteador.js - Roteador SPA leve para alternância de visões sem recarregar o layout base
 * Conformidade com PB-28, PB-29 e CA-02 da spec.md
 */

const rotas = {
    'painel-quartos': {
        titulo: 'Painel de Quartos',
        desenvolvido: true,
        caminhoArquivo: 'quartos/pages/painel-quartos.html',
        perfisPermitidos: ['Recepcionista', 'Dono'],
        aoRenderizar: () => window.painelQuartos && window.painelQuartos.renderizar(),
        templateFallback: `
            <header class="cabecalho">
                <h2>Painel de Quartos</h2>
                <p class="mb-0 text-muted">
                    Visualização geral e controle de ocupação dos quartos.
                </p>
            </header>
            <section class="area-conteudo" id="painel-quartos-view">
                <div class="p-4 text-center text-muted">
                    <p class="mb-0">Carregando quartos...</p>
                </div>
            </section>
        `
    },
    'hospedes': {
        titulo: 'Hóspedes',
        desenvolvido: true,
        caminhoArquivo: 'hospedes/pages/gestao-hospedes.html',
        perfisPermitidos: ['Recepcionista', 'Dono'],
        aoRenderizar: () => window.gestaoHospedes && window.gestaoHospedes.renderizar(),
        templateFallback: `
            <section class="area-conteudo" id="gestao-hospedes-view">
                <header class="gh-cabecalho">
                    <div class="gh-cabecalho-textos">
                        <h2 class="gh-titulo">Hóspedes</h2>
                        <p class="gh-subtitulo">Cadastro e histórico dos hóspedes do hotel</p>
                    </div>
                    <div class="gh-cabecalho-acoes">
                        <button type="button" class="gh-btn-novo" id="btn-novo-hospede">
                            <span class="gh-btn-novo-icone" id="gh-icone-novo" aria-hidden="true"></span>
                            <span>Novo hóspede</span>
                        </button>
                    </div>
                </header>
                <div id="gh-feedback-topo"></div>
                <form class="gh-busca-form" id="form-busca-hospede" role="search" novalidate>
                    <div class="gh-busca-wrapper">
                        <span class="gh-busca-icone" id="gh-icone-busca" aria-hidden="true"></span>
                        <input type="search" id="input-busca-hospede" class="gh-busca-input" placeholder="Buscar por nome ou CPF..." autocomplete="off" aria-label="Buscar por nome ou CPF">
                        <button type="button" id="btn-limpar-busca-hospede" class="gh-busca-limpar d-none" title="Limpar busca" aria-label="Limpar busca">&times;</button>
                    </div>
                </form>
                <div id="gh-conteudo-tabela"></div>
                <div class="modal fade" id="modal-cadastro-hospede" tabindex="-1" aria-labelledby="titulo-modal-cadastro-hospede" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="titulo-modal-cadastro-hospede">Novo hóspede</h3>
                                <button type="button" class="gh-modal-fechar" id="gh-btn-fechar-modal" data-bs-dismiss="modal" aria-label="Fechar"></button>
                            </div>
                            <p class="gh-modal-subtitulo">Preencha os dados para registrar um novo hóspede.</p>
                            <form id="form-cadastro-hospede" class="gh-modal-form" novalidate>
                                <div id="gh-alerta-modal"></div>
                                <div class="gh-campo-grupo">
                                    <label for="input-nome-hospede" class="gh-label">NOME COMPLETO</label>
                                    <input type="text" id="input-nome-hospede" name="nomeCompleto" class="gh-input" placeholder="Ex: Mariana Silva" maxlength="150" autocomplete="name" required>
                                    <div class="gh-erro-campo" id="erro-nome-hospede"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="input-cpf-hospede" class="gh-label">CPF</label>
                                    <input type="text" id="input-cpf-hospede" name="cpf" class="gh-input" placeholder="000.000.000-00" maxlength="14" inputmode="numeric" autocomplete="off" required>
                                    <div class="gh-erro-campo" id="erro-cpf-hospede"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="input-telefone-hospede" class="gh-label">TELEFONE</label>
                                    <input type="tel" id="input-telefone-hospede" name="telefone" class="gh-input" placeholder="(00) 00000-0000" maxlength="15" inputmode="tel" autocomplete="tel" required>
                                    <div class="gh-erro-campo" id="erro-telefone-hospede"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="input-email-hospede" class="gh-label">EMAIL <span class="gh-opcional">(opcional)</span></label>
                                    <input type="email" id="input-email-hospede" name="email" class="gh-input" placeholder="usuario@gmail.com" maxlength="150" autocomplete="email">
                                    <div class="gh-erro-campo" id="erro-email-hospede"></div>
                                </div>
                                <div class="gh-modal-footer">
                                    <button type="button" class="gh-btn-cancelar-modal" id="btn-cancelar-hospede" data-bs-dismiss="modal">Cancelar</button>
                                    <button type="submit" class="gh-btn-salvar-modal" id="btn-salvar-hospede">Salvar</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
                <div class="modal fade" id="modal-edicao-hospede" tabindex="-1" aria-labelledby="titulo-modal-edicao-hospede" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="titulo-modal-edicao-hospede">Editar hóspede</h3>
                                <button type="button" class="gh-modal-fechar" id="gh-btn-fechar-modal-edicao" data-bs-dismiss="modal" aria-label="Fechar"></button>
                            </div>
                            <p class="gh-modal-subtitulo">Atualize os dados de contato do hóspede.</p>
                            <form id="form-edicao-hospede" class="gh-modal-form" novalidate>
                                <div id="gh-alerta-modal-edicao"></div>
                                <input type="hidden" id="input-editar-id-hospede">
                                <div class="gh-campo-grupo">
                                    <label for="input-editar-cpf-hospede" class="gh-label">CPF</label>
                                    <input type="text" id="input-editar-cpf-hospede" class="gh-input gh-input-bloqueado" disabled readonly>
                                    <div class="gh-texto-bloqueado">O CPF não pode ser alterado após o cadastro.</div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="input-editar-nome-hospede" class="gh-label">NOME COMPLETO</label>
                                    <input type="text" id="input-editar-nome-hospede" name="nomeCompleto" class="gh-input" placeholder="Ex: Mariana Silva" maxlength="150" autocomplete="name" required>
                                    <div class="gh-erro-campo" id="erro-editar-nome-hospede"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="input-editar-telefone-hospede" class="gh-label">TELEFONE</label>
                                    <input type="tel" id="input-editar-telefone-hospede" name="telefone" class="gh-input" placeholder="(00) 00000-0000" maxlength="15" inputmode="tel" autocomplete="tel" required>
                                    <div class="gh-erro-campo" id="erro-editar-telefone-hospede"></div>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="input-editar-email-hospede" class="gh-label">EMAIL <span class="gh-opcional">(opcional)</span></label>
                                    <input type="email" id="input-editar-email-hospede" name="email" class="gh-input" placeholder="usuario@gmail.com" maxlength="150" autocomplete="email">
                                    <div class="gh-erro-campo" id="erro-editar-email-hospede"></div>
                                </div>
                                <div class="gh-modal-footer">
                                    <button type="button" class="gh-btn-cancelar-modal" id="btn-cancelar-editar-hospede" data-bs-dismiss="modal">Cancelar</button>
                                    <button type="submit" class="gh-btn-salvar-modal" id="btn-salvar-editar-hospede">Salvar Alterações</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
                <div class="modal fade" id="modal-inativar-hospede" tabindex="-1" aria-labelledby="titulo-modal-inativar-hospede" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo gh-titulo-perigo" id="titulo-modal-inativar-hospede">Inativar hóspede</h3>
                                <button type="button" class="gh-modal-fechar" id="gh-btn-fechar-modal-inativar" data-bs-dismiss="modal" aria-label="Fechar"></button>
                            </div>
                            <div class="gh-modal-corpo-alerta">
                                <div id="gh-alerta-modal-inativar"></div>
                                <input type="hidden" id="input-inativar-id-hospede">
                                <p class="gh-modal-subtitulo mb-3">Tem certeza de que deseja inativar o cadastro de <strong id="nome-hospede-inativar"></strong>?</p>
                                <div class="gh-aviso-preservacao">O hóspede ficará impedido de novos vínculos de hospedagem, mas todos os registros e histórico de estadias e financeiro permanecerão 100% preservados.</div>
                            </div>
                            <div class="gh-modal-footer">
                                <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                <button type="button" class="gh-btn-perigo-modal" id="btn-confirmar-inativar-hospede">Inativar Hóspede</button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        `
    },
    'check-in': {
        titulo: 'Check-in',
        desenvolvido: true,
        caminhoArquivo: 'reservas/pages/check-in.html',
        perfisPermitidos: ['Recepcionista', 'Dono'],
        aoRenderizar: () => window.checkIn && window.checkIn.renderizar(),
        templateFallback: `
            <section class="area-conteudo" id="check-in-view">
                <header class="ci-cabecalho">
                    <h2 class="ci-titulo">Selecione um quarto</h2>
                </header>
                <div id="ci-feedback"></div>
                <div class="ci-barra">
                    <div class="ci-busca">
                        <input type="search" id="ci-busca-quarto" class="ci-busca-input" placeholder="Buscar por número do quarto..." autocomplete="off" aria-label="Buscar por número do quarto">
                    </div>
                    <div class="ci-filtros" id="ci-filtros"></div>
                </div>
                <div id="ci-lista"></div>
            </section>
        `
    },
    'produtos': {
        titulo: 'Catálogo',
        desenvolvido: true,
        perfisPermitidos: ['Recepcionista', 'Dono'],
        // A página é montada por catalogo-produtos.js (sem HTML separado nem template duplicado)
        templateFallback: '',
        aoRenderizar: () => window.catalogoProdutos && window.catalogoProdutos.renderizar()
    },
    'equipe': {
        titulo: 'Equipe',
        desenvolvido: true,
        perfisPermitidos: ['Dono'],
        // Painel Admin (PB-33): montado por gestao-equipe.js
        templateFallback: '',
        aoRenderizar: () => window.gestaoEquipe && window.gestaoEquipe.renderizar()
    },
    'administracao': {
        titulo: 'Relatórios',
        desenvolvido: true,
        caminhoArquivo: 'administracao/pages/painel-admin.html',
        perfisPermitidos: ['Dono'],
        aoRenderizar: () => window.painelAdmin && window.painelAdmin.renderizar(),
        templateFallback: `
            <section class="area-conteudo" id="painel-admin-view">
                <div class="pa-cabecalho-impressao" aria-hidden="true">
                    <div class="pa-cabecalho-impressao-marca">
                        <h1 class="pa-impressao-titulo">Sistema de Hotelaria</h1>
                        <p class="pa-impressao-subtitulo">Demonstrativo Gerencial e Financeiro</p>
                    </div>
                    <div class="pa-cabecalho-impressao-meta">
                        <div><strong>Período:</strong> <span id="pa-impressao-periodo">-</span></div>
                        <div><strong>Emitido em:</strong> <span id="pa-impressao-emissao">-</span></div>
                        <div><strong>Responsável:</strong> <span id="pa-impressao-responsavel">-</span></div>
                    </div>
                </div>

                <header class="pa-cabecalho pa-nao-imprimir">
                    <div class="pa-cabecalho-textos">
                        <h2 class="pa-titulo">Painel Administrativo</h2>
                        <p class="pa-subtitulo">Dashboard gerencial, ocupação e relatório financeiro por período</p>
                    </div>
                    <div class="pa-cabecalho-acoes">
                        <button type="button" class="pa-btn-imprimir" id="pa-btn-imprimir" disabled>
                            <span class="pa-btn-imprimir-icone" aria-hidden="true">
                                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M4 6V2h8v4" />
                                    <path d="M4 12H2.5A1.5 1.5 0 0 1 1 10.5v-3A1.5 1.5 0 0 1 2.5 6h11A1.5 1.5 0 0 1 15 7.5v3a1.5 1.5 0 0 1-1.5 1.5H12" />
                                    <rect x="4" y="9.5" width="8" height="4.5" rx="0.5" />
                                </svg>
                            </span>
                            <span>Imprimir Relatório</span>
                        </button>
                    </div>
                </header>

                <div class="pa-barra-filtros pa-nao-imprimir">
                    <form id="pa-form-periodo" class="pa-form-periodo" novalidate>
                        <div class="pa-campo-data">
                            <label for="pa-input-inicio" class="pa-label">Início</label>
                            <input type="date" id="pa-input-inicio" name="inicio" class="pa-input-data" required>
                        </div>
                        <div class="pa-campo-data">
                            <label for="pa-input-fim" class="pa-label">Fim</label>
                            <input type="date" id="pa-input-fim" name="fim" class="pa-input-data" required>
                        </div>
                        <button type="submit" class="pa-btn-filtrar" id="pa-btn-filtrar">Aplicar período</button>
                    </form>

                    <div class="pa-atalhos" role="group" aria-label="Atalhos de período">
                        <button type="button" class="pa-btn-atalho" data-atalho="7-dias">7 dias</button>
                        <button type="button" class="pa-btn-atalho" data-atalho="30-dias">30 dias</button>
                        <button type="button" class="pa-btn-atalho ativo" data-atalho="mes-atual">Mês atual</button>
                    </div>
                </div>

                <div id="pa-feedback-topo" class="pa-nao-imprimir"></div>

                <div class="pa-abas pa-nao-imprimir" role="tablist" aria-label="Visões do Painel Administrativo">
                    <button type="button" class="pa-aba ativa" id="pa-tab-dashboard" role="tab" aria-selected="true"
                        aria-controls="pa-painel-dashboard" data-aba="dashboard">Dashboard</button>
                    <button type="button" class="pa-aba" id="pa-tab-relatorio" role="tab" aria-selected="false"
                        aria-controls="pa-painel-relatorio" data-aba="relatorio">Relatório Financeiro</button>
                </div>

                <div class="pa-painel-aba" id="pa-painel-dashboard" role="tabpanel" aria-labelledby="pa-tab-dashboard"></div>
                <div class="pa-painel-aba" id="pa-painel-relatorio" role="tabpanel" aria-labelledby="pa-tab-relatorio" hidden></div>

                <footer class="pa-rodape-impressao" aria-hidden="true">
                    Documento gerado internamente pelo Sistema de Hotelaria.
                </footer>
            </section>
        `
    },
    'pedidos': {
        titulo: 'Pedidos',
        desenvolvido: false
    }
};

class Roteador {
    constructor() {
        this.container = document.getElementById('app-conteudo');
        this.rotaPadrao = 'painel-quartos';
        this.iniciar();
    }

    iniciar() {
        window.addEventListener('hashchange', () => this.navegarParaRotaAtual());
        this.navegarParaRotaAtual();
    }

    obterRotaAtual() {
        const hash = window.location.hash.replace(/^#\/?/, '').trim();
        return rotas[hash] ? hash : this.rotaPadrao;
    }

    async navegarParaRotaAtual() {
        const rotaNome = this.obterRotaAtual();
        const config = rotas[rotaNome];

        this.atualizarLinksNavegacao(rotaNome);

        if (!this.usuarioPossuiAcesso(config)) {
            this.renderizarAcessoNegado();
            return;
        }

        if (!config || !config.desenvolvido) {
            this.renderizarModuloEmDesenvolvimento(config ? config.titulo : rotaNome);
            return;
        }

        await this.renderizarRota(config);
    }

    atualizarLinksNavegacao(rotaAtiva) {
        const links = document.querySelectorAll('.sidebar-nav-link');
        links.forEach(link => {
            const rota = link.getAttribute('data-route');
            if (rota === rotaAtiva) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
    }

    async renderizarRota(config) {
        if (!this.container) return;

        try {
            if (config.caminhoArquivo) {
                const resposta = await fetch(config.caminhoArquivo);
                if (resposta.ok) {
                    const html = await resposta.text();
                    this.container.innerHTML = html;
                    this.aposRenderizar(config);
                    return;
                }
            }
        } catch (erro) {
            // Se executando localmente sem servidor HTTP (file://) ou em caso de restrição,
            // renderiza o template de fallback com segurança e sem erros de console.
        }

        this.container.innerHTML = config.templateFallback;
        this.aposRenderizar(config);
    }

    // Scripts dentro do HTML carregado não executam, então a rota pode ter uma função de montagem
    aposRenderizar(config) {
        if (config.aoRenderizar) {
            config.aoRenderizar();
        }
    }

    renderizarModuloEmDesenvolvimento(tituloModulo) {
        if (!this.container) return;

        this.container.innerHTML = `
            <header class="cabecalho">
                <h2>${tituloModulo}</h2>
                <p class="mb-0 text-muted">
                    Gerencie as informações do seu hotel.
                </p>
            </header>

            <section class="area-conteudo">
                <div class="alert alert-info d-flex align-items-center gap-3 p-4 mb-0" role="alert">
                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="#002033" viewBox="0 0 16 16" class="flex-shrink-0">
                        <path d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16zm.93-9.412-1 4.705c-.07.34.029.533.304.533.194 0 .487-.07.686-.246l-.088.416c-.287.346-.92.598-1.465.598-.703 0-1.002-.422-.808-1.319l.738-3.468c.064-.293.006-.399-.287-.47l-.451-.081.082-.381 2.29-.287zM8 5.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/>
                    </svg>
                    <div>
                        <h5 class="alert-heading mb-1 text-dark">Módulo em desenvolvimento para as próximas etapas</h5>
                        <p class="mb-0 text-secondary">
                            Esta funcionalidade faz parte do planejamento de evolução do sistema e estará disponível em breve.
                        </p>
                    </div>
                </div>
            </section>
        `;
    }

    usuarioPossuiAcesso(config) {
        if (!config || !config.perfisPermitidos || config.perfisPermitidos.length === 0) {
            return true;
        }

        const perfilAtual = window.sessaoUsuario ? window.sessaoUsuario.obterPerfil() : localStorage.getItem('usuario_perfil');
        return Boolean(perfilAtual && config.perfisPermitidos.includes(perfilAtual));
    }

    renderizarAcessoNegado() {
        if (!this.container) return;

        this.container.innerHTML = `
            <header class="cabecalho">
                <h2>Acesso Restrito</h2>
                <p class="mb-0 text-muted">
                    Controle de permissões e segurança.
                </p>
            </header>

            <section class="area-conteudo">
                <div class="alert alert-danger d-flex align-items-center gap-3 p-4 mb-0" role="alert">
                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="#842029" viewBox="0 0 16 16" class="flex-shrink-0">
                        <path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2zm3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM5 8h6a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/>
                    </svg>
                    <div>
                        <h5 class="alert-heading mb-1 text-dark">403 - Acesso Não Autorizado</h5>
                        <p class="mb-0 text-secondary">
                            Seu perfil não tem permissão para acessar esta página.
                        </p>
                    </div>
                </div>
            </section>
        `;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.roteador = new Roteador();
});