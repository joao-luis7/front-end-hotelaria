/**
 * check-out.js - Tela de Fechamento de Conta e Check-out
 * Aberta pelo botão "Fazer check-out" da tela Detalhes da Hospedagem:
 *   window.checkOut.abrir(quarto)
 * Etapas: 1) resumo da conta + formas de pagamento (protótipo 1.3; marcar mais de uma faz o split)
 *         2) recibo final com "Imprimir Recibo"
 * Regras e chamadas HTTP ficam em check-out-service.js.
 */
window.checkOut = (function () {
    'use strict';

    let quartoAtual = null;
    let conta = null; // { hospedeAtual, folio }
    let enviando = false;

    const svg = {
        voltar: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg>',
        recibo: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5h9v13l-2-1.2-2.5 1.2-2.5-1.2-2 1.2z"/><path d="M6 5h4M6 8h4M6 11h2"/></svg>',
        cartao: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><path d="M1.5 6.5h13M4 10h2"/></svg>',
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        remover: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4h11M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4M3.8 4l.6 9.2a1.2 1.2 0 0 0 1.2 1.1h4.8a1.2 1.2 0 0 0 1.2-1.1L12.2 4"/></svg>',
        imprimir: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6V1.5h8V6M4 12H2.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H12"/><rect x="4" y="9.5" width="8" height="5"/></svg>',
        alerta: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8l6.5 11.4h-13z"/><path d="M8 6.5v3M8 11.6v.1"/></svg>',
        dinheiro: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8" rx="1"/><circle cx="8" cy="8" r="1.8"/><path d="M4 6.5v3M12 6.5v3"/></svg>',
        pix: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="4.5" height="4.5"/><rect x="9.5" y="2" width="4.5" height="4.5"/><rect x="2" y="9.5" width="4.5" height="4.5"/><path d="M9.5 9.5h2v2M14 9.5v4.5h-4.5M11.5 14v-1"/></svg>',
        check: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M5.3 8.2l1.9 1.9 3.6-3.8"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
    };

    const el = id => document.getElementById(id);
    const s = () => window.checkOutService;

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // "2026-10-24" -> "24/10/2026" ; "2026-10-24T14:30:00" -> "24/10/2026 14:30"
    function formatarData(texto) {
        const m = String(texto ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
        if (!m) return '-';
        const data = `${m[3]}/${m[2]}/${m[1]}`;
        return m[4] ? `${data} ${m[4]}:${m[5]}` : data;
    }

    function formatarCpf(cpf) {
        const d = String(cpf ?? '').replace(/\D/g, '');
        return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (cpf || '-');
    }

    function calcularDiarias(folio) {
        const valorDiaria = Number(folio.valorDiaria) || 0;
        return valorDiaria > 0 ? Math.round(Number(folio.valorHospedagem) / valorDiaria) : 0;
    }

    // ---------- Estrutura da página ----------

    const DESCRICAO_FORMAS = {
        CARTAO: { titulo: 'Cartão', texto: 'Crédito ou Débito', icone: 'cartao' },
        PIX: { titulo: 'Pix', texto: 'Pagamento instantâneo via QR Code', icone: 'pix' },
        DINHEIRO: { titulo: 'Dinheiro', texto: 'Pagamento em espécie na recepção', icone: 'dinheiro' }
    };

    // formas marcadas, na ordem em que foram escolhidas, e o valor digitado de cada uma
    let selecionadas = [];
    const valores = {};

    function montarPagina(quarto) {
        return `
            <section id="check-out-view">
                <header class="dh-topo co-nao-imprimir">
                    <button type="button" class="dh-voltar" id="co-btn-voltar">${svg.voltar} Voltar ao quarto</button>
                    <span class="dh-topo-divisor" aria-hidden="true"></span>
                    <h2 class="dh-topo-titulo" id="co-titulo">Finalizar check-out <span>· Quarto ${escaparHtml(quarto.numero)}</span></h2>
                    <span class="dh-badge-ocupado" id="co-badge">${svg.alerta} Ocupado</span>
                </header>

                <div id="co-conteudo">
                    <div class="gh-estado" role="status"><div class="gh-estado-titulo">Carregando conta...</div></div>
                </div>

                <div class="modal fade" id="co-modal-confirmar" tabindex="-1" aria-labelledby="co-titulo-confirmar" aria-hidden="true">
                    <div class="modal-dialog modal-dialog-centered gh-modal-dialog">
                        <div class="modal-content gh-modal-content co-modal-content">
                            <div class="gh-modal-topo">
                                <h3 class="modal-title gh-modal-titulo" id="co-titulo-confirmar">Confirmar check-out</h3>
                                <button type="button" class="gh-modal-fechar" data-bs-dismiss="modal" aria-label="Fechar">${svg.fechar}</button>
                            </div>
                            <p class="gh-modal-subtitulo">Depois de confirmado, a reserva é encerrada e o quarto fica livre. Não dá para desfazer.</p>
                            <div class="co-confirmar-resumo" id="co-confirmar-resumo"></div>
                            <div id="co-alerta-confirmar" class="w-100"></div>
                            <div class="gh-modal-footer">
                                <button type="button" class="gh-btn-cancelar-modal" data-bs-dismiss="modal">Cancelar</button>
                                <button type="button" class="gh-btn-salvar-modal" id="co-btn-confirmar">Confirmar check-out</button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        `;
    }

    // linhas do extrato detalhado (usado no "Ver itens" e no recibo)
    function montarLinhasExtrato(folio) {
        const diarias = calcularDiarias(folio);
        const consumos = Array.isArray(folio.consumos) ? folio.consumos : [];

        const linhaDiarias = `
            <tr>
                <td>Diárias <small>(${diarias}x ${escaparHtml(s().formatarMoeda(folio.valorDiaria))})</small></td>
                <td class="co-col-data">-</td>
                <td class="co-direita">${escaparHtml(s().formatarMoeda(folio.valorHospedagem))}</td>
            </tr>
        `;

        const linhasConsumo = consumos.map(c => `
            <tr>
                <td>${escaparHtml(c.quantidade)}x ${escaparHtml(c.descricao)}</td>
                <td class="co-col-data">${escaparHtml(formatarData(c.dataPedido))}</td>
                <td class="co-direita">${escaparHtml(s().formatarMoeda(c.valorTotal))}</td>
            </tr>
        `).join('');

        return linhaDiarias + linhasConsumo;
    }

    // "2026-10-12" -> "12/10"
    function diaMes(texto) {
        const m = String(texto ?? '').match(/^\d{4}-(\d{2})-(\d{2})/);
        return m ? `${m[2]}/${m[1]}` : '-';
    }

    function montarResumoConta() {
        const { hospedeAtual, folio } = conta;
        const tipo = window.reservaService.rotularTipoQuarto(quartoAtual.tipo);
        const diarias = calcularDiarias(folio);
        const consumos = Array.isArray(folio.consumos) ? folio.consumos : [];
        const qtdConsumos = consumos.length;

        const listaConsumos = consumos.map(c => `
            <li>
                <span>${escaparHtml(c.quantidade)}x ${escaparHtml(c.descricao)}</span>
                <span>${escaparHtml(s().formatarMoeda(c.valorTotal))}</span>
            </li>
        `).join('');

        return `
            <article class="dh-card co-card">
                <h3 class="dh-card-titulo co-card-titulo">${svg.recibo} Resumo da conta</h3>
                <p class="co-card-subtitulo">Quarto ${escaparHtml(quartoAtual.numero)} · ${escaparHtml(folio.hospede || hospedeAtual.nome)} (${escaparHtml(tipo)})</p>

                <div class="co-item-conta">
                    <div>
                        <strong>Diárias de Hospedagem</strong>
                        <span>${diarias} ${diarias === 1 ? 'diária' : 'diárias'} (${escaparHtml(diaMes(hospedeAtual.checkIn))} a ${escaparHtml(diaMes(hospedeAtual.checkOut))})</span>
                    </div>
                    <span class="co-item-meio">${diarias}x ${escaparHtml(s().formatarMoeda(folio.valorDiaria))}</span>
                    <strong class="co-item-valor">${escaparHtml(s().formatarMoeda(folio.valorHospedagem))}</strong>
                </div>

                <div class="co-item-conta">
                    <div>
                        <strong>Consumos do Quarto</strong>
                        <span>${qtdConsumos} ${qtdConsumos === 1 ? 'item lançado' : 'itens lançados'}
                            ${qtdConsumos > 0 ? '· <button type="button" class="co-link" id="co-btn-ver-itens" aria-expanded="false">Ver itens</button>' : ''}</span>
                    </div>
                    <span class="co-item-meio">Total itens</span>
                    <strong class="co-item-valor">${escaparHtml(s().formatarMoeda(folio.subtotalConsumos))}</strong>
                </div>
                <ul class="co-lista-consumos" id="co-lista-consumos" hidden>${listaConsumos}</ul>

                <div class="dh-resumo co-total-box">
                    <div class="dh-linha"><span>Diárias</span><span>${escaparHtml(s().formatarMoeda(folio.valorHospedagem))}</span></div>
                    <div class="dh-linha"><span>Consumos</span><span>${escaparHtml(s().formatarMoeda(folio.subtotalConsumos))}</span></div>
                    <div class="dh-linha dh-total"><span>Total a pagar</span><strong>${escaparHtml(s().formatarMoeda(folio.valorTotal))}</strong></div>
                </div>
            </article>
        `;
    }

    function montarFormasPagamento() {
        return `
            <article class="dh-card co-card">
                <h3 class="dh-card-titulo co-card-titulo">${svg.dinheiro} Forma de pagamento</h3>
                <p class="co-card-subtitulo">Selecione um ou mais métodos de pagamento</p>

                <div class="co-formas" id="co-formas">
                    ${Object.entries(DESCRICAO_FORMAS).map(([codigo, info]) => `
                        <div class="co-forma" data-forma="${codigo}">
                            <button type="button" class="co-forma-topo" data-alternar="${codigo}" aria-pressed="false">
                                <span class="co-forma-marcador" aria-hidden="true"></span>
                                <span class="co-forma-icone" aria-hidden="true">${svg[info.icone]}</span>
                                <span class="co-forma-textos">
                                    <strong>${info.titulo}</strong>
                                    <span>${info.texto}</span>
                                </span>
                                ${codigo === 'CARTAO' ? '<span class="co-forma-padrao">Padrão</span>' : ''}
                            </button>
                            <div class="co-forma-valor" hidden>
                                <label for="co-valor-${codigo}">Valor no ${info.titulo.toLowerCase()}</label>
                                <div class="co-valor-grupo">
                                    <span>R$</span>
                                    <input type="number" id="co-valor-${codigo}" class="gh-input co-valor" data-forma="${codigo}"
                                        min="0.01" step="0.01" inputmode="decimal">
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="dh-resumo co-split" id="co-split" hidden>
                    <div class="dh-linha"><span>Total a pagar</span><span id="co-total-conta"></span></div>
                    <div class="dh-linha"><span>Total informado</span><span id="co-total-informado"></span></div>
                    <div class="dh-linha dh-total" id="co-linha-saldo"><span id="co-rotulo-saldo">Saldo restante</span><strong id="co-saldo"></strong></div>
                </div>
                <div class="gh-erro-campo co-erro" id="co-erro"></div>

                <div class="dh-acoes co-acoes">
                    <button type="button" class="dh-btn-secundario" id="co-btn-voltar-rodape">Voltar</button>
                    <button type="button" class="dh-btn-primario" id="co-btn-finalizar" disabled>${svg.check} Finalizar check-out</button>
                </div>
            </article>
        `;
    }

    function renderizarFechamento() {
        el('co-conteudo').innerHTML = `
            <div class="co-painel">
                ${montarResumoConta()}
                ${montarFormasPagamento()}
            </div>
        `;

        // Cartão vem marcado como padrão, pagando o total
        selecionadas = [];
        Object.keys(valores).forEach(k => delete valores[k]);
        alternarForma('CARTAO');

        el('co-formas').addEventListener('click', evento => {
            const botao = evento.target.closest('[data-alternar]');
            if (botao) alternarForma(botao.dataset.alternar);
        });
        el('co-formas').addEventListener('input', evento => {
            const campo = evento.target.closest('.co-valor');
            if (!campo) return;
            valores[campo.dataset.forma] = campo.value;
            atualizarResumo();
        });

        const verItens = el('co-btn-ver-itens');
        if (verItens) {
            verItens.addEventListener('click', () => {
                const lista = el('co-lista-consumos');
                lista.hidden = !lista.hidden;
                verItens.textContent = lista.hidden ? 'Ver itens' : 'Ocultar itens';
                verItens.setAttribute('aria-expanded', String(!lista.hidden));
            });
        }

        el('co-btn-voltar-rodape').addEventListener('click', voltarAHospedagem);
        el('co-btn-finalizar').addEventListener('click', abrirConfirmacao);
    }

    // ---------- Split de pagamento ----------

    function totalCentavos() {
        return Math.round(Number(conta.folio.valorTotal || 0) * 100);
    }

    function alternarForma(forma) {
        const total = totalCentavos();

        if (selecionadas.includes(forma)) {
            selecionadas = selecionadas.filter(f => f !== forma);
            delete valores[forma];
            // sobrou uma só: ela paga tudo
            if (selecionadas.length === 1) valores[selecionadas[0]] = (total / 100).toFixed(2);
        } else {
            if (selecionadas.length === 0) {
                valores[forma] = (total / 100).toFixed(2);
            } else {
                // a nova forma começa com o que falta pagar
                const resumo = s().calcularResumo(conta.folio.valorTotal, lerPagamentos());
                valores[forma] = resumo.saldoCentavos > 0 ? (resumo.saldoCentavos / 100).toFixed(2) : '';
            }
            selecionadas.push(forma);
        }

        // atualiza os cards e os campos de valor
        const varias = selecionadas.length > 1;
        document.querySelectorAll('#co-formas .co-forma').forEach(card => {
            const codigo = card.dataset.forma;
            const marcada = selecionadas.includes(codigo);
            card.classList.toggle('selecionada', marcada);
            card.querySelector('.co-forma-topo').setAttribute('aria-pressed', String(marcada));
            card.querySelector('.co-forma-valor').hidden = !(marcada && varias);
            card.querySelector('.co-valor').value = valores[codigo] ?? '';
        });
        el('co-split').hidden = !varias;

        atualizarResumo();
    }

    function lerPagamentos() {
        return selecionadas.map(forma => ({ forma, valor: valores[forma] ?? '' }));
    }

    // recalcula o saldo a cada digitação
    function atualizarResumo() {
        const pagamentos = lerPagamentos();
        const resumo = s().calcularResumo(conta.folio.valorTotal, pagamentos);
        const validacao = s().validarPagamentos(conta.folio.valorTotal, pagamentos);
        const moeda = s().formatarMoeda;

        el('co-total-conta').textContent = moeda(resumo.totalCentavos / 100);
        el('co-total-informado').textContent = moeda(resumo.informadoCentavos / 100);

        const linhaSaldo = el('co-linha-saldo');
        linhaSaldo.classList.remove('co-saldo-faltando', 'co-saldo-quitado', 'co-saldo-excedente');
        if (resumo.situacao === 'FALTANDO') {
            el('co-rotulo-saldo').textContent = 'Saldo restante';
            el('co-saldo').textContent = moeda(resumo.saldoCentavos / 100);
            linhaSaldo.classList.add('co-saldo-faltando');
        } else if (resumo.situacao === 'EXCEDENTE') {
            el('co-rotulo-saldo').textContent = 'Valor excedente';
            el('co-saldo').textContent = moeda(-resumo.saldoCentavos / 100);
            linhaSaldo.classList.add('co-saldo-excedente');
        } else {
            el('co-rotulo-saldo').textContent = 'Conta quitada';
            el('co-saldo').textContent = moeda(0);
            linhaSaldo.classList.add('co-saldo-quitado');
        }

        let erro = '';
        if (selecionadas.length === 0) erro = 'Selecione pelo menos uma forma de pagamento.';
        else if (!validacao.valido && resumo.situacao !== 'FALTANDO') erro = validacao.erro;
        el('co-erro').textContent = erro;
        el('co-btn-finalizar').disabled = !validacao.valido;
    }

    // ---------- Confirmação e envio ----------

    function modalConfirmar() {
        return window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el('co-modal-confirmar')) : null;
    }

    function abrirConfirmacao() {
        const validacao = s().validarPagamentos(conta.folio.valorTotal, lerPagamentos());
        if (!validacao.valido) {
            el('co-erro').textContent = validacao.erro;
            return;
        }

        el('co-alerta-confirmar').innerHTML = '';
        el('co-confirmar-resumo').innerHTML = `
            <div class="dh-linha"><span>Quarto</span><strong>${escaparHtml(quartoAtual.numero)}</strong></div>
            ${validacao.payload.pagamentos.map(p => `
                <div class="dh-linha"><span>${escaparHtml(s().rotularForma(p.formaPagamento))}</span><span>${escaparHtml(s().formatarMoeda(p.valor))}</span></div>
            `).join('')}
            <div class="dh-linha dh-total"><span>Total</span><strong>${escaparHtml(s().formatarMoeda(conta.folio.valorTotal))}</strong></div>
        `;

        const instancia = modalConfirmar();
        if (instancia) instancia.show();
    }

    async function confirmarCheckOut() {
        if (enviando) return;
        const validacao = s().validarPagamentos(conta.folio.valorTotal, lerPagamentos());
        if (!validacao.valido) return;

        enviando = true;
        const botao = el('co-btn-confirmar');
        botao.disabled = true;
        botao.textContent = 'Finalizando...';

        try {
            const resposta = await s().realizarCheckOut(conta.hospedeAtual.reservaId, validacao.payload);
            const instancia = modalConfirmar();
            if (instancia) instancia.hide();
            renderizarRecibo(resposta || {});
        } catch (erro) {
            el('co-alerta-confirmar').innerHTML =
                `<div class="gh-alerta gh-alerta-erro mb-0">${escaparHtml(erro?.message || 'Não foi possível finalizar o check-out.')}</div>`;
        } finally {
            enviando = false;
            botao.disabled = false;
            botao.textContent = 'Confirmar check-out';
        }
    }

    // ---------- Recibo ----------

    function renderizarRecibo(resposta) {
        const { hospedeAtual, folio } = conta;
        const pagamentos = Array.isArray(resposta.pagamentos) ? resposta.pagamentos : [];

        // depois do check-out não dá mais pra voltar à hospedagem
        el('co-btn-voltar').innerHTML = `${svg.voltar} Voltar ao painel`;
        el('co-btn-voltar').onclick = voltarAoPainel;
        el('co-titulo').innerHTML =
            `Check-out concluído <span>· Quarto ${escaparHtml(resposta.numeroQuarto || quartoAtual.numero)}</span>`;
        el('co-badge').remove();

        el('co-conteudo').innerHTML = `
            <div class="gh-alerta gh-alerta-sucesso co-nao-imprimir" role="status">
                <span>Check-out realizado. O quarto ${escaparHtml(resposta.numeroQuarto || quartoAtual.numero)} foi liberado.</span>
            </div>

            <article class="co-recibo" id="co-recibo">
                <header class="co-recibo-cabecalho">
                    <div>
                        <h3>Hotelaria</h3>
                        <p>Recibo de hospedagem</p>
                    </div>
                    <div class="co-recibo-numero">
                        <span>Reserva nº</span>
                        <strong>${escaparHtml(resposta.reservaId ?? folio.reservaId)}</strong>
                    </div>
                </header>

                <div class="co-recibo-dados">
                    <div><span>Hóspede</span><strong>${escaparHtml(folio.hospede || hospedeAtual.nome)}</strong></div>
                    <div><span>CPF</span><strong>${escaparHtml(formatarCpf(hospedeAtual.cpf))}</strong></div>
                    <div><span>Quarto</span><strong>${escaparHtml(resposta.numeroQuarto || folio.quarto)}</strong></div>
                    <div><span>Check-in</span><strong>${escaparHtml(formatarData(hospedeAtual.checkIn))}</strong></div>
                    <div><span>Check-out</span><strong>${escaparHtml(formatarData(resposta.dataHoraCheckOut))}</strong></div>
                </div>

                <table class="co-tabela">
                    <thead><tr><th>DESCRIÇÃO</th><th class="co-col-data">DATA</th><th class="co-direita">VALOR</th></tr></thead>
                    <tbody>${montarLinhasExtrato(folio)}</tbody>
                    <tfoot>
                        <tr><td colspan="2">Total da conta</td><td class="co-direita">${escaparHtml(s().formatarMoeda(resposta.valorTotalFolio ?? folio.valorTotal))}</td></tr>
                    </tfoot>
                </table>

                <h4 class="co-recibo-subtitulo">Pagamentos</h4>
                <table class="co-tabela">
                    <tbody>
                        ${pagamentos.map(p => `
                            <tr><td>${escaparHtml(s().rotularForma(p.formaPagamento))}</td><td class="co-direita">${escaparHtml(s().formatarMoeda(p.valor))}</td></tr>
                        `).join('')}
                    </tbody>
                    <tfoot>
                        <tr><td>Total pago</td><td class="co-direita">${escaparHtml(s().formatarMoeda(resposta.valorTotalPago))}</td></tr>
                    </tfoot>
                </table>

                <p class="co-recibo-rodape">Emitido em ${escaparHtml(formatarData(resposta.dataHoraCheckOut))}. Obrigado pela preferência!</p>
            </article>

            <div class="dh-acoes co-nao-imprimir">
                <button type="button" class="dh-btn-secundario" id="co-btn-painel">Voltar ao painel</button>
                <button type="button" class="dh-btn-primario" id="co-btn-imprimir">${svg.imprimir} Imprimir Recibo</button>
            </div>
        `;

        el('co-btn-painel').addEventListener('click', voltarAoPainel);
        el('co-btn-imprimir').addEventListener('click', () => window.print());
    }

    // ---------- Navegação ----------

    function voltarAoPainel() {
        // o hash continua #painel-quartos, então pede pro roteador remontar a rota atual
        if (window.roteador) window.roteador.navegarParaRotaAtual();
    }

    function voltarAHospedagem() {
        const instancia = el('co-modal-confirmar') && modalConfirmar();
        if (instancia) instancia.hide();
        window.detalhesHospedagemModal.abrir(quartoAtual);
    }

    /**
     * Abre o fechamento de conta de um quarto ocupado.
     * @param {{ id: number, numero: string, tipo: string }} quarto
     */
    async function abrir(quarto) {
        const container = el('app-conteudo');
        if (!container || !quarto || quarto.id == null) return;

        quartoAtual = quarto;
        conta = null;
        container.innerHTML = montarPagina(quarto);
        window.scrollTo(0, 0);

        el('co-btn-voltar').onclick = voltarAHospedagem;
        el('co-btn-confirmar').addEventListener('click', confirmarCheckOut);

        try {
            conta = await s().buscarConta(quarto.id);
            if (!el('co-conteudo')) return; // usuário saiu da tela
            renderizarFechamento();
        } catch (erro) {
            if (!el('co-conteudo')) return;
            const mensagem = erro?.status === 404
                ? 'Nenhuma hospedagem ativa encontrada para este quarto.'
                : (erro?.message || 'Não foi possível carregar a conta.');
            el('co-conteudo').innerHTML = `<div class="gh-alerta gh-alerta-erro mb-0" role="alert">${escaparHtml(mensagem)}</div>`;
        }
    }

    return { abrir };
})();