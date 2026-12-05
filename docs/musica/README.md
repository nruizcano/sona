# Música — especificaciones del dominio

> Documentos del agente `musicologo`. Traducen decisiones musicales a reglas, datos y algoritmos implementables.
> No deciden tecnología: lo que depende de ella aparece como **[arquitecto]**. Lo que necesita a la autora aparece como **[autora]**.

## Índice

| Documento | Capacidad | Fase |
|---|---|---|
| [cuantizacion.md](cuantizacion.md) | De toma MIDI en crudo a ritmo escrito: rejilla, Ajustar pulso, rubato, acordes, adornos, duraciones | M2 |
| [ortografia.md](ortografia.md) | Deletreo enarmónico según la tonalidad y alteraciones visibles | M2 |
| [manos-y-voces.md](manos-y-voces.md) | Reparto automático entre manos y separación en dos voces por mano | M2 |
| [notacion-mvp.md](notacion-mvp.md) | Cómo partir figuras según el compás, silencios, barras, plicas, reglas de dos voces | M2 |
| [ficha.md](ficha.md) | Datos útiles para arreglar, formato de acordes y estructura, qué puede hacer el LLM | M1 |
| [sugerencias-ia.md](sugerencias-ia.md) | Detección de acordes, cifrado y formato y criterios de las sugerencias de IA | F3 |
| [pedal.md](pedal.md) | Pedal de resonancia (CC64) a partitura | F3 |
| [epocas.md](epocas.md) | Taxonomía de "época" para Descubrir | F4 |
| [modelo-dominio.md](modelo-dominio.md) | Revisión del modelo de la ADR 0001 (D3) y peticiones para `arquitecto` | M2 |
| [terminologia.md](terminologia.md) | Terminología en español y en inglés británico (en-GB): notas, octavas, figuras, compases, acordes, piano y arreglo; tabla de equivalencias y reglas del formateo por idioma (SONA-9, con la ADR 0012) | Transversal |

## Decisiones de la autora (2026-12-04)

| # | Pregunta | Decisión | Dónde |
|---|---|---|---|
| 1 | Seguidor de pulso y dos anclas en Ajustar pulso | "Seguir mi pulso" activado por defecto en grabación libre; dos anclas incluidas | [cuantizacion.md](cuantizacion.md), 5 |
| 2 | Adornos en el MVP | Se escriben como notas normales y ella los corrige | [cuantizacion.md](cuantizacion.md), 6.3 |
| 3 | Extensión de mano | Décima: `maxSpan` = 16 semitonos por defecto | [manos-y-voces.md](manos-y-voces.md), A.2 |
| 4 | Sugerir 12/8 si casi todo son tresillos | Sí | [cuantizacion.md](cuantizacion.md), 10 |
| 5 | Tresillos de un MusicXML importado | Se conservan aunque no se puedan editar | [cuantizacion.md](cuantizacion.md), 10; [notacion-mvp.md](notacion-mvp.md); [modelo-dominio.md](modelo-dominio.md) |
| 6 | Ámbito de la melodía y acordes transportados | Sí, los dos | [ficha.md](ficha.md), 6 |
| 7 | Pedal | Basta la indicación "Con pedal" | [pedal.md](pedal.md), 3 |
| 8 | Lista de épocas | Válida para empezar | [epocas.md](epocas.md) |

Las decisiones sobre los dos idiomas de la interfaz (2026-12-05: cifrado americano con latino opcional en español, preferencia de solfeo o letras solo en español, "Estrofa" y "Outro", "voicing", ortografía -ise, grados en minúscula para menores, `♩ = 90` y "BPM") están en [terminologia.md](terminologia.md), sección 9. Las pendientes para `arquitecto` están en [modelo-dominio.md](modelo-dominio.md) y en [terminologia.md](terminologia.md).

## Convenciones de estos documentos

Estos documentos se escriben en español. La interfaz de Sona está en español y en inglés británico (en-GB): las equivalencias y las reglas para mostrar notas, figuras y acordes en cada idioma están en [terminologia.md](terminologia.md).

- **Alturas:** nombres en español con octava científica: **do4 = do central = MIDI 60** (la4 = 440 Hz = MIDI 69). Ojo: en parte de la tradición española el do central se llama do3; aquí siempre do4.
- **Cifrado americano** entre paréntesis cuando ayuda: la menor (Am), sol séptima (G7).
- **Duraciones** en fracciones de redonda: redonda = 1, blanca = 1/2, negra = 1/4, corchea = 1/8, semicorchea = 1/16, fusa = 1/32. Negra con puntillo = 3/8. Tresillo de corcheas = 1/12 cada una.
- **Posiciones** dentro del compás en la misma unidad, desde 0. En 4/4, el tiempo 3 está en la posición 1/2.
- **Conteo** para los ejemplos rítmicos: `1 y 2 y 3 y 4 y` (corcheas) y `1 e y a` (semicorcheas).
- **Pulso** (*beat*): negra en compases simples (2/4, 3/4, 4/4); negra con puntillo en compuestos (6/8, 9/8, 12/8); blanca en 2/2.

## Qué se resuelve con reglas y qué con LLM

| Capacidad | Reglas / Tonal | LLM |
|---|---|---|
| Cuantización, figuras, ligaduras, silencios | **Todo** (determinista y testeable) | Nada |
| Ortografía enarmónica | **Todo** (tablas + contexto, primitivas de Tonal) | Nada |
| Reparto entre manos y voces | **Todo** (coste mínimo, búsqueda en haz) | Nada |
| Detección de tonalidad de lo tocado | Perfiles de tonalidad (Krumhansl) | Solo para desempatar si se quiere |
| Detección de acordes de lo tocado | Segmentación + `Chord.detect` de Tonal | Nada |
| Grados romanos de una progresión | Tonal (dada la tonalidad) | Nada |
| Estructura de la canción | Repeticiones en la letra sincronizada (LRCLIB) y su duración | Nombrar secciones, acordes por sección (por verificar) |
| Progresión de una canción conocida | Validación (sintaxis, grados, coherencia con la tonalidad) | Propuesta (por verificar) |
| Rearmonización, ornamentos, patrones | Realización en notas concretas, comprobaciones de tocabilidad y choques con la melodía | Qué hacer, dónde y por qué |
| Época y estilo | Década a partir del año | Asignar movimiento o estilo a partir de etiquetas |

Principio general: **el LLM decide el *qué* musical (armonía, técnica, intención); las reglas deciden el *cómo* (notas exactas, figuras, ortografía, tocabilidad).** Todo lo que el LLM devuelve se valida con reglas antes de mostrarse.

## Banco de pruebas (recomendación transversal)

Casi todos los umbrales de estos documentos son **valores iniciales a afinar**. Propuesta: que la autora grabe un pequeño corpus (10–15 fragmentos de 8 compases de covers reales, con metrónomo y libres, y la partitura correcta de cada uno escrita en MuseScore). Con él se miden: compases que salen bien sin tocar nada, notas mal repartidas entre manos, compases con voces mal separadas. Son tests de regresión para cada ajuste de parámetros.
