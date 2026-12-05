'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.resolve(__dirname, '..', '..');

function carregarScriptNoContexto(caminhoRelativo, contexto) {
    const codigo = fs.readFileSync(path.join(RAIZ, caminhoRelativo), 'utf8');
    vm.runInContext(codigo, contexto, { filename: caminhoRelativo });
}

function clonar(valor) {
    return JSON.parse(JSON.stringify(valor));
}

function criarContextoQuartoService({ perfil = 'Dono', semSessao = false, apiClient = {} } = {}) {
    const chamadas = [];
    const apiPadrao = {
        get: async (rota) => {
            chamadas.push({ metodo: 'GET', rota });
            if (typeof apiClient.get === 'function') return apiClient.get(rota);
            return [];
        },
        post: async (rota, corpo) => {
            chamadas.push({ metodo: 'POST', rota, corpo });
            if (typeof apiClient.post === 'function') return apiClient.post(rota, corpo);
            return corpo;
        },
        put: async (rota, corpo) => {
            chamadas.push({ metodo: 'PUT', rota, corpo });
            if (typeof apiClient.put === 'function') return apiClient.put(rota, corpo);
            return corpo;
        },
        patch: async (rota, corpo) => {
            chamadas.push({ metodo: 'PATCH', rota, corpo });
            if (typeof apiClient.patch === 'function') return apiClient.patch(rota, corpo);
            return null;
        }
    };

    const windowMock = {
        apiClient: apiPadrao,
        sessaoUsuario: semSessao ? undefined : {
            obterPerfil: () => perfil
        }
    };

    const contexto = vm.createContext({
        window: windowMock,
        Intl,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        Error,
        Math,
        encodeURIComponent
    });

    carregarScriptNoContexto('quartos/assets/js/quarto-service.js', contexto);
    return { service: windowMock.quartoService, chamadas, windowMock };
}

test('quarto-service: expõe enums congelados e listas de opções completas', () => {
    const { service } = criarContextoQuartoService();

    assert.equal(Object.isFrozen(service.TIPO_QUARTO), true);
    assert.equal(Object.isFrozen(service.TIPO_ACESSO), true);
    assert.equal(Object.isFrozen(service.TIPO_CAMA), true);
    assert.equal(Object.isFrozen(service.STATUS_QUARTO), true);

    assert.equal(service.listarOpcoesTipoQuarto().length, 8);
    assert.equal(service.listarOpcoesTipoAcesso().length, 4);
    assert.equal(service.listarOpcoesTipoCama().length, 4);
    assert.equal(service.rotularTipoCama('CASAL'), 'Cama de Casal');
    assert.equal(service.rotularTipoQuarto('SUITE_EXECUTIVA'), 'Suíte Executiva');
    assert.equal(service.rotularTipoAcesso('CARTAO'), 'Cartão Magnético');
});

test('quarto-service: valorParaCampo e converterValorMonetario tratam formatos brasileiros e inválidos', () => {
    const { service } = criarContextoQuartoService();

    assert.equal(service.valorParaCampo(420), '420,00');
    assert.equal(service.valorParaCampo('180.5'), '180,50');
    assert.equal(service.valorParaCampo(null), '');
    assert.equal(service.valorParaCampo(''), '');

    assert.equal(service.converterValorMonetario('420'), 420);
    assert.equal(service.converterValorMonetario('420,00'), 420);
    assert.equal(service.converterValorMonetario('420.50'), 420.5);
    assert.equal(service.converterValorMonetario('1.250,50'), 1250.5);
    assert.equal(service.converterValorMonetario('R$ 320,00'), 320);

    assert.equal(Number.isNaN(service.converterValorMonetario('')), true);
    assert.equal(Number.isNaN(service.converterValorMonetario('-10')), true);
    assert.equal(Number.isNaN(service.converterValorMonetario('abc')), true);
});

test('quarto-service: interpretarCamasDeTexto converte todos os formatos do back-end e data.sql', () => {
    const { service } = criarContextoQuartoService();

    assert.deepEqual(clonar(service.interpretarCamasDeTexto(['1x Cama de Solteiro'])), [
        { tipoCama: 'SOLTEIRO', quantidade: 1 }
    ]);
    assert.deepEqual(clonar(service.interpretarCamasDeTexto(['2x Camas de Solteiro'])), [
        { tipoCama: 'SOLTEIRO', quantidade: 2 }
    ]);
    assert.deepEqual(clonar(service.interpretarCamasDeTexto(['1x Cama de Casal'])), [
        { tipoCama: 'CASAL', quantidade: 1 }
    ]);
    assert.deepEqual(clonar(service.interpretarCamasDeTexto(['1x Cama Queen'])), [
        { tipoCama: 'QUEEN', quantidade: 1 }
    ]);
    assert.deepEqual(clonar(service.interpretarCamasDeTexto(['1x Cama King + 2x Solteiro'])), [
        { tipoCama: 'KING', quantidade: 1 },
        { tipoCama: 'SOLTEIRO', quantidade: 2 }
    ]);
    assert.deepEqual(clonar(service.interpretarCamasDeTexto(['1x Cama Casal', '2x Camas Queen'])), [
        { tipoCama: 'CASAL', quantidade: 1 },
        { tipoCama: 'QUEEN', quantidade: 2 }
    ]);
});

test('quarto-service: resolverComodidadesIds faz match case-insensitive sem duplicatas', () => {
    const { service } = criarContextoQuartoService();
    const catalogo = [
        { id: 1, nome: 'Wi-Fi' },
        { id: 2, nome: 'Ar-condicionado' },
        { id: 3, nome: 'TV' }
    ];

    assert.deepEqual(
        clonar(service.resolverComodidadesIds(['wi-fi', 'TV', 'WI-FI', 'Inexistente'], catalogo)),
        [1, 3]
    );
});

test('quarto-service: validarDadosQuarto monta payload exato de QuartoCadastroDTO e consolida camas', () => {
    const { service } = criarContextoQuartoService();

    const resultado = service.validarDadosQuarto({
        numero: ' 305 ',
        andar: '0',
        tipo: 'SUITE_EXECUTIVA',
        tipoAcesso: 'CARTAO',
        valorDiaria: '420,00',
        capacidade: '2',
        fotoUrl: '   ',
        observacoesInternas: '  Vista lateral com varanda  ',
        camas: [
            { tipoCama: 'CASAL', quantidade: '1' },
            { tipoCama: 'SOLTEIRO', quantidade: 1 },
            { tipoCama: 'SOLTEIRO', quantidade: 2 }
        ],
        comodidadesIds: [1, '2', 2, 3]
    });

    assert.equal(resultado.valido, true);
    assert.deepEqual(clonar(resultado.erros), {});
    assert.deepEqual(clonar(resultado.payload), {
        numero: '305',
        andar: 0,
        tipo: 'SUITE_EXECUTIVA',
        tipoAcesso: 'CARTAO',
        valorDiaria: 420,
        capacidade: 2,
        fotoUrl: null,
        observacoesInternas: 'Vista lateral com varanda',
        camas: [
            { tipoCama: 'CASAL', quantidade: 1 },
            { tipoCama: 'SOLTEIRO', quantidade: 3 }
        ],
        comodidadesIds: [1, 2, 3]
    });
});

test('quarto-service: validarDadosQuarto rejeita campos inválidos conforme contrato do back-end', () => {
    const { service } = criarContextoQuartoService();

    const resultado = service.validarDadosQuarto({
        numero: '12345678901',
        andar: '-1',
        tipo: 'INVALIDO',
        tipoAcesso: '',
        valorDiaria: '0',
        capacidade: '0',
        fotoUrl: 'javascript:alert(1)',
        observacoesInternas: 'x'.repeat(1001),
        camas: []
    });

    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.numero);
    assert.ok(resultado.erros.andar);
    assert.ok(resultado.erros.tipo);
    assert.ok(resultado.erros.tipoAcesso);
    assert.ok(resultado.erros.valorDiaria);
    assert.ok(resultado.erros.capacidade);
    assert.ok(resultado.erros.fotoUrl);
    assert.ok(resultado.erros.observacoesInternas);
    assert.ok(resultado.erros.camas);
});

test('quarto-service: métodos HTTP chamam endpoints esperados via apiClient e validam ID', async () => {
    const { service, chamadas } = criarContextoQuartoService({
        apiClient: {
            get: async () => [
                { id: 2, nome: 'TV' },
                { id: 1, nome: 'Ar-condicionado' }
            ],
            post: async (_rota, corpo) => ({ id: 99, ...corpo }),
            put: async (_rota, corpo) => ({ id: 7, ...corpo })
        }
    });

    const comodidades = await service.listarComodidades();
    assert.deepEqual(clonar(comodidades.map(c => c.nome)), ['Ar-condicionado', 'TV']);

    const criado = await service.cadastrar({ numero: '305' });
    assert.equal(criado.id, 99);

    const atualizado = await service.atualizar(7, { numero: '305' });
    assert.equal(atualizado.id, 7);

    assert.deepEqual(chamadas, [
        { metodo: 'GET', rota: '/comodidades' },
        { metodo: 'POST', rota: '/quartos', corpo: { numero: '305' } },
        { metodo: 'PUT', rota: '/quartos/7', corpo: { numero: '305' } }
    ]);

    await assert.rejects(
        () => service.atualizar(0, { numero: '305' }),
        erro => erro.status === 400
    );
});

test('quarto-service: ehPerfilDono identifica corretamente Dono vs Recepcionista', () => {
    assert.equal(criarContextoQuartoService({ perfil: 'Dono' }).service.ehPerfilDono(), true);
    assert.equal(criarContextoQuartoService({ perfil: 'DONO' }).service.ehPerfilDono(), true);
    assert.equal(criarContextoQuartoService({ perfil: 'Recepcionista' }).service.ehPerfilDono(), false);
    assert.equal(criarContextoQuartoService({ perfil: null }).service.ehPerfilDono(), false);
    assert.equal(criarContextoQuartoService({ semSessao: true }).service.ehPerfilDono(), false);
});

// ==================== Mock DOM leve para testes de Modal e Painel ====================

class MockClassList {
    constructor(elemento) {
        this.elemento = elemento;
        this.conjunto = new Set();
    }
    _sincronizarDeTexto(texto) {
        this.conjunto = new Set(String(texto || '').split(/\s+/).filter(Boolean));
    }
    _atualizarAtributo() {
        this.elemento._attrs.set('class', Array.from(this.conjunto).join(' '));
    }
    add(...nomes) {
        nomes.forEach(n => n && this.conjunto.add(n));
        this._atualizarAtributo();
    }
    remove(...nomes) {
        nomes.forEach(n => this.conjunto.delete(n));
        this._atualizarAtributo();
    }
    toggle(nome, forca) {
        if (forca === true) this.conjunto.add(nome);
        else if (forca === false) this.conjunto.delete(nome);
        else if (this.conjunto.has(nome)) this.conjunto.delete(nome);
        else this.conjunto.add(nome);
        this._atualizarAtributo();
    }
    contains(nome) {
        return this.conjunto.has(nome);
    }
}

class MockElement {
    constructor(tagName = 'div') {
        this.tagName = String(tagName).toUpperCase();
        this.children = [];
        this.parentNode = null;
        this._attrs = new Map();
        this.classList = new MockClassList(this);
        this.listeners = new Map();
        this.dataset = {};
        this.style = {};
        this._value = '';
        this._checked = false;
        this.disabled = false;
        this.hidden = false;
        this.scrollTop = 0;
        this._textContent = '';
        this.focado = false;
    }

    get id() { return this._attrs.get('id') || ''; }
    set id(v) { this.setAttribute('id', v); }

    get className() { return this._attrs.get('class') || ''; }
    set className(v) { this.setAttribute('class', v); }

    get value() {
        if (this.tagName === 'SELECT' && this._value === '' && this.children.length > 0) {
            const selected = this.children.find(c => c._attrs.has('selected'));
            return selected ? selected.value : this.children[0].value;
        }
        return this._value;
    }
    set value(v) { this._value = String(v ?? ''); }

    get checked() { return this._checked; }
    set checked(v) { this._checked = Boolean(v); }

    get textContent() {
        if (this.children.length === 0) return this._textContent;
        return this._textContent + this.children.map(c => c.textContent).join('');
    }
    set textContent(v) {
        this.children = [];
        this._textContent = String(v ?? '');
    }

    get innerHTML() {
        return this._rawHtml || this.textContent;
    }
    set innerHTML(html) {
        this._rawHtml = String(html ?? '');
        this._textContent = '';
        this.children = [];
        parseHtmlParaFilhos(this._rawHtml, this);
    }

    setAttribute(nome, valor) {
        const chave = String(nome).toLowerCase();
        const val = String(valor ?? '');
        this._attrs.set(chave, val);
        if (chave === 'class') {
            this.classList._sincronizarDeTexto(val);
        } else if (chave === 'value') {
            this._value = val;
        } else if (chave === 'checked') {
            this._checked = true;
        } else if (chave === 'disabled') {
            this.disabled = true;
        } else if (chave === 'hidden') {
            this.hidden = true;
        } else if (chave.startsWith('data-')) {
            const camel = chave.slice(5).replace(/-([a-z])/g, (_, l) => l.toUpperCase());
            this.dataset[camel] = val;
        }
    }

    getAttribute(nome) {
        return this._attrs.has(String(nome).toLowerCase()) ? this._attrs.get(String(nome).toLowerCase()) : null;
    }

    hasAttribute(nome) {
        return this._attrs.has(String(nome).toLowerCase());
    }

    appendChild(filho) {
        filho.parentNode = this;
        this.children.push(filho);
        return filho;
    }

    focus() {
        this.focado = true;
    }

    addEventListener(tipo, fn) {
        if (!this.listeners.has(tipo)) this.listeners.set(tipo, []);
        this.listeners.get(tipo).push(fn);
    }

    dispatchEvent(evento) {
        evento.target = evento.target || this;
        evento.currentTarget = this;
        if (typeof evento.preventDefault !== 'function') {
            evento.preventDefault = () => {};
        }
        let atual = this;
        while (atual) {
            const lista = atual.listeners.get(evento.type) || [];
            for (const fn of lista) {
                fn.call(atual, evento);
            }
            atual = atual.parentNode;
        }
    }

    click() {
        this.dispatchEvent({ type: 'click', target: this });
    }

    matches(seletor) {
        if (seletor.startsWith('#')) return this.id === seletor.slice(1);
        if (seletor.startsWith('.')) return this.classList.contains(seletor.slice(1));
        const attrMatch = seletor.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
        if (attrMatch) {
            const [, attr, val] = attrMatch;
            if (!this.hasAttribute(attr)) return false;
            return val === undefined ? true : this.getAttribute(attr) === val;
        }
        return this.tagName === seletor.toUpperCase();
    }

    closest(seletor) {
        let atual = this;
        while (atual) {
            if (atual.matches(seletor)) return atual;
            atual = atual.parentNode;
        }
        return null;
    }

    querySelectorAll(seletor) {
        const resultados = [];
        const visitar = (no) => {
            for (const filho of no.children) {
                if (filho.matches(seletor)) resultados.push(filho);
                visitar(filho);
            }
        };
        visitar(this);
        return resultados;
    }

    querySelector(seletor) {
        return this.querySelectorAll(seletor)[0] || null;
    }
}

function parseAtributos(str, elemento) {
    const regex = /([a-zA-Z0-9:-]+)(?:="([^"]*)"|='([^']*)')?/g;
    let match;
    while ((match = regex.exec(str)) !== null) {
        const nome = match[1];
        const valor = match[2] !== undefined ? match[2] : (match[3] !== undefined ? match[3] : '');
        elemento.setAttribute(nome, valor);
    }
}

function parseHtmlParaFilhos(html, raiz) {
    const tokens = String(html).split(/(<[^>]+>)/g);
    const pilha = [raiz];
    const voids = new Set(['input', 'img', 'br', 'hr', 'meta', 'link']);

    for (const token of tokens) {
        if (!token) continue;
        if (token.startsWith('<!--')) continue;

        if (token.startsWith('</')) {
            if (pilha.length > 1) pilha.pop();
            continue;
        }

        if (token.startsWith('<')) {
            const autoFecha = token.endsWith('/>');
            const conteudo = token.slice(1, autoFecha ? -2 : -1).trim();
            const espaco = conteudo.search(/\s/);
            const tag = (espaco === -1 ? conteudo : conteudo.slice(0, espaco)).toLowerCase();
            const attrsStr = espaco === -1 ? '' : conteudo.slice(espaco + 1);

            const el = new MockElement(tag);
            if (attrsStr) parseAtributos(attrsStr, el);
            pilha[pilha.length - 1].appendChild(el);

            if (!autoFecha && !voids.has(tag)) {
                pilha.push(el);
            }
        } else {
            const topo = pilha[pilha.length - 1];
            if (topo.tagName === 'TEXTAREA') {
                topo._value += token;
            } else {
                topo._textContent += token;
            }
        }
    }
}

function criarAmbienteDom({ perfil = 'Dono', apiClient = {} } = {}) {
    const chamadas = [];
    const eventosDisparados = [];
    const windowListeners = new Map();

    const body = new MockElement('body');
    const documentMock = {
        body,
        getElementById(id) {
            return body.querySelector(`#${id}`);
        },
        querySelector(seletor) {
            return body.querySelector(seletor);
        },
        querySelectorAll(seletor) {
            return body.querySelectorAll(seletor);
        },
        createElement(tag) {
            return new MockElement(tag);
        }
    };

    const instanciasModal = new Map();
    const bootstrapMock = {
        Modal: {
            getOrCreateInstance(elemento) {
                if (!instanciasModal.has(elemento)) {
                    instanciasModal.set(elemento, {
                        visivel: false,
                        show() {
                            this.visivel = true;
                            elemento.classList.add('show');
                            elemento.dispatchEvent({ type: 'show.bs.modal', target: elemento });
                        },
                        hide() {
                            this.visivel = false;
                            elemento.classList.remove('show');
                            elemento.dispatchEvent({ type: 'hidden.bs.modal', target: elemento });
                        }
                    });
                }
                return instanciasModal.get(elemento);
            }
        }
    };

    const apiPadrao = {
        get: async (rota) => {
            chamadas.push({ metodo: 'GET', rota });
            if (typeof apiClient.get === 'function') return apiClient.get(rota);
            return [];
        },
        post: async (rota, corpo) => {
            chamadas.push({ metodo: 'POST', rota, corpo });
            if (typeof apiClient.post === 'function') return apiClient.post(rota, corpo);
            return corpo;
        },
        put: async (rota, corpo) => {
            chamadas.push({ metodo: 'PUT', rota, corpo });
            if (typeof apiClient.put === 'function') return apiClient.put(rota, corpo);
            return corpo;
        },
        patch: async (rota, corpo) => {
            chamadas.push({ metodo: 'PATCH', rota, corpo });
            if (typeof apiClient.patch === 'function') return apiClient.patch(rota, corpo);
            return null;
        }
    };

    class CustomEventMock {
        constructor(type, init = {}) {
            this.type = type;
            this.detail = init.detail;
        }
    }

    const windowMock = {
        location: { hash: '#painel-quartos' },
        apiClient: apiPadrao,
        bootstrap: bootstrapMock,
        sessaoUsuario: {
            obterPerfil: () => perfil
        },
        CustomEvent: CustomEventMock,
        addEventListener(tipo, fn) {
            if (!windowListeners.has(tipo)) windowListeners.set(tipo, []);
            windowListeners.get(tipo).push(fn);
        },
        dispatchEvent(evento) {
            eventosDisparados.push(evento);
            const lista = windowListeners.get(evento.type) || [];
            lista.forEach(fn => fn(evento));
        }
    };

    const contexto = vm.createContext({
        window: windowMock,
        document: documentMock,
        Intl,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        Error,
        Math,
        Promise,
        setTimeout: (fn) => { fn(); return 0; },
        encodeURIComponent
    });

    carregarScriptNoContexto('quartos/assets/js/quarto-service.js', contexto);
    carregarScriptNoContexto('quartos/assets/js/quarto-form-modal.js', contexto);

    return {
        windowMock,
        documentMock,
        chamadas,
        eventosDisparados,
        instanciasModal,
        contexto
    };
}

const flushMicrotasks = () => new Promise(resolve => setTimeout(resolve, 0));

test('quarto-form-modal: popula selects via quartoService e cadastra novo quarto com POST /quartos', async () => {
    const env = criarAmbienteDom({
        apiClient: {
            get: async (rota) => {
                if (rota === '/comodidades') {
                    return [
                        { id: 1, nome: 'Wi-Fi' },
                        { id: 2, nome: 'Ar-condicionado' },
                        { id: 3, nome: 'TV' }
                    ];
                }
                return [];
            },
            post: async (_rota, corpo) => ({ id: 15, status: 'DISPONIVEL', ...corpo })
        }
    });

    let salvoCallback = null;
    env.windowMock.quartoFormModal.abrirCadastro({
        aoSalvar: (quarto, meta) => {
            salvoCallback = { quarto, meta };
        }
    });
    await flushMicrotasks();

    const selectTipo = env.documentMock.getElementById('qf-select-tipo');
    const selectAcesso = env.documentMock.getElementById('qf-select-acesso');
    assert.equal(selectTipo.querySelectorAll('option').length, 9); // Selecione... + 8 tipos
    assert.equal(selectAcesso.querySelectorAll('option').length, 5); // Selecione... + 4 acessos

    env.documentMock.getElementById('qf-input-numero').value = '305';
    env.documentMock.getElementById('qf-input-andar').value = '3';
    selectTipo.value = 'SUITE_EXECUTIVA';
    selectAcesso.value = 'CARTAO';
    env.documentMock.getElementById('qf-input-diaria').value = '420,00';
    env.documentMock.getElementById('qf-input-capacidade').value = '2';
    env.documentMock.getElementById('qf-input-observacoes').value = 'Vista lateral com varanda';

    // Marca comodidades 1 e 3
    const checkboxes = env.documentMock.querySelectorAll('[data-comodidade-id]');
    assert.equal(checkboxes.length, 3);
    const cb1 = checkboxes.find(c => c.dataset.comodidadeId === '1');
    const cb3 = checkboxes.find(c => c.dataset.comodidadeId === '3');
    cb1.checked = true;
    cb1.dispatchEvent({ type: 'change', target: cb1 });
    cb3.checked = true;
    cb3.dispatchEvent({ type: 'change', target: cb3 });

    const form = env.documentMock.getElementById('qf-form-quarto');
    form.dispatchEvent({ type: 'submit', target: form });
    await flushMicrotasks();

    const postCall = env.chamadas.find(c => c.metodo === 'POST');
    assert.ok(postCall);
    assert.equal(postCall.rota, '/quartos');
    assert.deepEqual(clonar(postCall.corpo), {
        numero: '305',
        andar: 3,
        tipo: 'SUITE_EXECUTIVA',
        tipoAcesso: 'CARTAO',
        valorDiaria: 420,
        capacidade: 2,
        fotoUrl: null,
        observacoesInternas: 'Vista lateral com varanda',
        camas: [{ tipoCama: 'CASAL', quantidade: 1 }],
        comodidadesIds: [1, 3]
    });

    assert.equal(salvoCallback.quarto.id, 15);
    assert.equal(salvoCallback.meta.modo, 'criacao');
    assert.equal(env.eventosDisparados.some(e => e.type === 'quarto:salvo'), true);
    assert.equal(env.documentMock.getElementById('modal-formulario-quarto').classList.contains('show'), false);
});

test('quarto-form-modal: edição de quarto OCUPADO exibe aviso de tarifa, preserva andar 0 e envia PUT', async () => {
    const env = criarAmbienteDom({
        apiClient: {
            get: async (rota) => {
                if (rota === '/quartos/8') {
                    return {
                        id: 8,
                        numero: '002',
                        andar: 0,
                        tipo: 'SUITE_VISTA_MAR',
                        status: 'OCUPADO',
                        tipoAcesso: 'CHAVE_FISICA_CARTAO',
                        valorDiaria: 550.00,
                        capacidade: 4,
                        fotoUrl: null,
                        observacoesInternas: null,
                        hospedeAtual: 'Mariana Costa Silva',
                        camas: ['1x Cama King + 2x Solteiro'],
                        comodidades: ['Wi-Fi', 'TV']
                    };
                }
                if (rota === '/comodidades') {
                    return [
                        { id: 1, nome: 'Wi-Fi' },
                        { id: 2, nome: 'Ar-condicionado' },
                        { id: 3, nome: 'TV' }
                    ];
                }
                return [];
            },
            put: async (_rota, corpo) => ({ id: 8, status: 'OCUPADO', ...corpo })
        }
    });

    await env.windowMock.quartoFormModal.abrirEdicao(8);
    await flushMicrotasks();

    assert.equal(env.documentMock.getElementById('qf-input-andar').value, '0');
    assert.equal(env.documentMock.getElementById('qf-input-diaria').value, '550,00');
    assert.match(env.documentMock.getElementById('qf-corpo').innerHTML, /estadia em andamento/i);

    const linhasCamas = env.documentMock.querySelectorAll('.qf-cama-linha');
    assert.equal(linhasCamas.length, 2);

    const cbMarcados = env.documentMock.querySelectorAll('[data-comodidade-id]').filter(c => c.checked);
    assert.deepEqual(cbMarcados.map(c => Number(c.dataset.comodidadeId)).sort((a, b) => a - b), [1, 3]);

    env.documentMock.getElementById('qf-input-diaria').value = '590,00';
    const form = env.documentMock.getElementById('qf-form-quarto');
    form.dispatchEvent({ type: 'submit', target: form });
    await flushMicrotasks();

    const putCall = env.chamadas.find(c => c.metodo === 'PUT');
    assert.ok(putCall);
    assert.equal(putCall.rota, '/quartos/8');
    assert.equal(putCall.corpo.andar, 0);
    assert.equal(putCall.corpo.valorDiaria, 590);
    assert.deepEqual(clonar(putCall.corpo.camas), [
        { tipoCama: 'KING', quantidade: 1 },
        { tipoCama: 'SOLTEIRO', quantidade: 2 }
    ]);
});

test('quarto-form-modal: erro 409 mantém modal aberto, destaca campo numero e exibe alerta', async () => {
    const env = criarAmbienteDom({
        apiClient: {
            get: async () => [],
            post: async () => {
                const erro = new Error('Já existe um quarto cadastrado com o número 305.');
                erro.status = 409;
                throw erro;
            }
        }
    });

    env.windowMock.quartoFormModal.abrirCadastro();
    await flushMicrotasks();

    env.documentMock.getElementById('qf-input-numero').value = '305';
    env.documentMock.getElementById('qf-input-andar').value = '3';
    env.documentMock.getElementById('qf-select-tipo').value = 'CASAL_STANDARD';
    env.documentMock.getElementById('qf-select-acesso').value = 'CARTAO';
    env.documentMock.getElementById('qf-input-diaria').value = '220,00';
    env.documentMock.getElementById('qf-input-capacidade').value = '2';

    const form = env.documentMock.getElementById('qf-form-quarto');
    form.dispatchEvent({ type: 'submit', target: form });
    await flushMicrotasks();

    assert.equal(env.documentMock.getElementById('modal-formulario-quarto').classList.contains('show'), true);
    assert.match(env.documentMock.getElementById('qf-alerta-modal').textContent, /número 305/i);
    assert.equal(env.documentMock.getElementById('qf-input-numero').classList.contains('qf-input-invalido'), true);
    assert.equal(env.documentMock.getElementById('qf-input-numero').focado, true);
});

test('quarto-form-modal: bloqueia salvar na edição se comodidades falharem e quarto já possuía comodidades', async () => {
    const env = criarAmbienteDom({
        apiClient: {
            get: async (rota) => {
                if (rota === '/quartos/3') {
                    return {
                        id: 3,
                        numero: '103',
                        andar: 1,
                        tipo: 'CASAL_STANDARD',
                        status: 'DISPONIVEL',
                        tipoAcesso: 'CARTAO',
                        valorDiaria: 220,
                        capacidade: 2,
                        camas: ['1x Cama de Casal'],
                        comodidades: ['Wi-Fi', 'TV']
                    };
                }
                throw new Error('Falha ao buscar comodidades');
            }
        }
    });

    await env.windowMock.quartoFormModal.abrirEdicao(3);
    await flushMicrotasks();

    const form = env.documentMock.getElementById('qf-form-quarto');
    form.dispatchEvent({ type: 'submit', target: form });
    await flushMicrotasks();

    assert.equal(env.chamadas.some(c => c.metodo === 'PUT'), false);
    assert.match(env.documentMock.getElementById('qf-alerta-modal').textContent, /Recarregue as comodidades/i);
});

test('painel-quartos: exibe + Novo quarto e botão editar apenas para Dono, preservando sigilo e contadores', async () => {
    const painelDados = {
        contadores: { total: 3, livres: 1, ocupados: 1, manutencao: 1 },
        quartos: [
            { id: 1, numero: '101', tipo: 'SOLTEIRO', status: 'DISPONIVEL', valorDiaria: 150, hospedeAtual: 'VazamentoProibido' },
            { id: 2, numero: '102', tipo: 'CASAL_LUXO', status: 'OCUPADO', valorDiaria: 320, hospedeAtual: 'Carlos Mendes' },
            { id: 3, numero: '104', tipo: 'CASAL_STANDARD', status: 'MANUTENCAO', valorDiaria: 220, hospedeAtual: null }
        ]
    };

    const envDono = criarAmbienteDom({
        perfil: 'Dono',
        apiClient: {
            get: async (rota) => (rota === '/quartos/painel' ? painelDados : [])
        }
    });

    const viewDono = new envDono.documentMock.body.constructor('section');
    viewDono.id = 'painel-quartos-view';
    envDono.documentMock.body.appendChild(viewDono);

    carregarScriptNoContexto('quartos/assets/js/painel-quartos.js', envDono.contexto);
    envDono.windowMock.painelQuartos.renderizar();
    await flushMicrotasks();

    assert.ok(envDono.documentMock.getElementById('pq-btn-novo-quarto'));
    assert.equal(envDono.documentMock.querySelectorAll('[data-acao="editar-quarto"]').length, 3);
    assert.equal(viewDono.innerHTML.includes('VazamentoProibido'), false);
    assert.equal(viewDono.innerHTML.includes('Carlos Mendes'), true);

    // Filtra por OCUPADO: os 4 contadores do topo permanecem inalterados
    const filtroOcupado = envDono.documentMock.querySelector('[data-filtro="OCUPADO"]');
    filtroOcupado.click();
    const numerosContadores = envDono.documentMock.querySelectorAll('.pq-contador-numero').map(el => el.textContent);
    assert.deepEqual(numerosContadores, ['3', '1', '1', '1']);
    assert.equal(envDono.documentMock.querySelectorAll('.pq-card').length, 1);

    // Recepcionista não vê botões administrativos de cadastro ou edição
    const envRecep = criarAmbienteDom({
        perfil: 'Recepcionista',
        apiClient: {
            get: async (rota) => (rota === '/quartos/painel' ? painelDados : [])
        }
    });
    const viewRecep = new envRecep.documentMock.body.constructor('section');
    viewRecep.id = 'painel-quartos-view';
    envRecep.documentMock.body.appendChild(viewRecep);

    carregarScriptNoContexto('quartos/assets/js/painel-quartos.js', envRecep.contexto);
    envRecep.windowMock.painelQuartos.renderizar();
    await flushMicrotasks();

    assert.equal(envRecep.documentMock.getElementById('pq-btn-novo-quarto'), null);
    assert.equal(envRecep.documentMock.querySelectorAll('[data-acao="editar-quarto"]').length, 0);
});

test('ficha-quarto-modal: renderiza Editar quarto apenas para Dono (inclusive OCUPADO) e abre edição após fechar', async () => {
    const detalheOcupado = {
        id: 2,
        numero: '102',
        andar: 1,
        tipo: 'CASAL_LUXO',
        status: 'OCUPADO',
        tipoAcesso: 'CARTAO',
        valorDiaria: 320,
        capacidade: 2,
        fotoUrl: null,
        observacoesInternas: null,
        hospedeAtual: 'Carlos Mendes',
        camas: ['1x Cama de Casal'],
        comodidades: ['Wi-Fi']
    };

    const envDono = criarAmbienteDom({
        perfil: 'Dono',
        apiClient: {
            get: async (rota) => {
                if (rota === '/quartos/2') return detalheOcupado;
                if (rota === '/comodidades') return [{ id: 1, nome: 'Wi-Fi' }];
                return [];
            }
        }
    });
    carregarScriptNoContexto('quartos/assets/js/ficha-quarto-modal.js', envDono.contexto);

    let idEditado = null;
    envDono.windowMock.abrirFichaQuarto(2, {
        aoEditarQuarto: (quarto) => {
            idEditado = quarto.id;
        }
    });
    await flushMicrotasks();

    const btnEditarDono = envDono.documentMock.getElementById('fq-btn-editar');
    assert.ok(btnEditarDono);
    btnEditarDono.click();
    assert.equal(idEditado, 2);
    assert.equal(envDono.documentMock.getElementById('modal-ficha-quarto').classList.contains('show'), false);

    // Recepcionista não vê botão Editar quarto na Ficha
    const envRecep = criarAmbienteDom({
        perfil: 'Recepcionista',
        apiClient: {
            get: async () => detalheOcupado
        }
    });
    carregarScriptNoContexto('quartos/assets/js/ficha-quarto-modal.js', envRecep.contexto);

    envRecep.windowMock.abrirFichaQuarto(2);
    await flushMicrotasks();

    assert.equal(envRecep.documentMock.getElementById('fq-btn-editar'), null);
});


