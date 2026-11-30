/**
 * gestao-hospedes.js - Controlador da tela de Gestão de Hóspedes (PB-07 + PB-08)
 * Responsável pelo Modal de Cadastro (POST /api/v1/hospedes), Busca Rápida por CPF
 * (GET /api/v1/hospedes/cpf/{cpf}) e integração com a tabela de hóspedes.
 */
window.gestaoHospedes = (function () {
    'use strict';

    let hospedesCarregados = [];
    let termoBuscaAtual = '';
    let carregandoLista = false;
    let buscandoCpfNaApi = false;
    let erroCarregamentoLista = null;
    let resultadoBuscaCpf = null; // { tipo: 'ENCONTRADO' | 'NAO_ENCONTRADO' | 'ERRO', hospede?: Object, cpfLimpo?: string, mensagem?: string }
    let feedbackTopo = null; // { tipo: 'sucesso' | 'erro' | 'info', mensagem: string }
    let idHospedeDestacado = null;
    let salvandoCadastro = false;
    let instanciaModalBootstrap = null;
    let sequenciaBuscaCpf = 0;

    const iconeSvg = {
        editar: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.3a1.5 1.5 0 0 1 2.1 2.1L5 12.8l-3 .7.7-3 8.6-8.2z"/></svg>',
        lixeira: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M5.5 4V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V4M6.5 7v4.5M9.5 7v4.5M3.8 4l.6 9.2a1.2 1.2 0 0 0 1.2 1.1h4.8a1.2 1.2 0 0 0 1.2-1.1L12.2 4"/></svg>',
        usuarioNaoEncontrado: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="6.5" r="3.2"/><path d="M2.8 16.5c0-3 2.5-5 5.7-5 1.1 0 2.1.3 3 .8"/><path d="M14 12.5l4 4M18 12.5l-4 4"/></svg>',
        mais: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 1.5V10.5M1.5 6H10.5"/></svg>',
        lupa: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="7.2" cy="7.2" r="5.4" stroke="#72787D" stroke-width="1.6"/><path d="M11.2 11.2L14.4 14.4" stroke="#72787D" stroke-width="1.6" stroke-linecap="round"/></svg>',
        fechar: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M9.5 2.5L2.5 9.5M2.5 2.5L9.5 9.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    };

    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function ordenarPorNome(lista) {
        return [...lista].sort((a, b) =>
            String(a.nomeCompleto || a.nome || '').localeCompare(
                String(b.nomeCompleto || b.nome || ''),
                'pt-BR',
                { sensitivity: 'base' }
            )
        );
    }

    function mesclarHospedeNaLista(hospede) {
        if (!hospede || hospede.id == null) return;
        const indiceExistente = hospedesCarregados.findIndex(h => Number(h.id) === Number(hospede.id));
        if (indiceExistente >= 0) {
            hospedesCarregados[indiceExistente] = hospede;
        } else {
            hospedesCarregados.push(hospede);
        }
        hospedesCarregados = ordenarPorNome(hospedesCarregados);
    }

    // Mantém o card da busca por CPF igual ao hóspede atualizado na lista
    function sincronizarResultadoBuscaCpf(hospede) {
        if (resultadoBuscaCpf && resultadoBuscaCpf.hospede &&
            Number(resultadoBuscaCpf.hospede.id) === Number(hospede.id)) {
            resultadoBuscaCpf.hospede = hospede;
        }
    }

    function renderizarFeedbackTopo() {
        const container = document.getElementById('gh-feedback-topo');
        if (!container) return;

        if (!feedbackTopo) {
            container.innerHTML = '';
            return;
        }

        const classeTipo = feedbackTopo.tipo === 'sucesso'
            ? 'gh-alerta-sucesso'
            : (feedbackTopo.tipo === 'erro' ? 'gh-alerta-erro' : 'gh-alerta-info');

        container.innerHTML = `
            <div class="gh-alerta ${classeTipo}" role="alert">
                <span>${escaparHtml(feedbackTopo.mensagem)}</span>
                <button type="button" class="gh-alerta-fechar" aria-label="Fechar aviso">&times;</button>
            </div>
        `;

        const botaoFechar = container.querySelector('.gh-alerta-fechar');
        if (botaoFechar) {
            botaoFechar.addEventListener('click', () => {
                feedbackTopo = null;
                renderizarFeedbackTopo();
            });
        }
    }

    function montarBadgeSituacao(ativo) {
        if (ativo) {
            return `
                <span class="gh-badge gh-badge-ativo">
                    <span class="gh-badge-ponto" aria-hidden="true"></span>
                    Ativo
                </span>
            `;
        }
        return `
            <span class="gh-badge gh-badge-inativo">
                <span class="gh-badge-ponto" aria-hidden="true"></span>
                Inativo
            </span>
        `;
    }

    function montarLinhaHospede(hospede) {
        const id = Number(hospede.id);
        const nomeSeguro = escaparHtml(hospede.nomeCompleto || hospede.nome || '');
        const cpfFormatado = escaparHtml(window.hospedeService.formatarCpf(hospede.cpf));
        const telefoneFormatado = escaparHtml(window.hospedeService.formatarTelefone(hospede.telefone));
        const emailHtml = hospede.email
            ? `<span class="gh-email-hospede">${escaparHtml(hospede.email)}</span>`
            : '';
        const classeDestaque = Number(idHospedeDestacado) === id ? ' class="gh-linha-destaque"' : '';

        return `
            <tr${classeDestaque} data-hospede-id="${id}">
                <td>
                    <span class="gh-nome-hospede">${nomeSeguro}</span>
                    ${emailHtml}
                </td>
                <td data-label="CPF">${cpfFormatado}</td>
                <td data-label="Telefone">${telefoneFormatado}</td>
                <td data-label="Situação">${montarBadgeSituacao(Boolean(hospede.ativo))}</td>
                <td class="gh-col-acoes">
                    <div class="gh-acoes-grupo">
                        <button
                            type="button"
                            class="gh-btn-acao"
                            data-acao="editar-hospede"
                            data-id="${id}"
                            title="Editar hóspede"
                            aria-label="Editar hóspede ${nomeSeguro}"
                        >
                            ${iconeSvg.editar}
                        </button>
                        <button
                            type="button"
                            class="gh-btn-acao gh-btn-acao-inativar"
                            data-acao="inativar-hospede"
                            data-id="${id}"
                            title="${hospede.ativo ? 'Inativar hóspede' : 'Hóspede inativo'}"
                            aria-label="Inativar hóspede ${nomeSeguro}"
                            ${!hospede.ativo ? 'disabled' : ''}
                        >
                            ${iconeSvg.lixeira}
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }

    function montarTabelaHtml(listaHospedes) {
        return `
            <div class="gh-tabela-card">
                <div class="gh-tabela-responsiva">
                    <table class="gh-tabela">
                        <thead>
                            <tr>
                                <th scope="col">NOME</th>
                                <th scope="col">CPF</th>
                                <th scope="col">TELEFONE</th>
                                <th scope="col">SITUAÇÃO</th>
                                <th scope="col" class="gh-col-acoes">AÇÕES</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${listaHospedes.map(montarLinhaHospede).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function filtrarHospedesEmMemoria() {
        const termo = termoBuscaAtual.trim();
        if (!termo) return hospedesCarregados;

        const termoMinusculo = termo.toLowerCase();
        const digitosBusca = window.hospedeService.sanitizarCpf(termo);

        return hospedesCarregados.filter(hospede => {
            const nome = String(hospede.nomeCompleto || hospede.nome || '').toLowerCase();
            const cpfLimpo = window.hospedeService.sanitizarCpf(hospede.cpf);
            const cpfFormatado = window.hospedeService.formatarCpf(hospede.cpf).toLowerCase();

            const bateNome = nome.includes(termoMinusculo);
            const bateCpfFormatado = cpfFormatado.includes(termoMinusculo);
            const bateCpfDigitos = digitosBusca.length > 0 && cpfLimpo.includes(digitosBusca);

            return bateNome || bateCpfFormatado || bateCpfDigitos;
        });
    }

    function renderizarConteudoTabela() {
        const container = document.getElementById('gh-conteudo-tabela');
        if (!container) return;

        if (carregandoLista || buscandoCpfNaApi) {
            const textoLoading = buscandoCpfNaApi
                ? 'Consultando CPF na base de hóspedes...'
                : 'Consultando fichas cadastrais do hotel.';
            container.innerHTML = `
                <div class="gh-estado" role="status">
                    <div class="gh-estado-titulo">Carregando hóspedes...</div>
                    <div class="gh-estado-texto">${escaparHtml(textoLoading)}</div>
                </div>
            `;
            return;
        }

        if (erroCarregamentoLista) {
            container.innerHTML = `
                <div class="gh-estado gh-estado-erro" role="alert">
                    <div class="gh-estado-titulo">Erro ao carregar lista de hóspedes</div>
                    <div class="gh-estado-texto">${escaparHtml(erroCarregamentoLista)}</div>
                    <button type="button" class="gh-btn gh-btn-primario mt-2" id="btn-tentar-novamente-hospedes">
                        Tentar novamente
                    </button>
                </div>
            `;
            const botaoTentar = document.getElementById('btn-tentar-novamente-hospedes');
            if (botaoTentar) {
                botaoTentar.addEventListener('click', carregarHospedes);
            }
            return;
        }

        // Resultado direto da busca rápida por CPF (PB-08 -> GET /api/v1/hospedes/cpf/{cpf})
        if (resultadoBuscaCpf) {
            if (resultadoBuscaCpf.tipo === 'ENCONTRADO' && resultadoBuscaCpf.hospede) {
                container.innerHTML = montarTabelaHtml([resultadoBuscaCpf.hospede]);
                return;
            }

            if (resultadoBuscaCpf.tipo === 'NAO_ENCONTRADO') {
                const cpfFormatado = window.hospedeService.formatarCpf(resultadoBuscaCpf.cpfLimpo);
                container.innerHTML = `
                    <div class="gh-estado gh-estado-404" role="region" aria-label="Resultado da busca por CPF">
                        <div class="gh-estado-icone" aria-hidden="true">${iconeSvg.usuarioNaoEncontrado}</div>
                        <div class="gh-estado-titulo">${escaparHtml(resultadoBuscaCpf.mensagem)}</div>
                        <div class="gh-estado-texto">
                            O CPF <strong>${escaparHtml(cpfFormatado)}</strong> ainda não possui ficha cadastrada. Você pode registrá-lo agora aproveitando o CPF digitado.
                        </div>
                        <button
                            type="button"
                            class="gh-btn gh-btn-primario gh-btn-atalho-cadastro"
                            id="btn-atalho-cadastrar-cpf"
                            data-cpf="${escaparHtml(resultadoBuscaCpf.cpfLimpo)}"
                        >
                            ${iconeSvg.mais}
                            <span>Novo hóspede com CPF ${escaparHtml(cpfFormatado)}</span>
                        </button>
                    </div>
                `;

                const botaoAtalho = document.getElementById('btn-atalho-cadastrar-cpf');
                if (botaoAtalho) {
                    botaoAtalho.addEventListener('click', () => {
                        abrirModalCadastro(botaoAtalho.getAttribute('data-cpf'));
                    });
                }
                return;
            }

            if (resultadoBuscaCpf.tipo === 'ERRO') {
                container.innerHTML = `
                    <div class="gh-estado gh-estado-erro" role="alert">
                        <div class="gh-estado-titulo">Não foi possível concluir a busca por CPF</div>
                        <div class="gh-estado-texto">${escaparHtml(resultadoBuscaCpf.mensagem)}</div>
                    </div>
                `;
                return;
            }
        }

        if (hospedesCarregados.length === 0) {
            container.innerHTML = `
                <div class="gh-estado">
                    <div class="gh-estado-titulo">Nenhum hóspede cadastrado no momento.</div>
                    <div class="gh-estado-texto">Clique em "+ Novo hóspede" no topo da página para registrar o primeiro cliente.</div>
                </div>
            `;
            return;
        }

        const filtrados = filtrarHospedesEmMemoria();
        if (filtrados.length === 0) {
            const ehCpfCompleto = window.hospedeService.ehBuscaPorCpf(termoBuscaAtual);
            const cpfLimpo = window.hospedeService.sanitizarCpf(termoBuscaAtual);
            const atalhoHtml = ehCpfCompleto
                ? `
                    <button
                        type="button"
                        class="gh-btn gh-btn-primario gh-btn-atalho-cadastro"
                        id="btn-atalho-filtro-vazio"
                        data-cpf="${escaparHtml(cpfLimpo)}"
                    >
                        ${iconeSvg.mais}
                        <span>Cadastrar hóspede com CPF ${escaparHtml(window.hospedeService.formatarCpf(cpfLimpo))}</span>
                    </button>
                `
                : '';

            container.innerHTML = `
                <div class="gh-estado">
                    <div class="gh-estado-titulo">Nenhum hóspede encontrado para "${escaparHtml(termoBuscaAtual.trim())}".</div>
                    <div class="gh-estado-texto">Verifique o termo digitado ou cadastre um novo hóspede.</div>
                    ${atalhoHtml}
                </div>
            `;

            const botaoAtalhoFiltro = document.getElementById('btn-atalho-filtro-vazio');
            if (botaoAtalhoFiltro) {
                botaoAtalhoFiltro.addEventListener('click', () => {
                    abrirModalCadastro(botaoAtalhoFiltro.getAttribute('data-cpf'));
                });
            }
            return;
        }

        container.innerHTML = montarTabelaHtml(filtrados);
    }

    /**
     * Executa a busca rápida por CPF na API: GET /api/v1/hospedes/cpf/{cpf} (PB-08)
     * Trata 200 OK (ativos e inativos) e 404 Not Found (CA-10 com atalho para o modal).
     * @param {string} cpfInformado
     */
    async function executarBuscaPorCpf(cpfInformado) {
        const cpfLimpo = window.hospedeService.sanitizarCpf(cpfInformado);
        if (cpfLimpo.length !== 11) return;

        const idRequisicao = ++sequenciaBuscaCpf;
        buscandoCpfNaApi = true;
        resultadoBuscaCpf = null;
        renderizarConteudoTabela();

        try {
            const hospede = await window.hospedeService.buscarPorCpf(cpfLimpo);
            if (idRequisicao !== sequenciaBuscaCpf) return;

            mesclarHospedeNaLista(hospede);
            idHospedeDestacado = hospede.id;
            resultadoBuscaCpf = {
                tipo: 'ENCONTRADO',
                hospede,
                cpfLimpo
            };
        } catch (erro) {
            if (idRequisicao !== sequenciaBuscaCpf) return;

            if (erro && erro.status === 404) {
                idHospedeDestacado = null;
                resultadoBuscaCpf = {
                    tipo: 'NAO_ENCONTRADO',
                    cpfLimpo,
                    mensagem: erro.message || 'Nenhum hóspede encontrado para o CPF informado'
                };
            } else {
                resultadoBuscaCpf = {
                    tipo: 'ERRO',
                    cpfLimpo,
                    mensagem: erro?.message || 'Erro ao buscar hóspede pelo CPF informado.'
                };
            }
        } finally {
            if (idRequisicao === sequenciaBuscaCpf) {
                buscandoCpfNaApi = false;
                renderizarConteudoTabela();
            }
        }
    }

    async function carregarHospedes() {
        carregandoLista = true;
        erroCarregamentoLista = null;
        renderizarConteudoTabela();

        try {
            const lista = await window.hospedeService.listar();
            hospedesCarregados = ordenarPorNome(lista);
        } catch (erro) {
            erroCarregamentoLista = erro?.message || 'Não foi possível carregar os hóspedes cadastrados.';
        } finally {
            carregandoLista = false;
            renderizarConteudoTabela();
        }
    }

    function obterInstanciaModal() {
        const elementoModal = document.getElementById('modal-cadastro-hospede');
        if (!elementoModal) return null;

        if (window.bootstrap && window.bootstrap.Modal) {
            instanciaModalBootstrap = window.bootstrap.Modal.getOrCreateInstance(elementoModal);
            return instanciaModalBootstrap;
        }
        return null;
    }

    function limparErrosFormularioModal() {
        const alertaModal = document.getElementById('gh-alerta-modal');
        if (alertaModal) alertaModal.innerHTML = '';

        const mapaCampos = [
            { input: 'input-nome-hospede', erro: 'erro-nome-hospede' },
            { input: 'input-cpf-hospede', erro: 'erro-cpf-hospede' },
            { input: 'input-telefone-hospede', erro: 'erro-telefone-hospede' },
            { input: 'input-email-hospede', erro: 'erro-email-hospede' }
        ];

        mapaCampos.forEach(({ input, erro }) => {
            const elInput = document.getElementById(input);
            const elErro = document.getElementById(erro);
            if (elInput) elInput.classList.remove('gh-input-invalido');
            if (elErro) elErro.textContent = '';
        });
    }

    function exibirAlertaModal(mensagem, tipo = 'erro') {
        const alertaModal = document.getElementById('gh-alerta-modal');
        if (!alertaModal) return;

        const classe = tipo === 'sucesso' ? 'gh-alerta-sucesso' : 'gh-alerta-erro';
        alertaModal.innerHTML = `
            <div class="gh-alerta ${classe}" role="alert">
                <span>${escaparHtml(mensagem)}</span>
            </div>
        `;
    }

    function aplicarErrosNosCamposModal(erros = {}) {
        const mapa = {
            nomeCompleto: { input: 'input-nome-hospede', erro: 'erro-nome-hospede' },
            cpf: { input: 'input-cpf-hospede', erro: 'erro-cpf-hospede' },
            telefone: { input: 'input-telefone-hospede', erro: 'erro-telefone-hospede' },
            email: { input: 'input-email-hospede', erro: 'erro-email-hospede' }
        };

        let primeiroInputComErro = null;

        Object.entries(erros).forEach(([campo, mensagem]) => {
            const alvo = mapa[campo];
            if (!alvo) return;
            const elInput = document.getElementById(alvo.input);
            const elErro = document.getElementById(alvo.erro);
            if (elInput) {
                elInput.classList.add('gh-input-invalido');
                if (!primeiroInputComErro) primeiroInputComErro = elInput;
            }
            if (elErro) {
                elErro.textContent = mensagem;
            }
        });

        if (primeiroInputComErro) {
            primeiroInputComErro.focus();
        }
    }

    /**
     * Abre o Modal "+ Novo hóspede", opcionalmente pré-preenchendo o CPF (CA-10).
     * @param {string} [cpfPrePreenchido='']
     */
    function abrirModalCadastro(cpfPrePreenchido = '') {
        const form = document.getElementById('form-cadastro-hospede');
        if (form) form.reset();
        limparErrosFormularioModal();

        const inputNome = document.getElementById('input-nome-hospede');
        const inputCpf = document.getElementById('input-cpf-hospede');
        const inputTelefone = document.getElementById('input-telefone-hospede');
        const inputEmail = document.getElementById('input-email-hospede');

        if (inputNome) inputNome.value = '';
        if (inputTelefone) inputTelefone.value = '';
        if (inputEmail) inputEmail.value = '';

        const cpfFormatado = cpfPrePreenchido
            ? window.hospedeService.formatarCpf(cpfPrePreenchido)
            : '';

        if (inputCpf) {
            inputCpf.value = cpfFormatado;
        }

        const modal = obterInstanciaModal();
        if (modal) {
            modal.show();
        } else {
            const elModal = document.getElementById('modal-cadastro-hospede');
            if (elModal) {
                elModal.classList.add('show');
                elModal.style.display = 'block';
                elModal.removeAttribute('aria-hidden');
            }
        }

        setTimeout(() => {
            if (inputNome) inputNome.focus();
        }, 120);
    }

    function fecharModalCadastro() {
        const modal = obterInstanciaModal();
        if (modal) {
            modal.hide();
        } else {
            const elModal = document.getElementById('modal-cadastro-hospede');
            if (elModal) {
                elModal.classList.remove('show');
                elModal.style.display = 'none';
                elModal.setAttribute('aria-hidden', 'true');
            }
        }
    }

    function definirEstadoBotaoSalvar(ocupado) {
        salvandoCadastro = ocupado;
        const btnSalvar = document.getElementById('btn-salvar-hospede');
        const btnCancelar = document.getElementById('btn-cancelar-hospede');
        if (btnSalvar) {
            btnSalvar.disabled = ocupado;
            btnSalvar.textContent = ocupado ? 'Salvando...' : 'Salvar';
        }
        if (btnCancelar) {
            btnCancelar.disabled = ocupado;
        }
    }

    async function submeterCadastroHospede(evento) {
        evento.preventDefault();
        if (salvandoCadastro) return;

        limparErrosFormularioModal();

        const inputNome = document.getElementById('input-nome-hospede');
        const inputCpf = document.getElementById('input-cpf-hospede');
        const inputTelefone = document.getElementById('input-telefone-hospede');
        const inputEmail = document.getElementById('input-email-hospede');

        const validacao = window.hospedeService.validarDadosCadastro({
            nomeCompleto: inputNome ? inputNome.value : '',
            cpf: inputCpf ? inputCpf.value : '',
            telefone: inputTelefone ? inputTelefone.value : '',
            email: inputEmail ? inputEmail.value : ''
        });

        if (!validacao.valido) {
            aplicarErrosNosCamposModal(validacao.erros);
            exibirAlertaModal('Verifique os campos obrigatórios destacados abaixo.');
            return;
        }

        definirEstadoBotaoSalvar(true);

        try {
            const novoHospede = await window.hospedeService.cadastrar(validacao.payload);

            // 201 Created: fecha modal, limpa busca 404 anterior, atualiza tabela e destaca o novo hóspede
            fecharModalCadastro();
            mesclarHospedeNaLista(novoHospede);
            idHospedeDestacado = novoHospede.id;

            // Se a barra de busca estava com o CPF recém-cadastrado, atualiza o resultado para ENCONTRADO
            if (window.hospedeService.ehBuscaPorCpf(termoBuscaAtual) &&
                window.hospedeService.sanitizarCpf(termoBuscaAtual) === window.hospedeService.sanitizarCpf(novoHospede.cpf)) {
                resultadoBuscaCpf = {
                    tipo: 'ENCONTRADO',
                    hospede: novoHospede,
                    cpfLimpo: window.hospedeService.sanitizarCpf(novoHospede.cpf)
                };
            } else {
                resultadoBuscaCpf = null;
            }

            feedbackTopo = {
                tipo: 'sucesso',
                mensagem: `Hóspede "${novoHospede.nomeCompleto}" cadastrado com sucesso!`
            };
            renderizarFeedbackTopo();
            renderizarConteudoTabela();

            document.dispatchEvent(new CustomEvent('hospede:cadastrado', { detail: novoHospede }));
        } catch (erro) {
            const status = erro?.status;
            const mensagemApi = erro?.message || 'Não foi possível concluir o cadastro do hóspede.';

            if (status === 409) {
                // 409 Conflict (CA-09): CPF já cadastrado no sistema
                exibirAlertaModal(mensagemApi);
                aplicarErrosNosCamposModal({
                    cpf: 'Este CPF já está cadastrado no sistema.'
                });
            } else if (status === 400) {
                // 400 Bad Request (CA-09): validação de campos no servidor
                exibirAlertaModal(mensagemApi);
                const errosServidor = {};
                if (/nomeCompleto|nome/i.test(mensagemApi)) errosServidor.nomeCompleto = 'Verifique o nome informado.';
                if (/cpf/i.test(mensagemApi)) errosServidor.cpf = 'Verifique o CPF informado.';
                if (/telefone/i.test(mensagemApi)) errosServidor.telefone = 'Verifique o telefone informado.';
                if (/email/i.test(mensagemApi)) errosServidor.email = 'Verifique o e-mail informado.';
                if (Object.keys(errosServidor).length > 0) {
                    aplicarErrosNosCamposModal(errosServidor);
                }
            } else {
                exibirAlertaModal(mensagemApi);
            }
        } finally {
            definirEstadoBotaoSalvar(false);
        }
    }

    function atualizarBotaoLimparBusca() {
        const btnLimpar = document.getElementById('btn-limpar-busca-hospede');
        if (!btnLimpar) return;
        if (termoBuscaAtual.trim().length > 0) {
            btnLimpar.classList.remove('d-none');
        } else {
            btnLimpar.classList.add('d-none');
        }
    }

    function montarIconesEstaticos() {
        const iconeNovo = document.getElementById('gh-icone-novo');
        if (iconeNovo) iconeNovo.innerHTML = iconeSvg.mais;

        const iconeBusca = document.getElementById('gh-icone-busca');
        if (iconeBusca) iconeBusca.innerHTML = iconeSvg.lupa;

        const btnFecharModal = document.getElementById('gh-btn-fechar-modal');
        if (btnFecharModal) btnFecharModal.innerHTML = iconeSvg.fechar;

        const btnFecharEdicao = document.getElementById('gh-btn-fechar-modal-edicao');
        if (btnFecharEdicao) btnFecharEdicao.innerHTML = iconeSvg.fechar;

        const btnFecharInativar = document.getElementById('gh-btn-fechar-modal-inativar');
        if (btnFecharInativar) btnFecharInativar.innerHTML = iconeSvg.fechar;
    }

    function configurarEventos() {
        montarIconesEstaticos();

        const btnNovoHospede = document.getElementById('btn-novo-hospede');
        if (btnNovoHospede) {
            btnNovoHospede.addEventListener('click', () => abrirModalCadastro(''));
        }

        const inputBusca = document.getElementById('input-busca-hospede');
        const formBusca = document.getElementById('form-busca-hospede');
        const btnLimparBusca = document.getElementById('btn-limpar-busca-hospede');

        if (inputBusca) {
            inputBusca.addEventListener('input', () => {
                const valorBruto = inputBusca.value;

                if (/^\d{11}$/.test(valorBruto.trim())) {
                    inputBusca.value = window.hospedeService.formatarCpf(valorBruto.trim());
                }

                termoBuscaAtual = inputBusca.value;
                atualizarBotaoLimparBusca();

                if (window.hospedeService.ehBuscaPorCpf(termoBuscaAtual)) {
                    executarBuscaPorCpf(termoBuscaAtual);
                } else {
                    sequenciaBuscaCpf++;
                    buscandoCpfNaApi = false;
                    resultadoBuscaCpf = null;
                    renderizarConteudoTabela();
                }
            });
        }

        if (formBusca) {
            formBusca.addEventListener('submit', (evento) => {
                evento.preventDefault();
                if (!inputBusca) return;

                termoBuscaAtual = inputBusca.value;
                if (window.hospedeService.ehBuscaPorCpf(termoBuscaAtual)) {
                    executarBuscaPorCpf(termoBuscaAtual);
                } else if (window.hospedeService.ehFormatoCpfParcialOuCompleto(termoBuscaAtual)) {
                    feedbackTopo = {
                        tipo: 'info',
                        mensagem: 'Para buscar uma ficha exata por CPF na base, digite os 11 dígitos do CPF.'
                    };
                    renderizarFeedbackTopo();
                    renderizarConteudoTabela();
                } else {
                    resultadoBuscaCpf = null;
                    renderizarConteudoTabela();
                }
            });
        }

        if (btnLimparBusca) {
            btnLimparBusca.addEventListener('click', () => {
                sequenciaBuscaCpf++;
                termoBuscaAtual = '';
                resultadoBuscaCpf = null;
                idHospedeDestacado = null;
                if (inputBusca) {
                    inputBusca.value = '';
                    inputBusca.focus();
                }
                atualizarBotaoLimparBusca();
                renderizarConteudoTabela();
            });
        }

        // Máscaras em tempo real no Modal de Cadastro
        const inputCpfModal = document.getElementById('input-cpf-hospede');
        if (inputCpfModal) {
            inputCpfModal.addEventListener('input', () => {
                inputCpfModal.value = window.hospedeService.formatarCpf(inputCpfModal.value);
                inputCpfModal.classList.remove('gh-input-invalido');
                const erroCpf = document.getElementById('erro-cpf-hospede');
                if (erroCpf) erroCpf.textContent = '';
            });
        }

        const inputTelefoneModal = document.getElementById('input-telefone-hospede');
        if (inputTelefoneModal) {
            inputTelefoneModal.addEventListener('input', () => {
                inputTelefoneModal.value = window.hospedeService.formatarTelefone(inputTelefoneModal.value);
                inputTelefoneModal.classList.remove('gh-input-invalido');
                const erroTelefone = document.getElementById('erro-telefone-hospede');
                if (erroTelefone) erroTelefone.textContent = '';
            });
        }

        const inputNomeModal = document.getElementById('input-nome-hospede');
        if (inputNomeModal) {
            inputNomeModal.addEventListener('input', () => {
                inputNomeModal.classList.remove('gh-input-invalido');
                const erroNome = document.getElementById('erro-nome-hospede');
                if (erroNome) erroNome.textContent = '';
            });
        }

        const inputEmailModal = document.getElementById('input-email-hospede');
        if (inputEmailModal) {
            inputEmailModal.addEventListener('input', () => {
                inputEmailModal.classList.remove('gh-input-invalido');
                const erroEmail = document.getElementById('erro-email-hospede');
                if (erroEmail) erroEmail.textContent = '';
            });
        }

        const formCadastro = document.getElementById('form-cadastro-hospede');
        if (formCadastro) {
            formCadastro.addEventListener('submit', submeterCadastroHospede);
        }

        const containerTabela = document.getElementById('gh-conteudo-tabela');
        if (containerTabela) {
            containerTabela.addEventListener('click', (evento) => {
                const btnAcao = evento.target.closest('button[data-acao]');
                if (!btnAcao || btnAcao.disabled) return;

                const acao = btnAcao.getAttribute('data-acao');
                const id = btnAcao.getAttribute('data-id');

                if (acao === 'editar-hospede') {
                    abrirModalEdicao(id);
                } else if (acao === 'inativar-hospede') {
                    abrirModalInativacao(id);
                }
            });
        }

        const inputTelEdicao = document.getElementById('input-editar-telefone-hospede');
        if (inputTelEdicao) {
            inputTelEdicao.addEventListener('input', () => {
                inputTelEdicao.value = window.hospedeService.formatarTelefone(inputTelEdicao.value);
                inputTelEdicao.classList.remove('gh-input-invalido');
                const erroTel = document.getElementById('erro-editar-telefone-hospede');
                if (erroTel) erroTel.textContent = '';
            });
        }

        const inputNomeEdicao = document.getElementById('input-editar-nome-hospede');
        if (inputNomeEdicao) {
            inputNomeEdicao.addEventListener('input', () => {
                inputNomeEdicao.classList.remove('gh-input-invalido');
                const erroNome = document.getElementById('erro-editar-nome-hospede');
                if (erroNome) erroNome.textContent = '';
            });
        }

        const inputEmailEdicao = document.getElementById('input-editar-email-hospede');
        if (inputEmailEdicao) {
            inputEmailEdicao.addEventListener('input', () => {
                inputEmailEdicao.classList.remove('gh-input-invalido');
                const erroEmail = document.getElementById('erro-editar-email-hospede');
                if (erroEmail) erroEmail.textContent = '';
            });
        }

        const formEdicao = document.getElementById('form-edicao-hospede');
        if (formEdicao) {
            formEdicao.addEventListener('submit', submeterEdicaoHospede);
        }

        const btnConfirmarInativar = document.getElementById('btn-confirmar-inativar-hospede');
        if (btnConfirmarInativar) {
            btnConfirmarInativar.addEventListener('click', confirmarInativacaoHospede);
        }
    }

    function abrirModalEdicao(id) {
        const hospede = hospedesCarregados.find(h => Number(h.id) === Number(id));
        if (!hospede) return;

        const alertaEl = document.getElementById('gh-alerta-modal-edicao');
        if (alertaEl) alertaEl.innerHTML = '';

        const erroNome = document.getElementById('erro-editar-nome-hospede');
        const erroTel = document.getElementById('erro-editar-telefone-hospede');
        const erroEmail = document.getElementById('erro-editar-email-hospede');
        if (erroNome) erroNome.textContent = '';
        if (erroTel) erroTel.textContent = '';
        if (erroEmail) erroEmail.textContent = '';

        const inputId = document.getElementById('input-editar-id-hospede');
        const inputCpf = document.getElementById('input-editar-cpf-hospede');
        const inputNome = document.getElementById('input-editar-nome-hospede');
        const inputTel = document.getElementById('input-editar-telefone-hospede');
        const inputEmail = document.getElementById('input-editar-email-hospede');

        if (inputId) inputId.value = hospede.id;
        if (inputCpf) inputCpf.value = window.hospedeService.formatarCpf(hospede.cpf);
        if (inputNome) {
            inputNome.value = hospede.nomeCompleto || hospede.nome || '';
            inputNome.classList.remove('gh-input-invalido');
        }
        if (inputTel) {
            inputTel.value = window.hospedeService.formatarTelefone(hospede.telefone);
            inputTel.classList.remove('gh-input-invalido');
        }
        if (inputEmail) {
            inputEmail.value = hospede.email || '';
            inputEmail.classList.remove('gh-input-invalido');
        }

        const modalEl = document.getElementById('modal-edicao-hospede');
        if (modalEl && window.bootstrap) {
            window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    }

    async function submeterEdicaoHospede(evento) {
        evento.preventDefault();
        const inputId = document.getElementById('input-editar-id-hospede');
        const inputNome = document.getElementById('input-editar-nome-hospede');
        const inputTel = document.getElementById('input-editar-telefone-hospede');
        const inputEmail = document.getElementById('input-editar-email-hospede');

        const id = inputId ? inputId.value : null;
        const validacao = window.hospedeService.validarDadosEdicao({
            nomeCompleto: inputNome ? inputNome.value : '',
            telefone: inputTel ? inputTel.value : '',
            email: inputEmail ? inputEmail.value : ''
        });

        const camposEdicao = {
            nomeCompleto: { input: inputNome, erro: 'erro-editar-nome-hospede' },
            telefone: { input: inputTel, erro: 'erro-editar-telefone-hospede' },
            email: { input: inputEmail, erro: 'erro-editar-email-hospede' }
        };
        Object.entries(validacao.erros).forEach(([campo, mensagem]) => {
            const alvo = camposEdicao[campo];
            if (alvo.input) alvo.input.classList.add('gh-input-invalido');
            const elErro = document.getElementById(alvo.erro);
            if (elErro) elErro.textContent = mensagem;
        });

        if (!validacao.valido) return;

        const { nomeCompleto, telefone, email } = validacao.payload;

        const btnSalvar = document.getElementById('btn-salvar-editar-hospede');
        if (btnSalvar) {
            btnSalvar.disabled = true;
            btnSalvar.textContent = 'Salvando...';
        }

        try {
            const resposta = await window.hospedeService.atualizar(id, {
                nomeCompleto,
                telefone,
                email
            });

            const atual = hospedesCarregados.find(h => Number(h.id) === Number(id));
            const atualizado = Object.assign({}, atual, resposta || { nomeCompleto, telefone, email });
            mesclarHospedeNaLista(atualizado);
            sincronizarResultadoBuscaCpf(atualizado);

            const modalEl = document.getElementById('modal-edicao-hospede');
            if (modalEl && window.bootstrap) {
                window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
            }

            feedbackTopo = {
                tipo: 'sucesso',
                mensagem: `Dados do hóspede "${nomeCompleto}" atualizados com sucesso!`
            };
            renderizarFeedbackTopo();
            renderizarConteudoTabela();
        } catch (erro) {
            const alertaEl = document.getElementById('gh-alerta-modal-edicao');
            if (alertaEl) {
                alertaEl.innerHTML = `<div class="gh-alerta gh-alerta-erro mb-3">${escaparHtml(erro.message || 'Erro ao atualizar dados do hóspede.')}</div>`;
            }
        } finally {
            if (btnSalvar) {
                btnSalvar.disabled = false;
                btnSalvar.textContent = 'Salvar Alterações';
            }
        }
    }

    function abrirModalInativacao(id) {
        const hospede = hospedesCarregados.find(h => Number(h.id) === Number(id));
        if (!hospede) return;

        const inputId = document.getElementById('input-inativar-id-hospede');
        const elNome = document.getElementById('nome-hospede-inativar');

        if (inputId) inputId.value = hospede.id;
        if (elNome) elNome.textContent = hospede.nomeCompleto || hospede.nome || '';

        const alertaEl = document.getElementById('gh-alerta-modal-inativar');
        if (alertaEl) alertaEl.innerHTML = '';

        const modalEl = document.getElementById('modal-inativar-hospede');
        if (modalEl && window.bootstrap) {
            window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    }

    async function confirmarInativacaoHospede() {
        const inputId = document.getElementById('input-inativar-id-hospede');
        const id = inputId ? inputId.value : null;
        if (!id) return;

        const btnConfirmar = document.getElementById('btn-confirmar-inativar-hospede');
        if (btnConfirmar) {
            btnConfirmar.disabled = true;
            btnConfirmar.textContent = 'Inativando...';
        }

        try {
            const resposta = await window.hospedeService.inativar(id);

            const index = hospedesCarregados.findIndex(h => Number(h.id) === Number(id));
            if (index >= 0) {
                hospedesCarregados[index].ativo = false;
                if (resposta && typeof resposta.ativo !== 'undefined') {
                    hospedesCarregados[index] = Object.assign({}, hospedesCarregados[index], resposta);
                }
                sincronizarResultadoBuscaCpf(hospedesCarregados[index]);
            }

            const modalEl = document.getElementById('modal-inativar-hospede');
            if (modalEl && window.bootstrap) {
                window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
            }

            feedbackTopo = {
                tipo: 'sucesso',
                mensagem: 'Hóspede inativado com sucesso. Histórico mantido intacto.'
            };
            renderizarFeedbackTopo();
            renderizarConteudoTabela();
        } catch (erro) {
            const alertaEl = document.getElementById('gh-alerta-modal-inativar');
            if (alertaEl) {
                alertaEl.innerHTML = `<div class="gh-alerta gh-alerta-erro mb-3">${escaparHtml(erro.message || 'Erro ao inativar hóspede.')}</div>`;
            }
        } finally {
            if (btnConfirmar) {
                btnConfirmar.disabled = false;
                btnConfirmar.textContent = 'Inativar Hóspede';
            }
        }
    }

    function renderizar() {
        termoBuscaAtual = '';
        resultadoBuscaCpf = null;
        feedbackTopo = null;
        idHospedeDestacado = null;
        configurarEventos();
        renderizarFeedbackTopo();
        carregarHospedes();
    }

    return {
        renderizar,
        carregarHospedes,
        executarBuscaPorCpf,
        abrirModalCadastro
    };
})();
