/**
 * Sessão do funcionário logado (PB-30).
 * Guarda id, nome, email, perfil e token devolvidos por POST /api/v1/auth/login.
 * O perfil vem do back como DONO/RECEPCIONISTA e é convertido para Dono/Recepcionista,
 * formato usado em perfisPermitidos do roteador.
 */
const SessaoUsuario = {
    CHAVE_STORAGE: 'sessao_usuario',
    PERFIS: { DONO: 'Dono', RECEPCIONISTA: 'Recepcionista' },

    obter() {
        try {
            return JSON.parse(localStorage.getItem(this.CHAVE_STORAGE));
        } catch (_erro) {
            return null;
        }
    },

    estaLogado() {
        const sessao = this.obter();
        return Boolean(sessao && sessao.token);
    },

    obterPerfil() {
        const sessao = this.obter();
        return sessao ? sessao.perfil : null;
    },

    obterToken() {
        const sessao = this.obter();
        return sessao ? sessao.token : null;
    },

    salvar(sessaoApi) {
        const sessao = {
            id: sessaoApi.id,
            nome: sessaoApi.nome,
            email: sessaoApi.email,
            perfil: this.PERFIS[sessaoApi.perfil] || sessaoApi.perfil,
            token: sessaoApi.token
        };
        localStorage.setItem(this.CHAVE_STORAGE, JSON.stringify(sessao));
        this.sincronizarUI();
    },

    limpar() {
        localStorage.removeItem(this.CHAVE_STORAGE);
    },

    /** Chamado pelo api-client quando o back responde 401 (token inválido ou expirado). */
    expirar() {
        this.limpar();
        if (window.telaLogin) window.telaLogin.mostrar('Sua sessão expirou. Entre novamente.');
    },

    async sair() {
        try {
            await window.apiClient.post('/auth/logout');
        } catch (_erro) {
            // Mesmo sem resposta do back, a sessão local é encerrada
        }
        this.limpar();
        if (window.telaLogin) window.telaLogin.mostrar();
    },

    obterIniciais(nome) {
        if (!nome) return '--';
        const partes = nome.trim().split(/\s+/);
        if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
        return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    },

    /** Mostra o nome do funcionário e esconde do menu as rotas que o perfil não pode acessar. */
    sincronizarUI() {
        const sessao = this.obter();
        const elementoNome = document.querySelector('.sidebar-user-name');
        const elementoAvatar = document.querySelector('.sidebar-user-avatar');

        if (elementoNome) elementoNome.textContent = sessao ? sessao.nome : '';
        if (elementoAvatar) elementoAvatar.textContent = this.obterIniciais(sessao && sessao.nome);

        document.querySelectorAll('.sidebar-nav-link[data-route]').forEach(link => {
            const config = typeof rotas !== 'undefined' ? rotas[link.dataset.route] : null;
            const permitido = !config || !config.perfisPermitidos ||
                config.perfisPermitidos.includes(sessao && sessao.perfil);
            link.closest('.sidebar-nav-item').hidden = !permitido;
        });
    },

    iniciar() {
        localStorage.removeItem('usuario_perfil'); // chave antiga do perfil fixo, antes do login real
        this.sincronizarUI();
    }
};

function atualizarDataAtual() {
    const elementoData = document.getElementById('data-atual');
    if (!elementoData) return;

    elementoData.textContent = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    }).format(new Date());
}

document.addEventListener('DOMContentLoaded', () => {
    window.sessaoUsuario = SessaoUsuario;
    window.sessaoUsuario.iniciar();
    atualizarDataAtual();
});
