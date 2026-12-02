import api from './api.js'

/** GET /imoveis — público, lista completa (sem paginação). */
export async function listarImoveis() {
  const { data } = await api.get('/imoveis')
  return Array.isArray(data) ? data : []
}

/**
 * GET /imoveis/busca — público, usado pela vitrine.
 * filtros: { bairroId, finalidade, precoMin, precoMax, ordem, pagina (0..), tamanho }
 * Resposta: { conteudo, pagina, tamanho, totalElementos, totalPaginas }; cada imóvel traz "capaUrl".
 */
export async function buscarImoveis(filtros = {}, { signal } = {}) {
  // não manda parâmetros vazios
  const params = Object.fromEntries(
    Object.entries(filtros).filter(([, valor]) => valor !== undefined && valor !== null && valor !== ''),
  )
  const { data } = await api.get('/imoveis/busca', { params, signal })
  return {
    conteudo: Array.isArray(data?.conteudo) ? data.conteudo : [],
    pagina: data?.pagina ?? 0,
    tamanho: data?.tamanho ?? 0,
    totalElementos: data?.totalElementos ?? 0,
    totalPaginas: data?.totalPaginas ?? 0,
  }
}

/** GET /imoveis/{id} — público. 404 (sem corpo) quando não existe. */
export async function buscarImovel(id, { signal } = {}) {
  const { data } = await api.get(`/imoveis/${id}`, { signal })
  return data
}

/** GET /fotos/imovel/{id} — público. Fotos em ordem; cada uma traz "url" e "capa". */
export async function listarFotosDoImovel(imovelId, { signal } = {}) {
  const { data } = await api.get(`/fotos/imovel/${imovelId}`, { signal })
  return Array.isArray(data) ? data : []
}

/** GET /bairros — público. */
export async function listarBairros({ signal } = {}) {
  const { data } = await api.get('/bairros', { signal })
  return Array.isArray(data) ? data : []
}

// ---------- Gestão de imóveis (área do admin) ----------

/**
 * Todos os imóveis, de qualquer situação, já com "capaUrl" (para a lista do admin).
 * Usa GET /imoveis/busca?apenasDisponiveis=false, que devolve no máximo 50 por página,
 * e junta as páginas. Volta ordenado do mais novo para o mais antigo.
 */
export async function listarImoveisAdmin({ signal } = {}) {
  const todos = []
  let pagina = 0
  let totalPaginas = 1
  do {
    const resposta = await buscarImoveis({ apenasDisponiveis: false, ordem: 'recentes', pagina, tamanho: 50 }, { signal })
    todos.push(...resposta.conteudo)
    totalPaginas = resposta.totalPaginas
    pagina += 1
  } while (pagina < totalPaginas)
  return todos.sort((a, b) => (b.id ?? 0) - (a.id ?? 0))
}

/** Lê o id do cabeçalho Location ("http://localhost:8080/imoveis/12" -> 12). */
function idDoLocation(headers) {
  const location = headers?.location ?? headers?.Location ?? ''
  const id = Number(location.split('/').pop())
  return Number.isInteger(id) && id > 0 ? id : null
}

/** POST /imoveis (só ADMIN) -> 201 sem corpo, com Location. Devolve o id do imóvel criado. */
export async function criarImovel(dados) {
  const { headers } = await api.post('/imoveis', dados)
  return idDoLocation(headers)
}

/**
 * PUT /imoveis/{id} (só ADMIN) -> 204.
 * O backend grava o objeto inteiro: campo que não for enviado vira null. Por isso o
 * formulário sempre manda todos os campos (inclusive o status atual).
 */
export async function alterarImovel(id, dados) {
  await api.put(`/imoveis/${id}`, dados)
}

/** DELETE /imoveis/{id} (só ADMIN) -> 204. Apaga junto ofertas, contratos, favoritos e fotos. */
export async function excluirImovel(id) {
  await api.delete(`/imoveis/${id}`)
}

/** GET /tipos-imoveis — público. */
export async function listarTiposImovel({ signal } = {}) {
  const { data } = await api.get('/tipos-imoveis', { signal })
  return Array.isArray(data) ? data : []
}

/** POST /fotos (multipart: arquivo + imovelId, só ADMIN) -> 201 com a foto. A primeira vira capa. */
export async function enviarFoto(imovelId, arquivo) {
  const formulario = new FormData()
  formulario.append('arquivo', arquivo)
  formulario.append('imovelId', String(imovelId))
  // upload pode demorar mais que o timeout padrão de 15 s
  const { data } = await api.post('/fotos', formulario, { timeout: 60000 })
  return data
}

/** PATCH /fotos/{id}/capa (só ADMIN): esta vira a capa e as outras deixam de ser. */
export async function definirFotoCapa(fotoId) {
  await api.patch(`/fotos/${fotoId}/capa`)
}

/** DELETE /fotos/{id} (só ADMIN) -> 204. Apaga o registro e o arquivo. */
export async function excluirFoto(fotoId) {
  await api.delete(`/fotos/${fotoId}`)
}

/** POST /bairros (só ADMIN) -> 201 com Location. Devolve o id do bairro criado. */
export async function criarBairro({ nome, cidade, estado, cepInicial }) {
  const { headers } = await api.post('/bairros', { nome, cidade, estado, cepInicial })
  return idDoLocation(headers)
}

/** POST /tipos-imoveis (só ADMIN) -> 201 com Location. Devolve o id do tipo criado. */
export async function criarTipoImovel({ nome, descricao }) {
  const { headers } = await api.post('/tipos-imoveis', { nome, descricao })
  return idDoLocation(headers)
}
