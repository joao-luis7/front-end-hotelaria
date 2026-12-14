/**
 * quarto-service.js - Serviço de domínio e integração HTTP para Quartos (PB-04)
 * Centraliza GET /api/v1/quartos/{id}, PATCH /api/v1/quartos/{id}/manutencao
 * e formatadores puros de QuartoDetalheDTO.
 */
(function (global) {
    'use strict';

    const TIPO_QUARTO = Object.freeze({
        SOLTEIRO: 'Solteiro',
        CASAL_STANDARD: 'Casal Standard',
        SUITE: 'Suíte',
        CASAL_LUXO: 'Casal Luxo',
        SOLTEIRO_EXECUTIVO: 'Solteiro Executivo',
        SUITE_VISTA_MAR: 'Suíte Vista Mar',
        DUPLO_SOLTEIRO: 'Duplo Solteiro',
        SUITE_EXECUTIVA: 'Suíte Executiva'
    });

    const TIPO_ACESSO = Object.freeze({
        CHAVE_FISICA_CARTAO: 'Chave Física + Cartão',
        CARTAO: 'Cartão Magnético',
        DIGITAL: 'Fechadura Digital',
        CHAVE_FISICA: 'Chave Física'
    });

    const TIPO_CAMA = Object.freeze({
        SOLTEIRO: 'Cama de Solteiro',
        CASAL: 'Cama de Casal',
        QUEEN: 'Cama Queen',
        KING: 'Cama King'
    });

    const STATUS_QUARTO = Object.freeze({
        DISPONIVEL: { rotulo: 'Livre', classe: 'livre', icone: 'livre' },
        OCUPADO: { rotulo: 'Ocupado', classe: 'ocupado', icone: 'ocupado' },
        MANUTENCAO: { rotulo: 'Manutenção', classe: 'manutencao', icone: 'manutencao' },
        BLOQUEADO: { rotulo: 'Bloqueado', classe: 'bloqueado', icone: 'bloqueado' }
    });

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });

    /**
     * Escapa caracteres especiais HTML para prevenção de XSS.
     * @param {any} valor
     * @returns {string}
     */
    function escaparHtml(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Valida a URL da foto do quarto, permitindo apenas http(s) ou caminhos relativos seguros.
     * @param {string|null|undefined} url
     * @returns {string|null}
     */
    function validarUrlFoto(url) {
        const texto = String(url ?? '').trim();
        if (!texto) return null;

        if (/^https?:\/\/\S+$/i.test(texto)) {
            return texto;
        }

        if (/^(\/|\.\/|\.\.\/|[a-zA-Z0-9_-]+\/)/.test(texto) && !/^\s*javascript:/i.test(texto)) {
            return texto;
        }

        return null;
    }

    /**
     * Converte o enum TipoQuarto em rótulo legível.
     * @param {string} tipo
     * @returns {string}
     */
    function rotularTipoQuarto(tipo) {
        if (!tipo) return 'Quarto';
        return TIPO_QUARTO[tipo] || String(tipo);
    }

    /**
     * Converte o enum TipoAcesso em rótulo legível para o badge do cabeçalho.
     * @param {string|null|undefined} tipoAcesso
     * @returns {string}
     */
    function rotularTipoAcesso(tipoAcesso) {
        if (!tipoAcesso) return '';
        return TIPO_ACESSO[tipoAcesso] || String(tipoAcesso);
    }

    /**
     * Converte o enum TipoCama em rótulo legível.
     * @param {string|null|undefined} tipoCama
     * @returns {string}
     */
    function rotularTipoCama(tipoCama) {
        if (!tipoCama) return '';
        return TIPO_CAMA[tipoCama] || String(tipoCama);
    }

    function listarOpcoesDeMapa(mapa) {
        return Object.entries(mapa).map(([valor, rotulo]) => ({ valor, rotulo }));
    }

    function listarOpcoesTipoQuarto() {
        return listarOpcoesDeMapa(TIPO_QUARTO);
    }

    function listarOpcoesTipoAcesso() {
        return listarOpcoesDeMapa(TIPO_ACESSO);
    }

    function listarOpcoesTipoCama() {
        return listarOpcoesDeMapa(TIPO_CAMA);
    }

    /**
     * Verifica se o usuário autenticado possui perfil Dono (PB-34).
     * @returns {boolean}
     */
    function ehPerfilDono() {
        const perfil = global.sessaoUsuario && typeof global.sessaoUsuario.obterPerfil === 'function'
            ? global.sessaoUsuario.obterPerfil()
            : null;
        return String(perfil || '').trim().toUpperCase() === 'DONO';
    }

    /**
     * Retorna rótulo, classe semântica e ícone para o enum StatusQuarto.
     * @param {string} status
     * @returns {{ rotulo: string, classe: string, icone: string }}
     */
    function obterMetaStatus(status) {
        return STATUS_QUARTO[status] || {
            rotulo: String(status || 'Indefinido'),
            classe: 'manutencao',
            icone: 'manutencao'
        };
    }

    /**
     * Formata o número do andar do quarto.
     * @param {number|string|null|undefined} andar
     * @returns {string}
     */
    function formatarAndar(andar) {
        if (andar === null || andar === undefined || andar === '') return '';
        const numero = Number(andar);
        if (!Number.isFinite(numero)) return '';
        if (numero === 0) return 'Térreo';
        return `${numero}º andar`;
    }

    /**
     * Monta o subtítulo do cabeçalho no padrão do Figma: "Casal Standard · 1º andar".
     * @param {string} tipo
     * @param {number|string|null|undefined} andar
     * @returns {string}
     */
    function formatarSubtituloQuarto(tipo, andar) {
        const rotuloTipo = rotularTipoQuarto(tipo);
        const rotuloAndar = formatarAndar(andar);
        return rotuloAndar ? `${rotuloTipo} · ${rotuloAndar}` : rotuloTipo;
    }

    /**
     * Formata a capacidade máxima de hóspedes.
     * @param {number|string|null|undefined} capacidade
     * @returns {string}
     */
    function formatarCapacidade(capacidade) {
        const numero = Number(capacidade);
        if (!Number.isFinite(numero) || numero <= 0) return 'Não informado';
        return `${numero} ${numero === 1 ? 'hóspede' : 'hóspedes'}`;
    }

    /**
     * Formata valores numéricos em Real Brasileiro (BRL).
     * @param {number|string|null|undefined} valor
     * @returns {string}
     */
    function formatarMoeda(valor) {
        const numero = Number(valor ?? 0);
        return formatadorMoeda.format(Number.isFinite(numero) ? numero : 0);
    }

    /**
     * Retorna as observações internas ou o fallback obrigatório "Nenhuma observação".
     * @param {string|null|undefined} observacoes
     * @returns {{ texto: string, vazia: boolean }}
     */
    function formatarObservacoes(observacoes) {
        const texto = String(observacoes ?? '').trim();
        if (!texto) {
            return { texto: 'Nenhuma observação', vazia: true };
        }
        return { texto, vazia: false };
    }

    /**
     * Normaliza listas de texto (camas, comodidades) removendo valores vazios/nulos.
     * @param {any} lista
     * @returns {string[]}
     */
    function normalizarListaTexto(lista) {
        if (!Array.isArray(lista)) return [];
        return lista
            .map(item => String(item ?? '').trim())
            .filter(item => item.length > 0);
    }

    /**
     * Formata valor numérico para preenchimento de campo monetário (ex.: 420 -> "420,00").
     * @param {number|string|null|undefined} valor
     * @returns {string}
     */
    function valorParaCampo(valor) {
        if (valor === null || valor === undefined || valor === '') return '';
        const numero = Number(valor);
        if (!Number.isFinite(numero)) return '';
        return numero.toFixed(2).replace('.', ',');
    }

    /**
     * Converte entrada monetária brasileira/padrão em número; retorna NaN se inválida.
     * Aceita "420", "420,00", "420.50", "1.250,50" e "R$ 320,00".
     * @param {number|string|null|undefined} texto
     * @returns {number}
     */
    function converterValorMonetario(texto) {
        const limpo = String(texto ?? '').replace(/R\$/gi, '').replace(/\s+/g, '');
        if (!limpo) return NaN;

        let normalizado = limpo;
        if (limpo.includes(',')) {
            if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpo)) {
                return NaN;
            }
            normalizado = limpo.replace(/\./g, '').replace(',', '.');
        } else if (!/^\d+(\.\d{1,2})?$/.test(limpo)) {
            return NaN;
        }

        const numero = Number(normalizado);
        return Number.isFinite(numero) ? numero : NaN;
    }

    function identificarTipoCamaPorTexto(texto) {
        const normalizado = String(texto ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();

        if (!normalizado) return '';
        if (/\bsolteir/.test(normalizado)) return 'SOLTEIRO';
        if (/\bcasal/.test(normalizado)) return 'CASAL';
        if (/\bqueen/.test(normalizado)) return 'QUEEN';
        if (/\bking/.test(normalizado)) return 'KING';
        return '';
    }

    /**
     * Converte descrições de camas de QuartoDetalheDTO (incluindo "1x Cama King + 2x Solteiro")
     * em itens estruturados para o formulário ({ tipoCama, quantidade }).
     * @param {string[]|null|undefined} listaCamas
     * @returns {Array<{ tipoCama: string, quantidade: number }>}
     */
    function interpretarCamasDeTexto(listaCamas) {
        const itens = [];
        for (const entrada of normalizarListaTexto(listaCamas)) {
            const partes = entrada.split('+').map(p => p.trim()).filter(Boolean);
            for (const parte of partes) {
                const match = parte.match(/^(\d+)\s*x\s*(.+)$/i);
                const quantidade = match ? Math.max(1, Number(match[1])) : 1;
                const descricao = match ? match[2] : parte;
                const tipoCama = identificarTipoCamaPorTexto(descricao);
                if (tipoCama) {
                    itens.push({ tipoCama, quantidade });
                }
            }
        }
        return itens;
    }

    /**
     * Resolve nomes de comodidades de QuartoDetalheDTO para seus IDs no catálogo.
     * @param {string[]|null|undefined} nomesComodidades
     * @param {Array<{ id: number, nome: string }>|null|undefined} catalogoComodidades
     * @returns {number[]}
     */
    function resolverComodidadesIds(nomesComodidades, catalogoComodidades) {
        const nomes = normalizarListaTexto(nomesComodidades);
        if (nomes.length === 0 || !Array.isArray(catalogoComodidades) || catalogoComodidades.length === 0) {
            return [];
        }

        const mapaPorNome = new Map();
        for (const item of catalogoComodidades) {
            const chave = String(item?.nome ?? '').trim().toLowerCase();
            const id = Number(item?.id);
            if (chave && Number.isInteger(id) && id > 0 && !mapaPorNome.has(chave)) {
                mapaPorNome.set(chave, id);
            }
        }

        const ids = [];
        const vistos = new Set();
        for (const nome of nomes) {
            const id = mapaPorNome.get(nome.toLowerCase());
            if (id && !vistos.has(id)) {
                vistos.add(id);
                ids.push(id);
            }
        }
        return ids;
    }

    function validarCamasFormulario(camasBrutas, erros) {
        if (!Array.isArray(camasBrutas) || camasBrutas.length === 0) {
            erros.camas = 'Informe ao menos uma cama para o quarto.';
            return [];
        }

        const consolidado = new Map();
        for (const item of camasBrutas) {
            const tipoCama = String(item?.tipoCama ?? '').trim();
            const qtdTexto = String(item?.quantidade ?? '').trim();
            const quantidade = /^-?\d+$/.test(qtdTexto) ? Number(qtdTexto) : NaN;

            if (!TIPO_CAMA[tipoCama] || !Number.isInteger(quantidade) || quantidade < 1) {
                erros.camas = 'Selecione o tipo e uma quantidade válida (mínimo 1) para cada cama.';
                return [];
            }

            consolidado.set(tipoCama, (consolidado.get(tipoCama) || 0) + quantidade);
        }

        return Array.from(consolidado.entries()).map(([tipoCama, quantidade]) => ({
            tipoCama,
            quantidade
        }));
    }

    /**
     * Valida os campos do formulário de quarto segundo as regras de QuartoCadastroDTO e CamaItemDTO.
     * @param {Object} dados
     * @returns {{ valido: boolean, erros: Record<string, string>, payload: Object }}
     */
    function validarDadosQuarto(dados = {}) {
        const erros = {};

        const numero = String(dados.numero ?? '').trim();
        if (!numero) {
            erros.numero = 'O número do quarto é obrigatório.';
        } else if (numero.length > 10) {
            erros.numero = 'O número do quarto deve ter no máximo 10 caracteres.';
        }

        const andarBruto = dados.andar === null || dados.andar === undefined ? '' : String(dados.andar).trim();
        const andar = /^-?\d+$/.test(andarBruto) ? Number(andarBruto) : NaN;
        if (!andarBruto) {
            erros.andar = 'O andar é obrigatório.';
        } else if (!Number.isInteger(andar) || andar < 0) {
            erros.andar = 'O andar deve ser um número inteiro maior ou igual a zero.';
        }

        const tipo = String(dados.tipo ?? '').trim();
        if (!TIPO_QUARTO[tipo]) {
            erros.tipo = 'Selecione a categoria do quarto.';
        }

        const tipoAcesso = String(dados.tipoAcesso ?? '').trim();
        if (!TIPO_ACESSO[tipoAcesso]) {
            erros.tipoAcesso = 'Selecione o tipo de acesso.';
        }

        const diariaConvertida = converterValorMonetario(dados.valorDiaria);
        let valorDiaria = NaN;
        if (Number.isNaN(diariaConvertida)) {
            erros.valorDiaria = 'Informe um valor de diária válido (ex.: 420,00).';
        } else if (diariaConvertida <= 0) {
            erros.valorDiaria = 'O valor da diária deve ser maior que zero.';
        } else {
            valorDiaria = Number(diariaConvertida.toFixed(2));
        }

        const capBruta = dados.capacidade === null || dados.capacidade === undefined ? '' : String(dados.capacidade).trim();
        const capacidade = /^-?\d+$/.test(capBruta) ? Number(capBruta) : NaN;
        if (!capBruta) {
            erros.capacidade = 'A capacidade é obrigatória.';
        } else if (!Number.isInteger(capacidade) || capacidade < 1) {
            erros.capacidade = 'A capacidade deve ser de pelo menos 1 pessoa.';
        }

        const fotoBruta = String(dados.fotoUrl ?? '').trim();
        let fotoUrl = null;
        if (fotoBruta) {
            if (fotoBruta.length > 500) {
                erros.fotoUrl = 'A URL da foto deve ter no máximo 500 caracteres.';
            } else {
                const urlValida = validarUrlFoto(fotoBruta);
                if (!urlValida) {
                    erros.fotoUrl = 'Informe uma URL de foto válida (http://, https:// ou caminho relativo).';
                } else {
                    fotoUrl = urlValida;
                }
            }
        }

        const obsBruta = String(dados.observacoesInternas ?? '').trim();
        let observacoesInternas = null;
        if (obsBruta) {
            if (obsBruta.length > 1000) {
                erros.observacoesInternas = 'As observações internas devem ter no máximo 1000 caracteres.';
            } else {
                observacoesInternas = obsBruta;
            }
        }

        const camas = validarCamasFormulario(dados.camas, erros);

        const comodidadesIds = [];
        const idsVistos = new Set();
        if (Array.isArray(dados.comodidadesIds)) {
            for (const bruto of dados.comodidadesIds) {
                const id = Number(bruto);
                if (Number.isInteger(id) && id > 0 && !idsVistos.has(id)) {
                    idsVistos.add(id);
                    comodidadesIds.push(id);
                }
            }
        }

        return {
            valido: Object.keys(erros).length === 0,
            erros,
            payload: {
                numero,
                andar,
                tipo,
                tipoAcesso,
                valorDiaria,
                capacidade,
                fotoUrl,
                observacoesInternas,
                camas,
                comodidadesIds
            }
        };
    }

    /**
     * Consulta os detalhes completos de um quarto via GET /api/v1/quartos/{id}.
     * @param {number|string} idQuarto
     * @returns {Promise<Object>} QuartoDetalheDTO
     */
    async function buscarDetalhesPorId(idQuarto) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) {
            const erroValidacao = new Error('Identificador do quarto inválido.');
            erroValidacao.status = 400;
            throw erroValidacao;
        }
        return await global.apiClient.get(`/quartos/${encodeURIComponent(idNumerico)}`);
    }

    /**
     * Alterna o status de manutenção de um quarto via PATCH /api/v1/quartos/{id}/manutencao.
     * @param {number|string} idQuarto
     * @returns {Promise<Object|null>}
     */
    async function alternarManutencao(idQuarto) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) {
            const erroValidacao = new Error('Identificador do quarto inválido.');
            erroValidacao.status = 400;
            throw erroValidacao;
        }
        return await global.apiClient.patch(`/quartos/${encodeURIComponent(idNumerico)}/manutencao`);
    }

    /**
     * Lista o catálogo de comodidades via GET /api/v1/comodidades.
     * @returns {Promise<Array<{ id: number, nome: string }>>}
     */
    async function listarComodidades() {
        const resposta = await global.apiClient.get('/comodidades');
        if (!Array.isArray(resposta)) return [];
        return [...resposta].sort((a, b) =>
            String(a?.nome ?? '').localeCompare(String(b?.nome ?? ''), 'pt-BR', { sensitivity: 'base' })
        );
    }

    /**
     * Cadastra um novo quarto via POST /api/v1/quartos (restrito ao perfil DONO).
     * @param {Object} payload - QuartoCadastroDTO
     * @returns {Promise<Object>} QuartoDetalheDTO
     */
    async function cadastrar(payload) {
        return await global.apiClient.post('/quartos', payload);
    }

    /**
     * Atualiza um quarto existente via PUT /api/v1/quartos/{id} (restrito ao perfil DONO).
     * @param {number|string} idQuarto
     * @param {Object} payload - QuartoCadastroDTO
     * @returns {Promise<Object>} QuartoDetalheDTO
     */
    async function atualizar(idQuarto, payload) {
        const idNumerico = Number(idQuarto);
        if (!Number.isFinite(idNumerico) || idNumerico <= 0) {
            const erroValidacao = new Error('Identificador do quarto inválido.');
            erroValidacao.status = 400;
            throw erroValidacao;
        }
        return await global.apiClient.put(`/quartos/${encodeURIComponent(idNumerico)}`, payload);
    }

    global.quartoService = {
        TIPO_QUARTO,
        TIPO_ACESSO,
        TIPO_CAMA,
        STATUS_QUARTO,
        escaparHtml,
        validarUrlFoto,
        rotularTipoQuarto,
        rotularTipoAcesso,
        rotularTipoCama,
        listarOpcoesTipoQuarto,
        listarOpcoesTipoAcesso,
        listarOpcoesTipoCama,
        ehPerfilDono,
        obterMetaStatus,
        formatarAndar,
        formatarSubtituloQuarto,
        formatarCapacidade,
        formatarMoeda,
        formatarObservacoes,
        normalizarListaTexto,
        valorParaCampo,
        converterValorMonetario,
        interpretarCamasDeTexto,
        resolverComodidadesIds,
        validarDadosQuarto,
        buscarDetalhesPorId,
        alternarManutencao,
        listarComodidades,
        cadastrar,
        atualizar
    };
})(window);
