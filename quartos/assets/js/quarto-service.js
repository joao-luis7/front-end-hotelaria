/**
 * quarto-service.js - Serviço de domínio e integração HTTP para Quartos (PB-04)
 * Centraliza GET /api/v1/quartos/{id}, PATCH /api/v1/quartos/{id}/manutencao
 * e formatadores puros de QuartoDetalheDTO.
 */
(function (global) {
    'use strict';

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

    const TIPO_ACESSO = {
        CHAVE_FISICA_CARTAO: 'Chave Física + Cartão',
        CARTAO: 'Cartão Magnético',
        DIGITAL: 'Fechadura Digital',
        CHAVE_FISICA: 'Chave Física'
    };

    const STATUS_QUARTO = {
        DISPONIVEL: { rotulo: 'Livre', classe: 'livre', icone: 'livre' },
        OCUPADO: { rotulo: 'Ocupado', classe: 'ocupado', icone: 'ocupado' },
        MANUTENCAO: { rotulo: 'Manutenção', classe: 'manutencao', icone: 'manutencao' },
        BLOQUEADO: { rotulo: 'Bloqueado', classe: 'bloqueado', icone: 'bloqueado' }
    };

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });

    /**
     * Escapa caracteres especiais HTML para prevenção de XSS.
     * @param {any} valor
     * @returns {string}
     */
    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Valida a URL da foto do quarto, permitindo apenas http(s) ou caminhos relativos seguros.
     * @param {string|null|undefined} url
     * @returns {string|null}
     */
    function validarUrlFoto(url) {
        const texto = String(url ?? '').trim();
        if (!texto) return null;

        if (/^https?:\/\/\S+$/i.test(texto)) {
            return texto;
        }

        if (/^(\/|\.\/|\.\.\/|[a-zA-Z0-9_-]+\/)/.test(texto) && !/^\s*javascript:/i.test(texto)) {
            return texto;
        }

        return null;
    }

    /**
     * Converte o enum TipoQuarto em rótulo legível.
     * @param {string} tipo
     * @returns {string}
     */
    function rotularTipoQuarto(tipo) {
        if (!tipo) return 'Quarto';
        return TIPO_QUARTO[tipo] || String(tipo);
    }

    /**
     * Converte o enum TipoAcesso em rótulo legível para o badge do cabeçalho.
     * @param {string|null|undefined} tipoAcesso
     * @returns {string}
     */
    function rotularTipoAcesso(tipoAcesso) {
        if (!tipoAcesso) return '';
        return TIPO_ACESSO[tipoAcesso] || String(tipoAcesso);
    }

    /**
     * Retorna rótulo, classe semântica e ícone para o enum StatusQuarto.
     * @param {string} status
     * @returns {{ rotulo: string, classe: string, icone: string }}
     */
    function obterMetaStatus(status) {
        return STATUS_QUARTO[status] || {
            rotulo: String(status || 'Indefinido'),
            classe: 'manutencao',
            icone: 'manutencao'
        };
    }

    /**
     * Formata o número do andar do quarto.
     * @param {number|string|null|undefined} andar
     * @returns {string}
     */
    function formatarAndar(andar) {
        if (andar === null || andar === undefined || andar === '') return '';
        const numero = Number(andar);
        if (!Number.isFinite(numero)) return '';
        if (numero === 0) return 'Térreo';
        return `${numero}º andar`;
    }

    /**
     * Monta o subtítulo do cabeçalho no padrão do Figma: "Casal Standard · 1º andar".
     * @param {string} tipo
     * @param {number|string|null|undefined} andar
     * @returns {string}
     */
    function formatarSubtituloQuarto(tipo, andar) {
        const rotuloTipo = rotularTipoQuarto(tipo);
        const rotuloAndar = formatarAndar(andar);
        return rotuloAndar ? `${rotuloTipo} · ${rotuloAndar}` : rotuloTipo;
    }

    /**
     * Formata a capacidade máxima de hóspedes.
     * @param {number|string|null|undefined} capacidade
     * @returns {string}
     */
    function formatarCapacidade(capacidade) {
        const numero = Number(capacidade);
        if (!Number.isFinite(numero) || numero <= 0) return 'Não informado';
        return `${numero} ${numero === 1 ? 'hóspede' : 'hóspedes'}`;
    }

    /**
     * Formata valores numéricos em Real Brasileiro (BRL).
     * @param {number|string|null|undefined} valor
     * @returns {string}
     */
    function formatarMoeda(valor) {
        const numero = Number(valor ?? 0);
        return formatadorMoeda.format(Number.isFinite(numero) ? numero : 0);
    }

    /**
     * Retorna as observações internas ou o fallback obrigatório "Nenhuma observação".
     * @param {string|null|undefined} observacoes
     * @returns {{ texto: string, vazia: boolean }}
     */
    function formatarObservacoes(observacoes) {
        const texto = String(observacoes ?? '').trim();
        if (!texto) {
            return { texto: 'Nenhuma observação', vazia: true };
        }
        return { texto, vazia: false };
    }

    /**
     * Normaliza listas de texto (camas, comodidades) removendo valores vazios/nulos.
     * @param {any} lista
     * @returns {string[]}
     */
    function normalizarListaTexto(lista) {
        if (!Array.isArray(lista)) return [];
        return lista
            .map(item => String(item ?? '').trim())
            .filter(item => item.length > 0);
    }

    /**
     * Consulta os detalhes completos de um quarto via GET /api/v1/quartos/{id}.
     * @param {number|string} idQuarto
     * @returns {Promise<Object>} QuartoDetalheDTO
     */
    async function buscarDetalhesPorId(idQuarto) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) {
            const erroValidacao = new Error('Identificador do quarto inválido.');
            erroValidacao.status = 400;
            throw erroValidacao;
        }
        return await global.apiClient.get(`/quartos/${encodeURIComponent(idNumerico)}`);
    }

    /**
     * Alterna o status de manutenção de um quarto via PATCH /api/v1/quartos/{id}/manutencao.
     * @param {number|string} idQuarto
     * @returns {Promise<Object|null>}
     */
    async function alternarManutencao(idQuarto) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) {
            const erroValidacao = new Error('Identificador do quarto inválido.');
            erroValidacao.status = 400;
            throw erroValidacao;
        }
        return await global.apiClient.patch(`/quartos/${encodeURIComponent(idNumerico)}/manutencao`);
    }

    global.quartoService = {
        escaparHtml,
        validarUrlFoto,
        rotularTipoQuarto,
        rotularTipoAcesso,
        obterMetaStatus,
        formatarAndar,
        formatarSubtituloQuarto,
        formatarCapacidade,
        formatarMoeda,
        formatarObservacoes,
        normalizarListaTexto,
        buscarDetalhesPorId,
        alternarManutencao
    };
})(window);
