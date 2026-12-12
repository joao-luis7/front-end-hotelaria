/**
 * detalhes-hospedagem-modal.js - Modal "Detalhes da Hospedagem"
 * Aberto pelo botão "Ver hospedagem" dos cards ocupados do Painel de Quartos.
 *
 * 1) GET /quartos/{id}/hospede-atual -> HospedeAtualDTO { nome, cpf, reservaId, checkIn, checkOut, ... }
 * 2) GET /reservas/{reservaId}/folio -> FolioRespostaDTO
 *    { reservaId, hospede, quarto, valorDiaria, valorHospedagem,
 *      consumos: ConsumoResumoDTO[], subtotalConsumos, valorTotal }
 */
window.detalhesHospedagemModal = (function () {
    'use strict';

    let sequenciaConsulta = 0; // evita que uma resposta antiga sobrescreva a atual

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

    const iconeFechar = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

    const TEMPLATE_MODAL = `
        <div class="modal fade" id="modal-detalhes-hospedagem" tabindex="-1" aria-labelledby="dh-titulo" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered dh-modal-dialog">
                <div class="modal-content gh-modal-content dh-modal-content">
                    <div class="gh-modal-topo">
                        <h3 class="modal-title gh-modal-titulo" id="dh-titulo">Detalhes da Hospedagem</h3>
                        <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${iconeFechar}</button>
                    </div>
                    <p class="gh-modal-subtitulo" id="dh-subtitulo"></p>
                    <div class="dh-corpo" id="dh-corpo"></div>
                    <div class="gh-modal-footer">
                        <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Fechar</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function formatarMoeda(valor) {
        return moeda.format(Number(valor) || 0);
    }

    // "2026-10-24T14:30:00" -> "24/10/2026 14:30" (lê do texto pra não sofrer com fuso)
    function formatarDataHora(texto) {
        const m = String(texto ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
        if (!m) return '-';
        const data = `${m[3]}/${m[2]}/${m[1]}`;
        return m[4] ? `${data} ${m[4]}:${m[5]}` : data;
    }

    function formatarCpf(cpf) {
        const digitos = String(cpf ?? '').replace(/\D/g, '');
        if (digitos.length !== 11) return cpf || '-';
        return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    }

    function obterModal() {
        const elemento = document.getElementById('modal-detalhes-hospedagem');
        return elemento && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(elemento) : null;
    }

    function garantirModalNoDom() {
        if (document.getElementById('modal-detalhes-hospedagem')) return;
        const host = document.createElement('div');
        host.id = 'dh-modal-host';
        host.innerHTML = TEMPLATE_MODAL;
        document.body.appendChild(host);

        // não deixa o backdrop preso se a rota mudar com o modal aberto
        window.addEventListener('hashchange', () => {
            const instancia = obterModal();
            if (instancia) instancia.hide();
        });
    }

    function montarConsumos(consumos) {
        if (!Array.isArray(consumos) || consumos.length === 0) {
            return '<p class="dh-vazio">Nenhum consumo lançado nesta hospedagem.</p>';
        }

        const linhas = consumos.map(c => `
            <tr>
                <td>${escaparHtml(c.quantidade)}x ${escaparHtml(c.descricao)}</td>
                <td>${escaparHtml(formatarDataHora(c.dataPedido))}</td>
                <td class="dh-direita">${escaparHtml(formatarMoeda(c.valorTotal))}</td>
            </tr>
        `).join('');

        return `
            <table class="dh-tabela">
                <thead>
                    <tr><th>ITEM</th><th>DATA</th><th class="dh-direita">VALOR</th></tr>
                </thead>
                <tbody>${linhas}</tbody>
            </table>
        `;
    }

    function renderizarFolio(folio, hospedeAtual, quarto) {
        const tipo = window.reservaService.rotularTipoQuarto(quarto.tipo);
        document.getElementById('dh-subtitulo').textContent = `Quarto ${folio.quarto ?? quarto.numero} · ${tipo}`;

        // o fólio não manda a quantidade de diárias, então calcula pelo valor da hospedagem
        const valorDiaria = Number(folio.valorDiaria) || 0;
        const diarias = valorDiaria > 0 ? Math.round(Number(folio.valorHospedagem) / valorDiaria) : 0;

        document.getElementById('dh-corpo').innerHTML = `
            <div class="dh-secao">
                <span class="gh-label">HÓSPEDE</span>
                <div class="dh-linha"><span>Nome</span><strong>${escaparHtml(folio.hospede || hospedeAtual.nome || '-')}</strong></div>
                <div class="dh-linha"><span>CPF</span><strong>${escaparHtml(formatarCpf(hospedeAtual.cpf))}</strong></div>
            </div>

            <div class="dh-secao">
                <span class="gh-label">PERÍODO</span>
                <div class="dh-linha"><span>Check-in</span><strong>${escaparHtml(formatarDataHora(hospedeAtual.checkIn))}</strong></div>
                <div class="dh-linha"><span>Check-out previsto</span><strong>${escaparHtml(formatarDataHora(hospedeAtual.checkOut))}</strong></div>
                <div class="dh-linha"><span>Diárias</span><strong>${diarias} × ${escaparHtml(formatarMoeda(valorDiaria))}</strong></div>
            </div>

            <div class="dh-secao">
                <span class="gh-label">CONSUMOS</span>
                ${montarConsumos(folio.consumos)}
            </div>

            <div class="dh-resumo">
                <div class="dh-linha"><span>Hospedagem</span><span>${escaparHtml(formatarMoeda(folio.valorHospedagem))}</span></div>
                <div class="dh-linha"><span>Consumos</span><span>${escaparHtml(formatarMoeda(folio.subtotalConsumos))}</span></div>
                <div class="dh-linha dh-total"><span>Total parcial</span><strong>${escaparHtml(formatarMoeda(folio.valorTotal))}</strong></div>
            </div>
        `;
    }

    /**
     * Abre o modal e carrega o fólio do quarto ocupado.
     * @param {{ id: number, numero: string, tipo: string }} quarto - item do /quartos/painel
     */
    async function abrir(quarto) {
        if (!quarto || quarto.id == null) return;

        garantirModalNoDom();
        const consulta = ++sequenciaConsulta;

        document.getElementById('dh-subtitulo').textContent = `Quarto ${quarto.numero}`;
        document.getElementById('dh-corpo').innerHTML =
            '<div class="gh-estado" role="status"><div class="gh-estado-titulo">Carregando hospedagem...</div></div>';

        const instancia = obterModal();
        if (instancia) instancia.show();

        try {
            const hospedeAtual = await window.apiClient.get(`/quartos/${quarto.id}/hospede-atual`);
            const folio = await window.apiClient.get(`/reservas/${hospedeAtual.reservaId}/folio`);
            if (consulta !== sequenciaConsulta) return;
            renderizarFolio(folio || {}, hospedeAtual || {}, quarto);
        } catch (erro) {
            if (consulta !== sequenciaConsulta) return;
            const mensagem = erro?.status === 404
                ? 'Nenhuma hospedagem ativa encontrada para este quarto.'
                : (erro?.message || 'Não foi possível carregar os detalhes da hospedagem.');
            document.getElementById('dh-corpo').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0" role="alert">${escaparHtml(mensagem)}</div>`;
        }
    }

    return { abrir };
})();