import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Confirmacao from '../../components/Confirmacao.jsx'
import { Carregando, MensagemErro, SemResultados } from '../../components/Feedback.jsx'
import ImovelMini from '../../components/ImovelMini.jsx'
import Paginacao from '../../components/Paginacao.jsx'
import Situacao from '../../components/Situacao.jsx'
import { useDados } from '../../hooks/useDados.js'
import { useListaNaUrl } from '../../hooks/useListaNaUrl.js'
import { excluirImovel, listarImoveisAdmin } from '../../services/imoveisService.js'
import { SITUACOES_IMOVEL, situacaoImovel } from '../../utils/situacoes.js'
import { estaDisponivel, normalizar, rotuloFinalidade, valorPrincipal } from '../../utils/imovel.js'

const POR_PAGINA = 10

/** Formato que o ImovelMini espera (o mesmo das listas de ofertas e contratos). */
const paraMini = (i) => ({
  id: i.id,
  titulo: i.titulo,
  capaUrl: i.capaUrl,
  tipo: i.tipoImovel?.nome,
  bairro: i.bairro?.nome,
  cidade: i.bairro?.cidade,
})

/** Lista de imóveis do admin: busca, filtros, paginação, editar e excluir. */
export default function Imoveis() {
  const location = useLocation()
  const lista = useDados(({ signal }) => listarImoveisAdmin({ signal }), [])
  const { status, pagina, filtrar, irPara } = useListaNaUrl()
  const [busca, setBusca] = useState('')
  const [finalidade, setFinalidade] = useState('')
  const [excluindo, setExcluindo] = useState(null)
  const [aviso, setAviso] = useState(location.state?.aviso ?? null)

  const termo = normalizar(busca)
  const filtrados = (lista.dados ?? []).filter((i) => {
    if (status && normalizar(i.status) !== status) return false
    if (finalidade) {
      const fin = normalizar(i.finalidade)
      const outra = fin !== 'VENDA' && fin !== 'ALUGUEL'
      // cadastros antigos ("Residencial") valem para a finalidade cujo preço está preenchido
      const serve = outra ? (finalidade === 'VENDA' ? i.precoVenda != null : i.precoAluguel != null) : fin === finalidade
      if (!serve) return false
    }
    if (!termo) return true
    return [String(i.id), i.titulo, i.bairro?.nome, i.bairro?.cidade, i.tipoImovel?.nome, i.endereco].some((t) =>
      normalizar(t).includes(termo),
    )
  })

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const visiveis = filtrados.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA)
  const temFiltro = Boolean(busca || status || finalidade)

  function mudarBusca(valor) {
    setBusca(valor)
    if (pagina !== 1) irPara(1)
  }

  return (
    <>
      <div className="barra-ferramentas">
        <div className="campo campo--linha">
          <label htmlFor="busca-imovel">Buscar</label>
          <input
            id="busca-imovel"
            type="search"
            value={busca}
            onChange={(e) => mudarBusca(e.target.value)}
            placeholder="título, código ou bairro"
          />
        </div>
        <div className="campo campo--linha">
          <label htmlFor="filtro-situacao-imovel">Situação</label>
          <select id="filtro-situacao-imovel" value={status} onChange={(e) => filtrar(e.target.value)}>
            <option value="">Todas</option>
            {SITUACOES_IMOVEL.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </div>
        <div className="campo campo--linha">
          <label htmlFor="filtro-finalidade-imovel">Finalidade</label>
          <select
            id="filtro-finalidade-imovel"
            value={finalidade}
            onChange={(e) => {
              setFinalidade(e.target.value)
              if (pagina !== 1) irPara(1)
            }}
          >
            <option value="">Todas</option>
            <option value="VENDA">Venda</option>
            <option value="ALUGUEL">Aluguel</option>
          </select>
        </div>
        <Link to="/admin/imoveis/novo" className="botao botao--destaque">
          + Novo imóvel
        </Link>
      </div>

      {aviso && (
        <p className="alerta alerta--info" role="status">
          {aviso}
        </p>
      )}

      {lista.status === 'carregando' && <Carregando texto="Carregando imóveis…" />}
      {lista.status === 'erro' && <MensagemErro mensagem={lista.erro} onTentarNovamente={lista.recarregar} />}
      {lista.status === 'ok' && filtrados.length === 0 && (
        <SemResultados titulo={temFiltro ? 'Nenhum imóvel encontrado' : 'Nenhum imóvel cadastrado'}>
          {temFiltro ? 'Tente outra busca ou limpe os filtros.' : <Link to="/admin/imoveis/novo">Cadastrar o primeiro imóvel »</Link>}
        </SemResultados>
      )}

      {lista.status === 'ok' && filtrados.length > 0 && (
        <>
          <p className="barra-resultados__total">
            {filtrados.length === 1 ? '1 imóvel' : `${filtrados.length} imóveis`}
            {temFiltro && ` de ${lista.dados.length}`}
            {lista.atualizando && ' · atualizando…'}
          </p>
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Imóvel</th>
                <th scope="col">Finalidade</th>
                <th scope="col">Valor</th>
                <th scope="col">Situação</th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((i) => {
                const preco = valorPrincipal(i)
                return (
                  <tr key={i.id}>
                    <td data-rotulo="Imóvel">
                      <ImovelMini imovel={paraMini(i)} />
                      {i.destaque && <span className="selo selo--destaque">★ destaque</span>}
                    </td>
                    <td data-rotulo="Finalidade">{rotuloFinalidade(i.finalidade) || '—'}</td>
                    <td data-rotulo="Valor">
                      {preco.valor ? (
                        <>
                          {preco.valor}
                          {preco.sufixo}
                        </>
                      ) : (
                        <em>sob consulta</em>
                      )}
                    </td>
                    <td data-rotulo="Situação">
                      <Situacao situacao={situacaoImovel(i.status)} />
                    </td>
                    <td className="tabela__acoes">
                      <Link to={`/admin/imoveis/${i.id}/editar`} className="botao botao--secundario">
                        Editar
                      </Link>
                      <button type="button" className="botao botao--secundario" onClick={() => setExcluindo(i)}>
                        Excluir
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <Paginacao pagina={paginaAtual} totalPaginas={totalPaginas} onIr={irPara} />
        </>
      )}

      <Confirmacao
        aberto={Boolean(excluindo)}
        titulo="Excluir imóvel"
        rotuloConfirmar="Excluir"
        perigoso
        acao={() => excluirImovel(excluindo.id)}
        onFechar={() => setExcluindo(null)}
        onConcluido={() => {
          setAviso(`“${excluindo.titulo || `Imóvel ${excluindo.id}`}” foi excluído.`)
          setExcluindo(null)
          lista.recarregar()
        }}
      >
        {excluindo && (
          <>
            <p>
              Excluir <strong>{excluindo.titulo || 'Imóvel sem título'}</strong> (cód. {excluindo.id})?
            </p>
            <p>As fotos, os favoritos, as ofertas e os contratos deste imóvel também serão apagados. Não dá para desfazer.</p>
            {!estaDisponivel(excluindo) && (
              <p className="alerta alerta--atencao">
                Este imóvel está <strong>{situacaoImovel(excluindo.status).rotulo.toLowerCase()}</strong>: o histórico do negócio será
                perdido.
              </p>
            )}
          </>
        )}
      </Confirmacao>
    </>
  )
}
