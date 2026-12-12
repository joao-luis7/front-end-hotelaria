/**
 * detalhes-hospedagem-modal.js - Tela "Detalhes da Hospedagem" (protótipo 1.1)
 * Aberta pelo botão "Ver hospedagem" dos cards ocupados do Painel de Quartos:
 *   window.detalhesHospedagemModal.abrir(quarto)
 * Ocupa a área de conteúdo no lugar do painel; "Voltar ao painel" remonta o painel.
 *
 * 1) GET /quartos/{id}/hospede-atual -> HospedeAtualDTO { nome, cpf, telefone, reservaId, checkIn, checkOut, ... }
 * 2) GET /reservas/{reservaId}/folio -> FolioRespostaDTO
 *    { reservaId, hospede, quarto, valorDiaria, valorHospedagem,
 *      consumos: ConsumoResumoDTO[], subtotalConsumos, valorTotal }
 * Lançar consumo: POST /reservas/{reservaId}/consumos (via pedidoService.cadastrar)
 */
window.detalhesHospedagemModal = (function () {
    'use strict';

    let quartoAtual = null;
    let hospedeAtual = null;
    let produtosAtivos = [];
    let sequenciaConsulta = 0; // evita que uma resposta antiga sobrescreva a atual

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

    const svg = {
        voltar: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg>',
        pessoa: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5" r="2.5"/><path d="M3 14c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5z"/></svg>',
        recibo: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5h9v13l-2-1.2-2.5 1.2-2.5-1.2-2 1.2z"/><path d="M6 5h4M6 8h4M6 11h2"/></svg>',
        calendario: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3M6.5 9l3 3M9.5 9l-3 3"/></svg>',
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        saida: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1H6M10.5 11l3-3-3-3M13.5 8H6"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
    };

    const el = id => document.getElementById(id);

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function formatarMoeda(valor) {
        return moeda.format(Number(valor) || 0);
    }

    // "2026-10-24" -> "24/10/2026"
    function formatarData(texto) {
        const m = String(texto ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? `${m[3]}/${m[2]}/${m[1]}` : '-';
    }

    // "Hoje", "Amanhã" ou a própria data
    function rotularSaida(texto) {
        const m = String(texto ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return '-';
        const saida = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        const dias = Math.round((saida - hoje) / 86400000);
        if (dias === 0) return 'Hoje';
        if (dias === 1) return 'Amanhã';
        return formatarData(texto);
    }

    function formatarCpf(cpf) {
        const d = String(cpf ?? '').replace(/\D/g, '');
        return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (cpf || '-');
    }

    function formatarTelefone(tel) {
        const d = String(tel ?? '').replace(/\D/g, '');
        if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
        if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
        return tel || '-';
    }

    function montarPagina(quarto) {
        const tipo = window.reservaService.rotularTipoQuarto(quarto.tipo);
        return `
            <section id="detalhes-hospedagem-view">
                <header class="dh-topo">
                    <button type="button" class="dh-voltar" id="dh-btn-voltar">${svg.voltar} Voltar ao painel</button>
                    <span class="dh-topo-divisor" aria-hidden="true"></span>
                    <h2 class="dh-topo-titulo">Quarto ${escaparHtml(quarto.numero)} <span>· ${escaparHtml(tipo)}</span></h2>
                    <span class="dh-badge-ocupado">${svg.pessoa} Ocupado</span>
                </header>

                <div id="dh-feedback"></div>
                <div id="dh-conteudo">
                    <div class="gh-estado" role="status"><div class="gh-estado-titulo">Carregando hospedagem...</div></div>
                </div>

                <div class="modal fade" id="dh-modal-consumo" tabindex="-1" aria-labelledby="dh-titulo-consumo" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content dh-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="dh-titulo-consumo">Lançar consumo</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <p class="gh-modal-subtitulo">Quarto ${escaparHtml(quarto.numero)}</p>
                            <form id="dh-form-consumo" class="gh-modal-form" novalidate>
                                <div id="dh-alerta-consumo" class="w-100"></div>
                                <div class="gh-campo-grupo">
                                    <label for="dh-select-produto" class="gh-label">ITEM</label>
                                    <select id="dh-select-produto" class="gh-input"></select>
                                </div>
                                <div class="gh-campo-grupo">
                                    <label for="dh-input-qtd" class="gh-label">QUANTIDADE</label>
                                    <input type="number" id="dh-input-qtd" class="gh-input" min="1" step="1" value="1" inputmode="numeric">
                                </div>
                                <div class="gh-erro-campo" id="dh-erro-consumo"></div>
                                <div class="dh-total-previsto">
                                    <span>Valor</span>
                                    <strong id="dh-total-consumo">R$ 0,00</strong>
                                </div>
                                <div class="gh-modal-footer">
                                    <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                    <button type="submit" class="gh-btn-salvar-modal" id="dh-btn-salvar-consumo">Lançar</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </section>
        `;
    }

    function montarConsumos(consumos) {
        if (!Array.isArray(consumos) || consumos.length === 0) {
            return '<p class="dh-vazio">Nenhum consumo lançado nesta hospedagem.</p>';
        }
        return `
            <ul class="dh-lista-consumos">
                ${consumos.map(c => `
                    <li>
                        <span class="dh-consumo-nome">${escaparHtml(c.descricao)}</span>
                        <span class="dh-consumo-qtd">${escaparHtml(c.quantidade)}x</span>
                        <strong class="dh-consumo-valor">${escaparHtml(formatarMoeda(c.valorTotal))}</strong>
                    </li>
                `).join('')}
            </ul>
        `;
    }

    function renderizarHospedagem(folio) {
        const consumos = Array.isArray(folio.consumos) ? folio.consumos : [];
        const qtdItens = consumos.length;

        // o fólio não manda a quantidade de diárias, então calcula pelo valor da hospedagem
        const valorDiaria = Number(folio.valorDiaria) || 0;
        const diarias = valorDiaria > 0 ? Math.round(Number(folio.valorHospedagem) / valorDiaria) : 0;

        el('dh-conteudo').innerHTML = `
            <div class="dh-grade">
                <article class="dh-card dh-card-hospede">
                    <h3 class="dh-card-titulo">${svg.pessoa} Dados do Hóspede</h3>

                    <div class="dh-campo">
                        <span class="dh-campo-rotulo">NOME COMPLETO</span>
                        <span class="dh-campo-valor dh-nome">${escaparHtml(folio.hospede || hospedeAtual.nome || '-')}</span>
                    </div>

                    <div class="dh-campos-lado">
                        <div class="dh-campo">
                            <span class="dh-campo-rotulo">CPF</span>
                            <span class="dh-campo-valor">${escaparHtml(formatarCpf(hospedeAtual.cpf))}</span>
                        </div>
                        <div class="dh-campo">
                            <span class="dh-campo-rotulo">TELEFONE PRINCIPAL</span>
                            <span class="dh-campo-valor">${escaparHtml(formatarTelefone(hospedeAtual.telefone))}</span>
                        </div>
                    </div>

                    <div class="dh-campo">
                        <span class="dh-campo-rotulo">SAÍDA PREVISTA</span>
                        <span class="dh-campo-valor dh-saida">
                            <span class="dh-saida-icone">${svg.calendario}</span>
                            <strong>${escaparHtml(rotularSaida(hospedeAtual.checkOut))}</strong>
                            <small>(${escaparHtml(formatarData(hospedeAtual.checkOut))})</small>
                        </span>
                    </div>
                </article>

                <article class="dh-card dh-card-consumos">
                    <div class="dh-card-cabecalho">
                        <h3 class="dh-card-titulo">${svg.recibo} Consumos do Quarto</h3>
                        <span class="dh-contagem">${qtdItens} ${qtdItens === 1 ? 'item registrado' : 'itens registrados'}</span>
                    </div>

                    ${montarConsumos(consumos)}

                    <div class="dh-resumo">
                        <div class="dh-linha"><span>Diárias (${diarias}x ${escaparHtml(formatarMoeda(valorDiaria))})</span><span>${escaparHtml(formatarMoeda(folio.valorHospedagem))}</span></div>
                        <div class="dh-linha"><span>Consumos</span><span>${escaparHtml(formatarMoeda(folio.subtotalConsumos))}</span></div>
                        <div class="dh-linha dh-total"><span>Total</span><strong>${escaparHtml(formatarMoeda(folio.valorTotal))}</strong></div>
                    </div>

                    <div class="dh-acoes">
                        <button type="button" class="dh-btn-secundario" id="dh-btn-lancar">${svg.mais} Lançar consumo</button>
                        <button type="button" class="dh-btn-primario" id="dh-btn-checkout" disabled
                            title="Check-out ainda não foi implementado no front">${svg.saida} Fazer check-out</button>
                    </div>
                </article>
            </div>
        `;

        el('dh-btn-lancar').addEventListener('click', abrirModalConsumo);
    }

    async function carregar() {
        const consulta = ++sequenciaConsulta;
        try {
            hospedeAtual = await window.apiClient.get(`/quartos/${quartoAtual.id}/hospede-atual`);
            const folio = await window.apiClient.get(`/reservas/${hospedeAtual.reservaId}/folio`);
            if (consulta !== sequenciaConsulta || !el('dh-conteudo')) return;
            renderizarHospedagem(folio || {});
        } catch (erro) {
            if (consulta !== sequenciaConsulta || !el('dh-conteudo')) return;
            const mensagem = erro?.status === 404
                ? 'Nenhuma hospedagem ativa encontrada para este quarto.'
                : (erro?.message || 'Não foi possível carregar os detalhes da hospedagem.');
            el('dh-conteudo').innerHTML = `<div class="gh-alerta gh-alerta-erro mb-0" role="alert">${escaparHtml(mensagem)}</div>`;
        }
    }

    // ---------- Modal Lançar consumo ----------

    function modalConsumo() {
        return window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el('dh-modal-consumo')) : null;
    }

    function atualizarTotalConsumo() {
        const itens = [{ produtoId: el('dh-select-produto').value, quantidade: el('dh-input-qtd').value }];
        const total = window.pedidoService.calcularTotal(itens, produtosAtivos);
        el('dh-total-consumo').textContent = formatarMoeda(total);
    }

    async function abrirModalConsumo() {
        el('dh-form-consumo').reset();
        el('dh-alerta-consumo').innerHTML = '';
        el('dh-erro-consumo').textContent = '';
        el('dh-input-qtd').value = '1';
        el('dh-select-produto').innerHTML = '<option value="">Carregando...</option>';
        el('dh-btn-salvar-consumo').disabled = true;
        atualizarTotalConsumo();

        const instancia = modalConsumo();
        if (instancia) instancia.show();

        try {
            produtosAtivos = await window.pedidoService.listarProdutosAtivos();
            el('dh-select-produto').innerHTML = produtosAtivos.length === 0
                ? '<option value="">Nenhum item ativo no catálogo</option>'
                : '<option value="">Selecione...</option>' + produtosAtivos.map(p =>
                    `<option value="${Number(p.id)}">${escaparHtml(p.nome)} (${escaparHtml(formatarMoeda(p.precoUnitario))})</option>`
                ).join('');
            el('dh-btn-salvar-consumo').disabled = produtosAtivos.length === 0;
        } catch (erro) {
            el('dh-alerta-consumo').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Não foi possível carregar o catálogo.')}</div>`;
        }
    }

    async function salvarConsumo(evento) {
        evento.preventDefault();
        el('dh-alerta-consumo').innerHTML = '';

        // reaproveita a validação da tela de Pedidos
        const validacao = window.pedidoService.validarNovoPedido({
            quartoId: quartoAtual.id,
            itens: [{ produtoId: el('dh-select-produto').value, quantidade: el('dh-input-qtd').value }]
        });
        el('dh-erro-consumo').textContent = validacao.erros.itens || '';
        if (!validacao.valido) return;

        const botao = el('dh-btn-salvar-consumo');
        botao.disabled = true;
        botao.textContent = 'Lançando...';

        try {
            await window.pedidoService.cadastrar(hospedeAtual.reservaId, validacao.payload.itens, produtosAtivos);
            const instancia = modalConsumo();
            if (instancia) instancia.hide();
            el('dh-feedback').innerHTML =
                '<div class="gh-alerta gh-alerta-sucesso" role="alert"><span>Consumo lançado.</span></div>';
            carregar();
        } catch (erro) {
            el('dh-alerta-consumo').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Erro ao lançar consumo.')}</div>`;
        } finally {
            botao.disabled = false;
            botao.textContent = 'Lançar';
        }
    }

    function voltarAoPainel() {
        const instancia = el('dh-modal-consumo') && modalConsumo();
        if (instancia) instancia.hide();
        // o hash continua #painel-quartos, então pede pro roteador remontar a rota atual
        if (window.roteador) window.roteador.navegarParaRotaAtual();
    }

    /**
     * Abre a tela de detalhes de um quarto ocupado.
     * @param {{ id: number, numero: string, tipo: string }} quarto - item do /quartos/painel
     */
    function abrir(quarto) {
        const container = el('app-conteudo');
        if (!container || !quarto || quarto.id == null) return;

        quartoAtual = quarto;
        hospedeAtual = null;
        container.innerHTML = montarPagina(quarto);
        window.scrollTo(0, 0);

        el('dh-btn-voltar').addEventListener('click', voltarAoPainel);
        el('dh-form-consumo').addEventListener('submit', salvarConsumo);
        el('dh-select-produto').addEventListener('change', atualizarTotalConsumo);
        el('dh-input-qtd').addEventListener('input', atualizarTotalConsumo);

        carregar();
    }

    return { abrir };
})();