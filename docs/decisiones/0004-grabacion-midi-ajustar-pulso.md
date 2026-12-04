# 0004 — Grabación MIDI, Ajustar pulso y re-cuantización sin perder ediciones
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación)

> Documento del agente `arquitecto`. Concreta la grabación del MVP parte 2 (H-043, H-044, H-045, H-052) sobre el modelo de la ADR 0002 y el render de la ADR 0003.
> Los **algoritmos** musicales (cuantización, reparto de manos, separación de voces, notación de duraciones, ortografía) son del `musicologo` y están especificados en `docs/musica/` (revisados para esta ADR). Esta ADR fija **dónde** se ejecutan, con qué datos y con qué interfaz.
> APIs comprobadas el 2026-12-04: `AudioContext.getOutputTimestamp()` (Chrome 57+) y `AudioContext.outputLatency` (Chrome 102+, MDN/web.dev).

---

## Contexto

- **Con metrónomo:** pre-conteo, grabación desde el compás del cursor y la partitura se completa **compás a compás** (H-043).
- **Libre:** sin metrónomo, solo cascada; al parar, modo **Ajustar pulso** con tempo, compás e inicio (H-044, H-045). Sin mapa de tempo.
- **Regla de borradores:** si todos los compases del rango están vacíos, se escribe directamente; si alguno tiene notas, la toma entera es un borrador (H-052).
- `producto` pregunta cómo **re-cuantizar la toma sin perder las ediciones manuales**.

Dos relojes distintos en el renderer:
- **Web MIDI** entrega cada mensaje con `event.timeStamp` en el reloj de `performance.now()` (milisegundos, alta resolución).
- **Tone.js / Web Audio** programa el metrónomo en el reloj de `AudioContext.currentTime` (segundos). Además, lo que se programa para el instante *t* **se oye** algo más tarde: `outputLatency` (el retraso del sistema de audio de Windows hasta los altavoces).

**Para la autora:** la pianista toca alineada con el clic que **oye**, no con el que se programa. Si no se compensa ese retraso, todas las notas parecerán ligeramente tarde respecto al pulso y la cuantización empeorará. `getOutputTimestamp()` da una pareja (tiempo de audio, tiempo de `performance.now()`) para traducir de un reloj a otro.

## Opciones consideradas

### 1. Re-cuantizar sin perder ediciones manuales

| | **A. Re-cuantizar genera un borrador nuevo** | B. Repetir las ediciones manuales sobre el nuevo resultado | C. Vincular cada nota a su evento de la toma y fusionar |
|---|---|---|---|
| Cómo | La toma está guardada intacta (ADR 0002). "Ajustar pulso de nuevo" sobre una toma vuelve a ejecutar la conversión con otros parámetros y, como los compases ya tienen notas, el resultado **es un borrador**. La autora compara con la vista previa y elige. | Guardar las ediciones como operaciones y reaplicarlas. | Cada nota guarda el id del evento de origen; al re-cuantizar se conservan las notas editadas y se recalculan las demás. |
| Pierde ediciones | **Nunca**: la partitura no cambia hasta aceptar, y aceptar se puede deshacer. | Si las notas cambian de sitio, las operaciones ya no encajan (resultado imprevisible). | Casos ambiguos (nota editada que ahora cae en otro compás, voces reasignadas). |
| Coste | **Casi nulo**: reutiliza borradores (H-052) y Ajustar pulso (H-045). | Alto y frágil. | Alto. |
| Lo que no da | Mezclar en un mismo compás lo editado a mano con lo re-cuantizado (eso sería "aceptar una parte", F3). | — | — |

**Elegida: A.** Es coherente con el principio 5 de `mvp.md` ("nunca se pierde lo tocado ni lo escrito").

### 2. Partitura en directo durante la grabación con metrónomo

| | **A. La toma en curso es un "borrador vivo" que se muestra con la vista previa de la ADR 0003; al parar se decide** | B. Escribir cada compás en el documento según termina |
|---|---|---|
| Regla de borradores | Se aplica **al parar**, sobre el rango completo. Si todo estaba vacío, se escribe en el documento en **un solo paso de deshacer**; si no, queda como borrador. | Si a mitad de la toma aparece un compás con notas, habría que deshacer lo ya escrito. |
| Deshacer | Una grabación = un paso. | Un paso por compás o una transacción larga abierta. |
| Reutilización | Misma función `composeView` (opción `liveTake`) que la vista previa de borradores. | — |

**Elegida: A.**

### 3. Dónde se ejecuta la conversión toma → partitura

| | **A. En el renderer, funciones puras de `src/shared/music/`** | B. En el proceso principal |
|---|---|---|
| Directo (compás a compás) | Sin IPC, sin latencia. | Ida y vuelta por IPC en cada compás. |
| Importar MIDI (ADR 0005) | Las mismas funciones se pueden llamar desde `main` porque son puras. | — |
| Coste de CPU | Cuantizar un compás o una toma entera es del orden de milisegundos. No hace falta un *worker*. | — |

**Elegida: A.**

## Decisión

### D1. Captura (renderer, `front`)

- Web MIDI con el permiso `midi` concedido por `back` en `session.setPermissionRequestHandler` (ADR 0001). Entrada elegida en Ajustes (P7).
- Cada mensaje se convierte a `RawMidiEvent` (ADR 0002, D3) con `t = event.timeStamp - takeStartPerf`. Se registran note on/off y los CC 64, 66 y 67 (pedales).
- La toma se envía a `back` en trozos cada ~2 s (`takes.append`) y se cierra al parar (`takes.complete`).
- La cascada se alimenta del mismo flujo a través de `hotState` (ADR 0003, D4).

### D2. Grabación con metrónomo: alineación de relojes

1. Al pulsar Grabar, se programa en Tone.js el pre-conteo y el clic a partir del instante de audio `T0audio`.
2. Con `audioContext.getOutputTimestamp()` se obtiene la correspondencia `{contextTime, performanceTime}` y se calcula `T0perf` (el `performance.now()` en el que **sonará** el primer tiempo del pre-conteo), sumando `outputLatency` (y `baseLatency`).
3. Se guarda en `midi_takes.grid_hint`: `{ tempo, timeSignature, firstDownbeatMs, startMeasureId, countInBars }`, donde `firstDownbeatMs` es el instante (en el reloj de la toma) en que se **oye** el primer tiempo del primer compás grabado.
4. **Compensación de latencia, en tres capas** (respuesta a `cuantizacion.md`, sección 4):
   - **Fija, automática:** sí se puede conocer la latencia de salida del clic: `AudioContext.outputLatency` (Chrome 102+) más `baseLatency`, traducidas con `getOutputTimestamp()`. Se aplica siempre al calcular `firstDownbeatMs`. Es una estimación del sistema: con altavoces o auriculares **con cable** (el caso de la autora) suele ser buena; con Bluetooth no.
   - **Calibración única en Ajustes** (P7, sección Metrónomo), **opcional** dado que la autora usa auriculares con cable: "Toca 8 veces con el clic". Se guarda la mediana del desvío como `metronome.calibrationMs` y se suma a la anterior. Recoge lo que el sistema no informa y el hábito de adelantarse.
   - **Por toma, automática:** la corrección de la mediana del `musicologo` (ataques a menos de 1/4 de pulso, si |mediana| > 10 ms, limitada a ±120 ms) dentro de `quantizeTake`.
   - `latency_comp_ms` guarda la suma de las dos primeras; `QuantizeParams.latencyCompensationMs`, la total.
5. **En directo:** cuando el reloj pasa el final de un compás más el margen del `musicologo` (una unidad de rejilla + 100 ms), se convierte ese compás y se actualiza la vista previa. Las notas que siguen sonando en la barra se dibujan provisionalmente y se completan con ligadura cuando llega su note off.
6. **Al parar:** se convierte **la toma entera** de nuevo (resultado definitivo, puede corregir lo provisional) y se aplica la regla de borradores (D4).

### D3. Grabación libre y Ajustar pulso

- Al parar, el modo pasa a **Ajustar pulso** (P4): piano roll de la toma con la rejilla de tiempos encima y vista previa de la partitura (con `composeView`, opción `liveTake`).
- Parámetros que edita la autora (H-045 CA2): **tempo** (bpm), **compás** e **inicio** (`firstDownbeatMs`, arrastrando la rejilla, que se imanta a los ataques cercanos, o haciendo clic en la nota que es el primer tiempo).
- **Dos anclas (entra en M2, decisión de la autora):** además del inicio, la autora puede marcar "esta nota es el tiempo 1 del compás N". El tempo se **calcula** (`cuantizacion.md` 5.1): `tempo = (N − 1) · pulsosPorCompás · 60000 / (t_N − t_1)`. Sigue siendo un único tempo (no es un mapa de tempo). Mover cualquiera de las dos anclas recalcula tempo y vista previa; escribir el tempo a mano quita la segunda ancla.
- **"Seguir mi pulso" (`followTempo`) entra en M2, activado por defecto en grabación libre** (decisión de la autora): seguidor interno de fase y periodo del `musicologo` (`cuantizacion.md` 5.2). La vista previa dibuja la rejilla ya deformada sobre el piano roll; un interruptor lo desactiva. Con metrónomo sigue desactivado por defecto.
- Estimación automática de tempo: deseable, fuera del alcance comprometido de M2.
- **Sugerir 12/8:** si `quantizeTake` devuelve el *flag* "posible tresillo" en casi todos los pulsos (umbral del `musicologo`), Ajustar pulso muestra la sugerencia "Parece un 12/8 (o 6/8): ¿cambiar el compás?" con un botón que cambia el compás y el tempo equivalente (pulso de negra con puntillo). Solo es una sugerencia; nunca cambia nada sola.
- Confirmar → mismo final que con metrónomo (D4). Destino: el compás del cursor cuando se empezó a grabar.
- **Compás** (`cuantizacion.md` 9.4): si los compases de destino están vacíos o son el final de la partitura, el compás elegido se aplica desde el destino (cambio de compás normal, en el mismo paso de deshacer). Si la toma va a ser un borrador sobre compases con notas, se usa el compás de la partitura y el selector aparece bloqueado con una explicación.
- **Tempo:** misma regla: si el destino está vacío, el tempo elegido se escribe en el compás de destino; si es borrador, el tempo de la partitura **no** cambia (confirmado por la autora: la notación está en tiempos; el tempo solo afecta a la reproducción).
- **Presupuesto de la vista previa** (`cuantizacion.md` 5.3): recálculo ≤ **50 ms** para una toma de 32 compases (`quantizeTake` + maquetación y dibujo de los sistemas visibles). Estimación: la tubería sobre unos miles de notas es del orden de pocos ms a decenas de ms (la búsqueda en haz del reparto de manos es lo más caro) y redibujar 2–4 sistemas, decenas de ms; cabe, pero **justo**. Medidas: recalcular como mucho una vez por fotograma mientras se arrastra (`requestAnimationFrame`); test de rendimiento con una toma de 32 compases del banco de pruebas. Si se supera: primero, durante el arrastre solo se actualiza la rejilla sobre el piano roll y la partitura se recalcula al soltar; segundo, mover `quantizeTake` a un Web Worker (es pura, así que el cambio es pequeño).

### D4. De toma a partitura (contrato con el `musicologo`)

Funciones puras en `src/shared/music/` (implementa `front`, diseña el `musicologo`):

```ts
export interface QuantizeParams {            // cuantizacion.md, sección 2
  tempo: number;                  // pulsos por minuto (negra en 4/4, negra con puntillo en 6/8)
  timeSignature: TimeSignature;
  firstDownbeatMs: number;        // en el reloj de la toma: el "inicio" de Ajustar pulso
  targetMeasureId: Id;            // compás de destino
  grid: 'eighth' | '16th' | '32nd';
  followTempo: boolean;           // activado por defecto en libre, desactivado con metrónomo
  secondAnchor?: { atMs: number; measureOffset: number }; // "esta nota es el tiempo 1 del compás N" (N relativo al destino); si existe, tempo se deriva
  swing: boolean;
  keepGraceNotes: boolean;        // TRUE por defecto en el MVP: los adornos salen como notas normales (decisión de la autora)
  latencyCompensationMs: number;
  filterGrazes: boolean;          // roces (3.2)
}

quantizeTake(take: RawMidiEvent[], params: QuantizeParams, context: MeasureContext[])
  : { measures: Array<Pick<Measure, 'staves'>>; pickup?: Fraction; affectsPreviousMeasure: boolean;
      flags: QuantizeFlag[] }        // p. ej. "posible tresillo" en un pulso (cuantizacion.md, 10)
```

`quantizeTake` sigue la tubería de 12 pasos de `cuantizacion.md` y llama internamente a `assignHands` (H-046; extensión máxima de mano `maxSpan` = **16 semitonos, una décima**, según la autora, configurable en Ajustes → Piano como `hands.maxSpan`), `separateVoices` (H-053 CA6), `toNotatedDurations`, `normalizeVoice` y `spellPitch`. Todas en `src/shared/music/` (ADR 0002, D6). Los `flags` se muestran en la vista previa. El resultado se usa como contenido de un borrador o se escribe en el documento:

- **Regla de borradores** (`applyTakeResult`, operación pura de `src/shared/domain/ops/`): el rango incluye el compás **anterior** al destino si hay ataques antes del inicio (`affectsPreviousMeasure`, `cuantizacion.md` 9.1); si el destino es el compás 0, esos ataques crean una **anacrusa**. Si todos los compases del rango están vacíos (solo silencios, sin voz 2) o no existen todavía (se añaden al final), se escriben; si alguno tiene notas, se crea un `Draft` con `label = "Toma N"`, `takeId` y `quantization = params`. En los dos casos, **un solo** `commit`.

### D5. Re-cuantizar ("Ajustar pulso de nuevo")

- Acción disponible sobre un **borrador** pendiente y sobre las **tomas** del arreglo mediante el menú **"Tomas de este arreglo"** (aprobado por la autora): número, fecha, modo (metrónomo/libre/importada) y rango de compases; elegir una abre Ajustar pulso.
- Abre Ajustar pulso con la toma y los parámetros previos (`draft.quantization` o `grid_hint`).
- Al confirmar:
  - si venía de un **borrador pendiente**, se **reemplaza** el contenido de ese borrador (operación con deshacer);
  - si venía de una **toma** ya aplicada, se crea **un borrador nuevo** sobre el mismo rango (los compases ya tienen notas). Las ediciones manuales siguen intactas en la partitura hasta que la autora acepte, y aceptar se puede deshacer.

### D6. Importar MIDI

Usa la misma tubería (`cuantizacion.md`, 11). Diferencia: un fichero MIDI ya trae **tiempos musicales** (ticks por negra; posición = ticks / (4·PPQ)). Si está alineado al pulso (≥ 95 % de ataques cerca de la rejilla), se usan sus posiciones directamente y solo se cuantizan los finales, sin pasar por Ajustar pulso. Si no lo está (grabado libre), se convierte a ms y se ofrece Ajustar pulso (H-024 CA4). Detalle en la ADR 0005.

## Consecuencias

**Positivas**
- Un único camino toma → partitura para metrónomo, libre, re-cuantizar e importar MIDI.
- Re-cuantizar no puede destruir trabajo: siempre es un borrador.
- La grabación en directo reutiliza el render de borradores, sin estados intermedios en el documento.

**Negativas / costes**
- No se pueden combinar en un compás lo editado a mano y lo re-cuantizado (es "aceptar una parte", F3).
- La compensación de latencia depende de lo que informe Chromium en Windows; por eso se completa con la calibración de Ajustes y la corrección por toma.

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| `outputLatency` poco fiable en Windows (WASAPI compartido) | Calibración "toca 8 veces con el clic" en P7 y corrección por mediana en cada toma; en el spike de MIDI, medir con una toma "toco con el clic" y comparar la desviación media. |
| Errores de marcas de tiempo de WinRT MIDI (ADR 0001) | Spike de MIDI del día 1 en el PC de la autora. |
| Calidad de la cuantización con rubato | Algoritmo del `musicologo`, re-cuantizar como borrador, corrección manual. |

## Respuestas de la autora (2026-12-04)

1. **Menú "Tomas de este arreglo"** para re-cuantizar: aprobado (D5).
2. **Tempo en Ajustar pulso:** si la toma acaba como borrador, el tempo del arreglo no cambia (D3).
3. **Metrónomo:** auriculares con cable. La compensación automática debería bastar; la calibración queda como opción (D2).
4. Respuestas dadas al `musicologo` que afectan a esta ADR: "Seguir mi pulso" activado por defecto y dos anclas en Ajustar pulso, en M2 (D3); adornos como notas normales (`keepGraceNotes = true`); extensión de mano de una décima (`maxSpan = 16`); sugerir 12/8 si casi todo son tresillos (D3).

No quedan preguntas abiertas para la autora en esta ADR.

## Dependencias del `musicologo`

Especificadas ya en `docs/musica/cuantizacion.md`, `manos-y-voces.md`, `notacion-mvp.md` y `ortografia.md`; esta ADR adopta sus parámetros, su tubería, su margen de compás terminado y su regla de compás de destino. Queda pendiente:
- El banco de pruebas (10–15 fragmentos grabados por la autora con su partitura correcta) para afinar umbrales y medir el presupuesto de 50 ms.
- Umbral de "casi todo son tresillos" para la sugerencia de 12/8, y ajuste de α/β de `followTempo` con el banco de pruebas.
