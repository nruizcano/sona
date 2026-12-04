# Registro de decisiones (ADR)

Cada decisión importante se guarda como `NNNN-titulo-corto.md` con este formato:

```markdown
# NNNN — Título
Estado: propuesta | aceptada | sustituida por NNNN
Fecha: AAAA-MM-DD

## Contexto
## Opciones consideradas
## Decisión
## Consecuencias
```

| Nº | Decisión | Estado |
|----|----------|--------|
| [0001](0001-propuesta-stack.md) | Stack tecnológico: Electron + React/TS, VexFlow, Tone.js/Tonal, Claude API, SQLite/Drizzle, repo único en `B:\dev\sona` | aceptada |
| [0002](0002-modelo-dominio-persistencia.md) | Modelo de dominio y persistencia: canción ↔ arreglos, documento JSON "compás primero" con figuras y dos voces, tomas MIDI inmutables, borradores en el documento, procedencia por valor, deshacer con parches de Immer | aceptada |
| [0003](0003-editor-render-partitura.md) | Editor y render de partitura: maquetación propia sobre VexFlow con caché, dos voces, vista previa de borradores, cascada en Canvas 2D, spike S1 | aceptada |
| [0004](0004-grabacion-midi-ajustar-pulso.md) | Grabación MIDI y Ajustar pulso: relojes y latencia, toma en curso como borrador vivo, re-cuantizar siempre como borrador nuevo | aceptada |
| [0005](0005-importar-exportar-musicxml-midi.md) | Importar/exportar MusicXML (conversor propio con fast-xml-parser) y MIDI (@tonejs/midi); sin OSMD; pruebas de ida y vuelta | aceptada |
| [0006](0006-control-gasto-ia.md) | Control del gasto de IA: pasarela única, contabilidad local con `usage`, estimación previa, límite mensual en euros (tipo del BCE), saldo agotado como error tipado y coste por ficha | aceptada |
| [0007](0007-grabacion-audio-interpretacion.md) | Audio de la interpretación (F2): getUserMedia + AudioWorklet, WAV 24 bits en disco, MIDI sincronizado, MP3 con Mediabunny; spike del FP-30X | aceptada |

Notas de viabilidad (no son ADRs): [vídeo MP4, Descubrir, PDF e importar PDF](../arquitectura/viabilidad-fases-3-4.md).
