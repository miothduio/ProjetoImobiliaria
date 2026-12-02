import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Carregando, MensagemErro, SemResultados } from '../../components/Feedback.jsx'
import Situacao from '../../components/Situacao.jsx'
import { useDados } from '../../hooks/useDados.js'
import { mensagemDeErro } from '../../services/api.js'
import {
  alterarImovel,
  buscarImovel,
  criarImovel,
  listarBairros,
  listarTiposImovel,
} from '../../services/imoveisService.js'
import { normalizar, valorParaCampo } from '../../utils/imovel.js'
import { situacaoImovel } from '../../utils/situacoes.js'
import { lerValorEmReais, validarObrigatorio } from '../../utils/validacao.js'
import FotosDoImovel from './FotosDoImovel.jsx'

const FINALIDADES = [
  { valor: 'VENDA', rotulo: 'Venda' },
  { valor: 'ALUGUEL', rotulo: 'Aluguel' },
]

/** Valores do imóvel como texto, do jeito que aparecem nos campos. */
function camposIniciais(imovel) {
  const texto = (v) => (v == null ? '' : String(v))
  const fin = normalizar(imovel?.finalidade)
  return {
    titulo: texto(imovel?.titulo),
    tipoImovelId: texto(imovel?.tipoImovel?.id),
    bairroId: texto(imovel?.bairro?.id),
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

/** Confere os campos e monta o corpo do POST/PUT. */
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

  const erros = {
    titulo:
      validarObrigatorio(campos.titulo, 'Informe o título do anúncio.') ||
      (campos.titulo.trim().length > 255 ? 'Use no máximo 255 caracteres.' : null),
    tipoImovelId: validarObrigatorio(campos.tipoImovelId, 'Escolha o tipo.'),
    bairroId: validarObrigatorio(campos.bairroId, 'Escolha o bairro.'),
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
    cep: digitosCep && digitosCep.length !== 8 ? 'O CEP tem 8 números, como 98250-000.' : null,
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
    cep: digitosCep ? `${digitosCep.slice(0, 5)}-${digitosCep.slice(5)}` : null,
    caracteristicas: textoOuNulo(campos.caracteristicas),
    destaque: campos.destaque,
    tipoImovel: campos.tipoImovelId ? { id: Number(campos.tipoImovelId) } : null,
    bairro: campos.bairroId ? { id: Number(campos.bairroId) } : null,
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

function FormImovel({ imovel, tipos, bairros }) {
  const navigate = useNavigate()
  const novo = !imovel
  const [campos, setCampos] = useState(() => camposIniciais(imovel))
  const [tentou, setTentou] = useState(false)
  const [estado, setEstado] = useState({ enviando: false, erro: null })

  const { erros, corpo } = validar(campos)
  const mostrar = (c) => (tentou ? erros[c] : null)
  const alterar = (e) => {
    const { name, value, type, checked } = e.target
    setCampos((c) => ({ ...c, [name]: type === 'checkbox' ? checked : value }))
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

  async function salvar(evento) {
    evento.preventDefault()
    setTentou(true)
    if (Object.values(erros).some(Boolean)) {
      setEstado({ enviando: false, erro: 'Confira os campos marcados em vermelho.' })
      return
    }
    setEstado({ enviando: true, erro: null })
    try {
      if (novo) {
        const id = await criarImovel({ ...corpo, status: 'DISPONIVEL' })
        if (id) {
          navigate(`/admin/imoveis/${id}/editar`, {
            replace: true,
            state: { aviso: `“${corpo.titulo}” cadastrado (cód. ${id}). Agora adicione as fotos abaixo.` },
          })
        } else {
          navigate('/admin/imoveis', { state: { aviso: `“${corpo.titulo}” cadastrado.` } })
        }
      } else {
        // o PUT grava o objeto inteiro: a situação atual vai junto para não ser apagada
        await alterarImovel(imovel.id, { ...corpo, status: imovel.status })
        navigate('/admin/imoveis', { state: { aviso: `“${corpo.titulo}” atualizado.` } })
      }
    } catch (error) {
      setEstado({ enviando: false, erro: mensagemDeErro(error, 'Não foi possível salvar o imóvel.') })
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
            </select>
          </Campo>
          <Campo id="imovel-bairroId" rotulo="Bairro" erro={mostrar('bairroId')}>
            <select {...ligar('bairroId')}>
              <option value="">Escolha…</option>
              {bairros.map((b) => (
                <option key={b.id} value={b.id}>
                  {[b.nome, b.cidade].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        {(tipos.length === 0 || bairros.length === 0) && (
          <p className="alerta alerta--atencao">
            Não há {tipos.length === 0 ? 'tipos de imóvel' : 'bairros'} cadastrados. Cadastre pela API (
            {tipos.length === 0 ? <code>POST /tipos-imoveis</code> : <code>POST /bairros</code>}) antes de salvar.
          </p>
        )}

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

      <fieldset className="grupo-campos">
        <legend>Endereço</legend>
        <div className="formulario__linha formulario__linha--endereco">
          <Campo id="imovel-endereco" rotulo="Rua" opcional>
            <input {...ligar('endereco')} type="text" autoComplete="off" />
          </Campo>
          <Campo id="imovel-numero" rotulo="Número" opcional>
            <input {...ligar('numero')} type="text" autoComplete="off" />
          </Campo>
        </div>
        <div className="formulario__linha">
          <Campo id="imovel-complemento" rotulo="Complemento" opcional>
            <input {...ligar('complemento')} type="text" autoComplete="off" placeholder="Apto 201, Casa 2…" />
          </Campo>
          <Campo id="imovel-cep" rotulo="CEP" opcional erro={mostrar('cep')}>
            <input {...ligar('cep')} type="text" inputMode="numeric" maxLength={9} placeholder="98250-000" />
          </Campo>
        </div>
      </fieldset>

      {estado.erro && (
        <p className="alerta alerta--erro" role="alert">
          {estado.erro}
        </p>
      )}
      <div className="formulario__acoes">
        <button type="submit" className="botao botao--destaque" disabled={estado.enviando}>
          {estado.enviando ? 'Salvando…' : novo ? 'Cadastrar imóvel' : 'Salvar alterações'}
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
          {novo ? (
            <p className="dica fotos-admin__depois">As fotos são adicionadas logo depois de cadastrar.</p>
          ) : (
            <FotosDoImovel imovelId={Number(id)} />
          )}
        </>
      )}
    </section>
  )
}
