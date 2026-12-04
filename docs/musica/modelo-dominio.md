# Revisión musical del modelo de dominio (ADR 0001, D3)

> Agente `musicologo`, para `arquitecto`. Revisa `Score → Staff → Measure → Voice → Event` con duraciones racionales y alturas MIDI + ortografía.
> Son **requisitos musicales y observaciones**, no un diseño cerrado: la forma final, la persistencia y el formato los decide `arquitecto`. El esbozo de tipos es solo ilustrativo.

## Veredicto

La estructura sirve para el MVP (dos voces, ligaduras, acordes) **con siete ajustes**. Los más importantes son el 2 (guardar la figura, no solo la duración racional) y el 4 (ligaduras por nota).

## Observaciones

### 1. Los atributos de compás son de la partitura, no del pentagrama
En piano, compás, armadura, tempo, barras y anacrusa son comunes a los dos pentagramas. Con `Staff → Measure`, cada pentagrama tendría su copia y podrían desincronizarse.
- **Requisito:** una lista global de compases con sus atributos (`timeSignature`, `key`, `tempo` si cambia, `pickup`) y, por pentagrama, el contenido de cada compás. Invariante: los dos pentagramas tienen el mismo número de compases.

### 2. La duración racional no basta: hay que guardar la figura
3/8 puede ser "negra con puntillo" o "corchea ⁀ negra"; 1/4 en un tresillo de negras es otra cosa que una negra. La partitura que ve y edita la autora es de **figuras**.
- **Requisito:** cada evento guarda su figura (`base`: redonda…fusa; `dots`: 0–2; `tuplet` opcional, por ejemplo `{actual: 3, normal: 2}`) y la duración racional se **deriva**. **`tuplet` es obligatorio en el modelo desde el MVP**: la autora ha decidido (2026-12-04) que los tresillos de un MusicXML importado se conservan aunque su edición sea F3. Hace falta guardarlos, dibujarlos, reproducirlos y exportarlos, y poder borrar o sustituir un grupo entero (ver [cuantizacion.md](cuantizacion.md), 10). Cada grupo de tresillo necesita un identificador de grupo para dibujar el corchete y para que la edición no deje grupos incompletos.
- Aritmética de posiciones y duraciones con **fracciones exactas** (numerador/denominador enteros), en unidades de redonda. Nada de coma flotante: sumas como 1/12 + 1/12 + 1/12 deben dar exactamente 1/4.

### 3. Voces: hasta dos por pentagrama, la 2 opcional
- **Requisitos:** voz 1 siempre presente; voz 2 presente solo en los compases que la usan. Cada voz presente **llena el compás exacto** (notas + silencios explícitos). Silencios con indicador `hidden` (se exporta como `print-object="no"`).
- Una función de normalización (rellenar huecos con silencios según [notacion-mvp.md](notacion-mvp.md), 2.3; eliminar una voz 2 que solo tiene silencios) se ejecuta tras cada edición. Es una regla musical que debería vivir en `shared/` junto a `toNotatedDurations`.

### 4. Ligaduras de prolongación por nota, no por evento
En un acorde puede ligarse solo una nota (melodía mantenida sobre un acorde que cambia).
- **Requisito:** `tieToNext: boolean` en cada **nota** del acorde. Validación: la nota siguiente de la misma voz (en este compás o en el primer evento del siguiente) contiene la misma altura; si no, la ligadura se elimina. Ligaduras entre voces, fuera del MVP.

### 5. Nota: altura, ortografía, velocidad, identidad
- `midi` (0–127) **y** `spelling` (`step` do–si, `alter` −2…+2, `octave`) guardados, más `spellingLocked` cuando la autora la cambia a mano ([ortografia.md](ortografia.md), regla 0). La ortografía se guarda (no solo se calcula) porque el MusicXML la necesita y la autora puede fijarla.
- `velocity` opcional: para reproducir con la dinámica tocada y exportar MIDI fiel (H-060 CA3).
- **Identificador estable** por nota y por evento: selección, deshacer, borradores y sugerencias de IA que apuntan a notas concretas (F3).
- Marca `grace` en la nota: en el MVP los adornos tocados se escriben como notas normales (decisión de la autora), pero el cuantizador los marca para poder ofrecer "convertir en acciaccatura" en la F3.
- Flags para fases futuras, opcionales desde ya para evitar migraciones: `graceNotes` (adornos antes de un evento, F3), `arpeggiated` (el cuantizador ya lo detecta), `articulations`, `accidentalDisplay` (`auto` | `force` | `cautionary` | `hide`).

### 6. Elementos que no son de una voz
- Pedal (F3): del pentagrama de MI, `{measure, offset, type}` ([pedal.md](pedal.md)). La autora quiere ver solo la indicación "Con pedal" por tramos; los tramos se **derivan** de estos eventos, pero conviene guardar los eventos exactos para la reproducción.
- Cifrado americano (F3): de la partitura, `{measure, offset, symbol}`.
- Dinámicas (F3): del pentagrama.
- Anacrusa: atributo del primer compás (`pickup` con su duración real) → MusicXML `implicit="yes"`.
- Agrupación del compás para compases irregulares (5/4 = 3+2, 7/8 = 2+2+3): atributo opcional del compás.
- Tempo: BPM **y unidad de pulso** (negra o negra con puntillo; en 6/8 el tempo se da en negras con puntillo).
- Tonalidad: `{tonic, mode}`, no solo el número de alteraciones (el modo cambia el deletreo).

### 7. Toma en crudo y borradores
**Toma** (se conserva siempre, H-043 CA5):
- Todos los mensajes MIDI tal como llegaron, con marca de tiempo en ms relativa al inicio de la toma: note on/off con velocidad, **CC64** y demás CC, canal. (Sin Active Sensing ni reloj.)
- Contexto: origen (`metronome` | `free` | `import`), dispositivo, fecha, y si hubo metrónomo: tempo, compás, instante del primer tiempo, compás de destino.
- **Parámetros de cuantización usados** ([cuantizacion.md](cuantizacion.md), 2), para repetir la conversión y explicar el resultado.
- Tamaño orientativo: 8 compases densos ≈ 300–800 notas ≈ 1–3 k mensajes. Una canción entera tocada, del orden de 10–20 k. **[arquitecto]** Formato de almacenamiento (tuplas compactas, SMF en binario, etc.).

**Borrador:** rango de compases + contenido con **la misma estructura** que la partitura para ese rango (dos pentagramas × compases × voces) + referencia a la toma y a los parámetros. Así la vista previa es un intercambio de contenido y "Aceptar" es reemplazar el rango.
- Re-cuantizar una toma ya aceptada y editada **no** debe sobrescribir las correcciones: genera un **borrador nuevo**.
- Opcional, útil: `sourceRef` en cada nota (`takeId` + índice del mensaje) para resaltar en el piano roll qué nota de la toma generó cada nota escrita.

## Esbozo ilustrativo (no normativo)

```ts
type Fraction = { n: number; d: number };           // en redondas
type NotatedDuration = { base: 1|2|4|8|16|32|64; dots: 0|1|2; tuplet?: { actual: number; normal: number; groupId: string } };
type Spelling = { step: 'C'|'D'|'E'|'F'|'G'|'A'|'B'; alter: -2|-1|0|1|2; octave: number };
type Note = { id: string; midi: number; spelling: Spelling; spellingLocked?: boolean; grace?: boolean;
              tieToNext?: boolean; velocity?: number; sourceRef?: { takeId: string; index: number } };
type Event =
  | { id: string; kind: 'chord'; duration: NotatedDuration; notes: Note[]; arpeggiated?: boolean }
  | { id: string; kind: 'rest'; duration: NotatedDuration; hidden?: boolean };
type MeasureAttrs = { timeSignature: { num: number; den: number; grouping?: number[] };
                      key: { tonic: string; mode: 'major'|'minor' };
                      tempo?: { bpm: number; beatUnit: NotatedDuration }; pickup?: Fraction };
type StaffMeasure = { voices: [Event[], Event[] | null] };
type Score = { measures: MeasureAttrs[]; staves: { rh: StaffMeasure[]; lh: StaffMeasure[] } };
```

## Funciones de dominio puras que la música necesita en `shared/`

Para que el cuantizador, el editor y la importación usen las mismas reglas:
- `toNotatedDurations(position, duration, timeSignature, kind)` — [notacion-mvp.md](notacion-mvp.md), 2.
- `normalizeVoice(events, measureLength)` — rellenar silencios, fusionar, validar.
- `spellPitch(midi, key, context)` y `accidentalsToDisplay(staffMeasure, key)` — [ortografia.md](ortografia.md).
- `quantizeTake(take, params) → { score fragment, flags }` — [cuantizacion.md](cuantizacion.md).
- `assignHands(notes, params)` y `separateVoices(staffNotes)` — [manos-y-voces.md](manos-y-voces.md).
- `toPlaybackNotes(score)` — une ligaduras y funde notas compartidas entre voces (misma mano, altura y ataque → una nota).

**[arquitecto]** Dónde viven (`shared/` o `renderer/`) y si la cuantización corre en un *worker*: decisión suya. Musicalmente solo importa que sean **deterministas** y testeables con el banco de pruebas.

## Preguntas para `arquitecto`

1. ¿Atributos de compás globales (observación 1)?
2. ¿Figura guardada además de (o en lugar de) la duración racional? (`tuplet` desde el MVP ya no es pregunta: lo exige la decisión de la autora de conservar los tresillos importados.)
3. ¿Anacrusa como compás incompleto?
4. Formato y tamaño de la toma en crudo; ¿se guarda también el MIDI asociado a las tomas de audio de la F2 con el mismo formato?
5. ¿Se puede medir o compensar la latencia de salida del clic del metrónomo ([cuantizacion.md](cuantizacion.md), 4)?
6. ¿Coste de la vista previa en vivo de Ajustar pulso (~50 ms por recálculo)?
7. *Spike* de VexFlow: incluir dos voces con cabeza compartida, silencios desplazados por voz, ligaduras por nota en acordes y una ligadura que cruza la barra.
8. Exportar MIDI: ¿una pista por mano (H-060 CA3) fundiendo las notas compartidas entre voces?
