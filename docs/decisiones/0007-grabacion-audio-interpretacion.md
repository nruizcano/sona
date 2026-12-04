# 0007 — Grabación del audio de la interpretación (fase 2)
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación)

> Documento del agente `arquitecto`. Cubre la fase 2 "Mi interpretación" (H-300 a H-303, P9) y prepara la F4 (vídeo, H-500).
> Fuentes consultadas el 2026-12-04: manual del Roland FP-30X (versión en inglés), páginas de soporte de Roland, reseñas y foros; documentación de Chrome sobre `getUserMedia`; MDN/web.dev sobre `outputLatency` y `getOutputTimestamp`; `npm view` de `mediabunny` 1.66.5 (MPL-2.0, 7,9 M/semana), `@mediabunny/mp3-encoder` 1.66.5 (MPL-2.0, basado en LAME), `@breezystack/lamejs` 1.2.7 (LGPL-3.0, 0,76 M/semana, sin versiones desde 2025-01), `ffmpeg-static` 5.3.0 (GPL-3.0), `wavefile` 11.0.0 (MIT, sin versiones desde 2022).

---

## Contexto

La autora quiere grabar el **sonido** de su Roland FP-30X por USB como "versión final" del arreglo, con varias tomas, sin edición, exportables a WAV y MP3. Durante cada toma de audio se registra **también el MIDI**, solo para el vídeo de la F4 (la cascada debe coincidir con lo que suena).

### Lo que se sabe del FP-30X (verificado y sin verificar)

| Punto | Estado |
|---|---|
| El puerto **USB Computer** (tipo B) transmite **datos de interpretación (MIDI) y señal de audio** con el ordenador | **Verificado** en el manual de Roland ("performance data and audio signals can be transferred…"). Roland indica que, para guardar la interpretación como audio, se graba en el ordenador con un DAW por ese puerto. |
| MIDI y audio por el **mismo cable** a la vez | Es un dispositivo USB compuesto (MIDI + audio); es lo habitual y lo que describen Roland y las reseñas. **La autora ya ha grabado el audio del FP-30X en REAPER**, conectado directamente al PC por USB: el audio por USB funciona en su PC. Falta comprobarlo **a la vez que el MIDI y desde Chromium** (spike S-A1). |
| Driver en Windows | Funciona en su PC (lo usa con REAPER); queda por anotar si es el driver genérico de Windows o el de Roland, porque REAPER puede usar ASIO o WASAPI y Chromium solo usa WASAPI. La página de descargas del FP-30X solo lista actualizaciones del sistema; no aparece un driver de audio específico. Otros productos Roland necesitan driver propio en Windows; algunas guías mencionan instalar "el driver de Roland" para el FP-30X. Hay informes de PCs con Windows 10 que no lo detectan y que se arreglan con un hub USB con alimentación. |
| Frecuencia de muestreo y profundidad por USB | **[Sin verificar]**. El grabador interno a memoria USB graba WAV 44,1 kHz/16 bits, pero eso no garantiza el formato del audio por USB. |
| "Input Volume" (función del piano) | Según el manual, ajusta el volumen del audio que **llega** al piano desde Bluetooth o USB (el sentido ordenador → piano), **no** el nivel de grabación. Si el volumen general del piano afecta al nivel enviado por USB está **[sin verificar]**. |
| Las canciones de demostración no salen por USB | Verificado (irrelevante para Sona). |

**Conclusión:** que la autora ya lo use como audio en REAPER, conectado directamente por USB, **refuerza mucho la viabilidad**. El riesgo restante es acotado: que Chromium (WASAPI compartido) vea el dispositivo igual que REAPER, el formato que entrega y el uso simultáneo con MIDI. El spike S-A1 se reduce a **~1 día** y pasa de "¿funciona?" a "confirmar detalles".

**Para la autora (conceptos de audio):**
- **WASAPI** es el sistema de audio de Windows que usa Chromium. En modo compartido, Windows fija una frecuencia de muestreo por dispositivo (en *Configuración > Sonido > Propiedades del dispositivo*); si la app pide otra, Windows remuestrea.
- **AudioWorklet** es un trozo de código JavaScript que corre en el hilo de audio del navegador y recibe las muestras en bloques de 128. Es la forma moderna de "tocar" el audio crudo en la web.
- Las muestras llegan como números en coma flotante de 32 bits; se convierten a enteros de 24 bits al escribir el WAV.

## Opciones consideradas

### 1. Captura del audio

| | **A. `getUserMedia` + AudioWorklet en el renderer, escritura en disco desde `main`** | B. `MediaRecorder` | C. Módulo nativo (PortAudio/`naudiodon`, WASAPI exclusivo, ASIO) | D. `ffmpeg` externo capturando con DirectShow |
|---|---|---|---|---|
| Calidad | Sin pérdida (PCM). Hay que **desactivar** el procesado de voz (`echoCancellation`, `noiseSuppression`, `autoGainControl` a `false`). | **Con pérdida** (WebM/Opus en Chromium). No sirve como máster. | Sin pérdida, control total del formato y latencia. | Sin pérdida. |
| Lenguaje | TypeScript. | TypeScript. | C/C++ compilado para Electron; librerías poco mantenidas. | Binario GPL (~80 MB) controlado por línea de comandos. |
| Medidor de nivel | En el mismo worklet. | Aparte. | Aparte. | Difícil en tiempo real. |
| Sincronía con MIDI | Mismo proceso y relojes traducibles (`AudioContext` ↔ `performance.now`). | Peor. | Relojes distintos. | Relojes distintos. |
| Popularidad/empleabilidad | Web Audio es lo empleable en audio web. | — | Nicho. | — |

**Elegida: A.** La latencia de entrada no importa (no hay monitorización: el piano suena por sí mismo).

### 2. Almacenamiento

| | **A. Ficheros WAV en disco + metadatos en SQLite** | B. Audio como BLOB en SQLite | C. FLAC en disco |
|---|---|---|---|
| Tamaño | 44,1 kHz, estéreo, 24 bits ≈ **15,9 MB/min** (48 kHz ≈ 17,3 MB/min). Una toma de 4 min ≈ 64–70 MB. | Igual, pero dentro del fichero de la BD (copias de seguridad pesadas, BD lenta). | ≈ 50–60 % del WAV. |
| Simplicidad | Escritura en *streaming* trivial; se reproduce y exporta sin conversión. | Mala para ficheros grandes. | Necesita un codificador. |

**Elegida: A.** FLAC se puede añadir más adelante si el espacio importa.

### 3. Exportar MP3

| | **A. `@mediabunny/mp3-encoder` (LAME en WASM) con `mediabunny`** | B. `@breezystack/lamejs` (LAME portado a JS) | C. `ffmpeg-static` |
|---|---|---|---|
| Licencia | MPL-2.0 (copyleft por fichero; sin problema para uso personal ni para distribuir sin modificarla). | LGPL-3.0. | **GPL-3.0**. |
| Mantenimiento | Activo (versión de 2026-11). | Sin versiones desde 2025-01. | Activo. |
| Tamaño | Pequeño (WASM). | Pequeño. | ~80 MB. |
| Reutilización | **`mediabunny` también escribe MP4 (H.264/AAC con WebCodecs)**: es la pieza natural del vídeo de la F4. | No. | Sí (MP4), con el coste de licencia y tamaño. |
| Popularidad | 7,9 M descargas/semana. | 0,76 M. | — |

**Elegida: A.** Encaja mejor y es la más usada. Plan B: `@breezystack/lamejs`.

## Decisión

### D1. Spike S-A1 (al empezar la F2, ~1 día, `front` + `back`, en el PC de la autora)

Criterios de salida:
1. Chromium (no solo REAPER) ve el FP-30X como entrada de audio **y** Web MIDI lo ve a la vez; anotar el driver (genérico o de Roland) y si REAPER lo usaba por ASIO o WASAPI. Conexión: directa al PC por USB, como hoy.
2. Formato que entrega (frecuencia, canales) según `track.getSettings()` y la configuración de Windows.
3. Una grabación de 2 minutos con `getUserMedia` + AudioWorklet, sin procesado, sin cortes ni ruido.
4. Si el volumen del piano cambia el nivel de la grabación.
5. MIDI simultáneo: notas con sus marcas de tiempo durante la toma, y diferencia medida entre la nota MIDI y su ataque en el audio (D4).

Si 1 falla (poco probable, dado REAPER): revisar que ninguna otra app lo tenga en modo exclusivo, instalar el driver de Roland, probar un hub USB con alimentación; como alternativa, grabar desde la salida de auriculares/Output del piano con una interfaz de audio externa (mismo código, otro dispositivo).

### D2. Captura (renderer, `front`)

- `navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } })`. Se comprueba `track.getSettings()` (frecuencia, canales, que el procesado esté apagado) y se muestra en Ajustes.
- `AudioContext({ sampleRate: settings.sampleRate })` para evitar remuestreos dentro de Chromium.
- **AudioWorklet** `recorder-processor`: copia los bloques a un búfer y los envía cada ~100 ms por un `MessagePort`; calcula **pico y RMS** por bloque y los envía a ~30 Hz para el medidor.
- Los bloques se envían a `main` por un canal IPC de flujo (`audio.writeChunk(takeId, Float32Array)`, transferido sin copias si se usa `MessagePort` entre preload y main).
- Medidor: aviso de **saturación** si el pico ≥ −0,5 dBFS; aviso de **nivel bajo** si el pico máximo de los últimos 5 s < −30 dBFS (H-300 CA2). Mismo medidor en P7 (prueba de grabación, H-303).
- Permisos: `back` concede `media` (solo audio) en `setPermissionRequestHandler`; las etiquetas de dispositivos aparecen tras concederlo.

### D3. Escritura y datos (`main`, `back`)

- Ficheros en `app.getPath('userData')/media/audio/<arrangementId>/<takeId>.wav`, **WAV PCM 24 bits** (aprobado por la autora) con la frecuencia y canales de la captura. Se escribe en *streaming* con la cabecera provisional y se corrige el tamaño al parar. Si la app se cierra durante la grabación, al arrancar se repara la cabecera de las tomas incompletas.
- Tabla:

```
audio_takes
  id              text pk
  arrangement_id  fk arrangements (ON DELETE CASCADE; back borra también el fichero)
  name            text            -- "Toma 1", renombrable
  created_at      text
  duration_ms     real
  sample_rate     int, channels int, bit_depth int
  file_path       text            -- relativa a userData/media
  device_label    text
  is_final        int (bool)      -- índice único parcial: un solo is_final = 1 por arreglo (H-301 CA3)
  midi_events     json null       -- RawMidiEvent[] de la toma (ADR 0002); null = "sin MIDI" (H-300 CA7)
  midi_offset_ms  real null       -- corrección de sincronía MIDI ↔ audio (D4)
  peak_dbfs       real            -- para avisos y listado
```

- `arrangements.has_final_take` se desnormaliza para el icono y el filtro de la librería (H-301 CA4).
- Las tomas de audio **no** tocan el documento, ni crean borradores, ni aparecen en las tomas MIDI del editor (H-300 CA3 y CA6).

### D4. MIDI simultáneo y sincronía (para la F4)

- Durante la toma de audio, la entrada Web MIDI ya abierta se registra en paralelo (mismo formato que las tomas del editor).
- **Reloj común:** al empezar, se toma `audioContext.getOutputTimestamp()` y el `currentTime` del primer bloque del worklet para fijar la correspondencia entre la muestra 0 del WAV y `performance.now()`. Los eventos MIDI se guardan relativos a ese instante.
- **Compensación:** la latencia de **entrada** de audio no la expone Chromium de forma fiable. Por eso, al parar, se **calibra automáticamente**: se detectan los ataques de las primeras notas en el audio (subida de energía) y se comparan con sus note on; la mediana de la diferencia es `midi_offset_ms`.
- **Tolerancia necesaria:** un fotograma de vídeo a 30 fps dura 33 ms. Basta con un error < ~20 ms. La deriva entre el reloj del USB y el del sistema (decenas de ppm) produce del orden de 10–15 ms en 5 minutos: aceptable. Si el spike mostrara más, se ajusta con una recta usando todos los ataques.

### D5. Exportar (P5, `back` + `front`)

- **WAV:** copia del fichero; opción de convertir a 16 bits/44,1 kHz ("compatible") con *dither* simple.
- **MP3:** `mediabunny` + `@mediabunny/mp3-encoder`, **320 kbps CBR por defecto** (elegido por la autora; 192 como opción), etiquetas ID3 básicas (título, artista, nombre del arreglo). Se ejecuta en un **Web Worker del renderer** (donde WASM y las APIs de Mediabunny funcionan con seguridad) leyendo el WAV por trozos desde `main` y devolviendo el MP3 por trozos. Si el spike demuestra que funciona en un `utilityProcess` de Electron, se mueve allí.

## Consecuencias

**Positivas**
- Todo en TypeScript, sin binarios nativos ni licencias GPL.
- Audio sin pérdida, MIDI sincronizado con el audio y la base técnica del vídeo de la F4 (`mediabunny`).

**Negativas / costes**
- Espacio en disco: ~65–70 MB por toma de 4 minutos. Con 10 arreglos × 5 tomas ≈ 3,5 GB. P9 mostrará el tamaño de cada toma.
- Depende de que el FP-30X funcione como interfaz de audio en su PC (spike S-A1).

**Esfuerzo orientativo de la F2:** spike ~1 día; captura, medidor y escritura 1 semana; lista de tomas, versión final y filtro 0,5–1 semana; exportar WAV/MP3 0,5 semana; sincronía MIDI y calibración 0,5 semana. **Total ≈ 3–4 semanas.**

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Chromium no ve el FP-30X como REAPER (riesgo **bajo**: ya funciona como audio USB en su PC) | S-A1; driver de Roland; interfaz externa como alternativa. |
| Windows remuestrea o aplica "mejoras de audio" | Desactivar mejoras en las propiedades del dispositivo; fijar la frecuencia en Windows; comprobar con `getSettings()`. |
| Cortes en tomas largas | Búfer en el worklet y escritura asíncrona en `main`; prueba de 10 minutos en el spike. |

## Respuestas de la autora (2026-12-04)

1. **Conexión:** directamente al PC por USB. **Ya lo ha usado como audio con REAPER** → viabilidad reforzada, S-A1 reducido a ~1 día (Contexto y D1).
2. **Formato de las tomas:** WAV 24 bits (D3).
3. **MP3 por defecto:** 320 kbps (D5).

No quedan preguntas abiertas para la autora en esta ADR.

## Dependencias

Ninguna del `musicologo`.
