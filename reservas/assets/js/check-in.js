/**
 * check-in.js - Tela de Check-in (PB-05 + PB-06 + PB-15)
 * Passo 1: escolher quarto livre | Passos 2 e 3: delegados a window.checkInModal
 * Chamado pelo roteador: window.checkIn.renderizar()
 */
window.checkIn = (function () {
    'use strict';

    let quartos = [];
    let carregando = false;
    let erroLista = null;
    let termoBusca = '';
    let filtroTipo = 'TODOS';
    let feedback = null; // { tipo: 'sucesso' | 'erro', html }
    let idQuartoPreSelecionado = null;

    const icone = {
        livre: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></svg>',
        checkin: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3M2 8h8M7.5 5.2L10.3 8l-2.8 2.8"/></svg>',
        info: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M8 7.2V11M8 5v.01"/></svg>'
    };

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function rotuloTipo(tipo) {
        return window.reservaService.rotularTipoQuarto(tipo);
    }

    function renderizarFeedback() {
        const area = document.getElementById('ci-feedback');
        if (!area) return;
        area.innerHTML = feedback
            ? `<div class="ci-alerta ci-alerta-${feedback.tipo}" role="alert">${feedback.html}</div>`
            : '';
    }

    function renderizarFiltros() {
        const area = document.getElementById('ci-filtros');
        if (!area) return;

        const tipos = [...new Set(quartos.map(q => q.tipo))];
        const botao = (valor, texto) =>
            `<button type="button" class="ci-filtro${filtroTipo === valor ? ' ativo' : ''}" data-tipo="${escaparHtml(valor)}">${escaparHtml(texto)}</button>`;

        area.innerHTML = botao('TODOS', `Todos (${quartos.length})`) + tipos.map(t => botao(t, rotuloTipo(t))).join('');

        area.querySelectorAll('.ci-filtro').forEach(b => {
            b.addEventListener('click', () => {
                filtroTipo = b.dataset.tipo;
                renderizarFiltros();
                renderizarLista();
            });
        });
    }

    function montarCard(q) {
        return `
            <article class="ci-card">
                <div class="ci-card-topo">
                    <span class="ci-card-numero">${escaparHtml(q.numero)}</span>
                    <span class="ci-badge-livre">${icone.livre} Livre</span>
                </div>
                <div class="ci-card-tipo">${escaparHtml(rotuloTipo(q.tipo))}</div>
                <div class="ci-card-diaria">Diária <strong>${moeda.format(Number(q.valorDiaria ?? 0))}</strong></div>
                <div class="ci-card-acoes">
                    <button type="button" class="ci-btn ci-btn-iniciar" data-id="${Number(q.id)}">${icone.checkin} Iniciar check-in</button>
                    <button type="button" class="ci-btn-info" data-id="${Number(q.id)}" title="Ver ficha do quarto" aria-label="Detalhes do quarto ${escaparHtml(q.numero)}">${icone.info}</button>
                </div>
            </article>
        `;
    }

    function abrirModal(idQuarto) {
        const quarto = quartos.find(q => Number(q.id) === idQuarto);
        if (!quarto || !window.checkInModal) return;

        window.checkInModal.abrir(quarto, {
            aoConfirmar: r => {
                feedback = {
                    tipo: 'sucesso',
                    html: `Check-in confirmado: quarto <strong>${escaparHtml(r.numeroQuarto)}</strong> agora ocupado por
                        <strong>${escaparHtml(r.nomeHospede)}</strong> — ${escaparHtml(r.quantidadeDiarias)} diária(s), total
                        ${moeda.format(Number(r.valorTotalDiarias ?? 0))}. <a href="#painel-quartos">Ver no Painel de Quartos</a>`
                };
                renderizarFeedback();
                carregarQuartos();
            },
            aoConflito: () => carregarQuartos()
        });
    }

    function abrirFichaQuarto(idQuarto) {
        if (!idQuarto || typeof window.abrirFichaQuarto !== 'function') return;

        window.abrirFichaQuarto(idQuarto, {
            aoAlterarManutencao: (quartoAtualizado, quartoAnterior) => {
                if (quartoAtualizado) {
                    const numero = escaparHtml(quartoAtualizado.numero || quartoAnterior?.numero || idQuarto);
                    feedback = {
                        tipo: 'sucesso',
                        html: `Quarto <strong>${numero}</strong> atualizado para <strong>Em Manutenção</strong> e removido da lista de disponíveis.`
                    };
                    renderizarFeedback();
                }
                carregarQuartos();
            },
            aoIniciarCheckIn: quartoDetalhe => {
                const id = Number(quartoDetalhe?.id ?? idQuarto);
                const quartoLista = quartos.find(q => Number(q.id) === id);
                if (quartoLista) {
                    abrirModal(id);
                } else if (quartoDetalhe && window.checkInModal) {
                    window.checkInModal.abrir(quartoDetalhe, {
                        aoConfirmar: r => {
                            feedback = {
                                tipo: 'sucesso',
                                html: `Check-in confirmado: quarto <strong>${escaparHtml(r.numeroQuarto)}</strong> agora ocupado por
                                    <strong>${escaparHtml(r.nomeHospede)}</strong> — ${escaparHtml(r.quantidadeDiarias)} diária(s), total
                                    ${moeda.format(Number(r.valorTotalDiarias ?? 0))}. <a href="#painel-quartos">Ver no Painel de Quartos</a>`
                            };
                            renderizarFeedback();
                            carregarQuartos();
                        },
                        aoConflito: () => carregarQuartos()
                    });
                }
            }
        });
    }

    function renderizarLista() {
        const area = document.getElementById('ci-lista');
        if (!area) return;

        if (carregando) {
            area.innerHTML = '<div class="ci-estado" role="status">Carregando quartos disponíveis...</div>';
            return;
        }

        if (erroLista) {
            area.innerHTML = `
                <div class="ci-estado ci-estado-erro" role="alert">
                    <div>${escaparHtml(erroLista)}</div>
                    <button type="button" class="ci-btn ci-btn-confirmar" id="ci-btn-tentar">Tentar novamente</button>
                </div>
            `;
            document.getElementById('ci-btn-tentar').addEventListener('click', carregarQuartos);
            return;
        }

        const termo = termoBusca.trim();
        const filtrados = quartos.filter(q =>
            (filtroTipo === 'TODOS' || q.tipo === filtroTipo) &&
            (!termo || String(q.numero).includes(termo))
        );

        if (quartos.length === 0) {
            area.innerHTML = '<div class="ci-estado">Nenhum quarto livre no momento.</div>';
            return;
        }
        if (filtrados.length === 0) {
            area.innerHTML = '<div class="ci-estado">Nenhum quarto encontrado para a busca/filtro selecionado.</div>';
            return;
        }

        area.innerHTML = `<div class="ci-grid">${filtrados.map(montarCard).join('')}</div>`;

        area.querySelectorAll('.ci-btn-iniciar').forEach(b => {
            b.addEventListener('click', () => abrirModal(Number(b.dataset.id)));
        });

        area.querySelectorAll('.ci-btn-info').forEach(b => {
            b.addEventListener('click', () => abrirFichaQuarto(Number(b.dataset.id)));
        });
    }

    async function carregarQuartos() {
        carregando = true;
        erroLista = null;
        renderizarLista();

        try {
            quartos = await window.reservaService.listarQuartosDisponiveis();
        } catch (erro) {
            erroLista = erro?.message || 'Não foi possível carregar os quartos disponíveis.';
        } finally {
            carregando = false;
            const existeTipo = quartos.some(q => q.tipo === filtroTipo);
            if (!existeTipo) filtroTipo = 'TODOS';
            renderizarFiltros();
            renderizarLista();

            if (idQuartoPreSelecionado != null) {
                const idPendente = idQuartoPreSelecionado;
                idQuartoPreSelecionado = null;
                if (quartos.some(q => Number(q.id) === idPendente)) {
                    abrirModal(idPendente);
                }
            }
        }
    }

    function ligarEventos() {
        const buscaQuarto = document.getElementById('ci-busca-quarto');
        if (buscaQuarto) {
            buscaQuarto.addEventListener('input', evento => {
                termoBusca = evento.target.value;
                renderizarLista();
            });
        }
    }

    // chamado pelo roteador
    function renderizarCheckIn() {
        if (!document.getElementById('check-in-view')) return;
        quartos = [];
        termoBusca = '';
        filtroTipo = 'TODOS';
        feedback = null;
        ligarEventos();
        renderizarFeedback();
        carregarQuartos();
    }

    function definirQuartoPreSelecionado(idQuarto) {
        const idNumerico = Number(idQuarto);
        idQuartoPreSelecionado = Number.isFinite(idNumerico) && idNumerico > 0 ? idNumerico : null;
    }

    return {
        renderizar: renderizarCheckIn,
        definirQuartoPreSelecionado
    };
})();
