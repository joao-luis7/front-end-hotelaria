/**
 * login.js - Tela de login (PB-30). Alterna entre a tela de login e o layout do sistema.
 */
window.telaLogin = (function () {
    'use strict';

    const el = id => document.getElementById(id);

    function exibirErro(mensagem) {
        const alerta = el('login-erro');
        alerta.textContent = mensagem || '';
        alerta.hidden = !mensagem;
    }

    function mostrar(mensagem) {
        el('app-layout').hidden = true;
        el('tela-login').hidden = false;
        el('login-senha').value = '';
        exibirErro(mensagem);
        el('login-email').focus();
    }

    function esconder() {
        el('tela-login').hidden = true;
        el('app-layout').hidden = false;
        window.sessaoUsuario.sincronizarUI();
        if (window.roteador) window.roteador.navegarParaRotaAtual();
    }

    async function entrar(evento) {
        evento.preventDefault();
        const email = el('login-email').value.trim();
        const senha = el('login-senha').value;

        if (!email || !senha) {
            exibirErro('Informe e-mail e senha.');
            return;
        }

        const botao = el('btn-entrar');
        botao.disabled = true;
        botao.textContent = 'Entrando...';
        exibirErro(null);

        try {
            const sessao = await window.apiClient.post('/auth/login', { email, senha });
            window.sessaoUsuario.salvar(sessao);
            esconder();
        } catch (erro) {
            exibirErro(erro.status === 401 ? 'E-mail ou senha inválidos.' : erro.message);
        } finally {
            botao.disabled = false;
            botao.textContent = 'Entrar';
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        el('form-login').addEventListener('submit', entrar);
        el('btn-sair').addEventListener('click', () => window.sessaoUsuario.sair());

        if (window.sessaoUsuario.estaLogado()) {
            el('app-layout').hidden = false;
        } else {
            mostrar();
        }
    });

    return { mostrar, esconder };
})();
