// Consultas de endereço em serviços públicos (sem login, liberados para o navegador):
// - CEP: ViaCEP (dados dos Correios); se falhar, BrasilAPI.
// - Municípios: API de localidades do IBGE.
// Usa fetch direto (e não o "api" do axios) para não mandar o token do backend para fora.

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]

async function buscarJson(url, signal) {
  const resposta = await fetch(url, { signal })
  if (!resposta.ok) {
    const erro = new Error(`HTTP ${resposta.status}`)
    erro.status = resposta.status
    throw erro
  }
  return resposta.json()
}

/**
 * Endereço de um CEP: { cep, logradouro, bairro, cidade, uf } ou null se o CEP não existe.
 * CEP de cidade pequena (um CEP para a cidade toda) volta sem logradouro e sem bairro.
 * Lança erro só quando nenhum dos serviços respondeu.
 */
export async function buscarCep(cep, { signal } = {}) {
  const digitos = String(cep ?? '').replace(/\D/g, '')
  if (digitos.length !== 8) return null

  try {
    const d = await buscarJson(`https://viacep.com.br/ws/${digitos}/json/`, signal)
    if (d.erro) return null
    return { cep: digitos, logradouro: d.logradouro || '', bairro: d.bairro || '', cidade: d.localidade || '', uf: d.uf || '' }
  } catch (error) {
    if (error.name === 'AbortError') throw error
    // ViaCEP fora do ar: tenta a BrasilAPI (404 lá = CEP não existe)
    try {
      const d = await buscarJson(`https://brasilapi.com.br/api/cep/v1/${digitos}`, signal)
      return { cep: digitos, logradouro: d.street || '', bairro: d.neighborhood || '', cidade: d.city || '', uf: d.state || '' }
    } catch (erro2) {
      if (erro2.status === 404) return null
      throw erro2
    }
  }
}

const municipiosPorUf = new Map()

/** Nomes dos municípios de uma UF, em ordem alfabética (IBGE). Guarda em memória. */
export async function listarMunicipios(uf) {
  if (!UFS.includes(uf)) return []
  if (!municipiosPorUf.has(uf)) {
    const pedido = buscarJson(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`)
      .then((lista) => lista.map((m) => m.nome))
      .catch((error) => {
        municipiosPorUf.delete(uf) // deixa tentar de novo depois
        throw error
      })
    municipiosPorUf.set(uf, pedido)
  }
  return municipiosPorUf.get(uf)
}
