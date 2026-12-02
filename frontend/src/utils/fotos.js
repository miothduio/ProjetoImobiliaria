/** Mesmo limite do backend (spring.servlet.multipart.max-file-size=10MB). */
export const TAMANHO_MAXIMO_FOTO = 10 * 1024 * 1024

/** Separa os arquivos que podem ser enviados dos que não (com o motivo de cada um). */
export function separarFotosValidas(arquivos) {
  const erros = []
  const validos = [...arquivos].filter((a) => {
    if (!a.type.startsWith('image/')) {
      erros.push(`${a.name}: não é uma imagem.`)
      return false
    }
    if (a.size > TAMANHO_MAXIMO_FOTO) {
      erros.push(`${a.name}: maior que 10 MB.`)
      return false
    }
    return true
  })
  return { validos, erros }
}
