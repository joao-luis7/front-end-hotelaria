/**
 * check-in.js - Tela de Check-in (PB-05 + PB-06 + PB-15)
 * Passo 1: escolher quarto livre | Passo 2: buscar hóspede por CPF | Passo 3: saída prevista e confirmar
 * Chamado pelo roteador: window.checkIn.renderizar()
 */
window.checkIn = (function () {
    'use strict';

    let quartos = [];
    let carregando = false;
    let erroLista = null;
    let termoBusca = '';
    let filtroTipo = 'TODOS';
    let feedback = null; // { tipo: 'sucesso' | 'erro', html }

    let quartoSelecionado = null;
    let hospedeSelecionado = null;
    let confirmando = false;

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

    const icone = {
        livre: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></svg>',
        checkin: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3M2 8h8M7.5 5.2L10.3 8l-2.8 2.8"/></svg>',
        info: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.5"/><path d="M8 7.2V11M8 5v.01"/></svg>'
    };

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const formatoData = new Intl.DateTimeFormat('pt-BR');

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function rotuloTipo(tipo) {
        return TIPO_QUARTO[tipo] || tipo || '';
    }

    // data local no formato do input date ("YYYY-MM-DD")
    function paraInputDate(data) {
        const p = n => String(n).padStart(2, '0');
        return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
    }

    // ---------- Lista de quartos (passo 1) ----------
    function renderizarFeedback() {
        const area = document.getElementById('ci-feedback');
        if (!area) return;
        area.innerHTML = feedback
            ? `<div class="ci-alerta ci-alerta-${feedback.tipo}" role="alert">${feedback.html}</div>`
            : '';
    }

    function renderizarFiltros() {
        const area = document.getElementById('ci-filtros');
        if (!area) return;

        const tipos = [...new Set(quartos.map(q => q.tipo))];
        const botao = (valor, texto) =>
            `<button type="button" class="ci-filtro${filtroTipo === valor ? ' ativo' : ''}" data-tipo="${escaparHtml(valor)}">${escaparHtml(texto)}</button>`;

        area.innerHTML = botao('TODOS', `Todos (${quartos.length})`) + tipos.map(t => botao(t, rotuloTipo(t))).join('');

        area.querySelectorAll('.ci-filtro').forEach(b => {
            b.addEventListener('click', () => {
                filtroTipo = b.dataset.tipo;
                renderizarFiltros();
                renderizarLista();
            });
        });
    }

    function montarCard(q) {
        return `
            <article class="ci-card">
                <div class="ci-card-topo">
                    <span class="ci-card-numero">${escaparHtml(q.numero)}</span>
                    <span class="ci-badge-livre">${icone.livre} Livre</span>
                </div>
                <div class="ci-card-tipo">${escaparHtml(rotuloTipo(q.tipo))}</div>
                <div class="ci-card-diaria">Diária <strong>${moeda.format(Number(q.valorDiaria ?? 0))}</strong></div>
                <div class="ci-card-acoes">
                    <button type="button" class="ci-btn ci-btn-iniciar" data-id="${Number(q.id)}">${icone.checkin} Iniciar check-in</button>
                    <button type="button" class="ci-btn-info" aria-label="Detalhes do quarto ${escaparHtml(q.numero)}">${icone.info}</button>
                </div>
            </article>
        `;
    }

    function renderizarLista() {
        const area = document.getElementById('ci-lista');
        if (!area) return;

        if (carregando) {
            area.innerHTML = '<div class="ci-estado" role="status">Carregando quartos disponíveis...</div>';
            return;
        }

        if (erroLista) {
            area.innerHTML = `
                <div class="ci-estado ci-estado-erro" role="alert">
                    <div>${escaparHtml(erroLista)}</div>
                    <button type="button" class="ci-btn ci-btn-confirmar" id="ci-btn-tentar">Tentar novamente</button>
                </div>
            `;
            document.getElementById('ci-btn-tentar').addEventListener('click', carregarQuartos);
            return;
        }

        const termo = termoBusca.trim();
        const filtrados = quartos.filter(q =>
            (filtroTipo === 'TODOS' || q.tipo === filtroTipo) &&
            (!termo || String(q.numero).includes(termo))
        );

        if (quartos.length === 0) {
            area.innerHTML = '<div class="ci-estado">Nenhum quarto livre no momento.</div>';
            return;
        }
        if (filtrados.length === 0) {
            area.innerHTML = '<div class="ci-estado">Nenhum quarto encontrado para a busca/filtro selecionado.</div>';
            return;
        }

        area.innerHTML = `<div class="ci-grid">${filtrados.map(montarCard).join('')}</div>`;

        area.querySelectorAll('.ci-btn-iniciar').forEach(b => {
            b.addEventListener('click', () => abrirModal(Number(b.dataset.id)));
        });
    }

    async function carregarQuartos() {
        carregando = true;
        erroLista = null;
        renderizarLista();

        try {
            quartos = await window.reservaService.listarQuartosDisponiveis();
        } catch (erro) {
            erroLista = erro?.message || 'Não foi possível carregar os quartos disponíveis.';
        } finally {
            carregando = false;
            const existeTipo = quartos.some(q => q.tipo === filtroTipo);
            if (!existeTipo) filtroTipo = 'TODOS';
            renderizarFiltros();
            renderizarLista();
        }
    }

    // ---------- Modal (passos 2 e 3) ----------
    function obterModal() {
        const elemento = document.getElementById('modal-check-in');
        return elemento && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(elemento) : null;
    }

    function mostrarResultadoBusca(tipo, mensagem) {
        const area = document.getElementById('ci-resultado-busca');
        area.innerHTML = tipo
            ? `<div class="ci-chip ci-chip-${tipo}">${tipo === 'sucesso' ? icone.livre : ''} ${mensagem}</div>`
            : '';
    }

    function preencherHospede(h) {
        document.getElementById('ci-nome').value = h ? h.nomeCompleto : '';
        document.getElementById('ci-cpf').value = h ? window.hospedeService.formatarCpf(h.cpf) : '';
        document.getElementById('ci-telefone').value = h ? window.hospedeService.formatarTelefone(h.telefone) : '';
    }

    function mostrarErroModal(mensagem) {
        document.getElementById('ci-erro-modal').innerHTML = mensagem
            ? `<div class="ci-alerta ci-alerta-erro" role="alert">${escaparHtml(mensagem)}</div>`
            : '';
    }

    // recalcula diárias e total sempre que muda a data ou o hóspede
    function atualizarResumo() {
        const dataSaida = document.getElementById('ci-saida').value;
        const erroSaida = document.getElementById('ci-erro-saida');
        const resumo = document.getElementById('ci-resumo');
        const diarias = window.reservaService.calcularQuantidadeDiarias(new Date(), dataSaida);
        const valorDiaria = Number(quartoSelecionado?.valorDiaria ?? 0);

        erroSaida.textContent = dataSaida && diarias === 0
            ? 'A data de saída prevista deve ser posterior à data de entrada.'
            : '';

        if (diarias > 0) {
            const total = window.reservaService.calcularValorTotal(diarias, valorDiaria);
            resumo.innerHTML = `
                <span>${diarias} ${diarias === 1 ? 'diária' : 'diárias'} x ${moeda.format(valorDiaria)}</span>
                <strong>Total a pagar: ${moeda.format(total)}</strong>
            `;
        } else {
            resumo.innerHTML = '<span>Informe a saída prevista para calcular as diárias.</span>';
        }

        document.getElementById('ci-btn-confirmar').disabled = !(diarias > 0 && hospedeSelecionado) || confirmando;
    }

    function abrirModal(idQuarto) {
        quartoSelecionado = quartos.find(q => Number(q.id) === idQuarto);
        if (!quartoSelecionado) return;

        hospedeSelecionado = null;
        confirmando = false;

        const hoje = new Date();
        const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);

        document.getElementById('ci-modal-quarto').innerHTML = `
            <span>Quarto ${escaparHtml(quartoSelecionado.numero)} · ${escaparHtml(rotuloTipo(quartoSelecionado.tipo))}</span>
            <strong>${moeda.format(Number(quartoSelecionado.valorDiaria ?? 0))}/noite</strong>
        `;
        document.getElementById('ci-input-cpf').value = '';
        document.getElementById('ci-entrada').value = `${formatoData.format(hoje)} (Hoje)`;
        const inputSaida = document.getElementById('ci-saida');
        inputSaida.value = '';
        inputSaida.min = paraInputDate(amanha);
        document.getElementById('ci-btn-confirmar').textContent = 'Confirmar check-in';

        mostrarResultadoBusca(null);
        preencherHospede(null);
        mostrarErroModal(null);
        atualizarResumo();

        const modal = obterModal();
        if (modal) modal.show();
    }

    async function buscarHospede() {
        const cpf = window.hospedeService.sanitizarCpf(document.getElementById('ci-input-cpf').value);
        hospedeSelecionado = null;
        preencherHospede(null);
        mostrarErroModal(null);

        if (cpf.length !== 11) {
            mostrarResultadoBusca('erro', 'Informe um CPF com 11 dígitos.');
            atualizarResumo();
            return;
        }

        const botao = document.getElementById('ci-btn-buscar');
        botao.disabled = true;
        mostrarResultadoBusca('info', 'Buscando hóspede...');

        try {
            const h = await window.hospedeService.buscarPorCpf(cpf);
            preencherHospede(h);
            if (h.ativo) {
                hospedeSelecionado = h;
                mostrarResultadoBusca('sucesso', `Hóspede encontrado: ${escaparHtml(h.nomeCompleto)}`);
            } else {
                mostrarResultadoBusca('erro', 'Hóspede inativo não pode realizar check-in.');
            }
        } catch (erro) {
            if (erro?.status === 404) {
                mostrarResultadoBusca('erro', 'Nenhum hóspede com este CPF. Cadastre-o na tela <a href="#hospedes">Hóspedes</a>.');
            } else {
                mostrarResultadoBusca('erro', escaparHtml(erro?.message || 'Não foi possível buscar o hóspede.'));
            }
        } finally {
            botao.disabled = false;
            atualizarResumo();
        }
    }

    async function confirmarCheckIn() {
        if (confirmando || !quartoSelecionado || !hospedeSelecionado) return;

        const dataSaida = document.getElementById('ci-saida').value;
        const botao = document.getElementById('ci-btn-confirmar');
        confirmando = true;
        botao.disabled = true;
        botao.textContent = 'Confirmando...';
        mostrarErroModal(null);

        try {
            const r = await window.reservaService.realizarCheckIn(quartoSelecionado.id, hospedeSelecionado.id, dataSaida);
            const modal = obterModal();
            if (modal) modal.hide();

            feedback = {
                tipo: 'sucesso',
                html: `Check-in confirmado: quarto <strong>${escaparHtml(r.numeroQuarto)}</strong> agora ocupado por
                    <strong>${escaparHtml(r.nomeHospede)}</strong> — ${escaparHtml(r.quantidadeDiarias)} diária(s), total
                    ${moeda.format(Number(r.valorTotalDiarias ?? 0))}. <a href="#painel-quartos">Ver no Painel de Quartos</a>`
            };
            renderizarFeedback();
            carregarQuartos();
        } catch (erro) {
            mostrarErroModal(erro?.message || 'Não foi possível concluir o check-in.');
            // 409: o quarto deixou de estar livre, atualiza a lista por trás
            if (erro?.status === 409) carregarQuartos();
        } finally {
            confirmando = false;
            botao.textContent = 'Confirmar check-in';
            atualizarResumo();
        }
    }

    function ligarEventos() {
        document.getElementById('ci-busca-quarto').addEventListener('input', evento => {
            termoBusca = evento.target.value;
            renderizarLista();
        });

        const inputCpf = document.getElementById('ci-input-cpf');
        inputCpf.addEventListener('input', () => {
            inputCpf.value = window.hospedeService.formatarCpf(inputCpf.value);
        });

        document.getElementById('ci-form-cpf').addEventListener('submit', evento => {
            evento.preventDefault();
            buscarHospede();
        });

        document.getElementById('ci-saida').addEventListener('input', () => {
            mostrarErroModal(null);
            atualizarResumo();
        });

        document.getElementById('ci-btn-confirmar').addEventListener('click', confirmarCheckIn);
    }

    // chamado pelo roteador
    function renderizarCheckIn() {
        if (!document.getElementById('check-in-view')) return;
        quartos = [];
        termoBusca = '';
        filtroTipo = 'TODOS';
        feedback = null;
        ligarEventos();
        renderizarFeedback();
        carregarQuartos();
    }

    return { renderizar: renderizarCheckIn };
})();