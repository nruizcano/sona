# Sona — Alcance del MVP y hoja de ruta

> Documento del agente `producto`. Basado en las rondas 1 a 3 con la autora (2026-12-04).
> Pantallas en `pantallas.md` (códigos P0–P9). Historias en `historias.md` (códigos H-xxx).
> Detalle técnico: ADRs 0002–0007 en `docs/decisiones/`, especificaciones musicales en `docs/musica/` y viabilidad de F3 y F4 en `docs/arquitectura/viabilidad-fases-3-4.md`.
> Fases: **M1** = MVP parte 1 · **M2** = MVP parte 2 · **F2**, **F3**, **F4** = fases posteriores · **Inv.** = investigación.

## Principios del corte

1. **Cada parte tiene que servir sola.** La autora quiere pulir una parte antes de pasar a la siguiente.
2. **Primero lo que ya hace a mano.** Hoy busca la tonalidad, el tempo y los acordes antes de tocar. La ficha es lo que más valor le da, así que va primero.
3. **MuseScore es el complemento, no el rival.** La maquetación imprimible la resuelve MuseScore a través de MusicXML. Sona pone el piano visual, la grabación desde el piano, la interpretación grabada y, más adelante, la ayuda para arreglar.
4. **La notación del MVP es la que produce un cover a piano tocado.** Incluye notas simultáneas, ligaduras de prolongación y dos voces por mano. Lo expresivo va después.
5. **Nunca se pierde lo tocado ni lo escrito.** Grabar nunca sobrescribe compases que ya tienen notas: la toma queda como **borrador** hasta que la autora la acepta. Cada toma se conserva tal como se tocó.

## MVP, parte 1: "La ficha"

**Objetivo:** sustituir la búsqueda manual de tonalidad, tempo, acordes, letra y contexto. Ya sirve antes de que exista el editor.

| Entra | Pantalla | Historias |
|---|---|---|
| Navegación con una barra lateral fija | P0 | H-001 |
| Mi librería: canciones con sus arreglos, búsqueda y filtros. En M1 se crean solo canciones con su ficha ("Solo ficha"): el primer arreglo se crea con "Nuevo arreglo" cuando haya partitura, en M2 (decisión de la autora, 2026-12-07). | P1 | H-010, H-011 |
| Nueva: cover (buscar por título o artista) o composición (datos a mano). Crea la canción y abre su ficha. Si la canción ya existe, se ofrece abrir su ficha (desde M2, también crear otro arreglo). | P2 | H-020, H-021, H-022, H-025 |
| Ficha de canción a pantalla completa, **compartida por todos sus arreglos**: tonalidad, tempo, compás, acordes sugeridos, letra, contexto y curiosidades, con la procedencia y la confianza de cada dato. Todo es editable. | P3 | H-030 a H-035 |
| **Ámbito de la melodía** (nota más grave y más aguda) y selector **"Ver en"** para ver los acordes y el ámbito transportados a la tonalidad de un arreglo (solo cambia la vista) | P3 | H-037, H-038 |
| Estructura de la canción: **deseable**. Entra si sale barata (propuesta de la IA "por verificar"). Si no, pasa a F3. | P3 | H-036 |
| Ajustes: clave de la API, **control del gasto de IA**, prueba del piano MIDI y créditos ("Acerca de", con el enlace a GetSongBPM). Añadidos durante M1 por decisión de la autora: apariencia y accesibilidad, con el espaciado del texto (SONA-42, SONA-44), copias de seguridad (SONA-41) y recordar el piano elegido (SONA-48). | P7 | H-070 a H-073 |

**Fuera de M1:** la partitura, la grabación, importar y exportar.

**Criterio de "hecho":** la autora crea la ficha de 5 canciones reales que vaya a versionar. En al menos 4 le ahorra la búsqueda manual, corrigiendo lo que haga falta. Además, conoce el coste real de IA por ficha (sirve para fijar el presupuesto).

> **Cumplido (2026-12-24, SONA-51).** Con 4 covers y una composición propia, la ficha ahorró la búsqueda en los 4 covers. En la composición propia no hay nada que buscar.
>
> | Canción | ¿Ahorró la búsqueda? | Qué faltó | IA, una petición de cada dato | IA, total con repeticiones |
> |---|---|---|---|---|
> | "Live Forever" (Oasis) | Sí | Nada | 0,19 USD | 0,29 USD |
> | "Zombie" (YUNGBLUD) | Sí | Nada | 0,25 USD | 0,34 USD |
> | "Ya no siento nada" (Alizzz) | Sí | Compás y ámbito de la melodía | 0,29 USD | 0,59 USD |
> | "Welcome to the Black Parade" (My Chemical Romance) | Sí | Nada | 0,10 USD (solo acordes) | 0,10 USD |
>
> La primera prueba (2026-12-23) no lo cumplió: 2 de las 4 fichas solo tenían letra y contexto. Se resolvió pidiendo a la IA la tonalidad, el tempo y el compás que faltan (SONA-52) y buscando en internet los acordes y el ámbito (SONA-56).

## MVP, parte 2: "Tocar y que quede en partitura"

**Objetivo:** tocar en su piano y obtener una partitura de dos pentagramas que pueda corregir con el ratón, oír y llevar a MuseScore.

| Entra | Pantalla | Historias |
|---|---|---|
| Espacio de trabajo con los modos Tocar/Grabar, Editar, Reproducir y Ajustar pulso | P4 | H-040 |
| Panel lateral con el resumen de la ficha | P4 | H-041 |
| Cascada: al grabar, las notas suben. Al reproducir, caen. Un color por mano. | P4 | H-042 |
| Grabación **con metrónomo**: la partitura se escribe compás a compás | P4 | H-043 |
| Grabación **libre** con **"Seguir mi pulso"** activado por defecto (seguimiento interno y no editable; la partitura queda con un tempo único), seguida de **Ajustar pulso** (tempo, compás y dos anclas: el inicio y "esta nota es el tiempo 1 del compás N") y corrección manual | P4 | H-044, H-045 |
| Menú **"Tomas de este arreglo"** para volver a cuantizar una toma guardada | P4 | H-054 |
| **Calibración del metrónomo** en Ajustes (con auriculares con cable) | P7 | H-074 |
| **Borradores de toma (alcance mínimo, ver abajo)** | P4 | H-052 |
| Reparto automático entre manos, corregible | P4 | H-046 |
| Notación: dos pentagramas, armadura, compás, notas, silencios, puntillos, alteraciones, notas simultáneas, ligaduras de prolongación y **dos voces por mano**. Los adornos salen como notas normales y no se eliminan. Si hay tresillos frecuentes al grabar, se sugiere el compás compuesto (4/4 → 12/8, 2/4 → 6/8), nunca sin confirmar. **Tresillos importados**: se dibujan, se reproducen y se exportan; solo se borran o sustituyen como grupo entero. | P4 | H-047, H-053 |
| Edición con ratón, deshacer y rehacer | P4 | H-048, H-049 |
| Reproducción con cursor y cascada | P4 | H-050 |
| Importar MusicXML y MIDI | P2 | H-023, H-024 |
| Exportar MusicXML y MIDI | P5 | H-060 |
| Una importada pasa a ser "arreglo" al editarla | P1 | H-012 |
| Guardado automático | — | H-051 |

### Borradores de toma: qué entra en el MVP y qué no

La autora pidió que grabar sobre compases con notas no los sobrescriba y que las tomas queden "en borrador" encima del compás para elegir. Eso adelanta al MVP una parte de "varias tomas", que antes estaba en una fase posterior. **Alcance mínimo en M2:**
- Grabar sobre compases **vacíos** (o al final) escribe directamente en la partitura.
- Si **algún** compás del rango grabado ya tiene notas, la toma entera queda como **borrador**. La partitura no cambia.
- Encima de los compases afectados aparece una marca por cada borrador (por ejemplo, "Toma 3"). Puede haber varios borradores del mismo rango.
- Con un borrador seleccionado puedo:
  - ver su vista previa en la partitura (en lugar de lo actual, resaltada);
  - escucharlo;
  - **aceptarlo** (sustituye esos compases);
  - **descartarlo**.
  - Aceptar y descartar se pueden deshacer.
- Los borradores se guardan entre sesiones y no se exportan.
- Una grabación libre pasa primero por Ajustar pulso y después sigue la misma regla.

**Fuera del MVP (F3):** editar un borrador antes de aceptarlo, comparar dos borradores lado a lado, aceptar solo una parte (algunos compases o una sola mano) y el historial de tomas descartadas.

### Orden interno de M2
1. Ver, editar con ratón (incluidas las dos voces) y reproducir.
2. Grabar con metrónomo y los borradores.
3. Exportar MusicXML y MIDI.
4. Importar MusicXML y MIDI.
5. Grabación libre y Ajustar pulso.

### Por qué cada cosa entra en M2
- **Importar MusicXML y MIDI:** la autora los quiere en la primera versión, pero un importado solo sirve si se puede ver y editar, y eso llega con M2.
- **Grabación libre:** es su forma natural de tocar. "Seguir mi pulso" (activado por defecto) absorbe sus variaciones de tempo sin exponer un mapa de tempo. Ajustar pulso se limita a tempo, compás y dos anclas. El mapa de tempo editable queda fuera.
- **Reglas de detalle** (de las respuestas a `arquitecto` y `musicologo`):
  - el historial de deshacer se borra al cerrar el arreglo;
  - la vista previa de un borrador puede recolocar los sistemas;
  - el tempo de Ajustar pulso no cambia el del arreglo si la toma acaba como borrador;
  - se exporta `.musicxml` por defecto.
- **Dos voces por mano:** decisión de la autora. **Es la ampliación de notación más cara del MVP** (afecta al modelo, al dibujo, a la edición y a importar y exportar). Si pone en riesgo M2, se plantea a la autora con datos.

### Tamaño de M2 (estimación del arquitecto)

**≈15–21,5 semanas** a tiempo completo, de las que las dos voces suman +1,5–2,5. El desglose está en ADR 0003, en "Consecuencias". Es mucho más que M1 y que la F2 (≈3–4 semanas, ADR 0007).

### Dos entregas (decisión de la autora, 2026-12-24)

- **Entrega 1:** ver, editar (con las dos voces por mano), reproducir, grabar con metrónomo, borradores, calibrar el metrónomo y exportar MusicXML y MIDI. Ya permite llevar a MuseScore lo que toca.
- **Entrega 2:** importar MusicXML y MIDI, grabación libre, Ajustar pulso y "Tomas de este arreglo".

Las dos voces van en la primera porque sus covers las necesitan para leerse bien. Cada entrega se cierra con una prueba de la autora. El criterio de "hecho" de abajo es el de M2 completo; lo que toca la grabación libre y la importación se comprueba en la entrega 2.

**Criterio de "hecho":** la autora graba 8 compases de un cover, con metrónomo y libre, y los deja correctos con el ratón sin rehacerlos desde cero, incluido un pasaje con melodía y acompañamiento en la misma mano. Vuelve a grabar un fragmento, elige entre borradores y acepta uno. Lo abre en MuseScore desde el MusicXML exportado y se ve igual. Importa un MusicXML exportado desde MuseScore y lo edita.

**Fuera del MVP, de forma explícita:**
- PDF.
- Chat de IA.
- Cifrado americano sobre el pentagrama.
- Crear tresillos y editarlos nota a nota (los importados sí se conservan; ver la tabla).
- Dinámicas y articulaciones.
- Pedal en la partitura.
- Letra bajo las notas.
- Grabación de audio.
- Descubrir.
- Mapa de tempo editable.
- Editar o comparar borradores.

## Fase 2: "Mi interpretación" (antes que el chat, decisión de la autora)

- **Grabar el audio del piano** (Roland FP-30X por USB) en un modo propio, como **grabación aparte de la "versión final"**. No está sincronizada con las tomas MIDI ni con la partitura.
- Durante cada toma de audio se registra **también su MIDI**, asociado a la toma y solo para el vídeo de la F4. No toca la partitura ni crea borradores.
- **Varias tomas de audio** por arreglo, con la opción de marcar una como "versión final". Sin edición de audio: solo grabar, escuchar, renombrar y borrar.
- **Exportar WAV (24 bits) y MP3 (320 kbps)** de una toma de audio.
- Esfuerzo estimado: ≈3–4 semanas (ADR 0007).
- Indicador en la librería de qué arreglos tienen versión final.

## Fase 3: "Asistencia y notación completa"

- Chat con la IA en el panel lateral, con el contexto de la ficha y de la partitura.
- Sugerencias aplicables (acordes, rearmonización, ornamentos) como borradores sobre la partitura.
- Cifrado americano sobre el pentagrama, tresillos (crear y editar), dinámicas y articulaciones.
- Pedal: solo la indicación "Con pedal", no cada cambio.
- Borradores avanzados: editar, comparar, aceptar una parte y historial.
- Limpieza de tomas antiguas.
- Exportar PDF.
- Estructura de la canción en la ficha, si no entró en M1.

## Fase 4: "Compartir y descubrir"

- **Exportar vídeo MP4** con la cascada y el piano, con dos fuentes posibles:
  - una **toma de audio y su MIDI** (la cascada coincide con lo que suena);
  - la **partitura con audio sintetizado**. Si no hay tomas de audio, es la única opción.
- Exportar audio sintetizado de la partitura (WAV y MP3).
- Letra bajo las notas, introducida a mano.
- **Descubrir** (P8): un navegador de sugerencias para elegir la siguiente canción, por género, artista, año o época.

## Investigación (sin compromiso)

- Importar PDF (reconocimiento óptico de partituras).
- Modo práctica guiada.
- Composición asistida.
- Análisis del audio de la canción original.
- Mapa de tempo editable o detección automática del pulso.

## Control del gasto de IA (requisito transversal desde M1)

La autora no tiene claro el presupuesto. No se fija ninguna cifra. Propuesta **validada por la autora**:
- Un **límite de gasto mensual configurable** en Ajustes, en euros, vacío por defecto (sin límite) hasta que la autora lo decida.
- Un **contador del gasto estimado** del mes, en euros.
- Un **aviso antes de las acciones caras**: coste estimado de 0,05 USD o más (por ejemplo, regenerar el contexto con búsqueda web o usar el modelo más potente).
- La cuenta de Anthropic es individual y de recarga manual: el error de falta de saldo se muestra de forma comprensible (ADR 0006).
- Al alcanzar el límite, las funciones de IA se pausan con un aviso, y el resto de la app sigue funcionando.
- Recomendación complementaria: fijar también un límite en la consola de Anthropic.
- Con el uso real de M1 (0,10–0,30 USD por ficha sin repetir peticiones), la propuesta es **5 € al mes**: unas 18 fichas completas, o unas 9 si se repiten muchas peticiones. **Pendiente de que la autora lo decida**; mientras tanto, el límite sigue vacío.

## Referencias: qué copiar y qué nos diferencia

| Herramienta | Qué copiamos | Qué no |
|---|---|---|
| Synthesia | La cascada sobre el piano, un color por mano y la partitura arriba | Su enfoque de juego o aprendizaje (no es el objetivo del MVP) |
| MuseScore | Edición con paleta de duraciones y selección con el ratón. Es el destino de MusicXML | Su complejidad y la maquetación |
| Flat.io | Edición simple con el ratón, interfaz limpia | La colaboración en la nube |
| Chordify | Acordes visibles a lo largo de la canción (en la ficha) | Extraer acordes del audio |
| Hookpad | Sugerencias armónicas en contexto (F3) | Componer por grados |
| DAW y grabadoras (por ejemplo, la grabadora de un DAW) | Tomas de audio, elegir la buena | La edición de audio y las pistas múltiples |

**Lo que diferencia a Sona:** la ficha, tocar en tu propio piano, los borradores de toma, tu interpretación grabada y la ayuda para arreglar, en un solo sitio pensado para covers a piano.
