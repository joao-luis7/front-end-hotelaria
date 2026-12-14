/**
 * ficha-quarto-modal.js - Modal compartilhado Ficha do Quarto (PB-04)
 * Reutilizado pelo Painel de Quartos (quartos/) e pela tela de Check-in (reservas/).
 * Consome GET /api/v1/quartos/{id} e PATCH /api/v1/quartos/{id}/manutencao via window.quartoService.
 */
window.fichaQuartoModal = (function () {
    'use strict';

    let idQuartoAtual = null;
    let quartoDetalhe = null;
    let carregando = false;
    let alterandoManutencao = false;
    let erroCarregamento = null;
    let erroAcao = null;
    let callbacks = {};
    let eventosLigados = false;
    let sequenciaConsulta = 0;
    let acaoAposFechar = null;

    const icones = {
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 2l8 8M10 2L2 10"/></svg>',
        livre: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></svg>',
        ocupado: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5" r="2.5"/><path d="M3 14c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5z"/></svg>',
        manutencao: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.5a3.5 3.5 0 0 0-3.3 4.7L2.5 12a1.4 1.4 0 0 0 2 2l4.8-4.7a3.5 3.5 0 0 0 4.7-3.3l-2 2-1.8-.5-.5-1.8z"/></svg>',
        bloqueado: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
        checkin: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3M2 8h8M7.5 5.2L10.3 8l-2.8 2.8"/></svg>',
        editar: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.3a1.5 1.5 0 0 1 2.1 2.1L5 12.8l-3 .7.7-3 8.6-8.2z"/></svg>',
        info: '<svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M8 7.2V11M8 5v.01"/></svg>',
        quartoFoto: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6"/><path d="M3 14h18"/><path d="M5 10V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/></svg>',
        wifi: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.2a9 9 0 0 1 12 0"/><path d="M4.5 8.8a5.5 5.5 0 0 1 7 0"/><path d="M7 11.4a2 2 0 0 1 2 0"/><circle cx="8" cy="13.2" r="0.6" fill="currentColor"/></svg>',
        ar: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M8 2v12M2 8h12M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4"/></svg>',
        tv: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3" width="13" height="9" rx="1.5"/><path d="M5.5 14h5"/></svg>',
        frigobar: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="1.5" width="9" height="13" rx="1.5"/><path d="M3.5 6h9M6 4v.01M6 8.5v2"/></svg>',
        cofre: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><circle cx="8" cy="8" r="2.2"/><path d="M8 5.8V4.5M8 11.5v-1.3M5.8 8H4.5M11.5 8h-1.3"/></svg>',
        ducha: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a4 4 0 0 1 8 0H4z"/><path d="M8 3V1.5M5.5 10v1.5M8 10.5V12M10.5 10v1.5M6.5 13v1M9.5 13v1"/></svg>',
        comodidadePadrao: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M5.6 8.2l1.6 1.6 3.2-3.4"/></svg>'
    };

    const TEMPLATE_MODAL = `
        <div class="modal fade" id="modal-ficha-quarto" tabindex="-1" aria-labelledby="fq-modal-titulo" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered fq-modal-dialog">
                <div class="modal-content fq-modal-content">
                    <div class="fq-banner" id="fq-banner">
                        <div class="fq-banner-placeholder">
                            <div class="fq-banner-placeholder-icone" aria-hidden="true">${icones.quartoFoto}</div>
                            <span class="fq-banner-placeholder-texto">Ficha do Quarto</span>
                        </div>
                        <button type="button" class="fq-btn-fechar-topo" data-bs-dismiss="modal" aria-label="Fechar ficha do quarto">
                            ${icones.fechar}
                        </button>
                    </div>

                    <div class="fq-corpo" id="fq-corpo"></div>

                    <div class="fq-rodape" id="fq-rodape">
                        <button type="button" class="fq-btn-fechar" data-bs-dismiss="modal">Fechar</button>
                        <div class="fq-rodape-direita" id="fq-rodape-acoes"></div>
                    </div>
                </div>
            </div>
        </div>
    `;

    function obterModal() {
        const elemento = document.getElementById('modal-ficha-quarto');
        return elemento && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(elemento) : null;
    }

    function obterIconeComodidade(nomeComodidade) {
        const texto = String(nomeComodidade || '').toLowerCase();
        if (/wi-?fi|internet/.test(texto)) return icones.wifi;
        if (/ar[\s-]?condicionado|split|climatiz/.test(texto)) return icones.ar;
        if (/tv|televis/.test(texto)) return icones.tv;
        if (/frigobar|minibar|geladeira/.test(texto)) return icones.frigobar;
        if (/cofre|segur/.test(texto)) return icones.cofre;
        if (/ducha|chuveiro|banheira|hidro/.test(texto)) return icones.ducha;
        return icones.comodidadePadrao;
    }

    function montarBannerPlaceholderHtml(legenda) {
        const s = window.quartoService;
        return `
            <div class="fq-banner-placeholder">
                <div class="fq-banner-placeholder-icone" aria-hidden="true">${icones.quartoFoto}</div>
                <span class="fq-banner-placeholder-texto">${s.escaparHtml(legenda)}</span>
            </div>
        `;
    }

    function renderizarBanner(quarto) {
        const banner = document.getElementById('fq-banner');
        if (!banner) return;

        const s = window.quartoService;
        const botaoFecharHtml = `
            <button type="button" class="fq-btn-fechar-topo" data-bs-dismiss="modal" aria-label="Fechar ficha do quarto">
                ${icones.fechar}
            </button>
        `;

        if (!quarto) {
            banner.innerHTML = `${montarBannerPlaceholderHtml('Ficha do Quarto')}${botaoFecharHtml}`;
            return;
        }

        const legenda = `Quarto ${quarto.numero ?? ''} · ${s.rotularTipoQuarto(quarto.tipo)}`.trim();
        const urlSegura = s.validarUrlFoto(quarto.fotoUrl);

        if (urlSegura) {
            banner.innerHTML = `
                <img class="fq-banner-img" id="fq-banner-img" src="${s.escaparHtml(urlSegura)}" alt="Foto do quarto ${s.escaparHtml(quarto.numero)}">
                ${botaoFecharHtml}
            `;
            const img = document.getElementById('fq-banner-img');
            if (img) {
                img.addEventListener('error', () => {
                    banner.innerHTML = `${montarBannerPlaceholderHtml(legenda)}${botaoFecharHtml}`;
                }, { once: true });
            }
        } else {
            banner.innerHTML = `${montarBannerPlaceholderHtml(legenda)}${botaoFecharHtml}`;
        }
    }

    function montarCardCamasHtml(camasNormalizadas) {
        const s = window.quartoService;

        if (camasNormalizadas.length === 0) {
            return `
                <div class="fq-resumo-corpo">
                    <span class="fq-resumo-valor">Não informado</span>
                    <span class="fq-resumo-sub">configuração</span>
                </div>
            `;
        }

        if (camasNormalizadas.length === 1) {
            return `
                <div class="fq-resumo-corpo">
                    <span class="fq-resumo-valor">${s.escaparHtml(camasNormalizadas[0])}</span>
                    <span class="fq-resumo-sub">configuração padrão</span>
                </div>
            `;
        }

        return `
            <div class="fq-resumo-corpo">
                <ul class="fq-camas-lista">
                    ${camasNormalizadas.map(cama => `<li>${s.escaparHtml(cama)}</li>`).join('')}
                </ul>
            </div>
        `;
    }

    function renderizarRodape() {
        const areaAcoes = document.getElementById('fq-rodape-acoes');
        if (!areaAcoes) return;

        if (carregando || erroCarregamento || !quartoDetalhe) {
            areaAcoes.innerHTML = '';
            return;
        }

        const status = quartoDetalhe.status;
        const estaOcupado = status === 'OCUPADO';
        const estaManutencao = status === 'MANUTENCAO';
        const estaDisponivel = status === 'DISPONIVEL';

        const textoManutencao = alterandoManutencao
            ? 'Atualizando...'
            : (estaManutencao ? 'Liberar manutenção' : 'Colocar em manutenção');

        const tituloManutencao = estaOcupado
            ? 'Não é possível colocar um quarto ocupado em manutenção.'
            : (estaManutencao ? 'Liberar quarto da manutenção' : 'Colocar quarto em manutenção');

        const disabledManutencao = (estaOcupado || alterandoManutencao)
            ? ' disabled aria-disabled="true"'
            : '';

        const podeEditar = Boolean(
            window.quartoService &&
            typeof window.quartoService.ehPerfilDono === 'function' &&
            window.quartoService.ehPerfilDono() &&
            window.quartoFormModal
        );

        const botaoEditarHtml = podeEditar
            ? `
                <button type="button" class="fq-btn-editar" id="fq-btn-editar"${alterandoManutencao ? ' disabled' : ''}>
                    ${icones.editar}
                    <span>Editar quarto</span>
                </button>
            `
            : '';

        const botaoCheckInHtml = estaDisponivel
            ? `
                <button type="button" class="fq-btn-checkin" id="fq-btn-iniciar-checkin"${alterandoManutencao ? ' disabled' : ''}>
                    ${icones.checkin}
                    <span>Iniciar check-in</span>
                </button>
            `
            : '';

        areaAcoes.innerHTML = `
            ${botaoEditarHtml}
            <button
                type="button"
                class="fq-btn-manutencao"
                id="fq-btn-manutencao"
                title="${window.quartoService.escaparHtml(tituloManutencao)}"${disabledManutencao}
            >
                ${icones.manutencao}
                <span>${textoManutencao}</span>
            </button>
            ${botaoCheckInHtml}
        `;

        const btnEditar = document.getElementById('fq-btn-editar');
        if (btnEditar && podeEditar) {
            btnEditar.addEventListener('click', executarEditarQuarto);
        }

        const btnManutencao = document.getElementById('fq-btn-manutencao');
        if (btnManutencao && !estaOcupado) {
            btnManutencao.addEventListener('click', executarAlternarManutencao);
        }

        const btnCheckIn = document.getElementById('fq-btn-iniciar-checkin');
        if (btnCheckIn && estaDisponivel) {
            btnCheckIn.addEventListener('click', executarIniciarCheckIn);
        }
    }

    function renderizarCorpo() {
        const corpo = document.getElementById('fq-corpo');
        if (!corpo) return;

        const s = window.quartoService;

        if (carregando) {
            renderizarBanner(null);
            corpo.innerHTML = `
                <div class="fq-estado" role="status">
                    <div class="fq-spinner" aria-hidden="true"></div>
                    <div class="fq-estado-titulo" id="fq-modal-titulo">Carregando informações do quarto...</div>
                    <div class="fq-estado-texto">Consultando especificações, comodidades e disponibilidade.</div>
                </div>
            `;
            renderizarRodape();
            return;
        }

        if (erroCarregamento || !quartoDetalhe) {
            renderizarBanner(null);
            corpo.innerHTML = `
                <div class="fq-estado fq-estado-erro" role="alert">
                    <div class="fq-estado-titulo" id="fq-modal-titulo">Não foi possível carregar a ficha do quarto</div>
                    <div class="fq-estado-texto">${s.escaparHtml(erroCarregamento || 'Ocorreu um erro inesperado ao consultar os detalhes do quarto.')}</div>
                    <button type="button" class="fq-btn-checkin" id="fq-btn-tentar-novamente">Tentar novamente</button>
                </div>
            `;
            const btnTentar = document.getElementById('fq-btn-tentar-novamente');
            if (btnTentar) {
                btnTentar.addEventListener('click', () => carregarDetalhes(idQuartoAtual));
            }
            renderizarRodape();
            return;
        }

        renderizarBanner(quartoDetalhe);

        const metaStatus = s.obterMetaStatus(quartoDetalhe.status);
        const rotuloAcesso = s.rotularTipoAcesso(quartoDetalhe.tipoAcesso);
        const subtitulo = s.formatarSubtituloQuarto(quartoDetalhe.tipo, quartoDetalhe.andar);
        const diariaFormatada = s.formatarMoeda(quartoDetalhe.valorDiaria);
        const capacidadeFormatada = s.formatarCapacidade(quartoDetalhe.capacidade);
        const camas = s.normalizarListaTexto(quartoDetalhe.camas);
        const comodidades = s.normalizarListaTexto(quartoDetalhe.comodidades);
        const observacoes = s.formatarObservacoes(quartoDetalhe.observacoesInternas);

        const tagAcessoHtml = rotuloAcesso
            ? `<span class="fq-tag-acesso">${s.escaparHtml(rotuloAcesso)}</span>`
            : '';

        const alertaAcaoHtml = erroAcao
            ? `<div class="fq-alerta-inline fq-alerta-erro" role="alert">${s.escaparHtml(erroAcao)}</div>`
            : '';

        // Sigilo estrito (Constitution Artigo II.3): exibir hospedeAtual SOMENTE quando status === 'OCUPADO'
        const secaoHospedeHtml = quartoDetalhe.status === 'OCUPADO'
            ? `
                <section class="fq-secao" aria-label="Hóspede atual">
                    <h3 class="fq-secao-titulo">Hóspede Atual</h3>
                    <div class="fq-hospede-card">
                        <span class="fq-hospede-icone" aria-hidden="true">${icones.ocupado}</span>
                        <span class="fq-hospede-nome">${s.escaparHtml(quartoDetalhe.hospedeAtual || 'Hóspede não identificado')}</span>
                    </div>
                </section>
            `
            : '';

        const comodidadesHtml = comodidades.length > 0
            ? `
                <div class="fq-comodidades-lista">
                    ${comodidades.map(item => `
                        <span class="fq-comodidade-chip">
                            <span class="fq-comodidade-icone" aria-hidden="true">${obterIconeComodidade(item)}</span>
                            <span>${s.escaparHtml(item)}</span>
                        </span>
                    `).join('')}
                </div>
            `
            : '<p class="fq-vazio-inline">Nenhuma comodidade cadastrada.</p>';

        corpo.innerHTML = `
            ${alertaAcaoHtml}

            <header class="fq-cabecalho">
                <div class="fq-cabecalho-linha">
                    <h2 class="fq-numero" id="fq-modal-titulo">${s.escaparHtml(quartoDetalhe.numero)}</h2>
                    <span class="fq-badge-status fq-badge-${s.escaparHtml(metaStatus.classe)}">
                        ${icones[metaStatus.icone] || icones.info}
                        <span>${s.escaparHtml(metaStatus.rotulo)}</span>
                    </span>
                    ${tagAcessoHtml}
                </div>
                <p class="fq-subtitulo">${s.escaparHtml(subtitulo)}</p>
            </header>

            <section class="fq-secao" aria-label="Resumo do quarto">
                <h3 class="fq-secao-titulo">Resumo</h3>
                <div class="fq-resumo-grid">
                    <div class="fq-resumo-card">
                        <span class="fq-resumo-rotulo">Diária</span>
                        <div class="fq-resumo-corpo">
                            <span class="fq-resumo-valor fq-resumo-valor-diaria">${s.escaparHtml(diariaFormatada)}</span>
                            <span class="fq-resumo-sub">tarifa base</span>
                        </div>
                    </div>
                    <div class="fq-resumo-card">
                        <span class="fq-resumo-rotulo">Capacidade</span>
                        <div class="fq-resumo-corpo">
                            <span class="fq-resumo-valor">${s.escaparHtml(capacidadeFormatada)}</span>
                            <span class="fq-resumo-sub">máx. recomendado</span>
                        </div>
                    </div>
                    <div class="fq-resumo-card">
                        <span class="fq-resumo-rotulo">Camas</span>
                        ${montarCardCamasHtml(camas)}
                    </div>
                </div>
            </section>

            ${secaoHospedeHtml}

            <section class="fq-secao" aria-label="Comodidades do quarto">
                <h3 class="fq-secao-titulo">Comodidades</h3>
                ${comodidadesHtml}
            </section>

            <section class="fq-secao" aria-label="Observações internas">
                <h3 class="fq-secao-titulo">Observações Internas</h3>
                <div class="fq-observacoes-card">
                    <span class="fq-observacoes-icone" aria-hidden="true">${icones.info}</span>
                    <p class="fq-observacoes-texto${observacoes.vazia ? ' fq-observacoes-vazia' : ''}">${s.escaparHtml(observacoes.texto)}</p>
                </div>
            </section>
        `;

        renderizarRodape();
    }

    async function carregarDetalhes(idQuarto) {
        const idConsulta = ++sequenciaConsulta;
        carregando = true;
        erroCarregamento = null;
        erroAcao = null;
        quartoDetalhe = null;
        renderizarCorpo();

        try {
            const dados = await window.quartoService.buscarDetalhesPorId(idQuarto);
            if (idConsulta !== sequenciaConsulta) return;
            quartoDetalhe = dados;
        } catch (erro) {
            if (idConsulta !== sequenciaConsulta) return;
            erroCarregamento = erro?.message || 'Não foi possível carregar os detalhes do quarto.';
        } finally {
            if (idConsulta === sequenciaConsulta) {
                carregando = false;
                renderizarCorpo();
            }
        }
    }

    async function executarAlternarManutencao() {
        if (!quartoDetalhe || alterandoManutencao || quartoDetalhe.status === 'OCUPADO') return;

        const quartoAntes = quartoDetalhe;
        alterandoManutencao = true;
        erroAcao = null;
        renderizarRodape();

        try {
            const quartoAtualizado = await window.quartoService.alternarManutencao(quartoAntes.id);
            alterandoManutencao = false;
            fechar();

            if (typeof callbacks.aoAlterarManutencao === 'function') {
                callbacks.aoAlterarManutencao(quartoAtualizado, quartoAntes);
            } else if (window.painelQuartos && typeof window.painelQuartos.recarregar === 'function') {
                window.painelQuartos.recarregar();
            }
        } catch (erro) {
            alterandoManutencao = false;
            erroAcao = erro?.message || 'Não foi possível alterar o status de manutenção do quarto.';
            renderizarCorpo();

            // Se houve conflito de concorrência (409), ressincroniza o painel ao fundo
            if (erro?.status === 409) {
                if (typeof callbacks.aoAlterarManutencao === 'function') {
                    callbacks.aoAlterarManutencao(null, quartoAntes);
                } else if (window.painelQuartos && typeof window.painelQuartos.recarregar === 'function') {
                    window.painelQuartos.recarregar();
                }
            }
        }
    }

    function executarEditarQuarto() {
        if (!quartoDetalhe || alterandoManutencao || !window.quartoFormModal) return;

        const quartoSelecionado = quartoDetalhe;
        const callbackEditar = callbacks.aoEditarQuarto;

        acaoAposFechar = () => {
            if (typeof callbackEditar === 'function') {
                callbackEditar(quartoSelecionado);
                return;
            }
            window.quartoFormModal.abrirEdicao(quartoSelecionado.id, {
                aoSalvar: () => {
                    if (window.painelQuartos && typeof window.painelQuartos.recarregar === 'function') {
                        window.painelQuartos.recarregar();
                    }
                    if (window.checkIn && typeof window.checkIn.renderizar === 'function' && window.location.hash === '#check-in') {
                        window.checkIn.renderizar();
                    }
                }
            });
        };

        fechar();
    }

    function executarIniciarCheckIn() {
        if (!quartoDetalhe || quartoDetalhe.status !== 'DISPONIVEL' || alterandoManutencao) return;

        const quartoSelecionado = quartoDetalhe;
        const callbackCustomizado = callbacks.aoIniciarCheckIn;

        acaoAposFechar = () => {
            if (typeof callbackCustomizado === 'function') {
                callbackCustomizado(quartoSelecionado);
                return;
            }
            if (window.checkIn && typeof window.checkIn.definirQuartoPreSelecionado === 'function') {
                window.checkIn.definirQuartoPreSelecionado(quartoSelecionado.id);
            }
            window.location.hash = '#check-in';
        };

        fechar();
    }

    function ligarEventos() {
        if (eventosLigados) return;
        eventosLigados = true;

        const elemento = document.getElementById('modal-ficha-quarto');
        if (!elemento) return;

        elemento.addEventListener('show.bs.modal', () => {
            document.body.classList.add('fq-modal-aberto');
        });

        elemento.addEventListener('hidden.bs.modal', () => {
            document.body.classList.remove('fq-modal-aberto');
            alterandoManutencao = false;
            if (typeof acaoAposFechar === 'function') {
                const fn = acaoAposFechar;
                acaoAposFechar = null;
                fn();
            }
        });

        // Fecha o modal caso o usuário navegue para outra rota SPA
        window.addEventListener('hashchange', fechar);
    }

    function garantirModalNoDom() {
        if (!document.getElementById('modal-ficha-quarto')) {
            const host = document.createElement('div');
            host.id = 'fq-modal-host';
            host.innerHTML = TEMPLATE_MODAL;
            document.body.appendChild(host);
        }
        ligarEventos();
    }

    function fechar() {
        const elemento = document.getElementById('modal-ficha-quarto');
        if (!elemento) return;

        const modal = obterModal();
        if (modal && elemento.classList.contains('show')) {
            modal.hide();
        } else {
            document.body.classList.remove('fq-modal-aberto');
            if (typeof acaoAposFechar === 'function') {
                const fn = acaoAposFechar;
                acaoAposFechar = null;
                fn();
            }
        }
    }

    /**
     * Abre o modal Ficha do Quarto para o ID informado e consulta GET /api/v1/quartos/{id}.
     * @param {number|string} idQuarto
     * @param {{ aoAlterarManutencao?: Function, aoIniciarCheckIn?: Function }} [opcoes={}]
     */
    function abrir(idQuarto, opcoes = {}) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) return;

        garantirModalNoDom();

        idQuartoAtual = idNumerico;
        callbacks = opcoes || {};
        acaoAposFechar = null;
        alterandoManutencao = false;

        const modal = obterModal();
        if (modal) {
            modal.show();
        }

        carregarDetalhes(idNumerico);
    }

    window.abrirFichaQuarto = abrir;

    return { abrir, fechar };
})();
