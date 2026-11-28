/**
 * reserva-service.js - Serviço de Reservas / Check-in (PB-03, PB-05, PB-06, PB-15)
 */
(function (global) {
    'use strict';

    const UM_DIA_MS = 24 * 60 * 60 * 1000;
    // horário usado na saída prevista, igual ao exemplo do contrato
    const HORA_CHECK_OUT = 'T12:00:00';

    const TIPO_QUARTO = {
        SOLTEIRO: 'Solteiro',
        CASAL_STANDARD: 'Casal Standard',
        SUITE: 'Suíte',
        CASAL_LUXO: 'Casal Luxo',
        SOLTEIRO_EXECUTIVO: 'Solteiro Executivo',
        SUITE_VISTA_MAR: 'Suíte Vista Mar',
        DUPLO_SOLTEIRO: 'Duplo Solteiro',
        SUITE_EXECUTIVA: 'Suíte Executiva'
    };

    function rotularTipoQuarto(tipo) {
        return TIPO_QUARTO[tipo] || tipo || '';
    }

    // GET /quartos/painel e devolve só os quartos DISPONIVEL
    async function listarQuartosDisponiveis() {
        const dados = await global.apiClient.get('/quartos/painel');
        const quartos = Array.isArray(dados?.quartos) ? dados.quartos : [];
        return quartos
            .filter(q => q.status === 'DISPONIVEL')
            .sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true }));
    }

    // diferença em dias de calendário entre hoje e a data de saída ("2026-11-18"), mínimo 1
    // retorna 0 se a saída não for depois de hoje (período inválido)
    function calcularQuantidadeDiarias(hoje, dataSaidaTexto) {
        if (!dataSaidaTexto) return 0;
        const [ano, mes, dia] = dataSaidaTexto.split('-').map(Number);
        const diaSaida = Date.UTC(ano, mes - 1, dia);
        const diaEntrada = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
        const noites = Math.round((diaSaida - diaEntrada) / UM_DIA_MS);
        return noites > 0 ? noites : 0;
    }

    function calcularValorTotal(quantidadeDiarias, valorDiaria) {
        return Math.round(Number(quantidadeDiarias) * Number(valorDiaria) * 100) / 100;
    }

    // POST /reservas/check-in
    async function realizarCheckIn(quartoId, hospedeId, dataSaidaTexto) {
        return await global.apiClient.post('/reservas/check-in', {
            quartoId: Number(quartoId),
            hospedeId: Number(hospedeId),
            dataCheckOutPrevista: dataSaidaTexto + HORA_CHECK_OUT
        });
    }

    global.reservaService = {
        rotularTipoQuarto,
        listarQuartosDisponiveis,
        calcularQuantidadeDiarias,
        calcularValorTotal,
        realizarCheckIn
    };
})(window);