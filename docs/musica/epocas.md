# "Época musical" para Descubrir

> Agente `musicologo`. Fase F4 (P8, H-503). Versión breve. Responde a la pregunta 8 de `producto`.

## Recomendación: las dos cosas, como filtros separados

1. **Década** (automática y fiable): se deriva del año de la primera publicación (MusicBrainz, `first-release-date`). Valores: 1950s … 2020s, más "Anterior a 1950".
2. **Estilo de época** (curado): una lista cerrada de 20–30 movimientos o escenas, porque "los 80" no dicen lo mismo que "synth-pop de los 80" o "Movida madrileña". Una canción puede tener varios.

No conviene mezclarlos en un solo filtro: la década es un dato y el movimiento es una interpretación (con procedencia "IA, por verificar").

## Lista inicial de estilos de época (propuesta, editable)

| Grupo | Valores |
|---|---|
| Antes del rock | Great American Songbook / estándares de jazz · Canción melódica y bolero · Musicales clásicos (Broadway) |
| 50–60 | Rock and roll · Motown y soul · Invasión británica · Canción de autor y folk · Bossa nova |
| 70 | Rock clásico · Cantautores al piano (Elton John, Billy Joel, Carole King) · Disco y funk · Balada romántica |
| 80 | Synth-pop y new wave · Pop de estadio y power ballad · Movida madrileña · Pop latino |
| 90 | Britpop y rock alternativo · Grunge · R&B y neo-soul · Pop adolescente |
| 2000–hoy | Indie · Pop electrónico · Pop urbano y reguetón · Pop de cantautor (Adele, Ed Sheeran) |
| Transversales | Bandas sonoras de cine · Videojuegos · Anime · Musicales modernos · Pop español actual |

Los "transversales" son importantes para covers a piano (bandas sonoras y videojuegos son un repertorio clásico de pianistas de covers).

## Asignación

- **Reglas:** década desde el año; mapa estático de etiquetas de género de MusicBrainz/Wikidata a la lista anterior cuando la correspondencia es directa ("synth-pop" → Synth-pop y new wave).
- **LLM (modelo barato):** clasificar en 1–2 estilos de la lista cerrada a partir de artista, título, año y etiquetas, con `confidence`. Nunca inventar estilos fuera de la lista.
- **[arquitecto]** La viabilidad depende de qué etiquetas devuelvan las fuentes (pregunta abierta en `vision.md`).
- La autora valida la lista inicial tal cual (2026-12-04). Se revisará con el uso.
