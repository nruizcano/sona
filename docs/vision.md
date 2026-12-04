# Sona — Visión del producto

> Documento vivo. Fuente de verdad compartida por todos los agentes del proyecto.

## Qué es

Aplicación de escritorio (Windows) que actúa como "mano derecha" para **arreglar covers a piano** y **aprender canciones**.

## Contexto

La autora arregla canciones a piano. Muchas de las pequeñas tareas del proceso se pueden facilitar o automatizar.

## Alcance a grandes rasgos

1. **Ficha de la canción** — al seleccionar una canción existente, la app muestra:
   - Tonalidad, tempo, acordes
   - Letra
   - Contexto: de qué trata, cómo la compusieron los artistas, curiosidades
2. **Editor de arreglos**
   - Teclado MIDI: conexión de pianos digitales
   - Grabación de lo que se toca y transcripción automática a partitura
   - Edición manual de la partitura
   - Sugerencias bajo demanda (acordes, rearmonizaciones, ornamentos…) basadas en la información de la canción
3. **Futuro**: composición original (canciones que no existen), aprendizaje guiado.

## Usuaria y plataforma

- Usuaria principal: la propia autora (desarrolladora web, pianista/arreglista).
- Plataforma: Windows, aplicación de escritorio.

## Preguntas abiertas

**Cerradas**
- [x] Stack tecnológico → ADR 0001 (aceptada)
- [x] Fuentes de datos para letra, acordes y contexto → ADR 0001, D5 (falta validarlas en la práctica)
- [x] Repos → un único repo `sona` en `B:\dev\sona` (ADR 0001, D8)
- [x] Pantallas y flujos → `docs/producto/pantallas.md`
- [x] Alcance del MVP → `docs/producto/mvp.md` (parte 1 "La ficha" y parte 2 "Tocar y que quede en partitura")
- [x] Ficha de canción → pantalla completa al crear y resumen en el panel lateral del espacio de trabajo
- [x] Transcripción en directo → piano roll (cascada que sube) en vivo + partitura de cada compás terminado
- [x] Metrónomo frente a libre → las dos en el MVP parte 2; la grabación libre se convierte en partitura con el paso "Ajustar pulso" y la corrección manual
- [x] Notación del MVP → dos pentagramas, notas simultáneas, silencios, ligaduras de prolongación, alteraciones y **dos voces por mano**; cifrado americano, tresillos, dinámicas, articulaciones y pedal en la fase 3; letra bajo las notas en la fase 4
- [x] Importar y exportar en la v1 → importar y exportar MusicXML y MIDI (MVP parte 2); WAV y MP3 de la interpretación en la fase 2; PDF en la fase 3; MP4 y audio sintetizado en la fase 4; importar PDF (OMR) en investigación
- [x] Librería → filtros (no pestañas), agrupada por canción; una importada pasa a ser arreglo al editarla
- [x] Varios arreglos por canción → sí; comparten la ficha; cada arreglo tiene su tonalidad, tempo y compás
- [x] Grabar sobre compases con notas → no se sobrescribe; la toma queda como **borrador** encima del compás (alcance mínimo en el MVP parte 2, ver `mvp.md`)
- [x] Grabación libre y Ajustar pulso → "Seguir mi pulso" activado por defecto (interno, no editable, con un tempo único en la partitura); Ajustar pulso con tempo, compás y dos anclas (el inicio y "esta nota es el tiempo 1 del compás N"); el mapa de tempo editable queda fuera
- [x] Detalles de notación del MVP → los adornos salen como notas normales (no se eliminan); con tresillos frecuentes se sugiere el compás compuesto (4/4 → 12/8, 2/4 → 6/8), nunca sin confirmar; los tresillos importados se dibujan, se reproducen y se exportan, y solo se borran o sustituyen como grupo; pedal (F3) solo como indicación "Con pedal"
- [x] Ficha → se añaden el ámbito de la melodía y la vista transportada a la tonalidad del arreglo (M1)
- [x] Reglas del editor → el historial de deshacer se borra al cerrar el arreglo; menú "Tomas de este arreglo" para volver a cuantizar (M2); limpieza de tomas en la F3; se exporta `.musicxml` por defecto; calibración del metrónomo en Ajustes
- [x] Grabación de audio del piano → fase 2 "Mi interpretación", antes que el chat de IA; grabación aparte (versión final), independiente de la partitura (registra su propio MIDI solo para el vídeo), varias tomas con elección, sin edición, WAV de 24 bits y MP3 de 320 kbps
- [x] Piano → Roland FP-30X por USB
- [x] Licencias → enlace a GetSongBPM en "Acerca de"; letras solo para uso personal
- [x] Descubrimiento por género, artista, año o época → navegador de sugerencias en la fase 4

- [x] Vídeo MP4 con audio real → cada toma de audio registra también su MIDI (solo para el vídeo); el vídeo usa la toma de audio con su MIDI o, si no hay toma de audio, la partitura con audio sintetizado
- [x] Control del gasto de IA → límite mensual opcional en euros (vacío al principio), contador y aviso antes de las acciones caras (0,05 USD o más); cuenta individual con recarga manual (H-073, ADR 0006). La cifra se propondrá con el coste real del MVP parte 1 y no bloquea el desarrollo

**Abiertas**
- [ ] **¿Dividir M2 en dos entregas?** La estimación del arquitecto es de ≈15–21,5 semanas a tiempo completo (las dos voces suman +1,5–2,5). Faltan las opciones de corte y la dedicación semanal de la autora (ver `docs/producto/historias.md`, "Preguntas pendientes") (autora)
- [x] ADRs 0002–0007 → aceptadas por la autora el 2026-12-04
- [ ] FP-30X: verificar en su PC que funciona como interfaz de audio USB y MIDI a la vez (*spike* de la F2, ADR 0007) (`arquitecto`)
- [ ] Uso del piano a la vez con otras apps (autora; no bloquea)

## Referencias

- Producto: `docs/producto/pantallas.md`, `docs/producto/mvp.md`, `docs/producto/historias.md`
- Decisiones técnicas: ADRs 0001–0007 (aceptadas) en `docs/decisiones/`
- Especificaciones musicales: `docs/musica/`
- Viabilidad de las fases 3 y 4: `docs/arquitectura/viabilidad-fases-3-4.md`
