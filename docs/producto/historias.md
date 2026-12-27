# Sona — Historias de usuario

> Documento del agente `producto`. Formato: *Como [rol], quiero [acción] para [beneficio]*, seguido de los criterios de aceptación (CA).
> "Yo" es la autora (pianista y arreglista, usuaria principal). Las pantallas (P0–P9) se describen en `pantallas.md` y las fases, en `mvp.md`.

---

## MVP, parte 1: "La ficha"

### H-001 Navegación
Como usuaria, quiero una barra lateral con las secciones principales para moverme sin perderme.
- CA1: Desde cualquier pantalla llego con un clic a Mi librería, Nueva y Ajustes.
- CA2: La sección activa se distingue.
- CA3: Se ve si el piano MIDI está conectado y cuál es.

### H-010 Ver mi librería
Como arreglista, quiero ver mis canciones con sus arreglos para retomar lo que estaba haciendo.
- CA1: La lista está agrupada por canción: título, artista (o "Composición propia"), tipo, tonalidad original y número de arreglos.
- CA2: Al desplegar una canción veo sus arreglos: nombre, origen, tonalidad del arreglo y última edición.
- CA3: Las canciones sin arreglos aparecen como "Solo ficha".
- CA4: Por defecto, el orden es la última edición, de la más reciente a la más antigua.
- CA5: Si la librería está vacía, veo un mensaje y "Crea tu primera canción" (en M1 se crean canciones, no arreglos; decisión de la autora, 2026-12-07).

### H-011 Filtrar la librería
Como arreglista, quiero filtrar y buscar para encontrar rápido una partitura.
- CA1: Filtros de origen ("Arreglos" o "Importadas sin editar"), de tipo y de tonalidad, que se pueden combinar.
- CA2: La búsqueda encuentra el título o el artista, sin distinguir mayúsculas ni tildes.
- CA3: Sin resultados, veo "Limpiar filtros".
- CA4: Los filtros se mantienen durante la sesión.

### H-020 Crear un cover buscando la canción
Como arreglista, quiero buscar una canción por título o artista para no introducir sus datos a mano.
- CA1: Obtengo resultados con el título, el artista, el álbum y el año.
- CA2: Al elegir uno, se crea la canción y se abre su ficha.
- CA3: Si la canción ya está en mi librería, se me ofrece abrir su ficha o crear otro arreglo de ella. No se crea una canción duplicada.
- CA4: Sin resultados o sin conexión, puedo "Introducir a mano".

### H-021 Crear una composición propia
Como compositora, quiero crear una canción sin buscarla.
- CA1: Introduzco el título, la tonalidad, el compás y el tempo (por defecto: Do mayor, 4/4, 90 bpm).
- CA2: Se abre su ficha, sin las secciones de datos externos.

### H-022 Introducir una canción a mano
Como arreglista, quiero dar de alta un cover aunque no aparezca en la búsqueda.
- CA1: Basta con el título y el artista. El resto es editable.
- CA2: Si hay conexión, puedo pedir a la IA que intente rellenar la ficha.

### H-025 Varios arreglos de la misma canción
Como arreglista, quiero tener varios arreglos de una canción (por ejemplo, uno sencillo y otro avanzado) que compartan su ficha.
- CA1: Desde la ficha o la librería puedo crear un "Nuevo arreglo" de una canción existente, y ponerle nombre.
- CA2: Todos los arreglos de una canción comparten la misma ficha. Si corrijo la ficha, el cambio se ve desde todos.
- CA3: Cada arreglo tiene su propia tonalidad, tempo y compás. Por defecto, toma los de la ficha.
- CA4: Puedo renombrar y duplicar un arreglo. La copia lleva su partitura y sus grabaciones, y a partir de ahí es independiente.
- CA5: Al borrar una canción, se me avisa de cuántos arreglos se borrarán.
- CA6: Puedo borrar un solo arreglo, previa confirmación. La canción y su ficha se quedan.

### H-030 Ver la ficha de una canción
Como arreglista, quiero ver en una pantalla la tonalidad, el tempo, el compás, los acordes, la letra y el contexto para no buscarlos a mano.
- CA1: Se muestran todas las secciones, aunque alguna esté vacía.
- CA2: Las secciones aparecen a medida que llegan sus datos. Una fuente con error no bloquea las demás.
- CA3: La ficha se guarda y se puede consultar sin conexión.
- CA4: La ficha muestra la lista de arreglos de la canción.

### H-031 Saber de dónde sale cada dato
Como arreglista, quiero ver la procedencia de cada dato para saber qué comprobar.
- CA1: Cada dato musical indica su procedencia: una fuente con nombre, "IA, por verificar" o "Editado por mí".
- CA2: Si las fuentes no coinciden, veo todos los valores y elijo uno.
- CA3: El contexto incluye enlaces a sus fuentes.

### H-032 Corregir la ficha
Como arreglista, quiero corregir cualquier dato y marcarlo como verificado porque mi oído manda.
- CA1: Puedo editar cualquier campo.
- CA2: Un campo editado pasa a "Editado por mí" y no se sobrescribe al regenerar.
- CA3: Puedo marcar un dato como verificado sin cambiarlo.

### H-033 Acordes sugeridos
Como arreglista, quiero una progresión sugerida como punto de partida.
- CA1: Los acordes aparecen en cifrado americano, por secciones si es posible.
- CA2: Se marcan como "IA, por verificar" hasta que los edite o verifique.
- CA3: Puedo regenerarlos.

### H-034 Letra
Como arreglista, quiero ver la letra para orientarme.
- CA1: Si se encuentra, se muestra completa. Si no, puedo pegarla a mano.
- CA2: La app no ofrece compartir ni exportar la letra (uso personal, confirmado por la autora).

### H-035 Contexto
Como arreglista, quiero saber de qué trata la canción, cómo se compuso y alguna curiosidad para interpretarla con intención.
- CA1: El texto se divide en "De qué trata", "Cómo se compuso" y "Curiosidades".
- CA2: Cada afirmación relevante tiene su fuente enlazada.
- CA3: Lo guardado no se vuelve a pedir si no lo pido yo.
- CA4: Si regenerar es una acción cara, se me avisa antes (H-073).

### H-036 Estructura de la canción (deseable)
Como arreglista, quiero ver las secciones de la canción para planificar el arreglo.
- CA1: Lista ordenada de secciones, con sus acordes si se conocen.
- CA2: Marcada como "por verificar" y editable.
- *Si resulta compleja, pasa a la F3.*

### H-037 Ámbito de la melodía
Como arreglista, quiero saber la nota más grave y la más aguda de la melodía para ver si cabe cómoda en la mano derecha en la tonalidad que elija.
- CA1: La ficha muestra el ámbito (por ejemplo, "La3 – Mi5") con su procedencia ("IA, por verificar" o "Editado por mí").
- CA2: Puedo editarlo.
- CA3: Si elijo ver la ficha en otra tonalidad (H-038), el ámbito se muestra transportado.
- *En M2, el ámbito se podrá calcular a partir de lo tocado (ver `docs/musica/ficha.md`).*

### H-038 Acordes en la tonalidad de mi arreglo
Como arreglista, quiero ver los acordes de la ficha transportados a la tonalidad de mi arreglo para no transportarlos de cabeza.
- CA1: La ficha tiene un selector "Ver en", con la tonalidad original, la de cada arreglo de la canción y cualquier otra tonalidad.
- CA2: Al cambiarlo, los acordes (y el ámbito) se muestran transportados, con la ortografía correcta de la tonalidad destino.
- CA3: Transportar solo cambia la vista. Los datos guardados siguen en la tonalidad original.
- CA4: Se indica de forma visible que la vista está transportada (por ejemplo, "Vista en Re mayor; original en Fa mayor").

### H-070 Configurar la IA
Como usuaria, quiero introducir mi clave de la API de Claude para activar las funciones de IA.
- CA1: Introduzco la clave, la pruebo y veo "Funciona" o un error comprensible.
- CA2: La clave nunca se vuelve a mostrar completa.
- CA3: Sin clave, la app funciona, y las funciones de IA aparecen desactivadas con un enlace a Ajustes.

### H-071 Probar el piano
Como pianista, quiero comprobar que la app detecta mi piano (Roland FP-30X por USB).
- CA1: Veo el dispositivo detectado y puedo elegirlo si hay varios.
- CA2: Al tocar, las teclas se iluminan en un piano de muestra.
- CA3: Si no se detecta, veo consejos (cable, encendido, otra app ocupándolo).

### H-072 Créditos de las fuentes
Como usuaria, quiero que la app cumpla las condiciones de las fuentes de datos.
- CA1: "Acerca de" incluye los créditos y el enlace visible a GetSongBPM, MusicBrainz, LRCLIB y Wikipedia.
- CA2: Aparece el aviso de que las letras son solo para uso personal.

### H-073 Controlar el gasto de IA
Como usuaria que aún no sabe cuánto quiere gastar, quiero ver y limitar el gasto de IA para que no me sorprenda la factura.
- CA1: En Ajustes veo el gasto estimado del mes en curso, **en euros**.
- CA2: Puedo fijar un límite mensual opcional, en euros. Por defecto está vacío (sin límite).
- CA3: Antes de una **acción cara** (coste estimado de 0,05 USD o más, por ejemplo regenerar el contexto con búsqueda web) veo un aviso con el coste aproximado en euros. Puedo desactivar estos avisos.
- CA4: Al alcanzar el límite, las funciones de IA se pausan con un aviso claro y el resto de la app sigue funcionando.
- CA5: Ajustes recuerda que la cuenta de Anthropic es individual y de **recarga manual**. Si el saldo se agota, el error de la API se muestra de forma comprensible ("Sin saldo en tu cuenta de Anthropic"). Ver ADR 0006.

---

## MVP, parte 2: "Tocar y que quede en partitura"

### H-040 Modos del espacio de trabajo
Como arreglista, quiero cambiar de modo (Tocar/Grabar, Editar, Reproducir) para que cada zona tenga el tamaño adecuado.
- CA1: Un selector visible y un atajo para cada modo.
- CA2: Cada modo redistribuye las zonas según P4.
- CA3: Al cambiar de modo no se pierde el cursor ni la selección.

> **Hecho (2026-12-25, SONA-60).** Ctrl+1, Ctrl+2 y Ctrl+3. El cursor va por compases; seleccionar notas llega con la edición (H-048, SONA-63).

### H-041 Resumen de la ficha mientras trabajo
Como arreglista, quiero ver el resumen de la ficha en un panel lateral para no salir del arreglo.
- CA1: El panel muestra la tonalidad, el tempo, el compás, los acordes y la estructura (si existe), con un enlace a la ficha completa.
- CA2: Se puede plegar.

### H-042 Cascada y piano
Como pianista, quiero ver mis notas en una cascada sobre el piano, como en Synthesia.
- CA1: Al grabar, cada nota nace en su tecla y **sube**. Su longitud es su duración.
- CA2: Al reproducir, las notas **caen** y llegan a la tecla cuando suenan.
- CA3: Un color por mano, igual en la cascada y en el piano.
- CA4: Las teclas pulsadas se iluminan.
- CA5: No noto retraso visual al tocar.
- CA6: Puedo elegir entre cascada simple, mágica y sin animación, y se recuerda.

> **Hecho (2026-12-26, SONA-67),** salvo la caída en movimiento (CA2): en Reproducir, las notas esperan en pausa desde el compás del cursor y echan a andar con la reproducción (SONA-68). Lo que se toca aún no tiene mano (SONA-70): su color va del morado al cian, del grave al agudo (autora, 2026-12-26).
>
> **Cascada mágica (2026-12-26, SONA-81, opcional):** al tocar, salen de las teclas columnas de luz que se van curvando, con hebras irregulares, humo y chispas; más luz cuanto más fuerte se toca, y el humo sigue mientras el pedal mantiene la nota. Es solo decoración: con animaciones reducidas o alto contraste se ve la simple. En Reproducir no se puede elegir (SONA-68).

### H-043 Grabar con metrónomo
Como arreglista, quiero grabar con metrónomo para que la partitura salga alineada al compás.
- CA1: El tempo y el compás son, por defecto, los del arreglo.
- CA2: Hay un pre-conteo configurable (por defecto, un compás).
- CA3: Cada compás terminado aparece escrito en la partitura, o en el borrador si corresponde (H-052).
- CA4: La grabación empieza en el compás del cursor.
- CA5: La toma original se conserva.

### H-044 Grabar libre
Como pianista que suele tocar libre, quiero grabar sin metrónomo.
- CA1: Puedo grabar con el metrónomo apagado.
- CA2: Durante la grabación veo la cascada. La partitura no se escribe en directo.
- CA3: **"Seguir mi pulso"** viene activado por defecto. La app sigue internamente mis aceleraciones y frenadas para colocar bien las notas, pero la partitura resultante tiene **un único tempo**. Este seguimiento no se ve ni se edita.
- CA4: Puedo desactivar "Seguir mi pulso" (la toma se ajusta entonces a un tempo constante).
- CA5: Al parar, paso al modo Ajustar pulso.

### H-045 Ajustar el pulso de una toma libre
Como arreglista, quiero indicar dónde empieza lo que toqué libre y dónde cae un compás concreto para convertirlo en partitura, y después corregir a mano.
- CA1: Veo la toma como un piano roll con una rejilla de tiempos encima.
- CA2: Puedo fijar el tempo y el compás.
- CA3: **Ancla 1, el inicio:** marco qué nota es el primer tiempo.
- CA4: **Ancla 2 (opcional):** marco una nota y digo "esta nota es el tiempo 1 del compás N". La rejilla se ajusta entre las dos anclas.
- CA5: Veo una vista previa de la partitura antes de confirmar.
- CA6: Al confirmar, el resultado se escribe en la partitura o en un borrador, según H-052.
- CA7: Si la toma acaba como **borrador**, el tempo fijado en Ajustar pulso **no cambia el tempo del arreglo**. Si se escribe directamente sobre un arreglo vacío, ese tempo pasa a ser el del arreglo.
- *Fuera del MVP: mapa de tempo editable (mover tiempos sueltos). Detalle técnico en ADR 0004 y `docs/musica/cuantizacion.md`.*

### H-046 Reparto entre manos
Como arreglista, quiero que la app reparta las notas entre las claves de sol y de fa para no hacerlo a mano.
- CA1: Al grabar o importar un MIDI, cada nota se asigna automáticamente a una mano.
- CA2: Puedo mover una nota, un acorde o una selección al otro pentagrama.
- CA3: Los colores de la cascada siguen el reparto.

### H-047 Notación mínima
Como arreglista, quiero una partitura de piano legible con lo imprescindible.
- CA1: Dos pentagramas unidos, con clave, armadura y compás.
- CA2: Notas, silencios, puntillos, alteraciones y notas simultáneas (acordes).
- CA3: Las notas que cruzan la barra de compás llevan ligadura de prolongación.
- CA4: Las alteraciones siguen la tonalidad, y puedo cambiar su ortografía.
- CA5: En el modo Editar, la partitura se reparte en varios sistemas.
- CA6: **Adornos** (acciaccaturas y notas de paso muy rápidas): al grabar salen como notas normales, que corrijo a mano. La app nunca los elimina por su cuenta.
- CA7: Si al grabar aparecen tresillos con frecuencia, la app **sugiere** cambiar a un compás compuesto equivalente (4/4 → 12/8, 2/4 → 6/8). **Nunca cambia el compás sin mi confirmación.** Ver `docs/musica/cuantizacion.md`.
- CA8: En el MVP no se pueden crear tresillos ni editarlos nota a nota. Los que llegan de un MusicXML importado se dibujan, se reproducen y se exportan, y solo se pueden borrar o sustituir como grupo entero (H-023).

### H-053 Dos voces por mano
Como arreglista de covers, quiero escribir la melodía y el acompañamiento en la misma mano con voces separadas, porque es como se escribe un cover a piano.
- CA1: Cada pentagrama admite hasta dos voces: la voz 1 con las plicas hacia arriba y la voz 2 con las plicas hacia abajo.
- CA2: Cada voz tiene su propio ritmo. Los silencios de cada voz se muestran (o se ocultan) de forma legible.
- CA3: Puedo pasar una nota o una selección a la voz 1 o a la voz 2 con el ratón.
- CA4: Al añadir notas con el ratón, elijo en qué voz escribo.
- CA5: Las dos voces se conservan al exportar e importar MusicXML.
- CA6: Al grabar, la app intenta separar las voces de forma automática *(deseable; depende de `musicologo`)*. Como mínimo, todo va a la voz 1 y la corrijo a mano.

### H-048 Editar con ratón
Como arreglista, quiero corregir la partitura con el ratón, como en MuseScore.
- CA1: Puedo seleccionar una nota, un acorde o un rango.
- CA2: Puedo cambiar la altura (arrastrar o flechas) y la duración (paleta).
- CA3: Puedo añadir una nota (duración y clic en el pentagrama) y borrarla (se convierte en silencio).
- CA4: Puedo ligar y desligar, e insertar y borrar compases.
- CA5: Puedo cambiar la tonalidad, el compás o el tempo desde un compás.
- CA6: Al seleccionar una nota, suena (si está activado).

### H-049 Deshacer y rehacer
Como arreglista, quiero deshacer y rehacer cualquier cambio para experimentar sin miedo.
- CA1: Ctrl+Z y Ctrl+Y (o Ctrl+Mayús+Z) funcionan para cualquier edición, grabación, importación o acción sobre un borrador.
- CA2: Los botones están visibles en la barra.
- CA3: El historial de deshacer dura mientras el arreglo está abierto y **se borra al cerrarlo**. El trabajo guardado no se pierde.

> **Hecho para la partitura (2026-12-26, SONA-62).** Las ediciones, las grabaciones, las importaciones y los borradores entran en el historial con sus tickets.

### H-050 Reproducir
Como arreglista, quiero escuchar el arreglo con un cursor.
- CA1: Reproduce desde el cursor con sonido de piano.
- CA2: El cursor avanza y la cascada cae sincronizada.
- CA3: Puedo cambiar el tempo de reproducción sin cambiar el de la partitura.
- CA4: Puedo reproducir solo una mano *(deseable)*.

> **Hecho (2026-12-27, SONA-68).** Parar deja el cursor en el compás que sonaba; al llegar al final, vuelve al compás desde el que se empezó. El tempo va del 50 % al 150 % del escrito. Con una sola mano, la otra también cae, para poder tocarla encima, pero ni suena ni enciende sus teclas. El sonido al elegir una nota (H-048 CA6) funciona ya con un clic en Editar; con el teclado llegará con la edición (SONA-63).

### H-051 Guardado automático
Como usuaria, quiero que mi trabajo se guarde solo.
- CA1: Cada cambio se guarda solo, y veo "Guardado" o "Guardando…".
- CA2: Tras un cierre inesperado, recupero el último estado, con las tomas y los borradores incluidos.

> **Hecho para la partitura (2026-12-25, SONA-61).** En un cierre inesperado se puede perder, como mucho, lo cambiado en el último segundo. Las tomas y los borradores se completan con la grabación.

### H-052 Borradores de toma
Como arreglista, quiero que grabar sobre compases con notas no los sobrescriba, sino que deje la toma como borrador para elegir.
- CA1: Si todos los compases del rango grabado están vacíos, la toma se escribe directamente.
- CA2: Si alguno tiene notas, la toma entera queda como borrador y la partitura no cambia.
- CA3: Encima del rango aparece una marca por cada borrador ("Toma 2", "Toma 3"…). Puede haber varios en el mismo rango.
- CA4: Con un borrador seleccionado puedo ver su vista previa en la partitura (resaltada) y escucharlo.
- CA5: **Aceptar** sustituye los compases del rango por el borrador. **Descartar** lo elimina. Las dos acciones se pueden deshacer.
- CA6: Los borradores se guardan entre sesiones y no se exportan.
- CA7: Un contador en la barra indica cuántos borradores hay pendientes, y puedo saltar al siguiente.
- CA8: Al previsualizar un borrador, los sistemas de la partitura pueden recolocarse (el borrador puede ocupar más o menos espacio). Al salir de la vista previa, vuelven a su sitio.
- *Fuera del MVP (F3): editar un borrador, compararlos lado a lado, aceptar solo una parte y el historial de descartados.*

### H-054 Tomas de este arreglo
Como arreglista, quiero volver a convertir una toma que ya grabé, por ejemplo con otro tempo o con otras anclas, sin tener que tocarla de nuevo.
- CA1: Un menú "Tomas de este arreglo" lista las tomas MIDI guardadas (fecha, rango, si fueron libres o con metrónomo).
- CA2: Al elegir una, puedo volver a cuantizarla (Ajustar pulso para las libres; tempo y compás para las de metrónomo).
- CA3: El resultado entra como borrador si los compases tienen notas (H-052).
- *Limpieza o borrado de tomas antiguas: F3.*

### H-074 Calibrar el metrónomo
Como pianista, quiero calibrar el retardo entre el metrónomo y mi piano para que lo que toco a tiempo quede a tiempo en la partitura.
- CA1: En Ajustes hay una prueba de calibración: toco al ritmo de unos clics y la app calcula el retardo y lo guarda.
- CA2: La pantalla recomienda usar **auriculares con cable** durante la calibración y la grabación (los Bluetooth añaden retardo).
- CA3: Puedo repetir la calibración o volver al valor por defecto.

### H-023 Importar MusicXML
Como usuaria de MuseScore, quiero importar un MusicXML para seguir trabajando en Sona.
- CA1: Acepta ficheros `.musicxml`, `.mxl` y `.xml` con partitura de piano.
- CA2: Asocio el fichero a una canción existente o nueva y le pongo nombre al arreglo.
- CA3: Veo un resumen y un aviso de lo que se perderá.
- CA4: Se abre en P4 con el origen "Importada".
- CA5: Los **tresillos** del fichero se conservan: se dibujan, se reproducen y se exportan.
- CA6: En el MVP, un tresillo solo se puede **borrar o sustituir como grupo entero**. Si intento editar una nota suelta dentro de él, se me explica que la edición nota a nota llegará en la F3. Ver `docs/musica/notacion-mvp.md`.

### H-024 Importar MIDI
Como arreglista, quiero importar un MIDI para convertirlo en una partitura editable.
- CA1: Acepta ficheros `.mid` y `.midi`.
- CA2: Usa el tempo y el compás del fichero, o me los pide.
- CA3: Aplica el reparto entre manos (H-046) y entre voces (H-053), con un aviso para revisarlo.
- CA4: Si el MIDI no está alineado al pulso, puedo usar Ajustar pulso (H-045).

### H-012 Una importada pasa a ser un arreglo al editarla
- CA1: Al guardar la primera edición, su origen cambia de "Importada" a "Arreglo".
- CA2: Deja de aparecer en "Importadas sin editar".

### H-060 Exportar MusicXML y MIDI
Como usuaria de MuseScore, quiero exportar mi arreglo para maquetarlo e imprimirlo allí.
- CA1: Exporto a MusicXML y MIDI desde P4 y desde la librería.
- CA2: El MusicXML abierto en MuseScore conserva los pentagramas, las **voces**, las notas, las duraciones, las ligaduras, la armadura, el compás, el tempo y la ortografía.
- CA3: El MIDI conserva las notas, los tiempos y el tempo, y separa cada mano en su pista (o canal).
- CA4: Los borradores no se exportan, y se me avisa si hay alguno pendiente.
- CA5: Al terminar, puedo abrir la carpeta.
- CA6: El formato por defecto es **`.musicxml`** (sin comprimir).

---

## Fase 2: "Mi interpretación"

### H-300 Grabar el audio de mi piano
Como pianista, quiero grabar el sonido de mi piano como versión final de un arreglo para asociar a cada cover mi propia interpretación.
- CA1: En el modo Interpretación de un arreglo pulso Grabar, y Sona graba el audio del FP-30X recibido por USB.
- CA2: Antes y durante la grabación veo un medidor de nivel, con un aviso si satura o si llega muy bajo.
- CA3: La grabación es independiente de la partitura y de las tomas MIDI: no las modifica.
- CA4: Mientras grabo, puedo ver la partitura para leerla (sin seguimiento automático).
- CA5: Si el dispositivo de audio no está disponible, se me explica cómo configurarlo en Ajustes.
- CA6: Durante la toma de audio, Sona registra también el MIDI de esa misma interpretación y lo guarda asociado a la toma. Sirve solo para el vídeo (H-500): no modifica la partitura, no crea borradores y no aparece como toma MIDI del editor.
- CA7: Si el MIDI no está disponible durante la toma (por ejemplo, el piano no envía MIDI), el audio se graba igualmente, y la toma se marca como "sin MIDI" (no servirá para un vídeo con cascada).

### H-301 Elegir mi mejor toma de audio
Como pianista, quiero grabar varias tomas y marcar una como versión final.
- CA1: Veo la lista de tomas con el nombre, la fecha y la duración.
- CA2: Puedo escuchar, renombrar y borrar (con confirmación) cualquier toma.
- CA3: Puedo marcar una toma como "versión final". Solo hay una por arreglo.
- CA4: En la librería, los arreglos con versión final llevan un icono y se pueden filtrar.
- *Sin edición de audio (decisión de la autora).*

### H-302 Exportar mi interpretación
- CA1: Exporto una toma de audio a **WAV (24 bits)** o **MP3 (320 kbps)**.

### H-303 Configurar la entrada de audio
- CA1: En Ajustes elijo el dispositivo de entrada (el FP-30X como audio USB) y hago una grabación de prueba.

## Fase 3: "Asistencia y notación completa" (resumen)

- **H-400 Chat con la IA**, con el contexto de la ficha y de la partitura.
- **H-401 Sugerencias aplicables** (acordes, rearmonización, ornamentos), que se presentan como borradores sobre la partitura.
- **H-402 Cifrado americano** sobre el pentagrama.
- **H-403 Tresillos (crearlos y editarlos nota a nota, también al grabar), dinámicas y articulaciones.** En el MVP los tresillos ya se dibujan, se reproducen y se exportan, y se pueden borrar o sustituir como grupo (H-023).
- **H-404 Pedal:** solo la indicación general "Con pedal" al principio de la pieza o de una sección. No se escribe cada cambio de pedal (decisión de la autora).
- **H-405 Borradores avanzados:** editar, comparar, aceptar una parte e historial.
- **H-407 Limpieza de tomas antiguas:** borrar tomas MIDI y de audio que ya no se usan, para liberar espacio.
- **H-406 Exportar PDF.**

## Fase 4: "Compartir y descubrir" (resumen)

- **H-500 Exportar vídeo MP4** con la cascada y el piano (decisión de la autora):
  - CA1: Si el arreglo tiene tomas de audio con MIDI, puedo elegir una (por defecto, la versión final). El vídeo usa **el audio de esa toma y su MIDI** para la cascada, así que lo que se ve coincide con lo que suena.
  - CA2: En lugar de eso, puedo elegir la **partitura con audio sintetizado**.
  - CA3: Si el arreglo no tiene ninguna toma de audio (o ninguna con MIDI), la única opción es la partitura con audio sintetizado.
- **H-501 Exportar el audio sintetizado** de la partitura (WAV y MP3).
- **H-502 Letra bajo las notas**, introducida a mano.
- **H-503 Descubrir canciones** (P8).

---

## Preguntas pendientes con la autora

El alcance funcional del MVP y de la fase 2 está cerrado. La propuesta de control del gasto (H-073) está validada. La cifra del límite se propondrá con el coste real medido en el MVP parte 1.

La pregunta de **planificación** también está resuelta: M2 se divide en dos entregas, con las dos voces por mano en la primera (autora, 2026-12-24). El reparto está en `mvp.md`, "Dos entregas".
