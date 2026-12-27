/**
 * Fuentes de datos de las canciones que hay que acreditar en Ajustes › Acerca
 * de (H-072; ADR 0001 D5). El nombre es una marca: no se traduce y por eso no
 * está en los catálogos. Para qué se usa cada una sí (`settings:about.sources.uses`).
 *
 * GetSongBPM exige un enlace **visible** a GetSongBPM.com (su nombre de marca
 * incluye el dominio). Wikipedia exige citar la licencia CC BY-SA.
 */
export const DATA_SOURCES = [
  { id: 'getSongBpm', name: 'GetSongBPM.com', url: 'https://getsongbpm.com' },
  { id: 'musicBrainz', name: 'MusicBrainz', url: 'https://musicbrainz.org' },
  { id: 'lrclib', name: 'LRCLIB', url: 'https://lrclib.net' },
  { id: 'wikipedia', name: 'Wikipedia', url: 'https://www.wikipedia.org' }
] as const satisfies readonly { id: string; name: string; url: `https://${string}` }[]

/** Licencia de Bravura y Academico, las fuentes de la partitura. */
export const FONT_LICENSE_URL = 'https://openfontlicense.org'

/** Licencia del piano que suena al reproducir (Salamander Grand Piano). */
export const PIANO_LICENSE_URL = 'https://creativecommons.org/licenses/by/3.0/'

/** Licencia de los textos de Wikipedia. */
export const WIKIPEDIA_LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/'
