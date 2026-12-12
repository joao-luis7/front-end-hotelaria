'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.resolve(__dirname, '..', '..');

function carregarService(apiClient = {}) {
    const contexto = vm.createContext({ Intl, Math, Number, String, Array, Object, apiClient });
    contexto.window = contexto;
    const codigo = fs.readFileSync(path.join(RAIZ, 'reservas/assets/js/check-out-service.js'), 'utf8');
    vm.runInContext(codigo, contexto, { filename: 'check-out-service.js' });
    return contexto.checkOutService;
}

test('paraCentavos aceita ponto ou vírgula e recusa valor inválido', () => {
    const s = carregarService();
    assert.equal(s.paraCentavos('12.5'), 1250);
    assert.equal(s.paraCentavos('12,50'), 1250);
    assert.equal(s.paraCentavos(0.1), 10);
    assert.ok(Number.isNaN(s.paraCentavos('')));
    assert.ok(Number.isNaN(s.paraCentavos('1.234')));
    assert.ok(Number.isNaN(s.paraCentavos('-5')));
});

test('calcularResumo mostra saldo restante, quitado e excedente', () => {
    const s = carregarService();
    assert.equal(s.calcularResumo(100, [{ forma: 'PIX', valor: '60' }]).situacao, 'FALTANDO');
    assert.equal(s.calcularResumo(100, [{ forma: 'PIX', valor: '60' }]).saldoCentavos, 4000);
    assert.equal(s.calcularResumo(100, [{ forma: 'PIX', valor: '60' }, { forma: 'CARTAO', valor: '40' }]).situacao, 'QUITADO');
    assert.equal(s.calcularResumo(100, [{ forma: 'DINHEIRO', valor: '120' }]).situacao, 'EXCEDENTE');
});

test('calcularResumo não erra com centavos (0.1 + 0.2)', () => {
    const s = carregarService();
    const resumo = s.calcularResumo(0.3, [{ forma: 'PIX', valor: '0.1' }, { forma: 'PIX', valor: '0.2' }]);
    assert.equal(resumo.situacao, 'QUITADO');
});

test('validarPagamentos só aceita quando a soma bate com o total', () => {
    const s = carregarService();
    const ok = s.validarPagamentos(1032, [{ forma: 'CARTAO', valor: '1000' }, { forma: 'DINHEIRO', valor: '32' }]);
    assert.equal(ok.valido, true);
    assert.deepEqual(JSON.parse(JSON.stringify(ok.payload)), {
        pagamentos: [{ formaPagamento: 'CARTAO', valor: 1000 }, { formaPagamento: 'DINHEIRO', valor: 32 }]
    });

    assert.equal(s.validarPagamentos(1032, [{ forma: 'CARTAO', valor: '1000' }]).valido, false);
    assert.equal(s.validarPagamentos(1032, [{ forma: '', valor: '1032' }]).valido, false);
    assert.equal(s.validarPagamentos(1032, [{ forma: 'PIX', valor: '0' }]).valido, false);
    assert.equal(s.validarPagamentos(1032, []).valido, false);
});

test('realizarCheckOut envia POST para /reservas/{id}/check-out', async () => {
    const chamadas = [];
    const s = carregarService({ post: async (url, corpo) => { chamadas.push({ url, corpo }); return { reservaId: 9 }; } });
    await s.realizarCheckOut(9, { pagamentos: [{ formaPagamento: 'PIX', valor: 10 }] });
    assert.equal(chamadas[0].url, '/reservas/9/check-out');
    assert.equal(chamadas[0].corpo.pagamentos[0].formaPagamento, 'PIX');
});