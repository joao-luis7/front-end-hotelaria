/**
 * check-out-service.js - Regras do fechamento de conta (split de pagamento) e integração HTTP
 *   GET  /quartos/{id}/hospede-atual  -> HospedeAtualDTO (reservaId, cpf, datas)
 *   GET  /reservas/{id}/folio         -> FolioRespostaDTO
 *   POST /reservas/{id}/check-out     -> { pagamentos: [{ formaPagamento, valor }] } => CheckOutRespostaDTO
 * O back só aceita quando a soma dos pagamentos é EXATAMENTE o valorTotal do fólio.
 * As contas são feitas em centavos (inteiros) pra não ter erro de arredondamento do JS.
 */
(function (global) {
    'use strict';

    const FORMAS_PAGAMENTO = {
        CARTAO: 'Cartão',
        PIX: 'Pix',
        DINHEIRO: 'Dinheiro'
    };

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

    function formatarMoeda(valor) {
        return formatadorMoeda.format(Number(valor) || 0);
    }

    function rotularForma(forma) {
        return FORMAS_PAGAMENTO[forma] || forma || '-';
    }

    // 12.5 ou "12.50" -> 1250 ; inválido -> NaN
    function paraCentavos(valor) {
        const texto = String(valor ?? '').trim().replace(',', '.');
        if (!/^\d+(\.\d{1,2})?$/.test(texto)) return NaN;
        return Math.round(Number(texto) * 100);
    }

    function deCentavos(centavos) {
        return centavos / 100;
    }

    /**
     * Soma o que já foi informado e compara com o total da conta.
     * @param {number} totalConta - valorTotal do fólio
     * @param {Array<{ forma, valor }>} pagamentos - linhas do formulário
     * @returns {{ totalCentavos, informadoCentavos, saldoCentavos, situacao: 'FALTANDO'|'QUITADO'|'EXCEDENTE' }}
     */
    function calcularResumo(totalConta, pagamentos) {
        const totalCentavos = Math.round(Number(totalConta || 0) * 100);
        const informadoCentavos = (pagamentos || []).reduce((soma, p) => {
            const centavos = paraCentavos(p.valor);
            return soma + (Number.isNaN(centavos) ? 0 : centavos);
        }, 0);
        const saldoCentavos = totalCentavos - informadoCentavos;

        let situacao = 'QUITADO';
        if (saldoCentavos > 0) situacao = 'FALTANDO';
        if (saldoCentavos < 0) situacao = 'EXCEDENTE';

        return { totalCentavos, informadoCentavos, saldoCentavos, situacao };
    }

    /**
     * Valida as linhas de pagamento e monta o corpo do POST.
     * @returns {{ valido: boolean, erro: string, payload: { pagamentos: Array<{ formaPagamento, valor }> } }}
     */
    function validarPagamentos(totalConta, pagamentos) {
        const linhas = Array.isArray(pagamentos) ? pagamentos : [];
        const payload = { pagamentos: [] };

        if (linhas.length === 0) {
            return { valido: false, erro: 'Adicione pelo menos uma forma de pagamento.', payload };
        }

        for (const linha of linhas) {
            if (!FORMAS_PAGAMENTO[linha.forma]) {
                return { valido: false, erro: 'Escolha a forma de cada pagamento.', payload };
            }
            const centavos = paraCentavos(linha.valor);
            if (Number.isNaN(centavos) || centavos <= 0) {
                return { valido: false, erro: 'Cada pagamento precisa de um valor maior que zero.', payload };
            }
            payload.pagamentos.push({ formaPagamento: linha.forma, valor: deCentavos(centavos) });
        }

        const resumo = calcularResumo(totalConta, linhas);
        if (resumo.situacao === 'FALTANDO') {
            return { valido: false, erro: `Ainda faltam ${formatarMoeda(deCentavos(resumo.saldoCentavos))}.`, payload };
        }
        if (resumo.situacao === 'EXCEDENTE') {
            return { valido: false, erro: `Os pagamentos passam do total em ${formatarMoeda(deCentavos(-resumo.saldoCentavos))}.`, payload };
        }

        return { valido: true, erro: '', payload };
    }

    // hóspede atual do quarto + fólio da reserva
    async function buscarConta(quartoId) {
        const hospedeAtual = await global.apiClient.get(`/quartos/${quartoId}/hospede-atual`);
        const folio = await global.apiClient.get(`/reservas/${hospedeAtual.reservaId}/folio`);
        return { hospedeAtual, folio };
    }

    async function realizarCheckOut(reservaId, payload) {
        return await global.apiClient.post(`/reservas/${reservaId}/check-out`, payload);
    }

    global.checkOutService = {
        FORMAS_PAGAMENTO,
        formatarMoeda,
        rotularForma,
        paraCentavos,
        deCentavos,
        calcularResumo,
        validarPagamentos,
        buscarConta,
        realizarCheckOut
    };
})(typeof window !== 'undefined' ? window : globalThis);