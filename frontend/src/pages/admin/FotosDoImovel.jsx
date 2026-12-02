import { useRef, useState } from 'react'
import Confirmacao from '../../components/Confirmacao.jsx'
import { Carregando, MensagemErro } from '../../components/Feedback.jsx'
import { useDados } from '../../hooks/useDados.js'
import { mensagemDeErro, urlDoBackend } from '../../services/api.js'
import { definirFotoCapa, enviarFoto, excluirFoto, listarFotosDoImovel } from '../../services/imoveisService.js'

/** Mesmo limite do backend (spring.servlet.multipart.max-file-size=10MB). */
const TAMANHO_MAXIMO = 10 * 1024 * 1024

/** Fotos do imóvel no admin: enviar várias de uma vez, escolher a capa e excluir. */
export default function FotosDoImovel({ imovelId }) {
  const fotos = useDados(({ signal }) => listarFotosDoImovel(imovelId, { signal }), [imovelId])
  const entrada = useRef(null)
  const [envio, setEnvio] = useState(null) // { atual, total } enquanto envia
  const [mensagens, setMensagens] = useState({ ok: null, erros: [] })
  const [ocupada, setOcupada] = useState(null) // id da foto virando capa
  const [excluindo, setExcluindo] = useState(null)

  async function enviar(evento) {
    const arquivos = [...evento.target.files]
    evento.target.value = '' // permite escolher o mesmo arquivo de novo
    if (arquivos.length === 0) return

    const erros = []
    const validos = arquivos.filter((a) => {
      if (!a.type.startsWith('image/')) {
        erros.push(`${a.name}: não é uma imagem.`)
        return false
      }
      if (a.size > TAMANHO_MAXIMO) {
        erros.push(`${a.name}: maior que 10 MB.`)
        return false
      }
      return true
    })

    let enviadas = 0
    for (const [i, arquivo] of validos.entries()) {
      setEnvio({ atual: i + 1, total: validos.length })
      try {
        await enviarFoto(imovelId, arquivo)
        enviadas += 1
      } catch (error) {
        erros.push(`${arquivo.name}: ${mensagemDeErro(error, 'falha no envio.')}`)
      }
    }
    setEnvio(null)
    setMensagens({
      ok: enviadas > 0 ? (enviadas === 1 ? '1 foto enviada.' : `${enviadas} fotos enviadas.`) : null,
      erros,
    })
    if (enviadas > 0) fotos.recarregar()
  }

  async function tornarCapa(foto) {
    setOcupada(foto.id)
    try {
      await definirFotoCapa(foto.id)
      setMensagens({ ok: 'Capa alterada. É ela que aparece na vitrine.', erros: [] })
      fotos.recarregar()
    } catch (error) {
      setMensagens({ ok: null, erros: [mensagemDeErro(error, 'Não foi possível trocar a capa.')] })
    } finally {
      setOcupada(null)
    }
  }

  const lista = fotos.dados ?? []
  const temCapa = lista.some((f) => f.capa)

  return (
    <fieldset className="grupo-campos fotos-admin">
      <legend>Fotos {fotos.status === 'ok' && `(${lista.length})`}</legend>

      <div className="fotos-admin__enviar">
        <input
          ref={entrada}
          id="fotos-arquivos"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={enviar}
          disabled={Boolean(envio)}
        />
        <button type="button" className="botao botao--destaque" onClick={() => entrada.current?.click()} disabled={Boolean(envio)}>
          {envio ? `Enviando ${envio.atual} de ${envio.total}…` : '+ Adicionar fotos'}
        </button>
        <p className="dica">JPG, PNG ou WebP, até 10 MB cada. Dá para escolher várias de uma vez. A primeira enviada vira a capa.</p>
      </div>

      {mensagens.ok && (
        <p className="alerta alerta--info" role="status">
          {mensagens.ok}
        </p>
      )}
      {mensagens.erros.length > 0 && (
        <div className="alerta alerta--erro" role="alert">
          {mensagens.erros.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}

      {fotos.status === 'carregando' && <Carregando texto="Carregando fotos…" />}
      {fotos.status === 'erro' && <MensagemErro mensagem={fotos.erro} onTentarNovamente={fotos.recarregar} />}
      {fotos.status === 'ok' && lista.length === 0 && <p className="widget__vazio">Este imóvel ainda não tem fotos.</p>}
      {fotos.status === 'ok' && lista.length > 0 && (
        <ul className={`fotos-admin__grade ${fotos.atualizando ? 'posts--atualizando' : ''}`}>
          {lista.map((foto, i) => {
            const capa = foto.capa || (!temCapa && i === 0)
            return (
              <li key={foto.id} className={`fotos-admin__item ${capa ? 'fotos-admin__item--capa' : ''}`}>
                <a href={urlDoBackend(foto.url)} target="_blank" rel="noreferrer" className="fotos-admin__foto">
                  <img src={urlDoBackend(foto.url)} alt={`Foto ${i + 1}`} loading="lazy" />
                </a>
                {capa && <span className="fotos-admin__selo">★ capa</span>}
                <div className="fotos-admin__acoes">
                  {!foto.capa && (
                    <button type="button" className="botao botao--secundario" onClick={() => tornarCapa(foto)} disabled={ocupada != null}>
                      {ocupada === foto.id ? 'Aguarde…' : 'Usar como capa'}
                    </button>
                  )}
                  <button type="button" className="botao botao--secundario" onClick={() => setExcluindo({ ...foto, numero: i + 1 })}>
                    Excluir
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Confirmacao
        aberto={Boolean(excluindo)}
        titulo="Excluir foto"
        rotuloConfirmar="Excluir"
        perigoso
        acao={() => excluirFoto(excluindo.id)}
        onFechar={() => setExcluindo(null)}
        onConcluido={() => {
          setMensagens({ ok: 'Foto excluída.', erros: [] })
          setExcluindo(null)
          fotos.recarregar()
        }}
      >
        {excluindo && (
          <>
            <img className="fotos-admin__previa" src={urlDoBackend(excluindo.url)} alt={`Foto ${excluindo.numero}`} />
            <p>Excluir esta foto? O arquivo também é apagado do servidor.</p>
            {excluindo.capa && <p className="dica">Ela é a capa: depois de excluir, a primeira da lista passa a aparecer na vitrine (dá para trocar).</p>}
          </>
        )}
      </Confirmacao>
    </fieldset>
  )
}
