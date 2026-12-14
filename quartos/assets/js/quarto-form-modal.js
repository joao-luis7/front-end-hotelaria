/**
 * quarto-form-modal.js - Modal compartilhado de Cadastro e Edição de Quartos (PB-34, perfil Dono)
 * Reutiliza window.quartoService para enums, validação e chamadas POST/PUT /api/v1/quartos.
 */
window.quartoFormModal = (function () {
    'use strict';

    let modo = 'criacao'; // 'criacao' | 'edicao'
    let idQuartoEdicao = null;
    let quartoOriginal = null;
    let carregandoModal = false;
    let erroCarregamento = null;
    let carregandoComodidades = false;
    let erroComodidades = null;
    let catalogoComodidades = [];
    let comodidadesSelecionadas = new Set();
    let camasAtuais = [{ tipoCama: 'CASAL', quantidade: 1 }];
    let salvando = false;
    let callbacks = {};
    let eventosLigados = false;
    let sequenciaAbertura = 0;

    const icones = {
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 2l8 8M10 2L2 10"/></svg>',
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        lixeira: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4M6.5 7v4.5M9.5 7v4.5M3.8 4l.6 9.2a1.2 1.2 0 0 0 1.2 1.1h4.8a1.2 1.2 0 0 0 1.2-1.1L12.2 4"/></svg>'
    };

    const MAPA_CAMPOS = {
        numero: { input: 'qf-input-numero', erro: 'qf-erro-numero' },
        andar: { input: 'qf-input-andar', erro: 'qf-erro-andar' },
        tipo: { input: 'qf-select-tipo', erro: 'qf-erro-tipo' },
        tipoAcesso: { input: 'qf-select-acesso', erro: 'qf-erro-acesso' },
        valorDiaria: { input: 'qf-input-diaria', erro: 'qf-erro-diaria' },
        capacidade: { input: 'qf-input-capacidade', erro: 'qf-erro-capacidade' },
        fotoUrl: { input: 'qf-input-foto', erro: 'qf-erro-foto' },
        observacoesInternas: { input: 'qf-input-observacoes', erro: 'qf-erro-observacoes' }
    };

    const TEMPLATE_MODAL = `
        <div class="modal fade" id="modal-formulario-quarto" tabindex="-1" aria-labelledby="qf-modal-titulo" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered qf-modal-dialog">
                <div class="modal-content qf-modal-content">
                    <div class="qf-topo">
                        <div class="qf-topo-textos">
                            <h2 class="qf-titulo" id="qf-modal-titulo">Novo quarto</h2>
                            <p class="qf-subtitulo" id="qf-modal-subtitulo">Preencha as características, camas e comodidades do quarto.</p>
                        </div>
                        <button type="button" class="qf-btn-fechar-topo" data-bs-dismiss="modal" aria-label="Fechar formulário de quarto">
                            ${icones.fechar}
                        </button>
                    </div>
                    <form id="qf-form-quarto" class="qf-form" novalidate>
                        <div class="qf-corpo" id="qf-corpo"></div>
                        <div class="qf-rodape" id="qf-rodape">
                            <button type="button" class="qf-btn-cancelar" id="qf-btn-cancelar" data-bs-dismiss="modal">Cancelar</button>
                            <button type="submit" class="qf-btn-salvar" id="qf-btn-salvar">Cadastrar quarto</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;

    const el = id => document.getElementById(id);
    const servico = () => window.quartoService;

    function obterModal() {
        const elemento = el('modal-formulario-quarto');
        return elemento && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(elemento) : null;
    }

    function montarOpcoesSelect(opcoes, valorSelecionado, textoPadrao = 'Selecione...') {
        const s = servico();
        const opcoesHtml = opcoes.map(({ valor, rotulo }) => {
            const selected = String(valor) === String(valorSelecionado) ? ' selected' : '';
            return `<option value="${s.escaparHtml(valor)}"${selected}>${s.escaparHtml(rotulo)}</option>`;
        }).join('');
        return `<option value="">${s.escaparHtml(textoPadrao)}</option>${opcoesHtml}`;
    }

    function atualizarCabecalhoERodape() {
        const titulo = el('qf-modal-titulo');
        const subtitulo = el('qf-modal-subtitulo');
        const btnSalvar = el('qf-btn-salvar');
        const btnCancelar = el('qf-btn-cancelar');

        if (titulo) {
            titulo.textContent = modo === 'edicao'
                ? `Editar quarto ${quartoOriginal?.numero || ''}`.trim()
                : 'Novo quarto';
        }
        if (subtitulo) {
            subtitulo.textContent = modo === 'edicao'
                ? 'Atualize características, tarifa, camas e comodidades do quarto.'
                : 'Cadastre um novo quarto no inventário do hotel.';
        }
        if (btnSalvar) {
            const bloquearPorErro = carregandoModal || Boolean(erroCarregamento);
            btnSalvar.hidden = bloquearPorErro;
            btnSalvar.disabled = salvando || bloquearPorErro;
            btnSalvar.textContent = salvando
                ? 'Salvando...'
                : (modo === 'edicao' ? 'Salvar alterações' : 'Cadastrar quarto');
        }
        if (btnCancelar) {
            btnCancelar.disabled = salvando;
        }
    }

    function renderizarListaCamas() {
        const container = el('qf-camas-lista');
        if (!container) return;

        const s = servico();
        const opcoesCama = s.listarOpcoesTipoCama();
        const desabilitarRemover = camasAtuais.length <= 1;

        container.innerHTML = camasAtuais.map((item, indice) => `
            <div class="qf-cama-linha" data-cama-indice="${indice}">
                <select class="qf-select" data-cama-tipo="${indice}" aria-label="Tipo da cama ${indice + 1}">
                    ${montarOpcoesSelect(opcoesCama, item.tipoCama, 'Selecione o tipo...')}
                </select>
                <input
                    type="number"
                    min="1"
                    step="1"
                    class="qf-input"
                    data-cama-quantidade="${indice}"
                    value="${s.escaparHtml(item.quantidade ?? 1)}"
                    aria-label="Quantidade da cama ${indice + 1}"
                >
                <button
                    type="button"
                    class="qf-btn-remover-cama"
                    data-cama-remover="${indice}"
                    title="Remover cama"
                    aria-label="Remover cama ${indice + 1}"
                    ${desabilitarRemover ? 'disabled' : ''}
                >${icones.lixeira}</button>
            </div>
        `).join('');
    }

    function renderizarSecaoComodidades() {
        const container = el('qf-comodidades-area');
        if (!container) return;

        const s = servico();

        if (carregandoComodidades) {
            container.innerHTML = '<p class="qf-texto-ajuda" role="status">Carregando comodidades disponíveis...</p>';
            return;
        }

        if (erroComodidades) {
            container.innerHTML = `
                <div class="qf-alerta qf-alerta-erro" role="alert">
                    <span>${s.escaparHtml(erroComodidades)}</span>
                    <div class="qf-alerta-acoes">
                        <button type="button" class="qf-btn-recarregar-inline" id="qf-btn-recarregar-comodidades">Recarregar</button>
                    </div>
                </div>
            `;
            const btnRecarregar = el('qf-btn-recarregar-comodidades');
            if (btnRecarregar) {
                btnRecarregar.addEventListener('click', recarregarComodidades);
            }
            return;
        }

        if (catalogoComodidades.length === 0) {
            container.innerHTML = '<p class="qf-texto-ajuda">Nenhuma comodidade cadastrada no catálogo.</p>';
            return;
        }

        container.innerHTML = `
            <div class="qf-comodidades-grid">
                ${catalogoComodidades.map(comodidade => {
                    const id = Number(comodidade.id);
                    const marcada = comodidadesSelecionadas.has(id);
                    return `
                        <label class="qf-comodidade-chip${marcada ? ' selecionada' : ''}">
                            <input type="checkbox" value="${id}" data-comodidade-id="${id}"${marcada ? ' checked' : ''}>
                            <span>${s.escaparHtml(comodidade.nome)}</span>
                        </label>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderizarFormulario(valores = {}) {
        const corpo = el('qf-corpo');
        if (!corpo) return;

        const s = servico();

        if (carregandoModal) {
            corpo.innerHTML = `
                <div class="qf-estado" role="status">
                    <div class="qf-spinner" aria-hidden="true"></div>
                    <div class="qf-estado-titulo">Carregando dados do quarto...</div>
                    <div class="qf-estado-texto">Buscando informações atuais, camas e catálogo de comodidades.</div>
                </div>
            `;
            atualizarCabecalhoERodape();
            return;
        }

        if (erroCarregamento) {
            corpo.innerHTML = `
                <div class="qf-estado qf-estado-erro" role="alert">
                    <div class="qf-estado-titulo">Não foi possível carregar o quarto</div>
                    <div class="qf-estado-texto">${s.escaparHtml(erroCarregamento)}</div>
                    <button type="button" class="qf-btn-salvar" id="qf-btn-tentar-novamente">Tentar novamente</button>
                </div>
            `;
            const btnTentar = el('qf-btn-tentar-novamente');
            if (btnTentar) {
                btnTentar.addEventListener('click', () => abrirEdicao(idQuartoEdicao, callbacks));
            }
            atualizarCabecalhoERodape();
            return;
        }

        const avisoOcupadoHtml = modo === 'edicao' && quartoOriginal?.status === 'OCUPADO'
            ? `
                <div class="qf-alerta qf-alerta-info" role="note">
                    <span>Este quarto está <strong>Ocupado</strong>. Alterações no valor da diária valem apenas para novos check-ins e não modificam a tarifa da estadia em andamento.</span>
                </div>
            `
            : '';

        const andarValor = valores.andar === 0 || valores.andar ? String(valores.andar) : '';

        corpo.innerHTML = `
            <div id="qf-alerta-modal"></div>
            ${avisoOcupadoHtml}

            <section class="qf-secao" aria-label="Identificação e tarifa">
                <h3 class="qf-secao-titulo">Identificação e Tarifa</h3>
                <div class="qf-grid-2">
                    <div class="qf-campo">
                        <label for="qf-input-numero" class="qf-label">Número</label>
                        <input type="text" id="qf-input-numero" class="qf-input" maxlength="10" placeholder="Ex.: 305" value="${s.escaparHtml(valores.numero ?? '')}" autocomplete="off">
                        <div class="qf-erro-campo" id="qf-erro-numero"></div>
                    </div>
                    <div class="qf-campo">
                        <label for="qf-input-andar" class="qf-label">Andar</label>
                        <input type="number" id="qf-input-andar" class="qf-input" min="0" step="1" placeholder="Ex.: 3 (0 = Térreo)" value="${s.escaparHtml(andarValor)}">
                        <div class="qf-erro-campo" id="qf-erro-andar"></div>
                    </div>
                    <div class="qf-campo">
                        <label for="qf-select-tipo" class="qf-label">Categoria</label>
                        <select id="qf-select-tipo" class="qf-select">
                            ${montarOpcoesSelect(s.listarOpcoesTipoQuarto(), valores.tipo ?? '')}
                        </select>
                        <div class="qf-erro-campo" id="qf-erro-tipo"></div>
                    </div>
                    <div class="qf-campo">
                        <label for="qf-select-acesso" class="qf-label">Tipo de acesso</label>
                        <select id="qf-select-acesso" class="qf-select">
                            ${montarOpcoesSelect(s.listarOpcoesTipoAcesso(), valores.tipoAcesso ?? '')}
                        </select>
                        <div class="qf-erro-campo" id="qf-erro-acesso"></div>
                    </div>
                    <div class="qf-campo">
                        <label for="qf-input-diaria" class="qf-label">Diária (R$)</label>
                        <input type="text" id="qf-input-diaria" class="qf-input" inputmode="decimal" placeholder="Ex.: 420,00" value="${s.escaparHtml(valores.valorDiaria ?? '')}" autocomplete="off">
                        <div class="qf-erro-campo" id="qf-erro-diaria"></div>
                    </div>
                    <div class="qf-campo">
                        <label for="qf-input-capacidade" class="qf-label">Capacidade (hóspedes)</label>
                        <input type="number" id="qf-input-capacidade" class="qf-input" min="1" step="1" placeholder="Ex.: 2" value="${s.escaparHtml(valores.capacidade ?? '')}">
                        <div class="qf-erro-campo" id="qf-erro-capacidade"></div>
                    </div>
                </div>
            </section>

            <section class="qf-secao" aria-label="Configuração de camas">
                <div class="qf-secao-topo">
                    <h3 class="qf-secao-titulo">Camas</h3>
                    <button type="button" class="qf-btn-adicionar-cama" id="qf-btn-adicionar-cama">
                        ${icones.mais}
                        <span>Adicionar cama</span>
                    </button>
                </div>
                <div class="qf-camas-lista" id="qf-camas-lista"></div>
                <div class="qf-erro-campo" id="qf-erro-camas"></div>
            </section>

            <section class="qf-secao" aria-label="Comodidades do quarto">
                <h3 class="qf-secao-titulo">Comodidades <span class="qf-opcional">(opcional)</span></h3>
                <div id="qf-comodidades-area"></div>
            </section>

            <section class="qf-secao" aria-label="Detalhes adicionais">
                <h3 class="qf-secao-titulo">Detalhes Adicionais</h3>
                <div class="qf-campo">
                    <label for="qf-input-foto" class="qf-label">URL da foto <span class="qf-opcional">(opcional)</span></label>
                    <input type="url" id="qf-input-foto" class="qf-input" maxlength="500" placeholder="https://..." value="${s.escaparHtml(valores.fotoUrl ?? '')}" autocomplete="off">
                    <div class="qf-erro-campo" id="qf-erro-foto"></div>
                </div>
                <div class="qf-campo">
                    <label for="qf-input-observacoes" class="qf-label">Observações internas <span class="qf-opcional">(opcional)</span></label>
                    <textarea id="qf-input-observacoes" class="qf-textarea" maxlength="1000" placeholder="Ex.: Vista lateral com varanda">${s.escaparHtml(valores.observacoesInternas ?? '')}</textarea>
                    <div class="qf-erro-campo" id="qf-erro-observacoes"></div>
                </div>
            </section>
        `;

        renderizarListaCamas();
        renderizarSecaoComodidades();
        atualizarCabecalhoERodape();
    }

    function sincronizarCamasDoDom() {
        const container = el('qf-camas-lista');
        if (!container) return;

        const linhas = Array.from(container.querySelectorAll('.qf-cama-linha'));
        if (linhas.length === 0) return;

        camasAtuais = linhas.map(linha => {
            const select = linha.querySelector('[data-cama-tipo]');
            const inputQtd = linha.querySelector('[data-cama-quantidade]');
            return {
                tipoCama: select ? select.value : '',
                quantidade: inputQtd ? inputQtd.value : '1'
            };
        });
    }

    function limparErroCampo(campo) {
        if (campo === 'camas') {
            const erroCamas = el('qf-erro-camas');
            if (erroCamas) erroCamas.textContent = '';
            return;
        }
        const meta = MAPA_CAMPOS[campo];
        if (!meta) return;
        const inputEl = el(meta.input);
        const erroEl = el(meta.erro);
        if (inputEl) inputEl.classList.remove('qf-input-invalido');
        if (erroEl) erroEl.textContent = '';
    }

    function limparTodosErros() {
        const alerta = el('qf-alerta-modal');
        if (alerta) alerta.innerHTML = '';
        Object.keys(MAPA_CAMPOS).forEach(limparErroCampo);
        limparErroCampo('camas');
    }

    function exibirAlertaModal(mensagem) {
        const alerta = el('qf-alerta-modal');
        if (!alerta) return;
        alerta.innerHTML = `<div class="qf-alerta qf-alerta-erro" role="alert"><span>${servico().escaparHtml(mensagem)}</span></div>`;
        const corpo = el('qf-corpo');
        if (corpo) corpo.scrollTop = 0;
    }

    function coletarDadosFormulario() {
        sincronizarCamasDoDom();
        return {
            numero: el('qf-input-numero')?.value ?? '',
            andar: el('qf-input-andar')?.value ?? '',
            tipo: el('qf-select-tipo')?.value ?? '',
            tipoAcesso: el('qf-select-acesso')?.value ?? '',
            valorDiaria: el('qf-input-diaria')?.value ?? '',
            capacidade: el('qf-input-capacidade')?.value ?? '',
            fotoUrl: el('qf-input-foto')?.value ?? '',
            observacoesInternas: el('qf-input-observacoes')?.value ?? '',
            camas: camasAtuais,
            comodidadesIds: Array.from(comodidadesSelecionadas)
        };
    }

    async function recarregarComodidades() {
        const seq = sequenciaAbertura;
        carregandoComodidades = true;
        erroComodidades = null;
        renderizarSecaoComodidades();

        try {
            const lista = await servico().listarComodidades();
            if (seq !== sequenciaAbertura) return;
            catalogoComodidades = lista;
            if (modo === 'edicao' && quartoOriginal && comodidadesSelecionadas.size === 0) {
                comodidadesSelecionadas = new Set(
                    servico().resolverComodidadesIds(quartoOriginal.comodidades, catalogoComodidades)
                );
            }
        } catch (erro) {
            if (seq !== sequenciaAbertura) return;
            erroComodidades = erro?.message || 'Não foi possível carregar as comodidades.';
        } finally {
            if (seq === sequenciaAbertura) {
                carregandoComodidades = false;
                renderizarSecaoComodidades();
            }
        }
    }

    async function submeterFormulario(evento) {
        evento.preventDefault();
        if (salvando || carregandoModal || erroCarregamento) return;

        limparTodosErros();

        // Evita sobrescrever comodidades já vinculadas ao quarto com [] se o catálogo falhou ao carregar
        if (modo === 'edicao' && erroComodidades && (quartoOriginal?.comodidades?.length || 0) > 0) {
            exibirAlertaModal('Recarregue as comodidades antes de salvar para não perder os itens já vinculados a este quarto.');
            return;
        }

        const dados = coletarDadosFormulario();
        const validacao = servico().validarDadosQuarto(dados);

        if (!validacao.valido) {
            let primeiroInputInvalido = null;
            Object.entries(validacao.erros).forEach(([campo, mensagem]) => {
                if (campo === 'camas') {
                    const erroCamas = el('qf-erro-camas');
                    if (erroCamas) erroCamas.textContent = mensagem;
                    return;
                }
                const meta = MAPA_CAMPOS[campo];
                if (!meta) return;
                const inputEl = el(meta.input);
                const erroEl = el(meta.erro);
                if (inputEl) {
                    inputEl.classList.add('qf-input-invalido');
                    if (!primeiroInputInvalido) primeiroInputInvalido = inputEl;
                }
                if (erroEl) erroEl.textContent = mensagem;
            });
            if (primeiroInputInvalido && typeof primeiroInputInvalido.focus === 'function') {
                primeiroInputInvalido.focus();
            }
            return;
        }

        salvando = true;
        atualizarCabecalhoERodape();

        try {
            const quartoSalvo = modo === 'edicao'
                ? await servico().atualizar(idQuartoEdicao, validacao.payload)
                : await servico().cadastrar(validacao.payload);

            const modoConcluido = modo;
            salvando = false;
            fechar();

            if (typeof window.CustomEvent === 'function' && typeof window.dispatchEvent === 'function') {
                window.dispatchEvent(new window.CustomEvent('quarto:salvo', {
                    detail: { quarto: quartoSalvo, modo: modoConcluido }
                }));
            }

            if (typeof callbacks.aoSalvar === 'function') {
                callbacks.aoSalvar(quartoSalvo, { modo: modoConcluido });
            }
        } catch (erro) {
            salvando = false;
            atualizarCabecalhoERodape();

            const mensagemErro = erro?.message || 'Não foi possível salvar os dados do quarto.';
            exibirAlertaModal(mensagemErro);

            if (erro?.status === 409) {
                const inputNumero = el('qf-input-numero');
                const erroNumero = el('qf-erro-numero');
                if (inputNumero) {
                    inputNumero.classList.add('qf-input-invalido');
                    if (typeof inputNumero.focus === 'function') inputNumero.focus();
                }
                if (erroNumero) erroNumero.textContent = mensagemErro;
            }
        }
    }

    function ligarEventos() {
        if (eventosLigados) return;
        eventosLigados = true;

        const elementoModal = el('modal-formulario-quarto');
        if (elementoModal) {
            elementoModal.addEventListener('show.bs.modal', () => {
                document.body.classList.add('qf-modal-aberto');
            });

            elementoModal.addEventListener('hidden.bs.modal', () => {
                document.body.classList.remove('qf-modal-aberto');
                salvando = false;
            });
        }

        const form = el('qf-form-quarto');
        if (form) {
            form.addEventListener('submit', submeterFormulario);
        }

        const corpo = el('qf-corpo');
        if (corpo) {
            corpo.addEventListener('click', evento => {
                const target = evento.target;
                if (!target || typeof target.closest !== 'function') return;

                if (target.closest('#qf-btn-adicionar-cama')) {
                    sincronizarCamasDoDom();
                    camasAtuais.push({ tipoCama: 'SOLTEIRO', quantidade: 1 });
                    limparErroCampo('camas');
                    renderizarListaCamas();
                    return;
                }

                const btnRemover = target.closest('[data-cama-remover]');
                if (btnRemover && !btnRemover.disabled) {
                    sincronizarCamasDoDom();
                    if (camasAtuais.length > 1) {
                        const indice = Number(btnRemover.dataset.camaRemover);
                        camasAtuais.splice(indice, 1);
                        limparErroCampo('camas');
                        renderizarListaCamas();
                    }
                }
            });

            corpo.addEventListener('input', evento => {
                const target = evento.target;
                if (!target) return;

                if (target.hasAttribute('data-cama-tipo') || target.hasAttribute('data-cama-quantidade')) {
                    limparErroCampo('camas');
                    return;
                }

                for (const [campo, meta] of Object.entries(MAPA_CAMPOS)) {
                    if (target.id === meta.input) {
                        limparErroCampo(campo);
                        break;
                    }
                }
            });

            corpo.addEventListener('change', evento => {
                const target = evento.target;
                if (!target) return;

                if (target.hasAttribute('data-comodidade-id')) {
                    const id = Number(target.dataset.comodidadeId);
                    if (target.checked) {
                        comodidadesSelecionadas.add(id);
                    } else {
                        comodidadesSelecionadas.delete(id);
                    }
                    const chip = typeof target.closest === 'function' ? target.closest('.qf-comodidade-chip') : null;
                    if (chip) chip.classList.toggle('selecionada', Boolean(target.checked));
                    return;
                }

                if (target.hasAttribute('data-cama-tipo')) {
                    limparErroCampo('camas');
                    return;
                }

                for (const [campo, meta] of Object.entries(MAPA_CAMPOS)) {
                    if (target.id === meta.input) {
                        limparErroCampo(campo);
                        break;
                    }
                }
            });
        }

        window.addEventListener('hashchange', fechar);
    }

    function garantirModalNoDom() {
        if (!el('modal-formulario-quarto')) {
            const host = document.createElement('div');
            host.id = 'qf-modal-host';
            host.innerHTML = TEMPLATE_MODAL;
            document.body.appendChild(host);
        }
        ligarEventos();
    }

    function fechar() {
        const elemento = el('modal-formulario-quarto');
        if (!elemento) return;

        const modal = obterModal();
        if (modal && elemento.classList.contains('show')) {
            modal.hide();
        } else {
            document.body.classList.remove('qf-modal-aberto');
        }
    }

    /**
     * Abre o modal no modo de criação (POST /api/v1/quartos).
     * @param {{ aoSalvar?: Function }} [opcoes={}]
     */
    function abrirCadastro(opcoes = {}) {
        garantirModalNoDom();

        const seq = ++sequenciaAbertura;
        modo = 'criacao';
        idQuartoEdicao = null;
        quartoOriginal = null;
        carregandoModal = false;
        erroCarregamento = null;
        carregandoComodidades = true;
        erroComodidades = null;
        catalogoComodidades = [];
        comodidadesSelecionadas = new Set();
        camasAtuais = [{ tipoCama: 'CASAL', quantidade: 1 }];
        salvando = false;
        callbacks = opcoes || {};

        renderizarFormulario({
            numero: '',
            andar: '',
            tipo: '',
            tipoAcesso: '',
            valorDiaria: '',
            capacidade: '2',
            fotoUrl: '',
            observacoesInternas: ''
        });

        const modal = obterModal();
        if (modal) modal.show();

        const inputNumero = el('qf-input-numero');
        if (inputNumero && typeof inputNumero.focus === 'function') {
            setTimeout(() => inputNumero.focus(), 120);
        }

        servico().listarComodidades()
            .then(lista => {
                if (seq !== sequenciaAbertura) return;
                catalogoComodidades = lista;
            })
            .catch(erro => {
                if (seq !== sequenciaAbertura) return;
                erroComodidades = erro?.message || 'Não foi possível carregar as comodidades.';
            })
            .finally(() => {
                if (seq !== sequenciaAbertura) return;
                carregandoComodidades = false;
                renderizarSecaoComodidades();
            });
    }

    /**
     * Abre o modal no modo de edição (GET /api/v1/quartos/{id} + PUT /api/v1/quartos/{id}).
     * @param {number|string} idQuarto
     * @param {{ aoSalvar?: Function }} [opcoes={}]
     */
    async function abrirEdicao(idQuarto, opcoes = {}) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) return;

        garantirModalNoDom();

        const seq = ++sequenciaAbertura;
        modo = 'edicao';
        idQuartoEdicao = idNumerico;
        quartoOriginal = null;
        carregandoModal = true;
        erroCarregamento = null;
        carregandoComodidades = false;
        erroComodidades = null;
        catalogoComodidades = [];
        comodidadesSelecionadas = new Set();
        camasAtuais = [{ tipoCama: 'CASAL', quantidade: 1 }];
        salvando = false;
        callbacks = opcoes || {};

        renderizarFormulario();

        const modal = obterModal();
        if (modal) modal.show();

        const [resultadoQuarto, resultadoComodidades] = await Promise.allSettled([
            servico().buscarDetalhesPorId(idNumerico),
            servico().listarComodidades()
        ]);

        if (seq !== sequenciaAbertura) return;

        carregandoModal = false;

        if (resultadoQuarto.status === 'rejected') {
            erroCarregamento = resultadoQuarto.reason?.message || 'Não foi possível carregar os dados do quarto.';
            renderizarFormulario();
            return;
        }

        quartoOriginal = resultadoQuarto.value;
        const camasInterpretadas = servico().interpretarCamasDeTexto(quartoOriginal.camas);
        camasAtuais = camasInterpretadas.length > 0
            ? camasInterpretadas
            : [{ tipoCama: '', quantidade: 1 }];

        if (resultadoComodidades.status === 'fulfilled') {
            catalogoComodidades = resultadoComodidades.value;
            comodidadesSelecionadas = new Set(
                servico().resolverComodidadesIds(quartoOriginal.comodidades, catalogoComodidades)
            );
        } else {
            erroComodidades = resultadoComodidades.reason?.message || 'Não foi possível carregar as comodidades.';
        }

        renderizarFormulario({
            numero: quartoOriginal.numero ?? '',
            andar: quartoOriginal.andar ?? '',
            tipo: quartoOriginal.tipo ?? '',
            tipoAcesso: quartoOriginal.tipoAcesso ?? '',
            valorDiaria: servico().valorParaCampo(quartoOriginal.valorDiaria),
            capacidade: quartoOriginal.capacidade ?? '',
            fotoUrl: quartoOriginal.fotoUrl ?? '',
            observacoesInternas: quartoOriginal.observacoesInternas ?? ''
        });
    }

    window.abrirFormularioQuarto = abrirCadastro;

    return {
        abrirCadastro,
        abrirEdicao,
        fechar
    };
})();
