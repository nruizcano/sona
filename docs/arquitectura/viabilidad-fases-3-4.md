# Notas de viabilidad: vídeo MP4, Descubrir, PDF e importar PDF

> Documento del agente `arquitecto` (2026-12-04). **No son ADRs**: son estudios breves de viabilidad para funciones de las fases 3, 4 e investigación. Cuando llegue cada fase se escribirá la ADR correspondiente.
> Lo no comprobado en fuentes oficiales va marcado **[sin verificar]**.

---

## 1. Exportar vídeo MP4 con cascada y piano (F4, H-500)

**Viable. Esfuerzo orientativo: 2–3 semanas.**

- **Render de fotogramas:** el componente de cascada y piano de la ADR 0003 dibuja en Canvas 2D a partir de una lista de notas con tiempos. Para el vídeo se dibuja **fuera de tiempo real** en un `OffscreenCanvas` (fotograma *n* = instante *n*/30 s), así que no depende de la potencia del PC ni hay saltos. La partitura se puede añadir como imagen del SVG de VexFlow por sistema.
- **Fuentes (H-500):**
  - Toma de audio + su MIDI (ADR 0007): la cascada sale de `audio_takes.midi_events` desplazados por `midi_offset_ms`; el audio es el WAV.
  - Partitura con audio sintetizado: el audio se genera con Tone.js en un `OfflineAudioContext` (render más rápido que tiempo real) y la cascada sale del `ScoreTimeline`. Sirve también para H-501 (exportar audio sintetizado).
- **Codificación:** `mediabunny` (ya elegido en la ADR 0007 para MP3) escribe MP4 con vídeo H.264 y audio AAC usando **WebCodecs** (`VideoEncoder`, `AudioEncoder`) del renderer. Que el Chromium de Electron en Windows tenga codificador H.264 y AAC disponible **[sin verificar]**: se comprueba con `canEncode()` de Mediabunny. Alternativas si falta: VP9/Opus en WebM o MP4 con otros códecs, o `ffmpeg-static` (GPL-3.0, ~80 MB) como último recurso.
- **Riesgo principal:** disponibilidad de H.264/AAC en WebCodecs. Spike de 1 día al empezar la F4.

## 2. Descubrir por género, artista, año o época (F4, P8)

**Viable con limitaciones. Esfuerzo orientativo: 2–3 semanas, más el criterio de "época" del `musicologo`.**

- **MusicBrainz:** los géneros son etiquetas (*tags*) votadas por la comunidad, con una lista oficial de géneros. **No** se pueden recorrer grabaciones por género (*browse* no lo admite); hay que usar la **búsqueda** (sintaxis Lucene) con etiqueta y fecha de primer lanzamiento (nombres exactos de los campos **[sin verificar]**). Límite de **1 petición/s** y `User-Agent` obligatorio (ADR 0001). Cobertura de etiquetas desigual: buena en música popular conocida, pobre en el resto.
- **Wikidata (SPARQL):** permite consultas como "canciones del género X publicadas entre 1980 y 1989" con propiedades de género, fecha de publicación e intérprete. Es gratuita (CC0) y tiene un tiempo máximo por consulta (del orden de 60 s) y política de `User-Agent` **[límites exactos sin verificar en esta sesión]**. Mejor para "época" y listas amplias.
- **Propuesta:** Wikidata para generar listas por género y época, MusicBrainz para identificar y enlazar (MBID), caché agresiva en `api_cache` (días o semanas) y cola con límite de 1 petición/s. Opcional: Claude para sugerencias "basadas en mi librería" (con el control de gasto de la ADR 0006).
- **Tonalidad y tempo en los resultados:** solo si ya están en caché (GetSongBPM bajo demanda, no en masa, para respetar sus condiciones).
- **Dependencia:** la taxonomía de "época" del `musicologo` (`docs/musica/epocas.md`: década a partir del año + estilo de época asignado desde etiquetas). La década sale directamente de Wikidata/MusicBrainz; el estilo depende de la calidad de las etiquetas, que es desigual.

## 3. Exportar PDF paginado (F3, H-406)

**Viable. Esfuerzo orientativo: 1,5–2 semanas.**

- Reutiliza la maquetación de la ADR 0003, añadiendo un paso de **paginación** (sistemas por página según tamaño A4/Carta y márgenes, cabecera con título, artista y arreglo, número de página).
- Generación: una ventana oculta de Electron con las páginas en SVG y `webContents.printToPDF()` (Chromium). Vectorial, sin dependencias nuevas.
- Calidad tipográfica: correcta, inferior a MuseScore. Recordatorio de `mvp.md`: la maquetación imprimible "seria" sigue estando en MuseScore vía MusicXML.

## 4. Importar PDF (reconocimiento óptico de partituras, investigación)

**Viable solo como integración externa; calidad incierta. No recomendado antes de la F4.**

- **Audiveris** es la opción de código abierto más madura: exporta MusicXML, licencia **AGPL-3.0**, escrito en Java (necesita un entorno Java instalado). La última versión estable confirmada por fuentes secundarias es la 5.3.x; hay menciones a versiones posteriores **[sin verificar]**.
- Integración posible: la autora instala Audiveris; Sona lo llama por línea de comandos en modo *batch* y luego usa el **importador MusicXML** de la ADR 0005. Sona no incluiría código AGPL.
- La precisión en partituras de piano densas es limitada: siempre habrá que corregir a mano. Hay investigación reciente sobre OMR de piano de extremo a extremo, sin herramientas listas para usar **[sin verificar]**.
- Alternativa comercial: PhotoScore, SmartScore, o el importador de PDF de MuseScore (servicio en línea) y después importar el MusicXML en Sona.

---

## Fuentes

- Mediabunny, formatos y códecs: https://mediabunny.dev/guide/supported-formats-and-codecs
- MusicBrainz API: https://musicbrainz.org/doc/MusicBrainz_API · géneros: https://blog.musicbrainz.org/2018/11/02/musicbrainz-introducing-genres/
- Audiveris: https://github.com/Audiveris/audiveris · manual: https://audiveris.github.io/audiveris/_pages/handbook · https://en.wikipedia.org/wiki/Audiveris
- OMR de piano de extremo a extremo (arXiv 2403.13763): https://arxiv.org/abs/2403.13763v1
