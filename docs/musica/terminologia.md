# Terminología musical en español y en inglés británico (en-GB)

> Agente `musicologo`. Ticket SONA-9. Define el **contenido musical** de la interfaz en los dos idiomas de Sona: español de España (`es`) e inglés del Reino Unido (`en-GB`).
> La parte técnica (librería de i18n, formato de los catálogos, dónde vive el módulo de formateo) es de la ADR 0012 de `arquitecto`. Lo que depende de ella aparece como **[arquitecto]**. Lo que necesita a la autora aparece como **[autora]**.
> El inglés americano (en-US) aparece solo como referencia, para **no** usarlo por error.

## 0. Principios

1. **El modelo no se traduce.** Los datos musicales se guardan en un formato neutro y no ligado a ningún idioma, como ya fija [modelo-dominio.md](modelo-dominio.md):
   - altura: `midi` + `spelling` (`step` = letra `C`…`B`, `alter` −2…+2, `octave` científica);
   - figura: `base` (1, 2, 4… 64), `dots`, `tuplet`;
   - tonalidad: `{ tonic: "Eb", mode: "major" }`;
   - acordes: cifrado americano en ASCII que Tonal sabe analizar (`F#m7`, `Bbmaj7`, `C/E`);
   - técnicas, patrones y tipos de sección: identificadores cerrados (`secondary_dominant`, `alberti`, `chorus`).
   Nunca se guarda un texto traducido ("fa♯", "crotchet") como dato.
2. **Todo lo que se ve se formatea al presentarlo**, según el idioma de la interfaz y dos preferencias de nombres (sección 9, decisiones 1 y 2). Si la autora cambia de idioma, toda la partitura, la ficha y los paneles cambian sin tocar los datos.
3. **Lo que entra se normaliza** al modelo: MusicXML, MIDI, respuestas del LLM y lo que escribe la autora (por ejemplo, un acorde tecleado en la ficha).
4. **Cuatro contextos de escritura** para el mismo dato:
   - **pentagrama**: símbolos gráficos, sin texto (la armadura, la figura, el ♯ delante de la nota). Es igual en los dos idiomas;
   - **etiqueta corta** en la interfaz: `fa♯4`, `F♯4`, `Mi♭ mayor`, `E♭ major`;
   - **texto corrido** (explicaciones, avisos): "la melodía baja a la3", "the melody drops to A3";
   - **forma larga accesible** (lector de pantalla, *tooltips*): "fa sostenido 4", "F sharp 4".
5. **El español tiene palabras ambiguas que el inglés separa.** En los catálogos deben ser **claves distintas** aunque en español coincida el texto:

| Palabra en español | Significado 1 | Significado 2 | en-GB |
|---|---|---|---|
| **compás** | unidad entre barras ("compás 12") | indicación de compás ("compás de 3/4") | *bar* / *time signature* |
| **tiempo** | pulso dentro del compás ("tiempo 3") | velocidad (mejor "tempo") | *beat* / *tempo* |
| **tono** | intervalo de 2 semitonos | tonalidad, en lenguaje coloquial ("bajar un tono") | *tone* / *key* |
| **MI** / **mi** | mano izquierda | la nota mi | *LH* / *E* |
| **ligadura** | de prolongación | de expresión | *tie* / *slur* |
| **cifrado** | símbolos de acorde (C7) | bajo cifrado barroco (fuera de Sona) | *chord symbols* / *figured bass* |

Regla para `front`: en español, "tempo" siempre con esa palabra (nunca "tiempo" con el sentido de velocidad). Las abreviaturas de mano van siempre en mayúsculas (**MD**, **MI**) y, si caben, se prefiere la forma completa ("mano izquierda") en frases donde también aparecen nombres de nota.

## 1. Nombres de notas y alteraciones

### 1.1 Notas

| `step` | es | en-GB |
|---|---|---|
| C | do | C |
| D | re | D |
| E | mi | E |
| F | fa | F |
| G | sol | G |
| A | la | A |
| B | si | B |

- **Español:** los nombres de las notas son nombres comunes y se escriben **con minúscula** (RAE y ASALE, *Ortografía*, cap. IV): "en fa mayor", "la melodía sube a mi5". Llevan **mayúscula inicial solo cuando empiezan una etiqueta, un título o una frase**: "Mi♭ mayor", "Fa♯4" como primer elemento de un campo. Es la convención que ya usan [ficha.md](ficha.md) ("Mi♭ mayor (E♭)") y el resto de `docs/musica/`.
  - No se usa la convención de "mayúsculas para mayor, minúsculas para menor" que aparece en algunos textos técnicos: el modo se escribe siempre con palabra (mayor, menor).
  - Plural (raro en la interfaz): dos, res, mis, fas, soles, las, sis.
- **en-GB:** letra mayúscula siempre: "in F major", "the melody rises to E5". En inglés británico no se usa el solfeo para nombrar notas fijas: el *tonic sol-fa* británico (*doh, ray, me, fah, soh, lah, te*) es **móvil** (doh es la tónica de cada tonalidad). Por eso en en-GB no se ofrece "do re mi".
- No se usa la H alemana (si natural) en ningún idioma.

### 1.2 Alteraciones

| `alter` | Símbolo | Unicode | ASCII (datos y entrada) | es (corto / largo) | en-GB (corto / largo) |
|---|---|---|---|---|---|
| +2 | 𝄪 | U+1D12A | `##` (Tonal) o `x` | fa𝄪 / fa doble sostenido | F𝄪 / F double sharp |
| +1 | ♯ | U+266F | `#` | fa♯ / fa sostenido | F♯ / F sharp |
| 0 (explícito) | ♮ | U+266E | — | fa♮ / fa becuadro | F♮ / F natural |
| −1 | ♭ | U+266D | `b` | si♭ / si bemol | B♭ / B flat |
| −2 | 𝄫 | U+1D12B | `bb` | si𝄫 / si doble bemol | B𝄫 / B double flat |

Reglas de presentación:
- **En la interfaz, siempre símbolos** (♯ ♭ ♮ 𝄪 𝄫), pegados a la letra o la sílaba y sin espacio: `fa♯4`, `B♭3`. Las letras `#` y `b` solo en datos, en la entrada de texto y como alternativa si falta el glifo.
- **El becuadro solo se escribe cuando es información**: en el inspector de una nota cuya alteración se muestra en el pentagrama, o en "alteración: becuadro". En la ficha o en el ámbito, una nota natural se escribe sin ♮ ("fa4", no "fa♮4").
- **Forma larga en en-GB sin guion:** "F sharp minor", "B flat major". La forma con guion ("F-sharp minor") es la habitual en textos americanos. Es una recomendación de estilo (ver fuentes).
- **Glifos fuera del plano básico:** 𝄪 y 𝄫 están en el bloque de símbolos musicales (U+1D100…) y muchas fuentes del sistema no los tienen. **[arquitecto/front]** Comprobar la fuente de la interfaz; si no los dibuja, usar una fuente musical para estos símbolos o la alternativa en texto `♯♯` (doble sostenido) y `♭♭` (doble bemol). La `x` del ASCII no se usa en pantalla porque "fax4" no se lee como una nota. ♯ ♭ ♮ están en el plano básico y suelen funcionar.
- **Entrada de texto** (por ejemplo, un acorde o una tónica tecleados): se aceptan ♯ ♭ y `#` `b` en los dos idiomas. Si la preferencia de nombres es solfeo (sección 9), también `do#`, `sib`, `Fa#`, sin distinguir mayúsculas. Caso límite: en la entrada en letras, `b` solo es bemol si va **después** de una letra (`Bb` = si♭, `B` = si, `bb` aislado no es válido).

## 2. Octavas

### 2.1 Regla única: índice científico en los dos idiomas

**do4 = C4 = do central = *middle C* = MIDI 60.** la4 = A4 = 440 Hz = MIDI 69.

| MIDI | es | en-GB | Nota |
|---|---|---|---|
| 0 | do-1 | C-1 | límite inferior de MIDI |
| 21 | la0 | A0 | tecla más grave del piano de 88 teclas |
| 48 | do3 | C3 | |
| 60 | **do4** | **C4** | do central / *middle C* |
| 69 | la4 | A4 | 440 Hz |
| 108 | do8 | C8 | tecla más aguda del piano |
| 127 | sol9 | G9 | límite superior de MIDI |

- Formato: número pegado, sin espacio ni subíndice en la interfaz (`do4`, `C4`). Octavas negativas con guion (`do-1`); solo aparecen en datos importados extremos.
- **La octava pertenece a la letra, no al sonido.** Este es el caso límite más importante para el módulo de formateo y para los tests:
  - si♯3 = B♯3 = MIDI 60 (suena como do4, pero su letra es si y está en la octava 3);
  - do♭4 = C♭4 = MIDI 59 (suena como si3);
  - si𝄪3 = MIDI 61; do𝄫4 = MIDI 58.
  - Fórmula: `midi = 12 × (octava + 1) + semitonos(step) + alter`, con `semitonos(C) = 0, D = 2, E = 4, F = 5, G = 7, A = 9, B = 11`. La octava se calcula a partir de la ortografía, nunca con `floor(midi / 12) − 1` cuando hay alteración.
- En la ayuda o en un *tooltip* del do central: "do4 (do central)" / "C4 (middle C)".

### 2.2 Confusiones conocidas

- **España: do central = do3.** El índice franco-belga, que todavía se usa en algunos conservatorios y métodos de España, numera una octava menos: do central = do3 y el la de 440 Hz = la3. En Sona **siempre do4** (ya fijado en el [README](README.md)). Si algún día se importan textos con do3, no se convierte nada: la altura se guarda como MIDI.
- **Software y teclados:** algunos fabricantes y programas llaman **C3** al MIDI 60 (Yamaha y GarageBand, entre otros) y algunos DAW lo llaman C5. El estándar MIDI solo fija que el do central es la nota 60. Sona muestra C4; si la autora compara con otro programa y ve una octava de diferencia, es la etiqueta, no los datos. Conviene decirlo en la ayuda del monitor MIDI.
- **Reino Unido: notación de Helmholtz.** En textos académicos, de órgano y de tesituras vocales británicos aparece la notación de Helmholtz: do central = **c′** (c con una prima), la octava de abajo = **c**, dos octavas abajo = **C**, la de encima = **c″**. En los exámenes de teoría de la ABRSM se habla de *middle C* sin número. Sona en en-GB usa la numeración científica (C4), que es la que entiende el software musical; Helmholtz no se muestra ni se acepta como entrada.

## 3. Figuras, silencios y ritmo

### 3.1 Figuras

Los identificadores neutros coinciden con los valores de `<type>` de MusicXML.

| `base` | Id (MusicXML) | Fracción de redonda | es | en-GB | en-US (evitar) |
|---|---|---|---|---|---|
| 1/2 | `breve` | 2 | cuadrada | breve | double whole note |
| 1 | `whole` | 1 | redonda | semibreve | whole note |
| 2 | `half` | 1/2 | blanca | minim | half note |
| 4 | `quarter` | 1/4 | negra | crotchet | quarter note |
| 8 | `eighth` | 1/8 | corchea | quaver | eighth note |
| 16 | `16th` | 1/16 | semicorchea | semiquaver | sixteenth note |
| 32 | `32nd` | 1/32 | fusa | demisemiquaver | thirty-second note |
| 64 | `64th` | 1/64 | semifusa | hemidemisemiquaver | sixty-fourth note |
| 128 | `128th` | 1/128 | garrapatea [sin verificar en el DLE] | semihemidemisemiquaver (rara) | 128th note |

- Sona usa de redonda a fusa en el cuantizador ([notacion-mvp.md](notacion-mvp.md)); la semifusa puede llegar en un MusicXML importado. La cuadrada y la garrapatea solo hace falta nombrarlas si llegan importadas.
- En inglés británico las figuras se escriben en minúscula y como nombres comunes ("a dotted crotchet").

### 3.2 Silencios

| es | en-GB |
|---|---|
| silencio de redonda | semibreve rest |
| silencio de blanca | minim rest |
| silencio de negra | crotchet rest |
| silencio de corchea | quaver rest |
| silencio de semicorchea | semiquaver rest |
| silencio de fusa | demisemiquaver rest |
| silencio de compás (redonda centrada) | whole-bar rest |
| silencio oculto | hidden rest |

Patrón: es "silencio de " + figura; en-GB figura + " rest". "Silencio de compás" / "whole-bar rest" es un concepto propio (dura todo el compás, sea cual sea), no el silencio de redonda.

### 3.3 Puntillos, grupos irregulares, ligaduras y síncopas

| Concepto | es | en-GB | Ejemplo es / en-GB |
|---|---|---|---|
| puntillo | puntillo | dot | negra con puntillo / dotted crotchet |
| doble puntillo | doble puntillo | double dot | negra con doble puntillo / double-dotted crotchet |
| silencio con puntillo | silencio de negra con puntillo | dotted crotchet rest | |
| grupo irregular (genérico) | grupo de valoración especial | tuplet | |
| 3:2 | tresillo | triplet | tresillo de corcheas / quaver triplet |
| 2:3 | dosillo | duplet | |
| 4:3 | cuatrillo | quadruplet | |
| 5 | quintillo | quintuplet | |
| 6 | seisillo | sextuplet | |
| ligadura de prolongación | ligadura (de prolongación) | tie | "ligar" / "tie" |
| ligadura de expresión | ligadura de expresión | slur | (F3) |
| síncopa | síncopa | syncopation | nota sincopada / syncopated note |
| contratiempo | contratiempo | off-beat | |
| anacrusa | anacrusa | anacrusis (también *upbeat*) | en-US *pickup*: evitar |
| pulso | pulso / tiempo | beat | tiempo 3 / beat 3 |
| tiempo fuerte / débil | tiempo fuerte / débil | strong beat / weak beat | |
| subdivisión | subdivisión | subdivision | |

- Forma larga de una figura: es **figura + "con puntillo"** ("corchea con puntillo"); en-GB **"dotted" + figura** ("dotted quaver"). Con tresillo: es "corchea de tresillo" o "tresillo de corcheas" (el grupo); en-GB "triplet quaver" / "quaver triplet".
- **Tempo en la partitura:** igual en los dos idiomas: `♩ = 90`, `♩. = 60`. En texto: es "negra = 90", "negra con puntillo = 60"; en-GB "crotchet = 90", "dotted crotchet = 60". Unidad en etiquetas: ver la decisión 7 de la sección 9.
- **Conteo** (ayuda, aprendizaje): es `1 y 2 y`, `1 e y a`; en-GB `1 & 2 &`, `1 e & a` (se lee *one-ee-and-a*).

## 4. Compases, tonalidades y modos

### 4.1 Compás y pentagrama

| Concepto | es | en-GB | en-US (evitar) |
|---|---|---|---|
| compás (unidad) | compás | bar | measure |
| número de compás | compás 12; compases 9–12 | bar 12; bars 9–12 | measure 12 |
| indicación de compás | compás (de 3/4) / indicación de compás | time signature | — |
| barra de compás | barra de compás | bar line | — |
| doble barra | doble barra | double bar line | — |
| barra final | doble barra final | final bar line | — |
| signos de repetición | barras de repetición | repeat marks | — |
| compás simple / compuesto | compás simple / compuesto | simple time / compound time | simple / compound meter |
| binario, ternario, cuaternario | binario, ternario, cuaternario | duple, triple, quadruple | — |
| 4/4 con símbolo C | compasillo | common time | — |
| 2/2 con símbolo ₵ | compás partido (alla breve) | alla breve / split common time | cut time |
| pentagrama | pentagrama | stave | staff |
| sistema de piano | sistema (gran pentagrama) | grand stave | grand staff |
| línea adicional | línea adicional | ledger line (también *leger line*) | — |
| clave de sol | clave de sol | treble clef | — |
| clave de fa | clave de fa (en cuarta) | bass clef | — |

- Las indicaciones de compás se escriben igual: `3/4`, `6/8`. Las dos formas, apilada en el pentagrama y con barra en texto, valen en los dos idiomas.
- "Compases 9–12" / "bars 9–12": guion corto (en dash), sin espacios.
- *Measure* es la palabra americana: en en-GB solo *bar*. *Measure* aparece en el código y en MusicXML (`<measure>`), lo que es correcto como identificador pero no como texto visible.

### 4.2 Tonalidad

| Concepto | es | en-GB | en-US (evitar) |
|---|---|---|---|
| tonalidad | tonalidad | key | — |
| armadura | armadura | key signature | — |
| tónica | tónica | tonic | — |
| modo mayor / menor | mayor / menor | major / minor | — |
| relativa | relativa (la menor es la relativa de do mayor) | relative minor / relative major | — |
| homónima | homónima (do menor es la homónima de do mayor) | tonic minor / tonic major | parallel minor / parallel major |
| menor natural / armónica / melódica | menor natural / armónica / melódica | natural / harmonic / melodic minor | — |
| tono / semitono (intervalo) | tono / semitono | tone / semitone | whole step / half step |
| modulación | modulación | modulation | — |
| transportar | transportar | transpose | — |
| tonalidad estimada | tonalidad estimada | estimated key | — |
| tonalidad original | tonalidad original | original key | — |

Presentación de una tonalidad `{tonic, mode}`:

| Dato | es (etiqueta) | es (texto corrido) | en-GB |
|---|---|---|---|
| `{Eb, major}` | Mi♭ mayor | en mi♭ mayor | E♭ major |
| `{C#, minor}` | Do♯ menor | en do♯ menor | C♯ minor |
| `{D, dorian}` | Re dórico | en re dórico | D Dorian |
| `{F#, major}` | Fa♯ mayor | en fa♯ mayor | F♯ major |

- La forma con cifrado entre paréntesis que usa [ficha.md](ficha.md) ("Mi♭ mayor (E♭)") solo tiene sentido en español; en en-GB sería redundante ("E♭ major (E♭)") y no se muestra.

### 4.3 Modos

| Id | es | en-GB |
|---|---|---|
| `ionian` | jónico | Ionian |
| `dorian` | dórico | Dorian |
| `phrygian` | frigio | Phrygian |
| `lydian` | lidio | Lydian |
| `mixolydian` | mixolidio | Mixolydian |
| `aeolian` | eolio | Aeolian |
| `locrian` | locrio | Locrian |

- En inglés los nombres de los modos van **con mayúscula** (derivan de nombres propios: "D Dorian", "the Mixolydian mode"); en español, **con minúscula** ("re dórico", "el modo mixolidio").
- `major` y `minor` son los modos que usa la armadura en Sona; `ionian` y `aeolian` se muestran como "mayor" y "menor" salvo que la ficha los guarde así a propósito.

## 5. Acordes, grados y funciones

### 5.1 ¿Cifrado igual en los dos idiomas? Sí

**Recomendación: cifrado americano (C, Cm, C7, Cmaj7…) en los dos idiomas por defecto**, con los mismos símbolos. Motivos:
- En el pop en España, las partituras de piano y voz publicadas, las webs de acordes más usadas (La Cuerda, AcordesWeb) y la práctica de los músicos de pop y jazz usan letras. El cifrado latino (Do, Rem, Sol7) sobrevive sobre todo en cancioneros de guitarra (parroquias, campamentos, Latinoamérica). Es una observación de uso sin medición sistemática; ver fuentes.
- Es el formato de los datos, de Tonal, del LLM y de MusicXML (`<harmony>` usa letras). Mostrar lo mismo que se guarda evita errores al editar.
- La autora ya lo usa: toda la documentación de `docs/musica/` da el cifrado americano entre paréntesis.
- **Opción "cifrado latino"** solo para mostrar (sección 9, decisión 1): la raíz y el bajo en solfeo con mayúscula y el mismo sufijo: `Do`, `Lam`, `Sol7`, `Fa♯m7`, `Si♭maj7`, `Do/Mi`. Los datos siguen en americano.

### 5.2 Estilo de los símbolos de Sona (igual en es y en-GB)

Los datos en ASCII (`#`, `b`); en pantalla con ♯ ♭. Un único estilo para todo (ficha, cifrado sobre el pentagrama, sugerencias):

| Calidad | Dato | Pantalla | es (largo) | en-GB (largo) |
|---|---|---|---|---|
| mayor | `C` | C | do mayor | C major |
| menor | `Cm` | Cm | do menor | C minor |
| séptima de dominante | `C7` | C7 | do séptima | C seventh (C dominant seventh) |
| séptima mayor | `Cmaj7` | Cmaj7 | do séptima mayor | C major seventh |
| menor séptima | `Cm7` | Cm7 | do menor séptima | C minor seventh |
| menor con séptima mayor | `CmMaj7` | Cm(maj7) | do menor con séptima mayor | C minor major seventh |
| semidisminuido | `Cm7b5` | Cm7♭5 | do semidisminuido | C half-diminished |
| disminuido | `Cdim` | C° | do disminuido | C diminished |
| séptima disminuida | `Cdim7` | C°7 | do séptima disminuida | C diminished seventh |
| aumentado | `Caug` | C+ | do aumentado | C augmented |
| cuarta suspendida | `Csus4` | Csus4 | do con cuarta suspendida (do sus4) | C suspended fourth (C sus four) |
| segunda suspendida | `Csus2` | Csus2 | do con segunda suspendida | C suspended second |
| sexta | `C6` | C6 | do sexta | C sixth |
| novena añadida | `Cadd9` | Cadd9 | do con novena añadida | C add nine |
| novena | `C9` | C9 | do novena | C ninth |
| séptima con ♯9 | `C7#9` | C7♯9 | do séptima con novena aumentada | C seventh sharp nine |
| con bajo | `C/E` | C/E | do con bajo en mi | C over E (C with E in the bass) |
| sin acorde | `N.C.` | N.C. | sin acorde | no chord |

- **[front]** Elección de estilo visible: `maj7` (no Δ ni M7), `m` (no `min` ni −), `°` y `+` para disminuido y aumentado, `m7♭5` en lugar de ø (más legible para quien viene del pop). Si la autora prefiere ø o Δ, es un cambio de presentación sin tocar datos.
- **Forma larga en es:** "sol séptima" es la forma habitual hablada (también "sol siete"); en textos formales, "séptima de dominante sobre sol". Sona usa "sol séptima".

### 5.3 Grados (números romanos)

**Iguales en los dos idiomas**, con la convención que ya usa [ficha.md](ficha.md): mayúscula para acordes mayores, minúscula para menores, ° disminuido, ø semidisminuido, y alteración delante del número.
- Do mayor: I ii iii IV V vi vii°; préstamos ♭III ♭VI ♭VII iv; dominantes secundarias V/V, V/vi; progresión ii–V–I.
- Cuatríadas: Imaj7, ii7, V7, viiø7.
- La ABRSM etiqueta las inversiones con letras (Ia, Ib, Ic = estado fundamental, 1.ª y 2.ª inversión). Sona **no** las usa: la inversión se ve en el cifrado con barra. Se menciona por si la autora encuentra ese estilo en material británico.
- Ver la decisión 6 de la sección 9 (cifrado romano estilo pop/jazz `IIm7` frente a `ii7`).

### 5.4 Funciones y grados con nombre

| Grado | es | en-GB | en-US (evitar) |
|---|---|---|---|
| 1 | tónica | tonic | |
| 2 | supertónica | supertonic | |
| 3 | mediante | mediant | |
| 4 | subdominante | subdominant | |
| 5 | dominante | dominant | |
| 6 | superdominante (también submediante) | submediant | |
| 7 (a semitono) | sensible | leading note | leading tone |
| ♭7 (a tono) | subtónica | subtonic (también *flattened seventh*) | |

Otros términos armónicos:

| es | en-GB | en-US (evitar) |
|---|---|---|
| tríada | triad | |
| cuatríada / acorde de séptima | seventh chord | |
| estado fundamental | root position | |
| primera / segunda / tercera inversión | first / second / third inversion | |
| fundamental | root | |
| bajo | bass (bass note) | |
| tensión | extension (también *tension*) | |
| dominante secundaria | secondary dominant | |
| préstamo modal (acorde prestado) | borrowed chord (modal mixture) | modal interchange |
| sustitución tritonal | tritone substitution | |
| sexta napolitana | Neapolitan sixth | |
| acorde de paso disminuido | passing diminished chord | |
| bajo cromático | chromatic bass line | |
| cadencia perfecta / auténtica (V–I) | perfect cadence | authentic cadence |
| cadencia plagal (IV–I) | plagal cadence | |
| semicadencia (… –V) | imperfect cadence | half cadence |
| cadencia rota (V–vi) | interrupted cadence | deceptive cadence |
| tercera de picardía | tierce de Picardie (Picardy third) | |
| sostener (elevar) / bemolizar (bajar) | sharpen / flatten | sharp / flat (como verbos) |

### 5.5 Intervalos

| Semitonos | es | en-GB |
|---|---|---|
| 0 | unísono | unison |
| 1 | segunda menor | minor 2nd |
| 2 | segunda mayor | major 2nd |
| 3 | tercera menor | minor 3rd |
| 4 | tercera mayor | major 3rd |
| 5 | cuarta justa | perfect 4th |
| 6 | cuarta aumentada / quinta disminuida (tritono) | augmented 4th / diminished 5th (tritone) |
| 7 | quinta justa | perfect 5th |
| 8 | sexta menor (o quinta aumentada) | minor 6th (augmented 5th) |
| 9 | sexta mayor | major 6th |
| 10 | séptima menor | minor 7th |
| 11 | séptima mayor | major 7th |
| 12 | octava (justa) | octave (perfect octave) |
| >12 | compuesto: novena, décima, … duodécima | compound: 9th, 10th, … 12th |

- El nombre depende de la ortografía, no solo de los semitonos (do–sol♯ es quinta aumentada; do–la♭, sexta menor). Tonal lo calcula a partir del deletreo.
- Ordinales: es con abreviatura femenina, porque concuerdan con "segunda", "quinta"…: **5.ª, 12.ª** ("una 12.ª"). en-GB: **5th, 12th** ("a 12th"). Es el formato del ámbito en [ficha.md](ficha.md), 6.1: "la3 – mi5 (una 12.ª)" / "A3 – E5 (a 12th)".
- La extensión de la mano se expresa igual: "décima" / "a 10th" ([manos-y-voces.md](manos-y-voces.md)).

## 6. Términos de piano, arreglo y de la propia app

| Concepto | es | en-GB | Nota |
|---|---|---|---|
| mano derecha | mano derecha (MD) | right hand (RH) | |
| mano izquierda | mano izquierda (MI) | left hand (LH) | en es, ojo con la nota mi (sección 0) |
| voz 1 / voz 2 | voz 1 / voz 2 | voice 1 / voice 2 | |
| digitación | digitación | fingering | |
| extensión de la mano | extensión | hand span (stretch) | |
| voicing | voicing (o disposición) | voicing | decisión 4 |
| disposición cerrada / abierta | cerrada / abierta | close / open position | |
| inversión | inversión | inversion | |
| arpegio | arpegio | arpeggio | |
| acorde arpegiado (en el pentagrama, con la línea ondulada) | acorde arpegiado | spread chord | en-US *rolled chord*; en-GB usa las dos, mejor *spread* |
| acorde desplegado (patrón) | acorde desplegado / arpegiado | broken chord | término ABRSM |
| acordes en bloque | acordes placados (en bloque) | block chords | |
| bajo Alberti | bajo Alberti | Alberti bass | |
| bajo pedal / nota pedal | bajo pedal (nota pedal) | pedal point (pedal) | |
| pedal de resonancia | pedal de resonancia (pedal derecho) | sustain pedal (sustaining pedal, damper pedal) | |
| indicación de pedal | Con pedal; Ped. | With pedal; Ped. | [pedal.md](pedal.md) |
| pedaleo | pedaleo | pedalling | doble l en en-GB |
| pedal celeste | pedal celeste (una corda) | soft pedal (una corda) | |
| pedal tonal | pedal tonal | sostenuto pedal | |
| adorno | adorno / ornamento | ornament | |
| nota de adorno | nota de adorno | grace note | |
| acciaccatura | acciaccatura (apoyatura breve) | acciaccatura | |
| apoyatura | apoyatura | appoggiatura | |
| mordente | mordente (superior / inferior) | mordent (upper / lower) | |
| trino | trino | trill | |
| grupeto | grupeto | turn | |
| glisando | glisando | glissando | la RAE adapta "glisando" |
| relleno | relleno | fill | |
| escala rápida | escala rápida (pasaje) | run (scale run) | |
| doblar a la octava | doblar a la octava | octave doubling | |
| en terceras / sextas | en terceras / sextas | in thirds / sixths | |
| armonizar | armonizar | harmonise | -ise en en-GB (decisión 5) |
| rearmonización | rearmonización | reharmonisation | |
| acompañamiento | acompañamiento | accompaniment | |
| patrón de acompañamiento | patrón de acompañamiento | accompaniment pattern | |
| sensación (recta, swing, shuffle) | sensación: recta, swing, shuffle | feel: straight, swing, shuffle | |
| cuantizar / cuantización | cuantizar / cuantización | quantise / quantisation | |
| rejilla | rejilla | grid | |
| metrónomo | metrónomo | metronome | |
| pre-conteo | cuenta previa (pre-conteo) | count-in | |
| toma | toma | take | |
| borrador | borrador | draft | |
| grabación libre | grabación libre | free recording | |
| Ajustar pulso | Ajustar pulso | Set the beat | propuesta; *beat* = pulso |
| Seguir mi pulso | Seguir mi pulso | Follow my timing | propuesta |
| piano roll | piano roll | piano roll | |
| ámbito (de la melodía) | ámbito | range | |
| partitura | partitura | score | |
| arreglo | arreglo | arrangement | |
| cover | versión (cover) | cover | |
| ficha de la canción | ficha | song profile | evitar *song sheet*, que en inglés es una hoja con letra y acordes |

Patrones y técnicas de [sugerencias-ia.md](sugerencias-ia.md), sección 4 (vocabulario cerrado):

| Id | es | en-GB |
|---|---|---|
| `block_chords` | acordes en bloque | block chords |
| `broken_8ths` | arpegio en corcheas | broken-chord quavers |
| `alberti` | bajo Alberti | Alberti bass |
| `ballad_arpeggio` | arpegio de balada | ballad arpeggio |
| `pop_syncopated` | pop sincopado | syncopated pop |
| `stride` | stride | stride |
| `waltz` | vals | waltz |
| `bossa` | bossa nova | bossa nova |
| `shuffle` | shuffle | shuffle |
| `diatonic_substitution` | sustitución diatónica | diatonic substitution |
| `secondary_dominant` | dominante secundaria | secondary dominant |
| `ii_v` | preparación con ii–V | ii–V approach |
| `tritone_substitution` | sustitución tritonal | tritone substitution |
| `modal_interchange` | préstamo modal | borrowed chord |
| `passing_diminished` | disminuido de paso | passing diminished |
| `pedal_point` | bajo pedal | pedal point |
| `chromatic_bass_line` | bajo cromático | chromatic bass line |
| `line_cliche` | línea cromática interior (cliché) | line cliché |
| `sus_resolution` | resolución de suspensión | suspension resolution |
| `extensions` | tensiones añadidas | added extensions |
| `acciaccatura` | acciaccatura | acciaccatura |
| `mordent` | mordente | mordent |
| `trill` | trino | trill |
| `turn` | grupeto | turn |
| `arpeggio_roll` | acorde arpegiado | spread chord |
| `glissando` | glisando | glissando |
| `pentatonic_fill` | relleno pentatónico | pentatonic fill |
| `arpeggio_fill` | relleno arpegiado | arpeggio fill |
| `scale_run` | escala rápida | scale run |
| `octave_doubling` | doblar a la octava | octave doubling |
| `thirds_sixths_doubling` | en terceras o sextas | in thirds or sixths |
| `conservative` / `moderate` / `bold` | prudente / moderada / atrevida | conservative / moderate / bold |

Tipos de sección de la ficha ([ficha.md](ficha.md), 3.1):

| Id | es | en-GB |
|---|---|---|
| `intro` | Intro | Intro |
| `verse` | Estrofa (decisión 3) | Verse |
| `prechorus` | Preestribillo | Pre-chorus |
| `chorus` | Estribillo | Chorus |
| `postchorus` | Posestribillo | Post-chorus |
| `bridge` | Puente | Bridge |
| `interlude` | Interludio | Interlude |
| `solo` | Solo | Solo |
| `breakdown` | Breakdown | Breakdown |
| `outro` | Outro (o Final; decisión 3) | Outro |
| `other` | Otra | Other |

- La etiqueta visible se **genera** con el tipo y el número de aparición ("Estribillo 2" / "Chorus 2"). Solo se guarda texto libre en `label` si la autora lo edita; en ese caso no se traduce al cambiar de idioma. **[arquitecto]** Esto afecta a lo que devuelve el LLM: conviene pedirle solo `type` y `occurrence`, no `label`.

## 7. Tabla de equivalencias

Lista única para convertirla en catálogos. Los identificadores son **propuestas** (en inglés, con puntos por categoría); `front` y `arquitecto` pueden renombrarlos según la ADR 0012. Las columnas `es` y `en-GB` son el texto visible en etiqueta; la forma larga y las reglas de composición están en las secciones 1–6 y 8.

| Id | es | en-GB | en-US (evitar) |
|---|---|---|---|
| `pitch.step.C` … `pitch.step.B` | do, re, mi, fa, sol, la, si | C, D, E, F, G, A, B | |
| `accidental.doubleSharp` | doble sostenido (𝄪) | double sharp (𝄪) | |
| `accidental.sharp` | sostenido (♯) | sharp (♯) | |
| `accidental.natural` | becuadro (♮) | natural (♮) | |
| `accidental.flat` | bemol (♭) | flat (♭) | |
| `accidental.doubleFlat` | doble bemol (𝄫) | double flat (𝄫) | |
| `accidental.courtesy` | alteración de cortesía | cautionary accidental (courtesy accidental) | |
| `accidental.accidental` | alteración accidental | accidental | |
| `pitch.middleC` | do central | middle C | |
| `pitch.octave` | octava | octave | |
| `duration.breve` | cuadrada | breve | double whole note |
| `duration.whole` | redonda | semibreve | whole note |
| `duration.half` | blanca | minim | half note |
| `duration.quarter` | negra | crotchet | quarter note |
| `duration.eighth` | corchea | quaver | eighth note |
| `duration.16th` | semicorchea | semiquaver | sixteenth note |
| `duration.32nd` | fusa | demisemiquaver | thirty-second note |
| `duration.64th` | semifusa | hemidemisemiquaver | sixty-fourth note |
| `duration.dotted` | {figura} con puntillo | dotted {figure} | |
| `duration.doubleDotted` | {figura} con doble puntillo | double-dotted {figure} | |
| `rest.of` | silencio de {figura} | {figure} rest | |
| `rest.wholeBar` | silencio de compás | whole-bar rest | whole rest / measure rest |
| `rest.hidden` | silencio oculto | hidden rest | |
| `tuplet.generic` | grupo de valoración especial | tuplet | |
| `tuplet.triplet` | tresillo | triplet | |
| `tuplet.duplet` | dosillo | duplet | |
| `tuplet.quadruplet` | cuatrillo | quadruplet | |
| `tuplet.quintuplet` | quintillo | quintuplet | |
| `tuplet.sextuplet` | seisillo | sextuplet | |
| `tie` | ligadura | tie | |
| `slur` | ligadura de expresión | slur | |
| `syncopation` | síncopa | syncopation | |
| `offBeat` | contratiempo | off-beat | |
| `anacrusis` | anacrusa | anacrusis | pickup |
| `beat` | pulso | beat | |
| `beat.number` | tiempo {n} | beat {n} | |
| `beat.strong` / `beat.weak` | tiempo fuerte / débil | strong / weak beat | |
| `tempo` | tempo | tempo | |
| `bar` | compás | bar | measure |
| `bar.number` | compás {n} | bar {n} | measure {n} |
| `bar.range` | compases {a}–{b} | bars {a}–{b} | measures |
| `barline` | barra de compás | bar line | |
| `barline.double` | doble barra | double bar line | |
| `barline.final` | doble barra final | final bar line | |
| `repeat` | barras de repetición | repeat marks | |
| `timeSignature` | compás (indicación de compás) | time signature | meter |
| `time.simple` / `time.compound` | compás simple / compuesto | simple / compound time | meter |
| `time.common` | compasillo | common time | |
| `time.cut` | compás partido (alla breve) | alla breve (split common time) | cut time |
| `staff` | pentagrama | stave | staff |
| `staff.grand` | sistema de piano | grand stave | grand staff |
| `system` | sistema | system | |
| `ledgerLine` | línea adicional | ledger line | |
| `clef.treble` | clave de sol | treble clef | |
| `clef.bass` | clave de fa | bass clef | |
| `key` | tonalidad | key | |
| `keySignature` | armadura | key signature | |
| `key.estimated` | tonalidad estimada | estimated key | |
| `key.original` | tonalidad original | original key | |
| `mode.major` / `mode.minor` | mayor / menor | major / minor | |
| `mode.ionian` … `mode.locrian` | jónico, dórico, frigio, lidio, mixolidio, eolio, locrio | Ionian, Dorian, Phrygian, Lydian, Mixolydian, Aeolian, Locrian | |
| `key.relative` | relativa | relative (major/minor) | |
| `key.parallel` | homónima | tonic (major/minor) | parallel |
| `scale.minor.natural` / `.harmonic` / `.melodic` | menor natural / armónica / melódica | natural / harmonic / melodic minor | |
| `interval.tone` / `interval.semitone` | tono / semitono | tone / semitone | whole step / half step |
| `modulation` | modulación | modulation | |
| `transpose` | transportar | transpose | |
| `chord` | acorde | chord | |
| `chordSymbols` | cifrado (americano) | chord symbols | |
| `chordNaming.american` / `.latin` | cifrado americano / latino | — | |
| `chord.triad` | tríada | triad | |
| `chord.seventh` | cuatríada (acorde de séptima) | seventh chord | |
| `chord.root` | fundamental | root | |
| `chord.bass` | bajo | bass | |
| `inversion.root` | estado fundamental | root position | |
| `inversion.first` / `.second` / `.third` | primera / segunda / tercera inversión | first / second / third inversion | |
| `chord.quality.*` | ver tabla 5.2 | ver tabla 5.2 | |
| `chord.noChord` | sin acorde (N.C.) | no chord (N.C.) | |
| `romanNumerals` | grados | Roman numerals | |
| `degree.tonic` | tónica | tonic | |
| `degree.supertonic` | supertónica | supertonic | |
| `degree.mediant` | mediante | mediant | |
| `degree.subdominant` | subdominante | subdominant | |
| `degree.dominant` | dominante | dominant | |
| `degree.submediant` | superdominante | submediant | |
| `degree.leadingNote` | sensible | leading note | leading tone |
| `degree.subtonic` | subtónica | subtonic | |
| `cadence.perfect` | cadencia perfecta | perfect cadence | authentic cadence |
| `cadence.plagal` | cadencia plagal | plagal cadence | |
| `cadence.imperfect` | semicadencia | imperfect cadence | half cadence |
| `cadence.interrupted` | cadencia rota | interrupted cadence | deceptive cadence |
| `interval.*` | ver tabla 5.5 | ver tabla 5.5 | |
| `hand.right` / `hand.left` | mano derecha / mano izquierda | right hand / left hand | |
| `hand.right.short` / `hand.left.short` | MD / MI | RH / LH | |
| `voice.n` | voz {n} | voice {n} | |
| `fingering` | digitación | fingering | |
| `handSpan` | extensión de la mano | hand span | |
| `voicing` | voicing | voicing | |
| `position.close` / `.open` | disposición cerrada / abierta | close / open position | |
| `arpeggio` | arpegio | arpeggio | |
| `chord.spread` | acorde arpegiado | spread chord | rolled chord |
| `chord.broken` | acorde desplegado | broken chord | |
| `pattern.*` | ver sección 6 | ver sección 6 | |
| `technique.*` | ver sección 6 | ver sección 6 | |
| `pedal.sustain` | pedal de resonancia | sustain pedal | |
| `pedal.withPedal` | Con pedal | With pedal | |
| `pedal.soft` | pedal celeste | soft pedal | |
| `pedal.sostenuto` | pedal tonal | sostenuto pedal | |
| `pedalling` | pedaleo | pedalling | pedaling |
| `ornament` | adorno | ornament | |
| `graceNote` | nota de adorno | grace note | |
| `reharmonisation` | rearmonización | reharmonisation | reharmonization |
| `harmonise` | armonizar | harmonise | harmonize |
| `accompaniment` | acompañamiento | accompaniment | |
| `feel` / `feel.straight` / `feel.swing` / `feel.shuffle` | sensación / recta / swing / shuffle | feel / straight / swing / shuffle | |
| `quantise` / `quantisation` | cuantizar / cuantización | quantise / quantisation | quantize / quantization |
| `grid` | rejilla | grid | |
| `metronome` | metrónomo | metronome | |
| `countIn` | cuenta previa | count-in | |
| `take` | toma | take | |
| `draft` | borrador | draft | |
| `recording.free` | grabación libre | free recording | |
| `adjustBeat` | Ajustar pulso | Set the beat | |
| `followMyTiming` | Seguir mi pulso | Follow my timing | |
| `range` | ámbito | range | |
| `score` | partitura | score | |
| `arrangement` | arreglo | arrangement | |
| `songProfile` | ficha | song profile | |
| `section.*` | ver sección 6 | ver sección 6 | |

## 8. Operaciones de formateo: entradas, salidas y casos límite

Qué tiene que saber hacer el módulo de formateo de la ADR 0012. Los nombres son ilustrativos **[arquitecto]**. `locale` ∈ {`es`, `en-GB`}; `noteNaming` ∈ {`solfege`, `letters`}; `chordNaming` ∈ {`american`, `latin`}; `context` ∈ {`label`, `inline`, `long`}.

| Operación | Entrada | es (`solfege`) | en-GB |
|---|---|---|---|
| nota | `{F, +1, 4}`, `label` | Fa♯4 | F♯4 |
| nota | `{F, +1, 4}`, `inline` | fa♯4 | F♯4 |
| nota | `{F, +1, 4}`, `long` | fa sostenido 4 | F sharp 4 |
| nota sin octava | `{B, −1}` | si♭ | B♭ |
| nota natural explícita | `{F, 0, 4}`, inspector | fa♮4 | F♮4 |
| tonalidad | `{Eb, major}`, `label` | Mi♭ mayor | E♭ major |
| tonalidad | `{C#, minor}`, `long` | do sostenido menor | C sharp minor |
| modo | `{D, dorian}` | Re dórico | D Dorian |
| acorde | `F#m7` (`american`) | F♯m7 | F♯m7 |
| acorde | `F#m7` (`latin`) | Fa♯m7 | — (siempre americano) |
| acorde con bajo | `C/E` (`latin`) | Do/Mi | — |
| acorde, forma larga | `Bbmaj7` | si bemol séptima mayor | B flat major seventh |
| figura | `{quarter, dots 1}` | negra con puntillo | dotted crotchet |
| silencio | `{eighth}` | silencio de corchea | quaver rest |
| tresillo | `{eighth, tuplet 3:2}` | corchea de tresillo | triplet quaver |
| tempo | `{90, quarter}` | ♩ = 90 | ♩ = 90 |
| tempo, texto | `{60, quarter, dots 1}` | negra con puntillo = 60 | dotted crotchet = 60 |
| compás (número) | 12 | compás 12 | bar 12 |
| rango de compases | 9–12 | compases 9–12 | bars 9–12 |
| indicación de compás | `3/4` | 3/4 | 3/4 |
| ámbito | `{57, 76}` | la3 – mi5 (una 12.ª) | A3 – E5 (a 12th) |
| intervalo | do4–sol4 | quinta justa | perfect 5th |
| grado | V/vi | V/vi | V/vi |
| sección | `{chorus, 2}` | Estribillo 2 | Chorus 2 |
| mano | `left`, corto | MI | LH |

Con `noteNaming = letters` en español, las notas salen en letras (`F♯4`, "Mi♭ mayor" pasa a "E♭ mayor") y el resto del texto sigue en español.

Plurales que hacen falta **[arquitecto: mensajes con plural]**: "1 compás / 2 compases", "1 bar / 2 bars"; "1 nota / 3 notas", "1 note / 3 notes"; "1 toma / 2 tomas", "1 take / 2 takes".

### Casos límite (tests)

| Caso | Esperado es | Esperado en-GB |
|---|---|---|
| MIDI 60 deletreado si♯ | si♯3 | B♯3 |
| MIDI 59 deletreado do♭ | do♭4 | C♭4 |
| MIDI 61 deletreado si𝄪 | si𝄪3 | B𝄪3 |
| MIDI 0 | do-1 | C-1 |
| Tonalidad `{F#, major}` en texto corrido | en fa♯ mayor | in F♯ major |
| Tonalidad al principio de etiqueta | Fa♯ mayor | F♯ major |
| Acorde `E7#9` | E7♯9 | E7♯9 |
| Acorde `Cm7b5` | Cm7♭5 | Cm7♭5 |
| Acorde `Bb/D` en latino | Si♭/Re | (no aplica) |
| Acorde que Tonal no analiza (`Hm`) | error de validación, no se formatea | igual |
| Entrada `sib` con `noteNaming = solfege` | si♭ (`Bb` en datos) | — |
| Entrada `Bb` con `noteNaming = solfege` | se acepta también (`Bb`) | Bb → B♭ |
| Doble puntillo de blanca | blanca con doble puntillo | double-dotted minim |
| Silencio de compás en 3/4 | silencio de compás | whole-bar rest |
| Glifo 𝄪 no disponible en la fuente | fa♯♯4 | F♯♯4 |
| Modo `mixolydian` | mixolidio (minúscula) | Mixolydian (mayúscula) |

### Textos del LLM

Contenido para las instrucciones; el *prompt* final es de `arquitecto`:
- Los campos estructurados no cambian con el idioma: acordes en cifrado americano ASCII, `technique`, `type` de sección y `boldness` con su vocabulario cerrado. Se traducen con los catálogos.
- Los textos libres (`explanation`, contexto de la ficha, ganchos) se piden **en el idioma de la interfaz en el momento de la petición**:
  - `es`: "español de España; notas en solfeo con minúscula y octava científica (do4 = do central); acordes en cifrado americano; terminología de conservatorio (compás, negra, corchea, armadura, sensible)";
  - `en-GB`: "British English spelling and British music terminology: bar (not measure), stave, crotchet, quaver, minim, semibreve, leading note, perfect/imperfect/interrupted cadence, quantise, harmonise; note names as letters with scientific octave numbers (C4 = middle C)".
  - Con `noteNaming = letters` en español, se pide notas en letras.
- **[arquitecto/producto]** Un texto ya generado no se traduce al cambiar de idioma: se guarda con su idioma y se ofrece "regenerar" si hace falta.
- **[arquitecto]** Los textos que se exportan a MusicXML (por ejemplo, "Con pedal" como `<words>`) salen en el idioma de la interfaz en el momento de exportar.

## 9. Decisiones de la autora (2026-12-05)

La autora aceptó todas las recomendaciones: la columna "Decisión" es la que rige. Para la pregunta 1, la opción (c), con el cifrado latino como preferencia de prioridad baja; para la 3, "Estrofa" y "Outro" (ya cambiado en [ficha.md](ficha.md)).

| # | Pregunta | Opciones | Decisión (recomendación aceptada) |
|---|---|---|---|
| 1 | En español, ¿cómo se ven los acordes? | (a) Americano siempre: C, Am, G7. (b) Latino siempre: Do, Lam, Sol7. (c) Americano por defecto y preferencia para latino. | **(c) con americano por defecto**, y la opción latina con prioridad baja (puede llegar con el cifrado sobre el pentagrama, F3). Es lo que usan el pop en España, Tonal, el LLM y MusicXML. Si nunca vas a usar el latino, **(a)**, y nos ahorramos la preferencia. |
| 2 | ¿El sistema de nombres de notas se elige con independencia del idioma de la interfaz? | (a) Ligado al idioma: es → do re mi, en-GB → C D E. (b) Preferencia propia `noteNaming` (solfeo o letras), visible solo en español. | **(b) con solfeo por defecto en español.** Es barato: el formateador ya tiene que saber las dos cosas. Sirve, por ejemplo, para ver "F♯4" en una interfaz en español si trabajas con material en letras. En en-GB no tiene sentido ofrecer solfeo (allí el *sol-fa* es móvil). |
| 3 | Nombres de secciones en español | `verse`: "Estrofa" o "Verso". `outro`: "Outro" o "Final". | **"Estrofa"** ("verso" es, en rigor, cada línea de la letra; "verse" en inglés es la estrofa) y **"Outro"** (simétrico con "Intro", habitual en el pop). Si en tu práctica dices "verso", se queda "Verso": la ficha actual lo usa. |
| 4 | ¿"Voicing" o "disposición" en español? | "voicing" / "disposición" / "voicing" con *tooltip* "disposición del acorde". | **"voicing"**, que es lo que se dice en pop y jazz en España; "disposición abierta/cerrada" para las posiciones. |
| 5 | Ortografía británica de los verbos en -ize/-ise | -ise (quantise, harmonise) / -ize (estilo Oxford, también británico) | **-ise**: es la forma británica más extendida y la que distingue claramente del inglés americano. Lo que importa es la coherencia en todo el catálogo. **[arquitecto]** Que lo recoja la guía de estilo de los catálogos. |
| 6 | Grados con números romanos | (a) Minúscula para menor: ii7, vi (lo actual). (b) Mayúscula y calidad, estilo pop/jazz: IIm7, VIm. | **(a)**, igual en los dos idiomas, como ya está en la ficha. Si en tu formación usaste (b), es un cambio solo de presentación. |
| 7 | Unidad de tempo en las etiquetas | "BPM" / "ppm" (pulsaciones por minuto) / solo `♩ = 90` | **`♩ = 90` en la partitura y "BPM" en las etiquetas, en los dos idiomas.** "BPM" es lo habitual en metrónomos y programas de música también en España. |

## Fuentes

Consultadas el **2026-12-05**:
- RAE y ASALE, *Ortografía de la lengua española* (2010), cap. IV, "El uso de las letras minúsculas y mayúsculas": los nombres de las notas son nombres comunes con minúscula inicial ("fa mayor"); en el sistema anglosajón se usan letras mayúsculas. https://www.rae.es/ortografía/varios (texto citado a través del buscador).
- Wikipedia en español, "Índice acústico": do central = do4 en el índice internacional; el índice franco-belga (la de 440 Hz = la3) se usa en "algunas regiones de España". https://es.wikipedia.org/wiki/Índice_acústico
- Wikipedia en inglés, "Note value": nombres británicos y americanos de las figuras, de *breve* a *semihemidemisemiquaver*. https://en.wikipedia.org/wiki/Note_value
- Wikipedia en inglés, "Helmholtz pitch notation": do central = c′ (Helmholtz) = C4 (científica) = MIDI 60. https://en.wikipedia.org/wiki/Helmholtz_pitch_notation
- MIDI Association, foro "MIDI octave and note numbering standard": el estándar solo fija el do central como nota 60; los fabricantes y programas lo etiquetan C3, C4 o C5. https://midi.org/community/midi-specifications/midi-octave-and-note-numbering-standard
- ABRSM, *Music Theory Qualification Specification* (abril de 2023): cadencias *perfect, imperfect, plagal, interrupted*; *leading note* entre los nombres técnicos de los grados. https://www.abrsm.org/sites/default/files/2023-09/Music%20Theory%20Qual%20Spec%20April%202023%20[2023%20rebrand].pdf
- ABRSM, hoja de referencia de los exámenes de teoría en línea (2020): *bar* (= *measure*), *breve* (= *double whole note*). https://www.abrsm.org/sites/default/files/2023-09/abrsm-ot-reference-sheet-example-questions_online-music-theory-from-2020.pdf
- Uso de cifrado americano en webs de acordes en español (observación puntual, no medición): https://chords.lacuerda.net y https://acordesweb.com
- E. Gould, *Behind Bars* (Faber Music, 2011), ya citado en [notacion-mvp.md](notacion-mvp.md), para la nomenclatura británica de grabado musical.

Limitaciones de la consulta:
- Los PDF de la ABRSM no se pudieron leer como texto en esta sesión: lo citado sale del resumen del buscador.
- El DLE de la RAE y los diccionarios de Oxford (Oxford Learner's) y de Cambridge devolvieron error 403 a la consulta automática. Por eso no se han comprobado contra el diccionario: "semifusa" y "garrapatea" (DLE), y las etiquetas británicas de *bar*, *stave*, *crotchet* y *leading note* (Oxford y Cambridge). Estos términos son de uso británico estándar y coinciden con la ABRSM y con Wikipedia.
- Sin fuente primaria en esta sesión: la preferencia británica de "F sharp" sin guion, de *ledger line* frente a *leger line* (las dos se usan en Reino Unido) y de *spread chord* frente a *rolled chord*. Son recomendaciones de estilo; se puede verificar con un diccionario de Oxford antes de cerrar los catálogos.
