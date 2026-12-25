import { VexFlow } from 'vexflow/core'
import academicoUrl from '../../assets/fonts/Academico.woff2'
import bravuraUrl from '../../assets/fonts/Bravura.woff2'

let loading: Promise<void> | null = null

/**
 * Carga las fuentes de VexFlow. Se usa `vexflow/core` con archivos propios
 * porque la entrada normal las lleva dentro como `data:` y la CSP
 * (`font-src 'self'`) las bloquea. Sin la fuente cargada, VexFlow mediría mal.
 */
export function loadMusicFont(): Promise<void> {
  loading ??= Promise.all(
    [
      new FontFace('Bravura', `url(${bravuraUrl})`, { display: 'block' }),
      new FontFace('Academico', `url(${academicoUrl})`, { display: 'block' })
    ].map(async (face) => {
      document.fonts.add(await face.load())
    })
  ).then(() => {
    VexFlow.setFonts('Bravura', 'Academico')
  })
  return loading
}
