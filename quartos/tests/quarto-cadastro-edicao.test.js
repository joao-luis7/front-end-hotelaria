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
