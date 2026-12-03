/**
 * produto-service.js - Regras de domínio e integração HTTP do Catálogo de Insumos (PB-19)
 */
(function (global) {
    'use strict';

    const CATEGORIAS = {
        FRIGOBAR: 'Frigobar',
        ROOM_SERVICE: 'Room Service',
        CAFETERIA_BAR: 'Cafeteria / Bar',
        LAVANDERIA_SERVICOS: 'Lavanderia / Serviços'
    };

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

    function nomeCategoria(codigo) {
        return CATEGORIAS[codigo] || codigo || '';
    }

    function formatarPreco(valor) {
        return formatadorMoeda.format(Number(valor) || 0);
    }

    /** Preço para o campo do formulário: 6.5 -> "6,50" */
    function precoParaCampo(valor) {
        return Number(valor).toFixed(2).replace('.', ',');
    }

    /** Converte "6,50", "6.5" ou "R$ 6,50" em número; retorna NaN se o formato for inválido. */
    function converterPreco(texto) {
        const limpo = String(texto ?? '').replace(/R\$/i, '').replace(/\s/g, '');
        if (!/^\d+([.,]\d{1,2})?$/.test(limpo)) return NaN;
        return Number(limpo.replace(',', '.'));
    }

    /**
     * Valida nome, categoria e preço (> 0) com as mesmas regras do back.
     * @returns {{ valido: boolean, erros: Record<string,string>, payload: { nome: string, categoria: string, precoUnitario: number } }}
     */
    function validarDadosProduto(dados = {}) {
        const nome = String(dados.nome ?? '').trim();
        const categoria = String(dados.categoria ?? '');
        const precoUnitario = converterPreco(dados.precoUnitario);
        const erros = {};

        if (!nome) erros.nome = 'O nome é obrigatório.';
        if (!CATEGORIAS[categoria]) erros.categoria = 'Selecione uma categoria.';
        if (Number.isNaN(precoUnitario)) {
            erros.precoUnitario = 'Informe um preço válido (ex.: 6,50).';
        } else if (precoUnitario <= 0) {
            erros.precoUnitario = 'O preço deve ser maior que zero.';
        }

        return {
            valido: Object.keys(erros).length === 0,
            erros,
            payload: { nome, categoria, precoUnitario }
        };
    }

    async function listar() {
        const resposta = await global.apiClient.get('/produtos');
        return Array.isArray(resposta) ? resposta : [];
    }

    async function cadastrar(payload) {
        return await global.apiClient.post('/produtos', payload);
    }

    async function atualizar(id, payload) {
        return await global.apiClient.put(`/produtos/${id}`, payload);
    }

    async function inativar(id) {
        return await global.apiClient.patch(`/produtos/${id}/inativar`);
    }

    global.produtoService = {
        CATEGORIAS,
        nomeCategoria,
        formatarPreco,
        precoParaCampo,
        converterPreco,
        validarDadosProduto,
        listar,
        cadastrar,
        atualizar,
        inativar
    };
})(window);
