/**
 * admin-service.js - Regras de domínio, formatação e integração HTTP do Painel Admin (PB-35 + PB-36)
 */
(function (global) {
    'use strict';

    const FORMAS_PAGAMENTO = Object.freeze({
        PIX: 'Pix',
        CARTAO: 'Cartão',
        DINHEIRO: 'Dinheiro'
    });

    const ORDEM_FORMAS_PAGAMENTO = Object.freeze(['PIX', 'CARTAO', 'DINHEIRO']);

    const CATEGORIAS_PRODUTO = Object.freeze({
        FRIGOBAR: 'Frigobar',
        ROOM_SERVICE: 'Room Service',
        CAFETERIA_BAR: 'Cafeteria / Bar',
        LAVANDERIA_SERVICOS: 'Lavanderia / Serviços'
    });

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });

    const formatadorPercentual = new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    const formatadorInteiro = new Intl.NumberFormat('pt-BR', {
        maximumFractionDigits: 0
    });

    function preencherDoisDigitos(valor) {
        return String(valor).padStart(2, '0');
    }

    /**
     * Formata uma instância Date em YYYY-MM-DD usando fuso horário local.
     * Evita deslocamento de dia causado por Date.toISOString() em UTC-3.
     * @param {Date} data
     * @returns {string}
     */
    function formatarDataIso(data) {
        if (!(data instanceof Date) || Number.isNaN(data.getTime())) {
            return '';
        }
        const ano = data.getFullYear();
        const mes = preencherDoisDigitos(data.getMonth() + 1);
        const dia = preencherDoisDigitos(data.getDate());
        return `${ano}-${mes}-${dia}`;
    }

    /**
     * Converte data ISO (YYYY-MM-DD) para formato brasileiro (DD/MM/AAAA).
     * @param {string} dataIso
     * @returns {string}
     */
    function formatarDataBr(dataIso) {
        const texto = String(dataIso ?? '').trim();
        const correspondencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
        if (!correspondencia) {
            return '-';
        }
        return `${correspondencia[3]}/${correspondencia[2]}/${correspondencia[1]}`;
    }

    /**
     * Formata data e hora locais como "DD/MM/AAAA às HH:mm".
     * @param {Date} [data=new Date()]
     * @returns {string}
     */
    function formatarDataHoraBr(data = new Date()) {
        const instancia = data instanceof Date && !Number.isNaN(data.getTime()) ? data : new Date();
        const dia = preencherDoisDigitos(instancia.getDate());
        const mes = preencherDoisDigitos(instancia.getMonth() + 1);
        const ano = instancia.getFullYear();
        const hora = preencherDoisDigitos(instancia.getHours());
        const minuto = preencherDoisDigitos(instancia.getMinutes());
        return `${dia}/${mes}/${ano} às ${hora}:${minuto}`;
    }

    function criarDataLocalPorIso(dataIso) {
        const correspondencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataIso ?? '').trim());
        if (!correspondencia) {
            return null;
        }
        const ano = Number(correspondencia[1]);
        const mes = Number(correspondencia[2]);
        const dia = Number(correspondencia[3]);
        const data = new Date(ano, mes - 1, dia);
        if (
            data.getFullYear() !== ano ||
            data.getMonth() !== mes - 1 ||
            data.getDate() !== dia
        ) {
            return null;
        }
        return data;
    }

    /**
     * Retorna o período do 1º dia do mês atual até a data de referência.
     * @param {Date} [dataReferencia=new Date()]
     * @returns {{ inicio: string, fim: string }}
     */
    function obterPeriodoMesAtual(dataReferencia = new Date()) {
        const base = dataReferencia instanceof Date && !Number.isNaN(dataReferencia.getTime())
            ? new Date(dataReferencia.getFullYear(), dataReferencia.getMonth(), dataReferencia.getDate())
            : new Date();
        const inicio = new Date(base.getFullYear(), base.getMonth(), 1);
        return {
            inicio: formatarDataIso(inicio),
            fim: formatarDataIso(base)
        };
    }

    /**
     * Retorna um período inclusivo dos últimos N dias terminando na data de referência.
     * @param {number} dias
     * @param {Date} [dataReferencia=new Date()]
     * @returns {{ inicio: string, fim: string }}
     */
    function obterPeriodoUltimosDias(dias, dataReferencia = new Date()) {
        const quantidade = Math.max(1, Math.trunc(Number(dias) || 1));
        const base = dataReferencia instanceof Date && !Number.isNaN(dataReferencia.getTime())
            ? new Date(dataReferencia.getFullYear(), dataReferencia.getMonth(), dataReferencia.getDate())
            : new Date();
        const inicio = new Date(base.getFullYear(), base.getMonth(), base.getDate() - (quantidade - 1));
        return {
            inicio: formatarDataIso(inicio),
            fim: formatarDataIso(base)
        };
    }

    /**
     * Valida formato, existência no calendário e ordem cronológica do intervalo.
     * @param {string} inicio
     * @param {string} fim
     * @returns {{ valido: boolean, erro: string | null }}
     */
    function validarPeriodo(inicio, fim) {
        const inicioLimpo = String(inicio ?? '').trim();
        const fimLimpo = String(fim ?? '').trim();

        if (!inicioLimpo || !fimLimpo) {
            return { valido: false, erro: 'Informe as datas de início e fim do período.' };
        }

        const dataInicio = criarDataLocalPorIso(inicioLimpo);
        const dataFim = criarDataLocalPorIso(fimLimpo);

        if (!dataInicio || !dataFim) {
            return { valido: false, erro: 'Informe datas válidas no formato AAAA-MM-DD.' };
        }

        if (dataInicio.getTime() > dataFim.getTime()) {
            return { valido: false, erro: 'A data de início não pode ser posterior à data de fim.' };
        }

        return { valido: true, erro: null };
    }

    function converterNumero(valor) {
        if (valor === null || valor === undefined || valor === '') {
            return 0;
        }
        const numero = Number(valor);
        return Number.isFinite(numero) ? numero : 0;
    }

    function formatarMoeda(valor) {
        return formatadorMoeda.format(converterNumero(valor));
    }

    function formatarPercentual(valor) {
        return `${formatadorPercentual.format(converterNumero(valor))}%`;
    }

    function formatarInteiro(valor) {
        return formatadorInteiro.format(Math.trunc(converterNumero(valor)));
    }

    /**
     * Calcula o percentual limitado ao intervalo [0, 100] com duas casas decimais.
     * @param {number} parte
     * @param {number} total
     * @returns {number}
     */
    function calcularPercentual(parte, total) {
        const valorParte = converterNumero(parte);
        const valorTotal = converterNumero(total);
        if (valorTotal <= 0 || valorParte <= 0) {
            return 0;
        }
        const bruto = (valorParte / valorTotal) * 100;
        const limitado = Math.min(100, Math.max(0, bruto));
        return Math.round(limitado * 100) / 100;
    }

    function rotularFormaPagamento(codigo) {
        const chave = String(codigo ?? '').trim().toUpperCase();
        return FORMAS_PAGAMENTO[chave] || String(codigo ?? '');
    }

    function rotularCategoria(codigo) {
        const chave = String(codigo ?? '').trim().toUpperCase();
        if (global.produtoService && typeof global.produtoService.nomeCategoria === 'function') {
            const rotulo = global.produtoService.nomeCategoria(chave);
            if (rotulo && rotulo !== chave) {
                return rotulo;
            }
        }
        return CATEGORIAS_PRODUTO[chave] || (chave || 'Outros');
    }

    /**
     * Normaliza a lista de totais por forma de pagamento garantindo PIX, CARTAO e DINHEIRO
     * quando houver ao menos um item e ordenando por valor decrescente.
     * @param {Array<{ formaPagamento: string, valorTotal: number }>} lista
     * @returns {Array<{ formaPagamento: string, valorTotal: number }>}
     */
    function normalizarTotaisPagamento(lista) {
        if (!Array.isArray(lista) || lista.length === 0) {
            return [];
        }

        const mapa = new Map();
        ORDEM_FORMAS_PAGAMENTO.forEach(codigo => {
            mapa.set(codigo, 0);
        });

        lista.forEach(item => {
            if (!item || !item.formaPagamento) {
                return;
            }
            const codigo = String(item.formaPagamento).trim().toUpperCase();
            if (!codigo) {
                return;
            }
            const acumulado = mapa.has(codigo) ? mapa.get(codigo) : 0;
            mapa.set(codigo, acumulado + converterNumero(item.valorTotal));
        });

        return Array.from(mapa.entries())
            .map(([formaPagamento, valorTotal]) => ({ formaPagamento, valorTotal }))
            .sort((a, b) => {
                if (b.valorTotal !== a.valorTotal) {
                    return b.valorTotal - a.valorTotal;
                }
                const indiceA = ORDEM_FORMAS_PAGAMENTO.indexOf(a.formaPagamento);
                const indiceB = ORDEM_FORMAS_PAGAMENTO.indexOf(b.formaPagamento);
                const pesoA = indiceA === -1 ? Number.MAX_SAFE_INTEGER : indiceA;
                const pesoB = indiceB === -1 ? Number.MAX_SAFE_INTEGER : indiceB;
                if (pesoA !== pesoB) {
                    return pesoA - pesoB;
                }
                return a.formaPagamento.localeCompare(b.formaPagamento, 'pt-BR');
            });
    }

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function ehPerfilDono() {
        const perfil = global.sessaoUsuario && typeof global.sessaoUsuario.obterPerfil === 'function'
            ? global.sessaoUsuario.obterPerfil()
            : '';
        return String(perfil || '').trim().toLowerCase() === 'dono';
    }

    function montarQueryPeriodo(inicio, fim) {
        const validacao = validarPeriodo(inicio, fim);
        if (!validacao.valido) {
            throw new Error(validacao.erro);
        }
        return `?inicio=${encodeURIComponent(String(inicio).trim())}&fim=${encodeURIComponent(String(fim).trim())}`;
    }

    async function buscarDashboard(inicio, fim) {
        const query = montarQueryPeriodo(inicio, fim);
        return await global.apiClient.get(`/admin/dashboard${query}`);
    }

    async function buscarRelatorioFinanceiro(inicio, fim) {
        const query = montarQueryPeriodo(inicio, fim);
        return await global.apiClient.get(`/admin/relatorio-financeiro${query}`);
    }

    /**
     * Carrega dashboard e relatório financeiro em paralelo via Promise.allSettled.
     * @param {string} inicio
     * @param {string} fim
     * @returns {Promise<{ dashboard: any, erroDashboard: string | null, relatorio: any, erroRelatorio: string | null }>}
     */
    async function carregarDadosConsolidados(inicio, fim) {
        montarQueryPeriodo(inicio, fim);

        const [resultadoDashboard, resultadoRelatorio] = await Promise.allSettled([
            buscarDashboard(inicio, fim),
            buscarRelatorioFinanceiro(inicio, fim)
        ]);

        return {
            dashboard: resultadoDashboard.status === 'fulfilled' ? resultadoDashboard.value : null,
            erroDashboard: resultadoDashboard.status === 'rejected'
                ? (resultadoDashboard.reason?.message || 'Não foi possível carregar os indicadores do dashboard.')
                : null,
            relatorio: resultadoRelatorio.status === 'fulfilled' ? resultadoRelatorio.value : null,
            erroRelatorio: resultadoRelatorio.status === 'rejected'
                ? (resultadoRelatorio.reason?.message || 'Não foi possível carregar o relatório financeiro.')
                : null
        };
    }

    global.adminService = {
        FORMAS_PAGAMENTO,
        ORDEM_FORMAS_PAGAMENTO,
        CATEGORIAS_PRODUTO,
        formatarDataIso,
        formatarDataBr,
        formatarDataHoraBr,
        obterPeriodoMesAtual,
        obterPeriodoUltimosDias,
        validarPeriodo,
        converterNumero,
        formatarMoeda,
        formatarPercentual,
        formatarInteiro,
        calcularPercentual,
        rotularFormaPagamento,
        rotularCategoria,
        normalizarTotaisPagamento,
        escaparHtml,
        ehPerfilDono,
        montarQueryPeriodo,
        buscarDashboard,
        buscarRelatorioFinanceiro,
        carregarDadosConsolidados
    };
})(window);
