/**
 * funcionario-service.js - Regras e integração HTTP da Gestão de Equipe (PB-33)
 */
(function (global) {
    'use strict';

    const TURNOS = { MANHA: 'Manhã', TARDE: 'Tarde', NOITE: 'Noite' };
    const PERFIS = { DONO: 'Dono', RECEPCIONISTA: 'Recepcionista' };
    const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    /**
     * Valida os campos do formulário com as mesmas regras do back.
     * No cadastro a senha é obrigatória; na edição, vazia mantém a senha atual.
     */
    function validarDadosFuncionario(dados = {}, edicao = false) {
        const payload = {
            nome: String(dados.nome ?? '').trim(),
            email: String(dados.email ?? '').trim().toLowerCase(),
            cargo: String(dados.cargo ?? '').trim(),
            turno: String(dados.turno ?? ''),
            perfil: String(dados.perfil ?? ''),
            senha: String(dados.senha ?? '')
        };
        const erros = {};

        if (!payload.nome) erros.nome = 'O nome é obrigatório.';
        if (!payload.email) erros.email = 'O e-mail é obrigatório.';
        else if (!REGEX_EMAIL.test(payload.email)) erros.email = 'Formato de e-mail inválido.';
        if (!payload.cargo) erros.cargo = 'O cargo é obrigatório.';
        if (!TURNOS[payload.turno]) erros.turno = 'Selecione o turno.';
        if (!PERFIS[payload.perfil]) erros.perfil = 'Selecione o perfil.';

        if (!payload.senha && !edicao) erros.senha = 'A senha é obrigatória.';
        else if (payload.senha && (payload.senha.length < 6 || payload.senha.length > 72)) {
            erros.senha = 'A senha deve ter entre 6 e 72 caracteres.';
        }
        if (!payload.senha) payload.senha = null;

        return { valido: Object.keys(erros).length === 0, erros, payload };
    }

    async function listar() {
        const resposta = await global.apiClient.get('/funcionarios');
        return Array.isArray(resposta) ? resposta : [];
    }

    async function cadastrar(payload) {
        return await global.apiClient.post('/funcionarios', payload);
    }

    async function atualizar(id, payload) {
        return await global.apiClient.put(`/funcionarios/${id}`, payload);
    }

    async function inativar(id) {
        return await global.apiClient.patch(`/funcionarios/${id}/inativar`);
    }

    global.funcionarioService = { TURNOS, PERFIS, validarDadosFuncionario, listar, cadastrar, atualizar, inativar };
})(window);
