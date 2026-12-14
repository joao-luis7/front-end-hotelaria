/**
 * check-in-modal.js - Modal compartilhado de Check-in (Passos 2 e 3: CPF + Saída prevista)
 * Reutilizado pela tela de Check-in (/reservas) e pelo Painel de Quartos (quartos/).
 */
window.checkInModal = (function () {
    'use strict';

    let quartoSelecionado = null;
    let hospedeSelecionado = null;
    let confirmando = false;
    let callbacks = {};
    let eventosLigados = false;

    const iconeLivre = '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></svg>';
    const iconeDocumento = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3" width="13" height="10" rx="1.5"/><circle cx="5.5" cy="7.3" r="1.5"/><path d="M3.3 11c.4-1.1 1.2-1.7 2.2-1.7s1.8.6 2.2 1.7M9.5 6.5h3M9.5 9h2"/></svg>';

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const formatoData = new Intl.DateTimeFormat('pt-BR');

    const TEMPLATE_MODAL = `
        <div class="modal fade" id="modal-check-in" tabindex="-1" aria-labelledby="ci-modal-titulo" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered ci-modal-dialog">
                <div class="modal-content ci-modal-content">
                    <div class="ci-modal-topo">
                        <h3 class="ci-modal-titulo" id="ci-modal-titulo">Check-in</h3>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
                    </div>

                    <div class="ci-modal-corpo">
                        <div class="ci-quarto-resumo" id="ci-modal-quarto"></div>

                        <form id="ci-form-cpf" class="ci-secao" novalidate>
                            <label for="ci-input-cpf" class="ci-label">Busca por CPF</label>
                            <div class="ci-cpf-linha">
                                <div class="ci-cpf-campo">
                                    <span class="ci-cpf-icone" aria-hidden="true">${iconeDocumento}</span>
                                    <input type="text" id="ci-input-cpf" class="ci-input" placeholder="000.000.000-00"
                                        maxlength="14" inputmode="numeric" autocomplete="off">
                                </div>
                                <button type="submit" class="ci-btn ci-btn-buscar" id="ci-btn-buscar">Buscar</button>
                            </div>
                            <div id="ci-resultado-busca"></div>
                        </form>

                        <div class="ci-secao">
                            <div class="ci-campo">
                                <label for="ci-nome" class="ci-label">Nome Completo</label>
                                <input type="text" id="ci-nome" class="ci-input" readonly>
                            </div>
                            <div class="ci-linha-2">
                                <div class="ci-campo">
                                    <label for="ci-cpf" class="ci-label">CPF</label>
                                    <input type="text" id="ci-cpf" class="ci-input" readonly>
                                </div>
                                <div class="ci-campo">
                                    <label for="ci-telefone" class="ci-label">Telefone</label>
                                    <input type="text" id="ci-telefone" class="ci-input" readonly>
                                </div>
                            </div>
                        </div>

                        <div class="ci-secao">
                            <div class="ci-linha-2">
                                <div class="ci-campo">
                                    <label for="ci-entrada" class="ci-label">Entrada</label>
                                    <input type="text" id="ci-entrada" class="ci-input" readonly>
                                </div>
                                <div class="ci-campo">
                                    <label for="ci-saida" class="ci-label">Saída prevista</label>
                                    <input type="date" id="ci-saida" class="ci-input">
                                </div>
                            </div>
                            <div class="ci-erro-campo" id="ci-erro-saida"></div>
                        </div>

                        <div class="ci-total" id="ci-resumo"></div>

                        <div id="ci-erro-modal"></div>
                    </div>

                    <div class="ci-modal-rodape">
                        <button type="button" class="ci-btn ci-btn-cancelar" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="ci-btn ci-btn-confirmar" id="ci-btn-confirmar" disabled>Confirmar check-in</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function paraInputDate(data) {
        const p = n => String(n).padStart(2, '0');
        return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
    }

    function obterModal() {
        const elemento = document.getElementById('modal-check-in');
        return elemento && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(elemento) : null;
    }

    function fecharModal() {
        const elemento = document.getElementById('modal-check-in');
        if (!elemento || !elemento.classList.contains('show')) return;
        const modal = obterModal();
        if (modal) modal.hide();
    }

    function mostrarResultadoBusca(tipo, mensagem) {
        const area = document.getElementById('ci-resultado-busca');
        if (!area) return;
        area.innerHTML = tipo
            ? `<div class="ci-chip ci-chip-${tipo}">${tipo === 'sucesso' ? iconeLivre : ''} ${mensagem}</div>`
            : '';
    }

    function preencherHospede(hospede) {
        document.getElementById('ci-nome').value = hospede ? hospede.nomeCompleto : '';
        document.getElementById('ci-cpf').value = hospede ? window.hospedeService.formatarCpf(hospede.cpf) : '';
        document.getElementById('ci-telefone').value = hospede ? window.hospedeService.formatarTelefone(hospede.telefone) : '';
    }

    function mostrarErroModal(mensagem) {
        const area = document.getElementById('ci-erro-modal');
        if (!area) return;
        area.innerHTML = mensagem
            ? `<div class="ci-alerta ci-alerta-erro" role="alert">${escaparHtml(mensagem)}</div>`
            : '';
    }

    function atualizarResumo() {
        const dataSaida = document.getElementById('ci-saida').value;
        const erroSaida = document.getElementById('ci-erro-saida');
        const resumo = document.getElementById('ci-resumo');
        const diarias = window.reservaService.calcularQuantidadeDiarias(new Date(), dataSaida);
        const valorDiaria = Number(quartoSelecionado?.valorDiaria ?? 0);

        erroSaida.textContent = dataSaida && diarias === 0
            ? 'A data de saída prevista deve ser posterior à data de entrada.'
            : '';

        if (diarias > 0) {
            const total = window.reservaService.calcularValorTotal(diarias, valorDiaria);
            resumo.innerHTML = `
                <span>${diarias} ${diarias === 1 ? 'diária' : 'diárias'} x ${moeda.format(valorDiaria)}</span>
                <strong>Total a pagar: ${moeda.format(total)}</strong>
            `;
        } else {
            resumo.innerHTML = '<span>Informe a saída prevista para calcular as diárias.</span>';
        }

        document.getElementById('ci-btn-confirmar').disabled = !(diarias > 0 && hospedeSelecionado) || confirmando;
    }

    async function buscarHospede() {
        const cpf = window.hospedeService.sanitizarCpf(document.getElementById('ci-input-cpf').value);
        hospedeSelecionado = null;
        preencherHospede(null);
        mostrarErroModal(null);

        if (cpf.length !== 11) {
            mostrarResultadoBusca('erro', 'Informe um CPF com 11 dígitos.');
            atualizarResumo();
            return;
        }

        const botao = document.getElementById('ci-btn-buscar');
        botao.disabled = true;
        mostrarResultadoBusca('info', 'Buscando hóspede...');

        try {
            const hospede = await window.hospedeService.buscarPorCpf(cpf);
            preencherHospede(hospede);
            if (hospede.ativo) {
                hospedeSelecionado = hospede;
                mostrarResultadoBusca('sucesso', `Hóspede encontrado: ${escaparHtml(hospede.nomeCompleto)}`);
            } else {
                mostrarResultadoBusca('erro', 'Hóspede inativo não pode realizar check-in.');
            }
        } catch (erro) {
            if (erro?.status === 404) {
                mostrarResultadoBusca('erro', 'Nenhum hóspede com este CPF. Cadastre-o na tela <a href="#hospedes">Hóspedes</a>.');
            } else {
                mostrarResultadoBusca('erro', escaparHtml(erro?.message || 'Não foi possível buscar o hóspede.'));
            }
        } finally {
            botao.disabled = false;
            atualizarResumo();
        }
    }

    async function confirmarCheckIn() {
        if (confirmando || !quartoSelecionado || !hospedeSelecionado) return;

        const dataSaida = document.getElementById('ci-saida').value;
        const botao = document.getElementById('ci-btn-confirmar');
        confirmando = true;
        botao.disabled = true;
        botao.textContent = 'Confirmando...';
        mostrarErroModal(null);

        try {
            const resposta = await window.reservaService.realizarCheckIn(
                quartoSelecionado.id,
                hospedeSelecionado.id,
                dataSaida
            );
            fecharModal();

            if (typeof callbacks.aoConfirmar === 'function') {
                callbacks.aoConfirmar(resposta);
            }
        } catch (erro) {
            mostrarErroModal(erro?.message || 'Não foi possível concluir o check-in.');
            if (erro?.status === 409 && typeof callbacks.aoConflito === 'function') {
                callbacks.aoConflito();
            }
        } finally {
            confirmando = false;
            botao.textContent = 'Confirmar check-in';
            atualizarResumo();
        }
    }

    function ligarEventos() {
        if (eventosLigados) return;
        eventosLigados = true;

        const inputCpf = document.getElementById('ci-input-cpf');
        inputCpf.addEventListener('input', () => {
            inputCpf.value = window.hospedeService.formatarCpf(inputCpf.value);
        });

        document.getElementById('ci-form-cpf').addEventListener('submit', evento => {
            evento.preventDefault();
            buscarHospede();
        });

        document.getElementById('ci-saida').addEventListener('input', () => {
            mostrarErroModal(null);
            atualizarResumo();
        });

        document.getElementById('ci-btn-confirmar').addEventListener('click', confirmarCheckIn);

        document.getElementById('modal-check-in').addEventListener('hidden.bs.modal', () => {
            confirmando = false;
        });

        // Garante que o backdrop não fique preso ao navegar (ex.: link "Hóspedes" na busca 404)
        window.addEventListener('hashchange', fecharModal);
    }

    function garantirModalNoDom() {
        if (!document.getElementById('modal-check-in')) {
            const host = document.createElement('div');
            host.id = 'ci-modal-host';
            host.innerHTML = TEMPLATE_MODAL;
            document.body.appendChild(host);
        }
        ligarEventos();
    }

    function abrir(quarto, opcoes = {}) {
        if (!quarto || quarto.id == null) return;

        garantirModalNoDom();

        quartoSelecionado = quarto;
        hospedeSelecionado = null;
        confirmando = false;
        callbacks = opcoes || {};

        const hoje = new Date();
        const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
        const tipoRotulo = window.reservaService.rotularTipoQuarto(quarto.tipo);

        document.getElementById('ci-modal-quarto').innerHTML = `
            <span>Quarto ${escaparHtml(quarto.numero)} · ${escaparHtml(tipoRotulo)}</span>
            <strong>${moeda.format(Number(quarto.valorDiaria ?? 0))}/noite</strong>
        `;
        document.getElementById('ci-input-cpf').value = '';
        document.getElementById('ci-entrada').value = `${formatoData.format(hoje)} (Hoje)`;

        const inputSaida = document.getElementById('ci-saida');
        inputSaida.value = '';
        inputSaida.min = paraInputDate(amanha);

        document.getElementById('ci-btn-confirmar').textContent = 'Confirmar check-in';

        mostrarResultadoBusca(null);
        preencherHospede(null);
        mostrarErroModal(null);
        atualizarResumo();

        const modal = obterModal();
        if (modal) modal.show();
    }

    return { abrir };
})();
