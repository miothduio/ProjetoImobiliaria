import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Carregando, MensagemErro, SemResultados } from '../../components/Feedback.jsx'
import Situacao from '../../components/Situacao.jsx'
import { useDados } from '../../hooks/useDados.js'
import { mensagemDeErro } from '../../services/api.js'
import {
  alterarImovel,
  buscarImovel,
  criarBairro,
  criarImovel,
  criarTipoImovel,
  enviarFoto,
  listarBairros,
  listarTiposImovel,
} from '../../services/imoveisService.js'
import { buscarCep, listarMunicipios, UFS } from '../../services/localidadesService.js'
import { normalizar, valorParaCampo } from '../../utils/imovel.js'
import { situacaoImovel } from '../../utils/situacoes.js'
import { lerValorEmReais, validarObrigatorio } from '../../utils/validacao.js'
import FotosDoImovel from './FotosDoImovel.jsx'
import FotosPendentes from './FotosPendentes.jsx'

const FINALIDADES = [
  { valor: 'VENDA', rotulo: 'Venda' },
  { valor: 'ALUGUEL', rotulo: 'Aluguel' },
]

/** Valor do select que abre os campos para cadastrar um bairro/tipo novo. */
const NOVO = '__novo'

/** "- RS", "rs", "RS " -> "RS" (o banco antigo guarda a UF com traço). */
const ufLimpa = (estado) => (estado ?? '').replace(/[^a-z]/gi, '').toUpperCase().slice(0, 2)
const rotuloBairro = (b) => {
  const lugar = [b.cidade, ufLimpa(b.estado)].filter(Boolean).join('/')
  return [b.nome, lugar].filter(Boolean).join(' · ')
}
const mesmoBairro = (b, nome, cidade) =>
  normalizar(b.nome) === normalizar(nome) && (!cidade || !b.cidade || normalizar(b.cidade) === normalizar(cidade))
const formatarCep = (digitos) => (digitos.length === 8 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos)

/** Valores do imóvel como texto, do jeito que aparecem nos campos. */
function camposIniciais(imovel) {
  const texto = (v) => (v == null ? '' : String(v))
  const fin = normalizar(imovel?.finalidade)
  return {
    titulo: texto(imovel?.titulo),
    tipoImovelId: texto(imovel?.tipoImovel?.id),
    novoTipo: '',
    bairroId: texto(imovel?.bairro?.id),
    novoBairro: { nome: '', cidade: '', uf: 'RS' },
    // cadastro antigo ("Residencial") mantém o valor original até o admin escolher outro
    finalidade: fin === 'VENDA' || fin === 'ALUGUEL' ? fin : texto(imovel?.finalidade) || 'VENDA',
    precoVenda: valorParaCampo(imovel?.precoVenda),
    precoAluguel: valorParaCampo(imovel?.precoAluguel),
    destaque: Boolean(imovel?.destaque),
    dormitorios: texto(imovel?.dormitorios),
    banheiros: texto(imovel?.banheiros),
    garagem: texto(imovel?.garagem),
    areaTotal: valorParaCampo(imovel?.areaTotal),
    areaConstruida: valorParaCampo(imovel?.areaConstruida),
    caracteristicas: texto(imovel?.caracteristicas),
    descricao: texto(imovel?.descricao),
    endereco: texto(imovel?.endereco),
    numero: texto(imovel?.numero),
    complemento: texto(imovel?.complemento),
    cep: texto(imovel?.cep),
  }
}

/** Quais campos de preço aparecem para cada finalidade. */
function precosDaFinalidade(finalidade) {
  if (finalidade === 'VENDA') return { venda: true, aluguel: false }
  if (finalidade === 'ALUGUEL') return { venda: false, aluguel: true }
  return { venda: true, aluguel: true } // cadastro antigo: vale o preço que estiver preenchido
}

function lerInteiro(texto, rotulo) {
  const limpo = (texto ?? '').trim()
  if (!limpo) return { valor: null, erro: null }
  if (!/^\d+$/.test(limpo)) return { valor: null, erro: `${rotulo}: use um número inteiro, sem vírgula.` }
  const valor = Number(limpo)
  if (valor > 999) return { valor: null, erro: `${rotulo}: confira o número.` }
  return { valor, erro: null }
}

/** Confere os campos e monta o corpo do POST/PUT (tipo e bairro novos são resolvidos no salvar). */
function validar(campos) {
  const precos = precosDaFinalidade(campos.finalidade)
  const venda = precos.venda ? lerValorEmReais(campos.precoVenda, 'Preço de venda') : { valor: null, erro: null }
  const aluguel = precos.aluguel ? lerValorEmReais(campos.precoAluguel, 'Aluguel') : { valor: null, erro: null }
  const dormitorios = lerInteiro(campos.dormitorios, 'Dormitórios')
  const banheiros = lerInteiro(campos.banheiros, 'Banheiros')
  const garagem = lerInteiro(campos.garagem, 'Vagas')
  const areaTotal = lerValorEmReais(campos.areaTotal, 'Área total')
  const areaConstruida = lerValorEmReais(campos.areaConstruida, 'Área construída')
  const digitosCep = campos.cep.replace(/\D/g, '')
  const tipoNovo = campos.tipoImovelId === NOVO
  const bairroNovo = campos.bairroId === NOVO

  const erros = {
    titulo:
      validarObrigatorio(campos.titulo, 'Informe o título do anúncio.') ||
      (campos.titulo.trim().length > 255 ? 'Use no máximo 255 caracteres.' : null),
    tipoImovelId: validarObrigatorio(campos.tipoImovelId, 'Escolha o tipo ou cadastre um novo.'),
    novoTipo: tipoNovo ? validarObrigatorio(campos.novoTipo, 'Digite o nome do tipo, ex.: Apartamento.') : null,
    bairroId: validarObrigatorio(campos.bairroId, 'Escolha o bairro, cadastre um novo ou preencha o CEP.'),
    novoBairroNome: bairroNovo ? validarObrigatorio(campos.novoBairro.nome, 'Digite o nome do bairro.') : null,
    novoBairroCidade: bairroNovo ? validarObrigatorio(campos.novoBairro.cidade, 'Digite a cidade.') : null,
    novoBairroUf: bairroNovo && !UFS.includes(campos.novoBairro.uf) ? 'Escolha a UF.' : null,
    finalidade: validarObrigatorio(campos.finalidade, 'Escolha a finalidade.'),
    precoVenda: venda.erro,
    precoAluguel: aluguel.erro,
    dormitorios: dormitorios.erro,
    banheiros: banheiros.erro,
    garagem: garagem.erro,
    areaTotal: areaTotal.erro,
    areaConstruida:
      areaConstruida.erro ||
      (areaTotal.valor != null && areaConstruida.valor != null && areaConstruida.valor > areaTotal.valor
        ? 'A área construída não pode ser maior que a área total.'
        : null),
    cep: digitosCep && digitosCep.length !== 8 ? 'O CEP tem 8 números, como 98280-000.' : null,
  }

  const textoOuNulo = (v) => v.trim() || null
  const corpo = {
    titulo: campos.titulo.trim(),
    descricao: textoOuNulo(campos.descricao),
    finalidade: campos.finalidade,
    precoVenda: venda.valor,
    precoAluguel: aluguel.valor,
    dormitorios: dormitorios.valor,
    banheiros: banheiros.valor,
    garagem: garagem.valor,
    areaTotal: areaTotal.valor,
    areaConstruida: areaConstruida.valor,
    endereco: textoOuNulo(campos.endereco),
    numero: textoOuNulo(campos.numero),
    complemento: textoOuNulo(campos.complemento),
    cep: digitosCep ? formatarCep(digitosCep) : null,
    caracteristicas: textoOuNulo(campos.caracteristicas),
    destaque: campos.destaque,
    tipoImovel: campos.tipoImovelId && !tipoNovo ? { id: Number(campos.tipoImovelId) } : null,
    bairro: campos.bairroId && !bairroNovo ? { id: Number(campos.bairroId) } : null,
  }
  return { erros, corpo }
}

function Campo({ id, rotulo, opcional, erro, dica, children }) {
  return (
    <div className={`campo ${erro ? 'campo--erro' : ''}`}>
      <label htmlFor={id}>
        {rotulo} {opcional && <span className="campo__opcional">(opcional)</span>}
      </label>
      {children}
      {dica && !erro && <p className="dica">{dica}</p>}
      {erro && <p className="campo__erro">{erro}</p>}
    </div>
  )
}

/** Municípios da UF (IBGE) para sugerir no campo cidade. Sem internet, o campo fica livre. */
function useMunicipios(uf) {
  const [lista, setLista] = useState({ uf: null, nomes: [] })
  useEffect(() => {
    let ativo = true
    listarMunicipios(uf)
      .then((nomes) => ativo && setLista({ uf, nomes }))
      .catch(() => ativo && setLista({ uf, nomes: [] }))
    return () => {
      ativo = false
    }
  }, [uf])
  return lista.uf === uf ? lista.nomes : []
}

function FormImovel({ imovel, tipos: tiposIniciais, bairros: bairrosIniciais }) {
  const navigate = useNavigate()
  const novo = !imovel
  const [campos, setCampos] = useState(() => camposIniciais(imovel))
  // tipos/bairros criados aqui entram na lista na hora (e um novo "salvar" não cria de novo)
  const [tipos, setTipos] = useState(tiposIniciais)
  const [bairros, setBairros] = useState(bairrosIniciais)
  const [tentou, setTentou] = useState(false)
  const [estado, setEstado] = useState({ enviando: false, erro: null, progresso: null })
  const [fotosPendentes, setFotosPendentes] = useState([]) // só no cadastro: enviadas depois do POST
  const [consultaCep, setConsultaCep] = useState({ status: 'parado', texto: null })
  const ultimoCep = useRef(campos.cep.replace(/\D/g, ''))
  const pedidoCep = useRef(null)
  const municipios = useMunicipios(campos.bairroId === NOVO ? campos.novoBairro.uf : null)

  useEffect(() => () => pedidoCep.current?.abort(), [])

  const { erros, corpo } = validar(campos)
  const mostrar = (c) => (tentou ? erros[c] : null)
  const alterar = (e) => {
    const { name, value, type, checked } = e.target
    setCampos((c) => ({ ...c, [name]: type === 'checkbox' ? checked : value }))
  }
  const alterarNovoBairro = (e) => {
    const { name, value } = e.target
    setCampos((c) => ({ ...c, novoBairro: { ...c.novoBairro, [name]: value } }))
  }
  // liga cada campo ao seu estado, rótulo de erro e aria-invalid
  const ligar = (nome) => ({
    id: `imovel-${nome}`,
    name: nome,
    value: campos[nome],
    onChange: alterar,
    'aria-invalid': Boolean(mostrar(nome)),
  })

  const precos = precosDaFinalidade(campos.finalidade)
  const finalidadeAntiga = !FINALIDADES.some((f) => f.valor === campos.finalidade)

  /** Busca o endereço do CEP e preenche rua e bairro (escolhe o bairro se já existe, senão prepara um novo). */
  async function consultarCep(digitos) {
    ultimoCep.current = digitos
    pedidoCep.current?.abort()
    const controle = new AbortController()
    pedidoCep.current = controle
    setConsultaCep({ status: 'buscando', texto: 'Buscando o endereço do CEP…' })
    try {
      const endereco = await buscarCep(digitos, { signal: controle.signal })
      if (!endereco) {
        setConsultaCep({ status: 'erro', texto: 'CEP não encontrado. Confira os números ou preencha o endereço à mão.' })
        return
      }
      const uf = UFS.includes(endereco.uf) ? endereco.uf : 'RS'
      const cepFormatado = formatarCep(digitos)
      // 1º o bairro pelo nome + cidade; se o CEP é da cidade toda (sem bairro), o bairro já cadastrado com esse CEP
      const existente = endereco.bairro
        ? bairros.find((b) => mesmoBairro(b, endereco.bairro, endereco.cidade))
        : bairros.find((b) => (b.cepInicial ?? '').replace(/\D/g, '') === digitos)

      setCampos((c) => ({
        ...c,
        cep: cepFormatado,
        endereco: endereco.logradouro || c.endereco,
        bairroId: existente ? String(existente.id) : NOVO,
        novoBairro: existente ? c.novoBairro : { nome: endereco.bairro, cidade: endereco.cidade, uf },
      }))

      const lugar = [endereco.logradouro, endereco.bairro, `${endereco.cidade}/${endereco.uf}`].filter(Boolean).join(', ')
      let texto = `Encontrado: ${lugar}.`
      if (existente) texto += ' Bairro já cadastrado, selecionado.'
      else if (endereco.bairro) texto += ' O bairro será cadastrado junto com o imóvel.'
      else texto += ' Este CEP vale para a cidade toda: digite o nome do bairro.'
      setConsultaCep({ status: 'ok', texto })
    } catch (error) {
      if (error.name === 'AbortError') return
      setConsultaCep({ status: 'erro', texto: 'Não foi possível consultar o CEP agora. Preencha o endereço à mão.' })
    }
  }

  function alterarCep(e) {
    const valor = e.target.value
    setCampos((c) => ({ ...c, cep: valor }))
    const digitos = valor.replace(/\D/g, '')
    if (digitos.length === 8 && digitos !== ultimoCep.current) consultarCep(digitos)
    if (digitos.length < 8) {
      ultimoCep.current = digitos
      setConsultaCep({ status: 'parado', texto: null })
    }
  }

  /** Id do tipo escolhido; se for novo, reaproveita um de mesmo nome ou cadastra. */
  async function resolverTipo() {
    if (campos.tipoImovelId !== NOVO) return Number(campos.tipoImovelId)
    const nome = campos.novoTipo.trim()
    const igual = tipos.find((t) => normalizar(t.nome) === normalizar(nome))
    const id = igual ? igual.id : await criarTipoImovel({ nome })
    if (!id) throw new Error('O tipo foi cadastrado, mas a API não devolveu o código. Recarregue a página.')
    if (!igual) setTipos((lista) => [...lista, { id, nome }])
    setCampos((c) => ({ ...c, tipoImovelId: String(id), novoTipo: '' }))
    return id
  }

  /** Id do bairro escolhido; se for novo, reaproveita um de mesmo nome e cidade ou cadastra. */
  async function resolverBairro() {
    if (campos.bairroId !== NOVO) return Number(campos.bairroId)
    const nome = campos.novoBairro.nome.trim()
    const cidade = campos.novoBairro.cidade.trim()
    const igual = bairros.find((b) => mesmoBairro(b, nome, cidade))
    let id = igual?.id
    if (!igual) {
      const dados = { nome, cidade, estado: campos.novoBairro.uf, cepInicial: corpo.cep }
      id = await criarBairro(dados)
      if (!id) throw new Error('O bairro foi cadastrado, mas a API não devolveu o código. Recarregue a página.')
      setBairros((lista) => [...lista, { id, ...dados }])
    }
    setCampos((c) => ({ ...c, bairroId: String(id) }))
    return id
  }

  /** Envia as fotos escolhidas no cadastro, uma por vez, a capa primeiro (o backend faz da 1ª a capa). */
  async function enviarFotosPendentes(imovelId) {
    let enviadas = 0
    const falhas = []
    for (const [i, foto] of fotosPendentes.entries()) {
      setEstado((e) => ({ ...e, progresso: `Enviando foto ${i + 1} de ${fotosPendentes.length}…` }))
      try {
        await enviarFoto(imovelId, foto.arquivo)
        enviadas += 1
      } catch (error) {
        falhas.push(`${foto.arquivo.name} (${mensagemDeErro(error, 'falha no envio')}).`)
      }
    }
    return { enviadas, falhas }
  }

  async function salvar(evento) {
    evento.preventDefault()
    setTentou(true)
    if (Object.values(erros).some(Boolean)) {
      setEstado({ enviando: false, erro: 'Confira os campos marcados em vermelho.', progresso: null })
      return
    }
    setEstado({ enviando: true, erro: null, progresso: null })
    try {
      const dados = { ...corpo, tipoImovel: { id: await resolverTipo() }, bairro: { id: await resolverBairro() } }
      if (novo) {
        const id = await criarImovel({ ...dados, status: 'DISPONIVEL' })
        if (id) {
          const { enviadas, falhas } = await enviarFotosPendentes(id)
          let aviso = `“${dados.titulo}” cadastrado (cód. ${id})`
          if (fotosPendentes.length === 0) aviso += '. Agora adicione as fotos abaixo.'
          else if (falhas.length === 0) aviso += enviadas === 1 ? ' com 1 foto.' : ` com ${enviadas} fotos.`
          else aviso += `, mas ${falhas.length} foto(s) não foram enviadas: ${falhas.join(' ')} Tente de novo abaixo.`
          navigate(`/admin/imoveis/${id}/editar`, { replace: true, state: { aviso } })
        } else {
          navigate('/admin/imoveis', { state: { aviso: `“${dados.titulo}” cadastrado.` } })
        }
      } else {
        // o PUT grava o objeto inteiro: a situação atual vai junto para não ser apagada
        await alterarImovel(imovel.id, { ...dados, status: imovel.status })
        navigate('/admin/imoveis', { state: { aviso: `“${dados.titulo}” atualizado.` } })
      }
    } catch (error) {
      setEstado({ enviando: false, erro: mensagemDeErro(error, 'Não foi possível salvar o imóvel.'), progresso: null })
    }
  }

  return (
    <form className="formulario form-imovel" onSubmit={salvar} noValidate>
      <fieldset className="grupo-campos">
        <legend>Anúncio</legend>
        <Campo id="imovel-titulo" rotulo="Título" erro={mostrar('titulo')} dica="Aparece como o título do post na vitrine.">
          <input {...ligar('titulo')} type="text" maxLength={255} placeholder="Ex.: Casa com 3 dormitórios e pátio" />
        </Campo>
        <div className="formulario__linha">
          <Campo id="imovel-tipoImovelId" rotulo="Tipo" erro={mostrar('tipoImovelId')}>
            <select {...ligar('tipoImovelId')}>
              <option value="">Escolha…</option>
              {tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
              <option value={NOVO}>+ Cadastrar novo tipo…</option>
            </select>
          </Campo>
          {campos.tipoImovelId === NOVO && (
            <Campo id="imovel-novoTipo" rotulo="Nome do novo tipo" erro={mostrar('novoTipo')} dica="É cadastrado junto com o imóvel.">
              <input {...ligar('novoTipo')} type="text" maxLength={100} placeholder="Ex.: Apartamento, Terreno, Sala comercial" autoFocus />
            </Campo>
          )}
        </div>

        <div className="formulario__linha">
          <Campo id="imovel-finalidade" rotulo="Finalidade" erro={mostrar('finalidade')}>
            <select {...ligar('finalidade')}>
              {FINALIDADES.map((f) => (
                <option key={f.valor} value={f.valor}>
                  {f.rotulo}
                </option>
              ))}
              {finalidadeAntiga && <option value={campos.finalidade}>{campos.finalidade} (cadastro antigo)</option>}
            </select>
          </Campo>
          {!novo && (
            <div className="campo">
              <span className="campo__rotulo">Situação</span>
              <p className="campo__valor">
                <Situacao situacao={situacaoImovel(imovel.status)} />
              </p>
              <p className="dica">Muda sozinha com as ofertas e os contratos.</p>
            </div>
          )}
        </div>
        {finalidadeAntiga && (
          <p className="dica">
            Cadastro antigo: vale para venda e/ou aluguel conforme o preço preenchido. Escolha “Venda” ou “Aluguel” para padronizar.
          </p>
        )}

        <div className="formulario__linha">
          {precos.venda && (
            <Campo id="imovel-precoVenda" rotulo="Preço de venda (R$)" opcional erro={mostrar('precoVenda')} dica="Em branco aparece como “sob consulta”.">
              <input {...ligar('precoVenda')} type="text" inputMode="decimal" placeholder="350.000,00" />
            </Campo>
          )}
          {precos.aluguel && (
            <Campo id="imovel-precoAluguel" rotulo="Aluguel por mês (R$)" opcional erro={mostrar('precoAluguel')} dica="Em branco aparece como “sob consulta”.">
              <input {...ligar('precoAluguel')} type="text" inputMode="decimal" placeholder="1.800,00" />
            </Campo>
          )}
        </div>

        <label className="opcao" htmlFor="imovel-destaque">
          <input id="imovel-destaque" name="destaque" type="checkbox" checked={campos.destaque} onChange={alterar} />
          Imóvel em destaque
        </label>
      </fieldset>

      <fieldset className="grupo-campos">
        <legend>Localização</legend>
        <div className="formulario__linha">
          <Campo id="imovel-cep" rotulo="CEP" opcional erro={mostrar('cep')}>
            <input {...ligar('cep')} onChange={alterarCep} type="text" inputMode="numeric" maxLength={9} placeholder="98280-000" />
          </Campo>
          <div className="campo campo--consulta-cep">
            {consultaCep.texto ? (
              <p className={`consulta-cep consulta-cep--${consultaCep.status}`} role="status">
                {consultaCep.texto}
              </p>
            ) : (
              <p className="dica">Digite o CEP para preencher rua, bairro e cidade automaticamente (ViaCEP/Correios).</p>
            )}
          </div>
        </div>

        <Campo id="imovel-bairroId" rotulo="Bairro" erro={mostrar('bairroId')}>
          <select {...ligar('bairroId')}>
            <option value="">Escolha…</option>
            {bairros.map((b) => (
              <option key={b.id} value={b.id}>
                {rotuloBairro(b)}
              </option>
            ))}
            <option value={NOVO}>+ Cadastrar novo bairro…</option>
          </select>
        </Campo>
        {campos.bairroId === NOVO && (
          <div className="novo-cadastro">
            <p className="novo-cadastro__titulo">Novo bairro (cadastrado junto com o imóvel)</p>
            <div className="formulario__linha formulario__linha--bairro">
              <Campo id="novo-bairro-nome" rotulo="Nome do bairro" erro={mostrar('novoBairroNome')}>
                <input
                  id="novo-bairro-nome"
                  name="nome"
                  value={campos.novoBairro.nome}
                  onChange={alterarNovoBairro}
                  aria-invalid={Boolean(mostrar('novoBairroNome'))}
                  type="text"
                  maxLength={100}
                  placeholder="Ex.: Centro"
                />
              </Campo>
              <Campo id="novo-bairro-cidade" rotulo="Cidade" erro={mostrar('novoBairroCidade')}>
                <input
                  id="novo-bairro-cidade"
                  name="cidade"
                  value={campos.novoBairro.cidade}
                  onChange={alterarNovoBairro}
                  aria-invalid={Boolean(mostrar('novoBairroCidade'))}
                  type="text"
                  list="municipios-ibge"
                  autoComplete="off"
                  placeholder="Ex.: Panambi"
                />
                <datalist id="municipios-ibge">
                  {municipios.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Campo>
              <Campo id="novo-bairro-uf" rotulo="UF" erro={mostrar('novoBairroUf')}>
                <select id="novo-bairro-uf" name="uf" value={campos.novoBairro.uf} onChange={alterarNovoBairro}>
                  {UFS.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </Campo>
            </div>
            {municipios.length > 0 && <p className="dica">A cidade sugere os municípios da UF (lista do IBGE).</p>}
          </div>
        )}

        <div className="formulario__linha formulario__linha--endereco">
          <Campo id="imovel-endereco" rotulo="Rua" opcional>
            <input {...ligar('endereco')} type="text" autoComplete="off" />
          </Campo>
          <Campo id="imovel-numero" rotulo="Número" opcional>
            <input {...ligar('numero')} type="text" autoComplete="off" />
          </Campo>
        </div>
        <Campo id="imovel-complemento" rotulo="Complemento" opcional>
          <input {...ligar('complemento')} type="text" autoComplete="off" placeholder="Apto 201, Casa 2…" />
        </Campo>
      </fieldset>

      <fieldset className="grupo-campos">
        <legend>Características</legend>
        <div className="formulario__linha formulario__linha--3">
          <Campo id="imovel-dormitorios" rotulo="Dormitórios" opcional erro={mostrar('dormitorios')}>
            <input {...ligar('dormitorios')} type="text" inputMode="numeric" />
          </Campo>
          <Campo id="imovel-banheiros" rotulo="Banheiros" opcional erro={mostrar('banheiros')}>
            <input {...ligar('banheiros')} type="text" inputMode="numeric" />
          </Campo>
          <Campo id="imovel-garagem" rotulo="Vagas de garagem" opcional erro={mostrar('garagem')}>
            <input {...ligar('garagem')} type="text" inputMode="numeric" />
          </Campo>
        </div>
        <div className="formulario__linha">
          <Campo id="imovel-areaTotal" rotulo="Área total (m²)" opcional erro={mostrar('areaTotal')}>
            <input {...ligar('areaTotal')} type="text" inputMode="decimal" placeholder="300,50" />
          </Campo>
          <Campo id="imovel-areaConstruida" rotulo="Área construída (m²)" opcional erro={mostrar('areaConstruida')}>
            <input {...ligar('areaConstruida')} type="text" inputMode="decimal" placeholder="180,75" />
          </Campo>
        </div>
        <Campo id="imovel-caracteristicas" rotulo="Itens do imóvel" opcional dica="Separe por vírgula: Piscina, Churrasqueira, Jardim">
          <input {...ligar('caracteristicas')} type="text" />
        </Campo>
        <Campo id="imovel-descricao" rotulo="Descrição" opcional>
          <textarea {...ligar('descricao')} rows={6} placeholder="Conte o que o imóvel tem de bom: localização, estado, vizinhança…" />
        </Campo>
      </fieldset>

      {novo && <FotosPendentes fotos={fotosPendentes} onMudar={setFotosPendentes} desabilitado={estado.enviando} />}

      {estado.erro && (
        <p className="alerta alerta--erro" role="alert">
          {estado.erro}
        </p>
      )}
      <div className="formulario__acoes">
        <button type="submit" className="botao botao--destaque" disabled={estado.enviando}>
          {estado.enviando ? estado.progresso || 'Salvando…' : novo ? 'Cadastrar imóvel' : 'Salvar alterações'}
        </button>
        <Link to="/admin/imoveis" className="botao botao--secundario">
          Cancelar
        </Link>
      </div>
    </form>
  )
}

/** Página de cadastro (/admin/imoveis/novo) e de edição (/admin/imoveis/:id/editar). */
export default function ImovelForm() {
  const { id } = useParams()
  const location = useLocation()
  const novo = !id
  const carga = useDados(
    async ({ signal }) => {
      const [tipos, bairros, imovel] = await Promise.all([
        listarTiposImovel({ signal }),
        listarBairros({ signal }),
        novo ? null : buscarImovel(id, { signal }),
      ])
      return { tipos, bairros, imovel }
    },
    [id],
  )
  const aviso = location.state?.aviso

  return (
    <section className="admin-imovel">
      <header className="cabecalho-secao">
        <h2>{novo ? 'Novo imóvel' : `Editar imóvel${carga.dados?.imovel ? ` · cód. ${id}` : ''}`}</h2>
        <p>
          <Link to="/admin/imoveis">« Voltar para a lista</Link>
          {!novo && carga.dados?.imovel && (
            <>
              {' · '}
              <Link to={`/imoveis/${id}`}>ver na vitrine</Link>
            </>
          )}
        </p>
      </header>

      {aviso && (
        <p className="alerta alerta--info" role="status">
          {aviso}
        </p>
      )}

      {/* "atualizando" = trocou de imóvel (ex.: acabou de cadastrar e veio para a edição): o form espera os dados novos */}
      {(carga.status === 'carregando' || carga.atualizando) && <Carregando texto="Carregando o formulário…" />}
      {carga.status === 'erro' &&
        (carga.codigo === 404 || carga.codigo === 400 ? (
          <SemResultados titulo="Imóvel não encontrado">
            Ele pode ter sido excluído. <Link to="/admin/imoveis">Voltar para a lista »</Link>
          </SemResultados>
        ) : (
          <MensagemErro mensagem={carga.erro} onTentarNovamente={carga.recarregar} />
        ))}
      {carga.status === 'ok' && !carga.atualizando && (
        <>
          <FormImovel key={carga.dados.imovel?.id ?? 'novo'} imovel={carga.dados.imovel} tipos={carga.dados.tipos} bairros={carga.dados.bairros} />
          {!novo && <FotosDoImovel imovelId={Number(id)} />}
        </>
      )}
    </section>
  )
}
