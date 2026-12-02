import { useEffect, useRef, useState } from 'react'
import { separarFotosValidas } from '../../utils/fotos.js'

let proximaChave = 1

/**
 * Fotos escolhidas no cadastro de um imóvel novo, antes de ele existir no banco.
 * Ficam só no navegador (com prévia) e são enviadas pelo formulário logo depois do POST /imoveis.
 * A primeira da lista é a capa: o backend marca como capa a primeira foto que recebe.
 *
 * `fotos` = [{ chave, arquivo, previa }]; `onMudar(novaLista)` troca a lista inteira.
 */
export default function FotosPendentes({ fotos, onMudar, desabilitado }) {
  const entrada = useRef(null)
  const [erros, setErros] = useState([])

  // libera as prévias (object URLs) quando o formulário sai da tela
  const atuais = useRef(fotos)
  useEffect(() => {
    atuais.current = fotos
  }, [fotos])
  useEffect(() => () => atuais.current.forEach((f) => URL.revokeObjectURL(f.previa)), [])

  function escolher(evento) {
    const { validos, erros: invalidos } = separarFotosValidas(evento.target.files)
    evento.target.value = '' // permite escolher o mesmo arquivo de novo
    setErros(invalidos)
    if (validos.length === 0) return
    const novas = validos.map((arquivo) => ({ chave: proximaChave++, arquivo, previa: URL.createObjectURL(arquivo) }))
    onMudar([...fotos, ...novas])
  }

  function remover(foto) {
    URL.revokeObjectURL(foto.previa)
    onMudar(fotos.filter((f) => f.chave !== foto.chave))
  }

  function tornarCapa(foto) {
    onMudar([foto, ...fotos.filter((f) => f.chave !== foto.chave)])
  }

  return (
    <fieldset className="grupo-campos fotos-admin">
      <legend>Fotos {fotos.length > 0 && `(${fotos.length})`}</legend>

      <div className="fotos-admin__enviar">
        <input
          ref={entrada}
          id="fotos-pendentes"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={escolher}
          disabled={desabilitado}
        />
        <button type="button" className="botao botao--destaque" onClick={() => entrada.current?.click()} disabled={desabilitado}>
          + Escolher fotos
        </button>
        <p className="dica">
          JPG, PNG ou WebP, até 10 MB cada. As fotos são enviadas quando você clicar em “Cadastrar imóvel”. A marcada com ★ vira a capa.
        </p>
      </div>

      {erros.length > 0 && (
        <div className="alerta alerta--erro" role="alert">
          {erros.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}

      {fotos.length === 0 ? (
        <p className="widget__vazio">Nenhuma foto escolhida (dá para adicionar depois, na edição).</p>
      ) : (
        <ul className="fotos-admin__grade">
          {fotos.map((foto, i) => (
            <li key={foto.chave} className={`fotos-admin__item ${i === 0 ? 'fotos-admin__item--capa' : ''}`}>
              <span className="fotos-admin__foto">
                <img src={foto.previa} alt={`Foto ${i + 1}: ${foto.arquivo.name}`} />
              </span>
              {i === 0 && <span className="fotos-admin__selo">★ capa</span>}
              <span className="fotos-admin__nome" title={foto.arquivo.name}>
                {foto.arquivo.name}
              </span>
              <div className="fotos-admin__acoes">
                {i > 0 && (
                  <button type="button" className="botao botao--secundario" onClick={() => tornarCapa(foto)} disabled={desabilitado}>
                    Usar como capa
                  </button>
                )}
                <button type="button" className="botao botao--secundario" onClick={() => remover(foto)} disabled={desabilitado}>
                  Remover
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
