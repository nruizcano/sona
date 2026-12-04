# Cifrado y sugerencias de IA (acordes, rearmonización, ornamentos)

> Agente `musicologo`. Fase F3 (H-400 a H-402). Versión breve; se ampliará antes de la F3. Responde a la pregunta 9 de `producto`.

## 1. Requisito previo: detectar los acordes de la partitura (reglas)

Sirve para el cifrado americano sobre el pentagrama (H-402), para dar contexto al LLM y para validar sus propuestas.

1. **Segmentar** en ventanas armónicas: por defecto, cada mitad de compás en 4/4 (cada compás en 3/4 y cada negra con puntillo en 6/8).
2. En cada ventana, sumar las clases de altura de las dos manos **ponderadas por duración**; la nota más grave que suena al principio de la ventana es el **bajo**.
3. Descartar notas de paso: notas de duración < 1/4 de la ventana que no están en tiempo fuerte.
4. `Chord.detect` de Tonal sobre las clases de altura que quedan. Si devuelve varios, preferir: (a) el que tiene el bajo como fundamental; (b) el más sencillo (triada antes que cuatríada, cuatríada antes que tensiones); (c) el diatónico en la tonalidad.
5. Si el bajo no es la fundamental → acorde con bajo (`C/E`).
6. **Fusionar** ventanas consecutivas con el mismo acorde. Si una ventana no da acorde, hereda el anterior.
7. El cifrado se deletrea con las reglas de [ortografia.md](ortografia.md).

Fiabilidad esperada: alta en acompañamientos en bloque o arpegio; media con melodía muy ornamentada (notas de paso largas). Siempre editable.

## 2. Reparto de trabajo

| El LLM decide | Las reglas deciden |
|---|---|
| Qué acordes (símbolo) y en qué compases | Que los símbolos sean válidos (Tonal) y su análisis en grados |
| Qué técnica de rearmonización y por qué | Las **notas concretas** del voicing (realizador) |
| Qué tipo de ornamento o relleno y dónde | Las notas del ornamento según su tipo, la escala y la mano |
| Qué patrón de acompañamiento por sección | La realización del patrón sobre los acordes |
| La explicación musical | Las comprobaciones de tocabilidad y de choques con la melodía |

Motivo: los LLM razonan bien en términos armónicos y de estilo, pero se equivocan con frecuencia al escribir notas exactas (octavas, enarmonías, duraciones que no suman el compás). Separar el *qué* del *cómo* hace las sugerencias fiables y validables.

## 3. Formato de una sugerencia (salida estructurada)

```json
{
  "kind": "reharmonization",          // chords | reharmonization | voicing | ornament | fill | accompaniment_pattern
  "range": { "fromMeasure": 9, "toMeasure": 12 },
  "boldness": "moderate",             // conservative | moderate | bold
  "technique": "secondary_dominant",  // ver lista 4
  "original": "| C . . . | Am . . . | F . . . | G . . . |",
  "proposed": "| C . . . | E7/G# . . . | Am . F . | Dm7 . G7 . |",
  "voicingStyle": "open_triads_rh_shell_lh", // pista para el realizador, opcional
  "explanation": "La dominante secundaria (E7) prepara el la menor y el bajo sube cromáticamente do–sol♯–la.",
  "melodyConflicts": []               // lo rellenan las reglas, no el LLM
}
```
- Cada petición devuelve **hasta 3 alternativas** con distinta `boldness`.
- Se presentan como **borradores** sobre el rango (mismo mecanismo que las tomas: vista previa, escuchar, aceptar, descartar).

## 4. Catálogo de técnicas (vocabulario cerrado para `technique`)

- **Armonía:** `diatonic_substitution` (vi por I, iii por I), `secondary_dominant` (V/x), `ii_v` (preparar con ii–V), `tritone_substitution` (♭II7 por V7), `modal_interchange` (♭VI, ♭VII, iv, ♭III), `passing_diminished` (♯i°7 entre I y ii), `pedal_point` (bajo pedal), `chromatic_bass_line`, `line_cliche` (línea cromática interior: Am–Am(maj7)–Am7–Am6), `sus_resolution` (sus4 → 3), `extensions` (añadir 7, 9, add9).
- **Ornamentos y rellenos:** `acciaccatura`, `mordent`, `trill`, `turn` (grupeto), `arpeggio_roll`, `glissando`, `pentatonic_fill`, `arpeggio_fill`, `scale_run`, `octave_doubling`, `thirds_sixths_doubling` (melodía en terceras o sextas).
- **Patrones de acompañamiento** (realizados por reglas): `block_chords`, `broken_8ths` (1–5–8–10), `alberti`, `ballad_arpeggio`, `pop_syncopated` (1–y2–y4), `stride`, `waltz`, `bossa`, `shuffle`.

## 5. Criterios que toda sugerencia debe cumplir (validados por reglas)

1. **Respetar la melodía:** no se cambian sus notas salvo que se pida. Cada nota de melodía en tiempo fuerte debe ser nota del acorde o **tensión disponible**; si no, se anota en `melodyConflicts`:
   - Conflictos típicos: 4.ª justa sobre un acorde mayor con tercera (fa sobre C), ♭9 sobre acordes que no son de dominante, 7.ª mayor en la melodía sobre acorde de séptima menor (si sobre C7).
2. **Tocabilidad:** cada mano ≤ `maxSpan` (la extensión de la autora: décima, 16 semitonos) y ≤ 5 notas; saltos de la MI razonables al tempo indicado.
3. **Límites graves de intervalo** (*low interval limits*, valores orientativos para la nota inferior del intervalo): 2.ª menor, mi3; 2.ª mayor, mi♭3; 3.ª menor, do3; 3.ª mayor, si♭2; 4.ª justa, la2; 5.ª justa, si♭1; la octava no tiene límite práctico. Por debajo suenan turbios.
4. **Conducción de voces:** el realizador elige la inversión con **menor movimiento total** de las voces interiores respecto al acorde anterior y conserva notas comunes.
5. **Estilo:** coherente con la sensación y la época de la ficha (una sustitución tritonal en una balada folk es "atrevida").
6. **Contexto mínimo que recibe el LLM:** tonalidad, compás, tempo, sensación, estructura de la ficha y, del rango pedido y de 2 compases alrededor, la **melodía** (alturas y duraciones), el **bajo** y los **acordes detectados** (sección 1). No hace falta enviar cada voicing. **[arquitecto]** El formato textual compacto para enviar la partitura (JSON reducido o tipo ABC) es suyo; aquí solo se fija el contenido.

## 6. Casos límite

- Sugerencia con un símbolo que Tonal no analiza → se descarta esa alternativa y se registra.
- Rango que cruza un cambio de tonalidad → se envía la tonalidad de cada compás.
- Melodía ausente (rango solo de acompañamiento) → se omite la comprobación 1.
- El LLM devuelve un número de pulsos que no cuadra con el compás → se rechaza (validación de la gramática de [ficha.md](ficha.md), 3.2).
