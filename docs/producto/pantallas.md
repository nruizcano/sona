# Sona — Pantallas

> Documento del agente `producto`. Basado en las rondas 1 a 3 con la autora (2026-12-04).
> La fase de cada pantalla está en `mvp.md`: **M1** y **M2** = MVP partes 1 y 2 · **F2** a **F4** = fases posteriores.

## Conceptos

- **Canción:** una obra existente (cover) o propia (composición). Tiene **una ficha**, compartida por todos sus arreglos.
- **Arreglo (o partitura):** una partitura de piano de una canción. **Una canción puede tener varios arreglos** (por ejemplo, "Sencillo", "Avanzado" o "En Re"). Cada arreglo tiene su nombre y su propia tonalidad, tempo y compás. Por defecto, toma los de la ficha.
- **Origen del arreglo:** *creado en Sona* o *importado* (MusicXML o MIDI). Un importado pasa a ser *arreglo* en cuanto se edita.
- **Toma MIDI:** lo tocado en una grabación, tal como se tocó. Genera notas en la partitura o un **borrador**.
- **Borrador:** una toma grabada sobre compases que ya tenían notas. Se muestra encima de esos compases y no cambia la partitura hasta que se acepta.
- **Toma de audio (F2):** una grabación del sonido del piano, aparte de la partitura. Una de ellas puede ser la **versión final** del arreglo.
- **Procedencia de un dato:** fuente externa, "IA, por verificar" o "Editado por mí".

## Mapa y flujo principal

```mermaid
flowchart LR
  P0[P0 Navegación] --> PI[Inicio]
  P0 --> P1[P1 Mi librería]
  PI -->|buscar o composición propia| P2
  PI -->|canción reciente| P3
  P0 --> P2[P2 Nueva / Importar]
  P0 --> P8[P8 Descubrir · F4]
  P0 --> P7[P7 Ajustes]
  P2 -->|cover o composición| P3[P3 Ficha de canción]
  P2 -->|importar MusicXML/MIDI · M2| P4
  P3 -->|Abrir arreglo / Nuevo arreglo · M2| P4[P4 Espacio de trabajo]
  P1 --> P3
  P1 --> P4
  P4 --> P5[P5 Exportar · M2]
  P4 --> P9[P9 Interpretaciones · F2]
  P8 --> P3
```

---

## P0. Navegación (M1)

- **Propósito:** llegar a las secciones principales desde cualquier sitio.
- **Contenido:** barra lateral con Inicio, Mi librería, Nueva, Descubrir (oculta hasta la F4) y Ajustes. Abajo, el estado del piano MIDI (nombre o "No conectado").
- **Acciones:** ir a cada sección. Clic en el estado del piano: abre Ajustes, sección Piano.
- **Estados:** piano conectado o no. En P4, la barra se puede plegar.

## Inicio (SONA-55)

- **Propósito:** es lo que se ve al abrir Sona. Sirve para empezar un cover enseguida o retomar una canción reciente. Para encontrar una canción concreta está Mi librería.
- **Contenido y acciones** (boceto B, elegido por la autora el 2026-12-23):
  - "¿Qué vas a tocar hoy?" y un buscador con título y artista (opcional). "Buscar" abre Nueva (P2) con lo escrito y la búsqueda en marcha; los resultados se ven allí.
  - "O empieza una composición propia": abre Nueva en la pestaña Composición.
  - "Sigue donde lo dejaste": las 3 últimas canciones editadas, con su última edición. Abren su ficha en Mi librería.
- **Avisos de cada canción reciente:**
  - Lo que falta entre tonalidad, tempo, compás, acordes, letra y contexto. El ámbito de la melodía no cuenta, porque hoy casi nunca se encuentra. En una composición propia no se avisa de la letra ni del contexto. Lo que se está consultando o generando no se da por perdido.
  - Cuántos datos de IA en uso están sin verificar.
  - Una canción completa y revisada no lleva avisos.
- **Estados:** sin canciones, solo el buscador; si la lista no se puede cargar, un aviso con "Reintentar" y el buscador sigue funcionando; si no se puede leer una ficha, su canción sale sin avisos.
- **Más adelante:** abrir el último arreglo y grabar desde el piano (M2).

## P1. Mi librería (M1, ampliada en M2 y F2)

- **Propósito:** encontrar y abrir canciones y arreglos.
- **Contenido:**
  - Una lista **agrupada por canción**. Cada canción muestra el título, el artista (o "Composición propia"), el tipo, la tonalidad original y el número de arreglos.
  - Al desplegarla, se ven sus arreglos: nombre, origen (arreglo o importada), tonalidad del arreglo, última edición y, en F2, un icono si tiene versión final grabada.
  - Las canciones sin arreglos aparecen como "Solo ficha". Toda canción empieza así: el primer arreglo lo crea la autora.
- **Filtros** (no pestañas):
  - **Origen:** arreglos o importadas sin editar.
  - **Tipo:** cover o composición.
  - **Tonalidad.**
  - Búsqueda por título o artista.
  - Orden: última edición, título o artista.
  - En F2, también "Con versión final".
- **Acciones:**
  - Abrir la ficha (P3) o un arreglo (P4, M2). La ficha se abre pulsando en cualquier parte de la tarjeta, y se ve al lado (SONA-54).
  - Crear una canción o un arreglo nuevos (P2).
  - "Nuevo arreglo" de una canción (SONA-27): un diálogo pide el nombre ("Arreglo 1") y propone la tonalidad, el compás y el tempo de la ficha; lo que la ficha no sabe, Do mayor, 4/4 y 90 bpm.
  - Duplicar un arreglo: la copia aparece al momento, como "Sencillo (copia)".
  - Renombrar un arreglo.
  - Borrar un arreglo o una canción. Borrar una canción borra sus arreglos, previa confirmación con el número de arreglos que se borrarán. La canción se borra desde su ficha (SONA-50); un arreglo, desde la librería o la ficha, también con confirmación (SONA-27).
- **Estados:**
  - Vacía: mensaje de bienvenida y "Crea tu primera canción".
  - Sin resultados, con "Limpiar filtros".
  - Cargando (solo la primera vez; después se ve la lista anterior mientras se actualiza).
- **Vista partida (SONA-54):** sin canción elegida, la lista está en el centro. Al elegir una, la lista se desplaza a la izquierda y la ficha entra por la derecha, mitad y mitad. La canción abierta queda marcada, cada mitad se desplaza por su cuenta y los filtros y la posición se conservan. Elegir otra canción cambia solo la ficha. Si no caben las dos (ventana estrecha o texto grande), la ficha ocupa todo el ancho.
- **Regla:** al guardar la primera edición de una partitura importada, su origen pasa a "arreglo".

## P2. Nueva partitura o importar (M1; importar en M2)

- **Propósito:** dar de alta una canción o un arreglo nuevo.
- **Paso 1. ¿Qué vas a crear?** Cover, composición o importar (MusicXML o MIDI, M2).
- **Cover:**
  - Buscar por título o artista y elegir un resultado (título, artista, álbum, año). La versión original de estudio sale primero; los directos y otras versiones, después (SONA-51).
  - Si la canción **ya está en la librería** (mismo MBID de MusicBrainz), se ofrece abrir su ficha o crear **otro arreglo** de ella; al crearlo se abre la ficha.
  - Si no aparece, "Introducir a mano".
  - Después se abre la ficha (P3).
- **Composición:** título, tonalidad, compás y tempo (por defecto: Do mayor, 4/4, 90 bpm). Después se abre la ficha.
- **Importar:**
  - Elegir un fichero `.musicxml`, `.mxl`, `.xml`, `.mid` o `.midi`.
  - Asociarlo a una canción existente o a una nueva (cover o composición).
  - Ponerle nombre al arreglo.
  - Resumen de lo detectado y aviso de lo que se pierde.
  - Después se abre en P4. Si es MIDI, se aplica el reparto automático entre manos y voces, con un aviso para revisarlo.
- **Estados:**
  - Buscando.
  - Sin resultados.
  - Sin conexión (solo a mano).
  - Fichero no válido.
  - Elementos no representables (aviso).
  - Canción duplicada.

## P3. Ficha de canción (M1)

- **Propósito:** tener en un solo sitio lo que hoy se busca a mano. Se ve junto a la lista de Mi librería, también al crear una canción (SONA-54); "Cerrar ficha" vuelve a la lista sola. Si hay una edición sin guardar, avisa antes de cambiar de canción, cerrar la ficha o ir a otra pantalla. En P4 aparece un resumen en el panel lateral.
- **Contenido:**
  - **Cabecera:** título, artista, álbum, año y duración.
  - **Datos musicales:** tonalidad, tempo y compás (los originales de la canción), cada uno con su procedencia. Si las fuentes no coinciden, se muestran todas. En un cover de la búsqueda, si falta alguno, "Buscar con IA lo que falta" (SONA-52) lo busca en internet, con aviso de coste, y dice qué no ha encontrado.
  - **Acordes:** progresión sugerida, por secciones si es posible ("IA, por verificar"). La IA la busca en internet junto con el ámbito, avisando antes del coste, y cada dato enlaza sus fuentes. Si no encuentra los acordes o el ámbito, lo dice (SONA-56).
  - **Estructura y acordes** van en una sola sección (SONA-40): la lista de secciones, con sus acordes si se conocen.
  - **Ámbito de la melodía:** nota más grave y más aguda, con su procedencia.
  - **Selector "Ver en"**: la tonalidad original, la de cada arreglo de la canción u otra. Transporta los acordes y el ámbito solo en la vista, con un aviso visible ("Vista en Re mayor; original en Fa mayor").
  - **Letra:** o "No encontrada: pégala aquí".
  - **Contexto:** de qué trata, cómo se compuso y curiosidades, con fuentes enlazadas.
  - **Arreglos de esta canción:** nombre, tonalidad y última edición, con renombrar, duplicar y borrar, más el botón "Nuevo arreglo".
- **Acciones:**
  - Editar cualquier campo.
  - Marcar un dato como verificado.
  - Regenerar una sección con la IA (con aviso de coste si es cara).
  - Ver las fuentes.
  - Crear, renombrar, duplicar y borrar arreglos (SONA-27). Abrir uno, con un clic en su nombre (SONA-60).
- **Estados:**
  - Carga progresiva.
  - Sección vacía (se puede rellenar a mano).
  - Sin conexión (se muestra lo guardado).
  - Sin clave de la API, o límite de gasto alcanzado: secciones de IA desactivadas, con un enlace a Ajustes.
  - Error de una fuente (el resto funciona).
  - Composición (campos manuales).

## P4. Espacio de trabajo (M2; modo Interpretación en F2)

- **Propósito:** tocar, ver, corregir, oír y, desde la F2, grabar la interpretación de un **arreglo**.
- **Zonas:**
  - **Arriba:** la partitura, con dos pentagramas.
  - **Encima de la partitura:** la franja de **borradores**, con una marca sobre cada rango de compases que tiene tomas pendientes.
  - **Centro:** la cascada.
  - **Abajo:** el piano.
  - **Derecha:** el panel lateral plegable. Muestra el resumen de la ficha y, en F3, el chat con la IA.
- **Barra superior:**
  - Nombre del arreglo.
  - Selector de modo.
  - Tempo y compás.
  - Metrónomo (encendido o apagado, volumen y pre-conteo).
  - Grabar, Reproducir y Parar.
  - Deshacer y rehacer.
  - Exportar.
- **Modos:**

| Modo | Partitura | Cascada | Piano | Comportamiento |
|---|---|---|---|---|
| **Tocar/Grabar** | Pequeña (compases recientes) | Grande | Visible | Las notas **suben**. Con metrónomo, la partitura se completa compás a compás. Sobre compases con notas, la toma va a un borrador. |
| **Editar** | Grande (varios sistemas) | Oculta o mínima | Pequeño u oculto | Edición con ratón, paleta de duraciones y selector de voz. |
| **Reproducir** | Mediana, con cursor | Mediana | Visible | Las notas **caen**. La partitura sigue al cursor. |
| **Ajustar pulso** (tras una grabación libre) | Vista previa | La toma en piano roll con la rejilla de tiempos | Oculto | Se fijan el tempo y el compás, y dos anclas: **el inicio** y, opcionalmente, **"esta nota es el tiempo 1 del compás N"**. Después se convierte la toma. |
| **Interpretación** (F2) | Visible para leer (sin seguimiento) | Oculta | Oculto | Grabación de **audio** del piano. Lista de tomas de audio (P9). |

- **Armazón y modos (SONA-60):**
  - Se abre desde el nombre del arreglo, en Mi librería o en la ficha. Al volver al mismo arreglo, el modo y el cursor siguen donde estaban mientras Sona esté abierta.
  - Atajos: **Ctrl+1** Tocar/Grabar, **Ctrl+2** Editar y **Ctrl+3** Reproducir. Se ven en el selector.
  - El cursor es un compás, marcado con un recuadro. Se mueve con un clic en la partitura o con los botones de compás anterior y siguiente.
  - En Tocar/Grabar cabe un sistema entero de la partitura; en Editar, la cascada y el piano se ocultan.
  - La barra lateral se pliega a mano, solo en esta pantalla.
- **Guardado (SONA-61):** la partitura se guarda sola. Junto al enlace a la ficha se lee "Guardado" o "Sin guardar"; mientras se guarda hay un anillo de luz ("Guardando…" con "Reducir animaciones" o alto contraste). Si no se puede guardar, un aviso deja volver a intentarlo, y salir pide confirmación.
- **Cascada (SONA-67):** encima lleva el selector **Simple** / **Mágica** (SONA-81) / **Sin animación** y la leyenda de las manos. Sin animación, su sitio pasa a la partitura y solo se iluminan las teclas. Lo tocado, que aún no tiene mano (SONA-70), va del morado al cian, del grave al agudo; igual en Ajustes › Piano. En Reproducir se ven, en pausa, las notas que vienen desde el compás del cursor.
- **Cascada mágica (SONA-81):** solo adorna lo que se toca. En Reproducir no aparece en el selector (decisión de la autora, 2026-12-27, SONA-68): se ve la simple y, al volver a Tocar/Grabar, sigue elegida la mágica. Si los ajustes de accesibilidad la dejan en simple, o si el equipo va lento, una línea junto al selector lo dice.
- **Reproducción (SONA-68):**
  - Un solo botón, **Reproducir desde aquí** / **Parar**, en los tres modos. Atajo: **Ctrl+Espacio**. Desde Tocar/Grabar pasa al modo Reproducir; desde Editar se escucha sin salir. Volver a Tocar/Grabar, cambiar la partitura o salir del arreglo la para.
  - Una línea vertical señala la nota que suena y salta de una a otra, dentro del recuadro del compás. La partitura avanza sola de sistema en sistema. Mover el cursor mientras suena salta a ese compás.
  - En Editar y Reproducir se eligen el **tempo al reproducir** (en porcentaje; la partitura no cambia) y las **manos que suenan**. Valen hasta cerrar Sona.
  - En Editar, el interruptor "Oír las notas al elegirlas" se guarda.
- **Colores:** un color por mano en la cascada y en el piano. Las voces de una misma mano se distinguen en la partitura por la dirección de las plicas.
- **Grabación MIDI:**
  - **Con metrónomo:** pre-conteo y grabación desde el compás del cursor.
  - **Libre:** sin metrónomo, con el interruptor **"Seguir mi pulso"** activado por defecto. La app sigue el tempo de forma interna y no editable, y la partitura queda con un tempo único. Al parar, se pasa a Ajustar pulso.
  - Si la toma acaba como borrador, el tempo de Ajustar pulso no cambia el tempo del arreglo.
  - Si hay tresillos frecuentes, aparece la sugerencia de pasar a un compás compuesto (4/4 → 12/8, 2/4 → 6/8). Se puede aceptar o ignorar, y el compás nunca cambia sin confirmación.
  - Los adornos rápidos salen como notas normales, para corregirlos a mano.
- **Menú "Tomas de este arreglo"** (M2): lista de tomas MIDI guardadas para volver a cuantizarlas sin volver a tocar. El resultado entra como borrador si hay notas.
  - En los dos casos: si todos los compases afectados están vacíos, se escribe directamente. Si alguno tiene notas, la toma entera queda como **borrador**.
- **Borradores (M2, alcance mínimo):**
  - Una marca encima del rango (por ejemplo, "Toma 3").
  - Al seleccionarla: vista previa en la partitura, escuchar, **Aceptar** (sustituye el rango) o **Descartar**. Las dos se pueden deshacer.
  - Puede haber varios borradores por rango. Se guardan entre sesiones y no se exportan.
  - Durante la vista previa, los sistemas pueden recolocarse, y vuelven a su sitio al salir.
- **Deshacer (SONA-62):** el historial guarda los últimos 200 pasos mientras el arreglo está abierto y se borra al cerrarlo. Los botones están en la barra, en los tres modos. Atajos: **Ctrl+Z** para deshacer y **Ctrl+Y** o **Ctrl+Mayús+Z** para rehacer; en un campo de texto deshacen lo escrito. El lector de pantalla dice qué se ha deshecho o rehecho.
- **Tresillos importados:** se dibujan, se reproducen y se exportan. En el MVP solo se pueden borrar o sustituir como grupo entero.
- **Edición con ratón:**
  - Seleccionar una nota, un acorde o un rango.
  - Cambiar la altura (arrastrar o flechas) y la duración (paleta).
  - Añadir y borrar.
  - Ligar y desligar.
  - Mover al otro pentagrama.
  - **Asignar a la voz 1 o a la voz 2.**
  - Cambiar la ortografía de una alteración.
  - Insertar y borrar compases.
  - Cambiar la tonalidad, el compás o el tempo desde un compás.
- **Estados:**
  - Piano no conectado: se puede editar y reproducir, y la grabación aparece desactivada.
  - Pre-conteo.
  - Grabando.
  - Reproduciendo.
  - Partitura vacía.
  - Hay borradores pendientes: contador en la barra.
  - Guardado o guardando.
  - Insignia "Importada".
  - En F2: el dispositivo de audio no está disponible.

## P5. Exportar (diálogo; M2, ampliado en F2 a F4)

- **Propósito:** llevar el arreglo a otras herramientas.
- **Formatos:**
  - MusicXML (por defecto `.musicxml`) y MIDI (M2).
  - WAV (24 bits) y MP3 (320 kbps) de una toma de audio (F2).
  - PDF (F3).
  - Vídeo MP4 con la cascada (F4), con un selector de fuente:
    - **Toma de audio**: su audio real y su MIDI para la cascada. Por defecto, la versión final.
    - **Partitura con audio sintetizado**. Si no hay tomas de audio con MIDI, es la única opción.
  - Audio sintetizado en WAV o MP3 (F4).
- **Contenido:** nombre del fichero (por defecto, "Artista - Título (nombre del arreglo)") y carpeta.
- **Acciones:** exportar y "Abrir carpeta".
- **Estados:**
  - Exportando.
  - Hecho.
  - Error.
  - Aviso de lo que el formato no conserva.
  - Aviso de que los borradores no se exportan.

## P6. (Reservada)

Antes era "Importar". Se integra en P2.

## P7. Ajustes (M1; ampliados en M2 y F2)

- **Piano MIDI:** dispositivo (Roland FP-30X por USB), selector si hay varios y "Toca una tecla para probar". Recuerda el piano elegido entre sesiones (SONA-48).
- **IA:**
  - Clave de la API (nunca visible completa) y botón de probar.
  - **Control del gasto (en euros):** límite mensual opcional (vacío = sin límite), gasto estimado del mes y "Avisar antes de las acciones caras" (0,05 USD o más; activado por defecto). Recordatorio de que la cuenta de Anthropic es individual y de recarga manual.
- **Metrónomo** (M2): sonido, volumen, compases de pre-conteo y **calibración del retardo**, con la recomendación de usar auriculares con cable.
- **Exportación** (M2): carpeta por defecto.
- **Audio** (F2): dispositivo de entrada de audio (el FP-30X como audio USB), nivel de entrada con medidor y prueba de grabación.
- **Apariencia y accesibilidad:** tema (Sistema, Claro u Oscuro), contraste, tamaño del texto (100 % a 200 %), grosor del texto, fuente (Segoe UI, Atkinson Hyperlegible o Lexend), espaciado del texto (normal o amplio), tamaño de los controles y animaciones. Ver la [ADR 0014](../decisiones/0014-estilos-ui.md) y [`docs/accesibilidad.md`](../accesibilidad.md). Añadido en SONA-42 y SONA-44, fuera del plan inicial del MVP.
- **Copias de seguridad:** copias periódicas automáticas y restaurar una copia. Ver la [ADR 0017](../decisiones/0017-copias-periodicas-restaurar-desde-ajustes.md). Añadido en SONA-41.
- **Acerca de:** versión, créditos y enlaces de las fuentes (GetSongBPM, MusicBrainz, LRCLIB, Wikipedia), créditos de las fuentes musicales (Bravura y Academico), crédito del piano que suena (Salamander) y aviso de que las letras son de uso personal.
- **Estados:**
  - Sin piano.
  - Clave no válida o sin configurar.
  - Límite de gasto alcanzado.
  - Sin dispositivo de audio (F2).

## P8. Descubrir (F4)

- **Propósito:** un navegador de sugerencias para elegir la siguiente canción.
- **Contenido:**
  - Filtros por género, artista, año o década y época.
  - Resultados con título, artista, año y, si se conocen, la tonalidad y el tempo.
  - Posibles sugerencias basadas en la librería.
- **Acciones:** filtrar, vista previa de la ficha, "Crear cover" y "Para más adelante" *(idea por validar)*.
- **Estados:** sin resultados, sin conexión y cargando.
- **Dependencias:** `arquitecto` (fuentes de datos) y `musicologo` (qué es una "época").

## P9. Interpretaciones (panel dentro del modo Interpretación de P4, F2)

- **Propósito:** grabar el sonido del piano como versión final del arreglo y elegir la mejor toma.
- **Contenido:**
  - Botón de grabar, medidor de nivel y tiempo transcurrido.
  - Lista de tomas de audio: nombre, fecha y duración, y una marca en la "versión final".
- **Acciones:**
  - Grabar y parar.
  - Escuchar.
  - Marcar como versión final (solo una por arreglo).
  - Renombrar y borrar (con confirmación).
  - Exportar WAV (24 bits) o MP3 (320 kbps).
  - Sin edición de audio (decisión de la autora).
- **Regla:** durante cada toma de audio, Sona registra también el MIDI de esa interpretación y lo asocia a la toma, solo para el vídeo MP4. No toca la partitura ni crea borradores. Una toma sin MIDI lleva la marca "sin MIDI".
- **Estados:**
  - Sin tomas.
  - Grabando.
  - Dispositivo no disponible.
  - Nivel de entrada demasiado alto (saturación) o demasiado bajo: aviso.
