/**
 * pedido-service.js - Regras e integração HTTP da tela de Pedidos (room service)
 * No back-end cada pedido é um "Consumo" (um produto por registro):
 *   GET   /consumos                  -> ConsumoResumoDTO[]
 *   PATCH /consumos/{id}/entregar    -> ConsumoResumoDTO
 *   POST  /reservas/{id}/consumos    -> { descricao, quantidade, valorUnitario }
 *   GET   /quartos/{id}/hospede-atual -> HospedeAtualDTO (traz o reservaId do quarto ocupado)
 *
 * ConsumoResumoDTO: { id, reservaId, descricao, quantidade, valorUnitario, valorTotal, dataPedido, status }
 */
(function (global) {
    'use strict';

    const STATUS_PEDIDO = {
        PENDENTE: { rotulo: 'Pendente', classe: 'pendente' },
        ENTREGUE: { rotulo: 'Entregue', classe: 'entregue' }
    };

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

    function formatarMoeda(valor) {
        return formatadorMoeda.format(Number(valor) || 0);
    }

    function obterMetaStatus(status) {
        return STATUS_PEDIDO[status] || { rotulo: status || '-', classe: 'pendente' };
    }

    // "2026-10-24T20:15:00" -> "20:15" (lê direto do texto pra não ter problema de fuso)
    function formatarHorario(dataHora) {
        const encontrado = String(dataHora ?? '').match(/T(\d{2}):(\d{2})/);
        return encontrado ? `${encontrado[1]}:${encontrado[2]}` : '-';
    }

    // "2 Café da manhã"
    function descreverItens(consumo) {
        return `${Number(consumo.quantidade) || 1} ${consumo.descricao || 'Item'}`;
    }

    // "Quarto 102" quando a reserva está ativa; se já fez check-out, não tem mais quarto no mapa
    function descreverQuarto(consumo) {
        return consumo.numeroQuarto ? `Quarto ${consumo.numeroQuarto}` : `Reserva #${consumo.reservaId}`;
    }

    function contarPorStatus(pedidos) {
        return {
            todos: pedidos.length,
            pendentes: pedidos.filter(p => p.status === 'PENDENTE').length,
            entregues: pedidos.filter(p => p.status === 'ENTREGUE').length
        };
    }

    // soma preço x quantidade de cada item; produtos = catálogo carregado no modal
    function calcularTotal(itens, produtos) {
        let total = 0;
        for (const item of itens) {
            const produto = produtos.find(p => Number(p.id) === Number(item.produtoId));
            if (produto) total += Number(produto.precoUnitario || 0) * (Number(item.quantidade) || 0);
        }
        return Math.round(total * 100) / 100;
    }

    /**
     * Valida o formulário de novo pedido.
     * dados = { quartoId, itens: [{ produtoId, quantidade }] }
     * Itens repetidos do mesmo produto são somados numa linha só.
     */
    function validarNovoPedido(dados = {}) {
        const erros = {};
        const quartoId = Number(dados.quartoId);
        if (!Number.isInteger(quartoId) || quartoId <= 0) erros.quartoId = 'Selecione o quarto.';

        const itensBrutos = Array.isArray(dados.itens) ? dados.itens : [];
        const somados = new Map();

        if (itensBrutos.length === 0) {
            erros.itens = 'Adicione pelo menos um item.';
        }

        for (const item of itensBrutos) {
            const produtoId = Number(item.produtoId);
            const qtdTexto = String(item.quantidade ?? '').trim();
            const quantidade = /^\d+$/.test(qtdTexto) ? Number(qtdTexto) : NaN;

            if (!Number.isInteger(produtoId) || produtoId <= 0) {
                erros.itens = 'Selecione o produto de todos os itens.';
                break;
            }
            if (!Number.isInteger(quantidade) || quantidade < 1) {
                erros.itens = 'Cada item precisa de quantidade de pelo menos 1.';
                break;
            }
            somados.set(produtoId, (somados.get(produtoId) || 0) + quantidade);
        }

        const itens = Array.from(somados.entries()).map(([produtoId, quantidade]) => ({ produtoId, quantidade }));

        return {
            valido: Object.keys(erros).length === 0,
            erros,
            payload: { quartoId, itens }
        };
    }

    /**
     * Quartos ocupados com a reserva em andamento de cada um.
     * O painel não traz o reservaId, então busca o hóspede atual de cada quarto ocupado.
     * @returns {Promise<Array<{ quartoId, numero, hospede, reservaId }>>}
     */
    async function listarHospedagensAtivas() {
        const painel = await global.apiClient.get('/quartos/painel');
        const ocupados = (Array.isArray(painel?.quartos) ? painel.quartos : [])
            .filter(q => q.status === 'OCUPADO');

        const hospedagens = await Promise.all(ocupados.map(async quarto => {
            try {
                const atual = await global.apiClient.get(`/quartos/${quarto.id}/hospede-atual`);
                return { quartoId: quarto.id, numero: quarto.numero, hospede: atual.nome, reservaId: atual.reservaId };
            } catch (_erro) {
                return null; // quarto ocupado sem reserva em andamento: ignora
            }
        }));

        return hospedagens
            .filter(h => h !== null)
            .sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true }));
    }

    // lista os consumos e coloca o número do quarto em cada um
    async function listar() {
        const [consumos, hospedagens] = await Promise.all([
            global.apiClient.get('/consumos'),
            listarHospedagensAtivas()
        ]);

        const quartoPorReserva = new Map(hospedagens.map(h => [Number(h.reservaId), h.numero]));

        return (Array.isArray(consumos) ? consumos : []).map(c => ({
            ...c,
            numeroQuarto: quartoPorReserva.get(Number(c.reservaId)) || null
        }));
    }

    /**
     * Cria um consumo por item do pedido.
     * @param {number} reservaId
     * @param {Array<{ produtoId, quantidade }>} itens
     * @param {Array} produtos - catálogo, pra pegar nome e preço
     * @returns {Promise<Array>} consumos criados
     */
    async function cadastrar(reservaId, itens, produtos) {
        const criados = [];
        for (const item of itens) {
            const produto = produtos.find(p => Number(p.id) === Number(item.produtoId));
            const criado = await global.apiClient.post(`/reservas/${reservaId}/consumos`, {
                descricao: produto.nome,
                quantidade: item.quantidade,
                valorUnitario: produto.precoUnitario
            });
            criados.push(criado);
        }
        return criados;
    }

    async function marcarComoEntregue(id) {
        return await global.apiClient.patch(`/consumos/${id}/entregar`);
    }

    // produtos ativos do catálogo
    async function listarProdutosAtivos() {
        const produtos = await global.apiClient.get('/produtos');
        return (Array.isArray(produtos) ? produtos : [])
            .filter(p => p.ativo)
            .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR', { sensitivity: 'base' }));
    }

    global.pedidoService = {
        STATUS_PEDIDO,
        formatarMoeda,
        obterMetaStatus,
        formatarHorario,
        descreverItens,
        descreverQuarto,
        contarPorStatus,
        calcularTotal,
        validarNovoPedido,
        listarHospedagensAtivas,
        listar,
        cadastrar,
        marcarComoEntregue,
        listarProdutosAtivos
    };
})(window);