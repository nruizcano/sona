# 0006 — Control del gasto de IA
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación), 2026-12-22 (precisiones: acordes, contexto y rellenar la ficha, SONA-38), 2026-12-24 (acción nueva `song.facts`, SONA-52; prueba de acordes con búsqueda, SONA-53)

> Documento del agente `arquitecto`. Diseño técnico de H-073 (MVP parte 1), validado a nivel de producto por la autora en `mvp.md` ("Control del gasto de IA"). Completa la ADR 0001 (D6).
> Precios y comportamiento comprobados el 2026-12-04 en https://platform.claude.com/docs/en/about-claude/pricing, https://platform.claude.com/docs/en/api/errors y en la documentación del Admin API. Tipo de cambio de referencia del BCE comprobado el mismo día (1 EUR = 1,0801 USD).

---

## Contexto

Requisitos (H-073): gasto **estimado** del mes en Ajustes, **límite mensual opcional** (vacío por defecto), **aviso antes de acciones caras** (desactivable), y al llegar al límite **se pausa la IA** y el resto sigue. Además, el criterio de "hecho" de M1 pide **conocer el coste real por ficha**.

**Precios vigentes** (USD por millón de tokens, MTok):

| Modelo | Entrada | Salida | Escritura caché 5 min | Lectura de caché |
|---|---|---|---|---|
| Haiku 5.5 (prompt ≤ 100 k tokens) | 0,10 | 0,50 | 0,125 | 0,01 |
| **Sonnet 5.5** (por defecto) | 2 | 10 | 2,50 | 0,10 |
| Opus 5.5 | 4 | 20 | 5 | 0,20 |

- **Búsqueda web:** **10 USD por 1.000 búsquedas** (0,01 por búsqueda) **más** los tokens de los resultados, que cuentan como entrada. Las búsquedas fallidas no se cobran.
- **Web fetch:** sin cargo extra, solo tokens (se limita con `max_content_tokens`).
- Cada respuesta trae `usage` con `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` y `server_tool_use.web_search_requests`. Con eso se calcula el coste exacto de cada llamada **a precio de tarifa**.
- Los modelos 4.7 y posteriores usan un tokenizador que produce ~30 % más tokens para el mismo texto: las estimaciones se hacen con márgenes.
- **El Admin API (informes de coste reales) no está disponible para cuentas individuales** y requiere una clave de administrador. Sona **no puede leer la factura real**: su contador es una **estimación local** a partir de `usage`.
- La API funciona con **créditos prepagados** (compra mínima de 5 USD) y la consola permite límites de gasto mensuales por organización y por espacio de trabajo (la API para fijarlos está en acceso anticipado; desde la interfaz de la consola, disponibilidad para cuentas individuales **[sin verificar]**).

## Opciones consideradas

| | **A. Contabilidad local con `usage` de cada respuesta + estimación previa** | B. Consultar el coste real con el Admin API | C. Solo el límite de la consola de Anthropic |
|---|---|---|---|
| Precisión | Exacta a precio de tarifa para lo que pasa por Sona; no ve otros usos de la misma clave. | Real. | Real. |
| Viabilidad | Total. | **No disponible** para cuentas individuales; además exigiría guardar una clave de administrador. | Sí, pero no hay contador ni aviso en la app, y al llegar al límite las llamadas fallan sin explicación. |
| Cumple H-073 | Sí. | — | No (falta contador y avisos). |

**Elegida: A, complementada con C** como red de seguridad (recomendación ya recogida en `mvp.md`).

## Decisión

### D1. Pasarela única de IA en `main` (`src/main/ai/gateway.ts`, `back`)

Todas las llamadas a Claude pasan por `AiGateway.run(request: AiRequest)`:

1. Comprueba que hay clave (si no, error tipado `NO_API_KEY`).
2. Calcula la **estimación previa** (D3). Si hay límite y `gastoDelMes + estimación > límite` → error tipado `BUDGET_EXCEEDED` (no se llama).
3. Si la acción es **cara** (D4) y los avisos están activos, el renderer debe haber pedido confirmación antes (el gateway exige `confirmedExpensive: true` en la petición; si falta, error `CONFIRMATION_REQUIRED` con la estimación).
4. Ejecuta la llamada con límites duros: `max_tokens` por tipo de acción; en búsqueda web, `max_uses` (3 por defecto en la ficha); en web fetch, `max_content_tokens`.
5. Registra el `usage` real en `ai_usage` y calcula el coste con la tabla de precios.
6. Emite el evento IPC `ai.spendChanged`.

Errores del proveedor que paran la IA (la autora **recarga los créditos a mano**, así que quedarse sin saldo es un caso **esperable**, no excepcional):

| Respuesta de la API | Error tipado | Mensaje en Sona |
|---|---|---|
| HTTP **402 `billing_error`** (documentado) o HTTP 400 `invalid_request_error` cuyo mensaje menciona el saldo de créditos (*credit balance*; es la forma que más se observa en la práctica) | **`CREDIT_EXHAUSTED`** | "Tu cuenta de Anthropic se ha quedado sin saldo. Recarga créditos en la consola y vuelve a intentarlo." + botón "Abrir consola" |
| HTTP 400 por **límite de gasto** de organización o espacio de trabajo fijado en la consola | `PROVIDER_LIMIT` | "Has llegado al límite de gasto que fijaste en la consola de Anthropic." |
| HTTP 401 | `INVALID_API_KEY` | "La clave de la API no es válida o ha caducado." + enlace a Ajustes |

- Con `CREDIT_EXHAUSTED` la IA queda **en pausa** igual que con el límite de Sona (H-073 CA4): las secciones de IA se desactivan con el aviso y el resto de la app sigue. La pausa se levanta sola en el siguiente intento correcto (no hace falta tocar nada en Sona tras recargar).
- Una llamada fallida por saldo no se cobra: se registra en `ai_usage` con `status = 'error'` y coste 0.
- La detección por texto del mensaje se aísla en una función (`classifyProviderError`) con tests, porque el texto puede cambiar.

### D2. Datos

```
ai_usage
  id                  text pk
  created_at          text      -- ISO UTC
  feature             text      -- 'song.context' | 'song.chords' | 'song.structure' | 'song.fill' | 'song.facts' | 'normalize' | (F3) 'chat' | 'suggestion'
  song_id             fk songs null (ON DELETE SET NULL)  -- para el coste por ficha
  model               text
  input_tokens, output_tokens, cache_write_5m_tokens, cache_write_1h_tokens, cache_read_tokens  int
  web_search_requests int
  cost_usd            real      -- calculado con la tabla de precios vigente
  pricing_version     text      -- p. ej. '2026-12-04'
  status              text      -- 'ok' | 'error'
```

- **Tabla de precios en código** (`src/main/ai/pricing.ts`) con su fecha. Si se usa un modelo que no está en la tabla, se aplica el precio del modelo más caro conocido y se registra un aviso en el log.
- **Mes:** mes natural en **UTC** (coherente con la facturación de la consola). `gastoDelMes = SUM(cost_usd)` del mes.
- **Ajustes** (`settings`): `ai.monthlyLimitEur` (null = sin límite), `ai.warnExpensive` (true), `ai.expensiveThresholdUsd` (0,05, aprobado por la autora), `ai.creditLoadedUsd` (opcional, ver D8), `fx.usdPerEur` y `fx.source` (D8).
- **Moneda:** todo se **guarda en USD** (la moneda en que factura Anthropic y en la que están los precios); la interfaz **muestra euros** (decisión de la autora) con el tipo de cambio de D8 y el texto "aprox.".

### D3. Estimación previa

Por tipo de acción, en `src/main/ai/estimates.ts`:
- Tokens de entrada: longitud del prompt construido / 3,5 caracteres por token, × 1,3 de margen (tokenizador nuevo). No se usa el endpoint de conteo de tokens para no añadir una llamada más.
- Tokens de salida: el `max_tokens` de la acción × 0,6 (estimación típica) y × 1 (peor caso).
- Búsqueda web: `max_uses × 0,01 USD` + `max_uses × 8.000` tokens de entrada por resultados (valor inicial; se recalibra con la media real de `ai_usage`).
- Se muestran **dos cifras**: la típica en el aviso ("≈ 0,15 USD") y el **peor caso** para el bloqueo por límite.
- **Recalibrado:** cuando haya ≥ 5 registros de una `feature`, la estimación típica pasa a ser la mediana real de esa `feature`.

### D4. Acción "cara"

Cara si se cumple cualquiera: usa búsqueda web; usa Opus; o la estimación típica supera `ai.expensiveThresholdUsd` (0,05 USD por defecto). En M1, eso significa: **generar o regenerar el contexto** (con búsqueda web) y "rellenar la ficha con IA" de una canción introducida a mano (H-022 CA2). Desde SONA-56, también los acordes, que buscan en internet.

### D5. Coste estimado por ficha (para M1)

Llamadas previstas al crear la ficha de un cover (las fuentes externas MusicBrainz, GetSongBPM, LRCLIB y Wikipedia son gratuitas):

| Llamada | Modelo | Tokens típicos | Coste típico |
|---|---|---|---|
| Contexto (de qué trata, composición, curiosidades) con búsqueda web, `max_uses = 3` | Sonnet 5.5 | 25–45 k entrada (sobre todo resultados de búsqueda) + 1,5–2,5 k salida; 2–3 búsquedas | **0,08–0,14** |
| Acordes por secciones + estructura (sin búsqueda) | Sonnet 5.5 | 2–4 k entrada + 1–2 k salida | **0,01–0,03** |
| Normalizar o desambiguar metadatos (si hace falta) | Haiku 5.5 | 1–2 k entrada + 0,3 k salida | < 0,001 |
| **Total por ficha** | | | **≈ 0,10–0,20 USD ≈ 0,09–0,19 €** (peor caso ≈ 0,35 USD ≈ 0,32 €) |

Con unas 20 fichas al mes y algunas regeneraciones: **≈ 3–6 USD/mes ≈ 2,8–5,6 €/mes** (a 1,0801 USD/EUR). Son cifras **a validar** con el uso real de M1 (el contador por ficha lo dará exacto). La pantalla de la ficha muestra "Coste de IA de esta ficha: X € (aprox.)" (suma de `ai_usage` por `song_id`), que es justo lo que pide el criterio de "hecho".

> **Medido (2026-12-24, SONA-51):** 0,10–0,30 USD por ficha pidiendo cada dato una vez, y hasta 0,59 USD repitiendo peticiones. Sube respecto a la tabla porque los acordes ya buscan en internet (0,09–0,14 USD) y los datos que faltan también (0,04–0,08 USD). Detalle por canción en [mvp.md](../producto/mvp.md).

### D6. Política de caché

- **Resultados:** todo lo generado se guarda en `song_field_values` **para siempre**. Solo se vuelve a llamar a la IA si la autora pulsa "Regenerar" (H-035 CA3). Regenerar una sección no toca las demás ni lo "Editado por mí".
- **Fuentes externas:** `api_cache` con caducidad (búsquedas en MusicBrainz 30 días; GetSongBPM, LRCLIB y Wikipedia 30 días). La ficha guardada se ve sin conexión.
- **Caché de prompts de Anthropic:** en M1 aporta poco (llamadas sueltas con prompts por debajo o cerca del mínimo cacheable). Se usa **solo** cuando dos llamadas seguidas comparten un prefijo grande (por ejemplo, contexto y acordes sobre los mismos datos de la canción): el bloque común va primero con `cache_control` de 5 minutos. En la F3 (chat) será **imprescindible**: la ficha y la partitura van en un prefijo cacheado (la lectura cuesta un 5 % del precio de entrada en Sonnet 5.5).
- **Batch API** (50 % de descuento) no encaja: la autora espera la ficha en el momento.

### D7. Relación con la consola de Anthropic (recomendaciones para la autora)

1. Comprar créditos en pequeñas cantidades y **no activar la recarga automática** (la autora ya lo hace así: cuenta individual con recarga manual). Es el límite duro más fiable; Sona lo trata con `CREDIT_EXHAUSTED` (D1).
2. Opcional: si la consola lo permite en su cuenta individual, fijar un **límite mensual** (o crear un espacio de trabajo "Sona" con su propia clave y límite).
3. El contador de Sona es una estimación de **lo que hace Sona**; la factura real está en la consola. P7 lo dirá con un enlace ("Ver gasto real en la consola de Anthropic").

### D8. Euros y tipo de cambio

| | **A. Tipo de referencia diario del BCE, con valor manual como respaldo** | B. Tipo fijo que la autora escribe en Ajustes | C. API comercial de divisas |
|---|---|---|---|
| Datos enviados | Una petición `GET` anónima a un fichero público (`https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml`), sin clave, sin parámetros y con un `User-Agent` genérico de la app. **No se envía ningún dato personal.** | Ninguno. | Clave de API y registro. |
| Exactitud | Tipo oficial del día (el banco de la autora aplicará además su comisión de cambio, típicamente 0–3 %). | Se queda desfasado si no se actualiza. | Similar a A. |
| Coste/complejidad | Muy bajo: una petición al día como mucho, caché en `api_cache` (24 h). | Nulo. | Registro y límites. |

**Elegida: A con respaldo B.** `back` consulta el BCE como mucho una vez al día al calcular gasto (no al arrancar si no hace falta), guarda `fx.usdPerEur` y `fx.source = 'ECB'` con su fecha. Sin conexión o si falla, usa el último valor guardado; si nunca hubo, un valor inicial (1,08) marcado como aproximado. En Ajustes, la autora puede **fijar un tipo manual** (`fx.source = 'manual'`), que tiene prioridad. Debajo del contador: "Tipo de cambio: 1 € = 1,0801 USD (BCE, 04/12/2026)".

- El **límite mensual se configura en euros** y se compara convirtiendo a USD con el tipo vigente.
- El umbral de acción cara sigue en USD (0,05, aprobado) y se muestra también en euros.

### D9. Saldo estimado (opcional)

Como la recarga es manual y Sona no puede leer el saldo (no hay Admin API para cuentas individuales), Ajustes ofrece un campo opcional **"He cargado X USD"** (`ai.creditLoadedUsd`, con fecha). Sona muestra "Saldo estimado: Y € (aprox.)" = cargado − gasto registrado desde esa fecha, y avisa cuando quede menos del coste de ~5 fichas. Es solo orientativo (no ve el uso fuera de Sona); si está vacío, no se muestra.

### D10. Contrato IPC (resumen para `back` y `front`)

- `ai.getSpend() → { monthUsd, monthEur, limitEur | null, byFeature: Record<string, number>, pricingVersion, fx: { usdPerEur, source: 'ECB' | 'manual' | 'default', date }, estimatedBalanceUsd: number | null }`
- `ai.setSettings({ monthlyLimitEur?, warnExpensive?, expensiveThresholdUsd?, creditLoadedUsd?, manualUsdPerEur? })`
- `ai.estimate({ feature, songId }) → { typicalUsd, worstCaseUsd, expensive: boolean }`
- `songs.getAiCost(songId) → { totalUsd, calls }`
- Evento `ai.spendChanged`.
- Todas las acciones de IA aceptan `confirmedExpensive?: boolean` y pueden devolver los errores tipados `NO_API_KEY`, `INVALID_API_KEY`, `BUDGET_EXCEEDED`, `CONFIRMATION_REQUIRED`, `CREDIT_EXHAUSTED`, `PROVIDER_LIMIT`. Todas las cantidades viajan en USD con su equivalente en EUR calculado en `back`, para que `front` no convierta.

## Consecuencias

**Positivas**
- Cumple H-073 sin depender de APIs de administración.
- El coste por ficha queda medido desde el primer día.
- Un único punto de entrada facilita añadir el chat (F3) con el mismo control.

**Negativas / costes**
- El contador no ve el uso de la misma clave fuera de Sona y puede desviarse si cambian los precios (la tabla tiene fecha y se actualiza a mano).
- El bloqueo usa una estimación de peor caso; una acción puede bloquearse aunque en la práctica hubiera cabido.

## Respuestas de la autora (2026-12-04)

1. **Cuenta individual**, recarga **manual** de créditos (sin recarga automática) → saldo agotado como error tipado `CREDIT_EXHAUSTED` (D1) y saldo estimado opcional (D9).
2. **Umbral de acción cara:** 0,05 USD (más todo lo que use búsqueda web), aprobado.
3. **Moneda:** euros → D8 (tipo del BCE con respaldo manual).

No quedan preguntas abiertas para la autora en esta ADR.

## Precisiones de la implementación (SONA-30, 2026-12-07)

Detalles fijados al implementar la pasarela (`src/main/ai/`); no cambian las decisiones anteriores, las concretan:

- **D1, prueba de la clave:** `ai:testKey` (SONA-29) no pasa por la pasarela: usa `models.list`, que no gasta tokens, prueba claves aún no guardadas y no debe bloquearse por el límite ni pedir confirmación. Comparte con la pasarela la clasificación de errores (`src/main/ai/errors.ts`) y el `baseURL` fijo.
- **D1, rechazos:** con Sonnet 5.5 la pasarela activa el *fallback* del servidor (`server-side-fallback-2026-07-01`, `fallbacks: 'default'`). Se registra una sola fila por llamada: `model` es el que respondió y el coste se calcula por iteración con el precio de cada modelo (`usage.iterations`).
- **D1, respuestas cobradas que no sirven** (rechazo final, `max_tokens`, salida que no cumple el esquema…): se registran con `status = 'error'` y **su coste real**. El coste 0 queda para los errores de la API que no se cobran (saldo agotado, límite, clave…).
- **D2, ajustes del tipo de cambio:** en lugar de `fx.usdPerEur` y `fx.source`, el tipo manual y el último del BCE se guardan por separado (`fx.manualUsdPerEur`, `fx.manualSetAt`, `fx.ecbUsdPerEur`, `fx.ecbDate`, `fx.ecbFetchedAt`), para que al quitar el manual se recupere el del BCE. `source` (`'ECB' | 'manual' | 'default'`) se calcula al leer. También se guarda `ai.creditLoadedAt`. La respuesta del BCE se guarda 24 h en `api_cache` (proveedor `ECB`); tras un fallo no se reintenta en una hora.
- **D2, precios:** además de la tabla, escritura de caché de 1 h a 2× la entrada y tramo de Haiku 5.5 por encima de 100 k tokens. Modelo desconocido: precio de Opus 5.5 y aviso en el log.
- **D3, recalibrado:** mediana de los últimos 50 registros correctos de la `feature` en el idioma actual (si hay al menos 5) y, si no, de la `feature` (ADR 0012 D9). El peor caso nunca baja de la estimación típica.
- **D4, umbral:** una acción es cara si su estimación típica es **igual o mayor** que `ai.expensiveThresholdUsd` (H-073 CA3: «0,05 USD o más»).

## Precisiones de la implementación (SONA-31, 2026-12-07)

Detalles fijados al implementar los canales y la pantalla del gasto; concretan D2, D4, D8 y D10:

- **D10, `ai:estimate`:** recibe `{ feature, promptChars?, model? }` en lugar de `{ feature, songId }`. La interfaz pide la estimación antes de construir el prompt; sin `promptChars` se usa la longitud típica de la acción. Devuelve los importes en USD y EUR, `expensive`, `calibrated` y `warnExpensive`, para que la interfaz decida si muestra el aviso.
- **D10, canal nuevo `ai:getSettings`:** lee los ajustes del gasto (`AiSpendSettings`). `ai:setSettings` valida el parche con el esquema compartido (`src/shared/ai/spend.ts`); las fechas las pone `main`.
- **D2, `AiSpend.limitReached`:** `monthUsd >= limitUsd`. La interfaz muestra la IA en pausa sin esperar a un error. Una acción concreta puede bloquearse antes con `BUDGET_EXCEEDED`, porque esa comprobación usa el peor caso.
- **D4 y D8, umbral en euros:** `AiSpend` incluye `expensiveThresholdUsd` y `expensiveThresholdEur` (convertido en `main`).
- **D10, errores en euros:** `CONFIRMATION_REQUIRED.details` lleva `typicalEur` y `worstCaseEur`; `BUDGET_EXCEEDED.details`, `monthEur`, `limitEur` y `estimateEur`. El renderer no convierte.
- **D9, saldo bajo:** Ajustes avisa si el saldo estimado baja de 1 USD (unas 5 fichas).
- **Confirmación de acción cara:** el diálogo muestra el coste solo en euros (típico y máximo, «aprox.»), como pide H-073 CA3.

## Precisiones de la implementación (SONA-38, 2026-12-22)

Detalles fijados al implementar las primeras funciones de IA de la ficha (`src/main/songs/sheetService.ts`, `src/main/songs/aiValues.ts`, `src/main/ai/prompts/`). Documentación oficial consultada ese día:

- **Búsqueda web sin salida estructurada.** La documentación declara incompatibles las citas y `output_config.format` ([structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), "Feature compatibility"), y las citas de la búsqueda web están siempre activadas ([web search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)). Solo para modelos **posteriores** a 5.5 dice qué pasa al juntarlas: la petición funciona, pero el JSON no trae citas ([later models](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/later-models)). Para Sonnet 5.5 no lo aclara. Por eso `song.context` y `song.fill` piden texto con etiquetas (`<about>…</about>`), que se lee en `src/main/ai/taggedResponse.ts`; `song.chords`, sin búsqueda, usa salida estructurada.
- **Fuentes (H-035 CA2).** Una fuente vale solo si es `https` y está entre los resultados reales de la búsqueda de esa respuesta, la cite la API o la escriba el modelo (`<source>URL</source>`). Un texto sin ninguna fuente válida **no se guarda**; en «Curiosidades» la regla se aplica línea a línea. En «De qué trata» y «Cómo se compuso» basta una fuente válida para el texto entero: no se comprueba frase a frase.
- **D1, turno pausado (`pause_turn`).** La pasarela reenvía lo recibido, con las mismas herramientas, hasta 2 veces ([server tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools)). Es una sola fila de `ai_usage` con la suma. El límite mensual se comprueba solo antes de la primera petición: una continuación (rara, con 3 búsquedas como máximo) puede superar el peor caso estimado.
- **D1, `max_uses`.** La búsqueda web lleva `allowed_callers: ['direct']` (sin filtrado dinámico): así el límite de 3 búsquedas vale para todo el turno, también si se pausa.
- **D4 y D5, acordes.** `song.chords` baja a 7.000 tokens de salida y esfuerzo `medium`. Con 8.000, la estimación típica superaba los 0,05 USD y pedía confirmación, en contra de D4 y D5.
- **D5, rellenar la ficha** (H-022 CA2). Todo en **una** llamada (`song.fill`, 12.000 tokens de salida): los acordes añaden en torno a 1.000 tokens de salida (unos 0,01 USD), no más que pedirlos aparte (0,01–0,03 USD en D5).
- **D6, caché de *prompts*.** Las llamadas de la ficha no la usan: contexto y acordes tienen instrucciones, herramientas y formato distintos, así que no comparten prefijo.
- **D10, `songs:getAiCost`.** Recibe `{ id }` y devuelve `{ totalUsd, totalEur, calls }`. El total incluye las llamadas cobradas que no sirvieron.
- **Respuestas que no sirven:** `AI_RESPONSE_UNUSABLE` (con su motivo), `AI_SONG_UNKNOWN` y `AI_NO_SOURCES`. Se han cobrado y no cambian lo guardado.

**Sin verificar con la API real** (los tests simulan el SDK): el coste real por ficha, la calidad de los acordes y que Sonnet 5.5 siga el formato con etiquetas y cite bien.

## Coste real medido (SONA-38, 2026-12-22)

Primeras llamadas reales con Sonnet 5.5, leídas de `ai_usage` (1 € = 1,069 USD). Es una muestra pequeña (3 canciones, 7 llamadas correctas):

| Acción | Llamadas | Tokens (entrada / salida) | Búsquedas | Coste |
|---|---|---|---|---|
| Acordes | 4 | 1.626 / 1.195–1.629 | 0 | 0,015–0,020 USD |
| Contexto | 1 | 24.358 / 1.914 | 2 | 0,088 USD |
| Rellenar la ficha | 1 | 25.654 / 2.797 | 2 | 0,099 USD |
| Acordes de una canción inventada («no la conozco») | 1 | 1.612 / 17 | 0 | 0,003 USD |

Una ficha (acordes y contexto una vez, o rellenar) cuesta **≈ 0,10–0,11 USD ≈ 0,09–0,10 €**: dentro de lo previsto en D5 (0,10–0,20 USD), en la parte baja. Con 20 fichas al mes, unos 2 €, sin contar regeneraciones.

## Acción nueva: datos musicales que faltan (SONA-52, 2026-12-24)

GetSongBPM no tenía 2 de las 4 canciones de la prueba del MVP-1 (SONA-51). `song.facts` pide a la IA la tonalidad, el tempo y el compás que falten en un cover de la búsqueda (`songs:findFactsWithAi`).

- **Configuración:** Sonnet 5.5, búsqueda web con `max_uses = 3`, 5.000 tokens de salida y esfuerzo `medium`. Texto con etiquetas, como el contexto.
- **Coste estimado:** ≈ 0,11 USD típico y ≈ 0,13 USD en el peor caso. Casi todo son las búsquedas y sus resultados. El coste real salió más bajo (tabla de abajo).
- **D4:** es una acción cara (usa búsqueda web), así que pide confirmación. Con ella, una ficha que no tenga estos datos en GetSongBPM cuesta más: con las llamadas repetidas de la prueba, ≈ 0,24 USD.
- **Solo lo que falta:** se piden y se guardan los datos sin ningún valor. Si no falta ninguno, no se llama a la IA (`AI_NOT_APPLICABLE`).
- **Fuentes opcionales,** como en `song.fill`: un dato sin página que lo apoye se guarda solo si la IA dice conocerlo con seguridad, y siempre por verificar. Si no, lo deja vacío.

**Prueba de la autora (2026-12-24)**, con las dos canciones que GetSongBPM no tenía. Costes leídos de `ai_usage`:

| Canción | Datos musicales | Llamadas | Coste de esas llamadas | Total del día en la ficha |
|---|---|---|---|---|
| "Zombie" (YUNGBLUD) | 1.ª: tempo y compás; 2.ª: tonalidad. Todos correctos | 2 | 0,077 + 0,078 USD | 0,247 USD |
| "Ya no siento nada" (Alizzz) | 1.ª: tonalidad y tempo, correctos; 2.ª: nada nuevo (sin compás) | 2 | 0,069 + 0,082 USD | 0,237 USD |

- Cada llamada cuesta ≈ 0,07–0,08 USD, con 2 búsquedas, por debajo de los 0,11 USD estimados. Con 5 llamadas correctas, la estimación pasa a usar la mediana real (D3).
- El contexto (≈ 0,08 USD) salió bien en las dos.
- Los acordes no salieron en ninguna: sin búsqueda web, la IA contesta que no conoce la canción (≈ 0,005 USD cada vez). Se estudia en SONA-53.

## Prueba de acordes y ámbito con búsqueda web (SONA-53, 2026-12-24)

Cuatro canciones de tres maneras, con Sonnet 5.5 y esfuerzo `medium`. Tope acordado: 3 USD; gasto: **0,75 USD**. Las llamadas las lanzó la autora con `npm run spike:chords` (`scripts/chords-spike/`, retirada en SONA-56; queda en el historial de git), que lleva su propio tope y no pasa por la pasarela ni apunta en `ai_usage`, para no falsear la estimación de `song.chords`.

Secciones con acordes, ámbito y coste en USD:

| Canción | A: de memoria (como ahora) | B: buscando | C: buscando y pudiendo abrir páginas |
|---|---|---|---|
| "Live Forever" (Oasis) | 9 de 10, sin ámbito · 0,010 | 8 de 9, con ámbito · 0,093 | 9 de 9, sin ámbito · 0,062 |
| "Ya no siento nada" (Alizzz) | no la conoce · 0,005 | 2 de 3, sin ámbito · 0,081 | 10 de 11, sin ámbito · 0,138 |
| "Zombie" (YUNGBLUD) | no la conoce · 0,005 | 8 de 8, con ámbito · 0,088 | 8 de 9, con ámbito · 0,093 |
| "Welcome to the Black Parade" (My Chemical Romance) | 0 de 7, sin ámbito · 0,012 | 7 de 7, con ámbito · 0,093 | 3 de 7, con ámbito · 0,066 |

- **De oído:** la autora comprobó los acordes principales y los ámbitos, y le suenan bien. No distinguió entre B y C donde difieren (la estrofa de "Welcome to the Black Parade" y la duración de los acordes en la de "Live Forever").
- **Abrir páginas:** la IA solo abrió una, la de "Ya no siento nada", y de ahí salió el estribillo que faltaba en B. En las demás, la diferencia entre B y C puede ser variación entre intentos: hay uno por casilla.
- **Ámbito:** casi siempre lo deja vacío la IA. En "Live Forever" (A) lo dio en minúsculas (`d3`) y Sona lo descartó: es un fallo de lectura.
- **Cambio de tonalidad:** B dio el paso a la mayor del final de "Welcome to the Black Parade"; C, no.
- **Sin probar:** Opus, más esfuerzo y el esqueleto de la letra (`ficha.md` §4.1). La búsqueda resuelve el problema principal sin ellos.

**Decisión (aceptada por la autora, 2026-12-24):** `song.chords` buscará en internet y podrá abrir páginas, con las fuentes enlazadas, y seguirá dando el ámbito en la misma llamada. Pasa de ≈ 0,01 a 0,06–0,14 USD por llamada: será una acción cara (D4), con aviso previo. No se prueban Opus ni el esqueleto de la letra. Se implementa en SONA-56.

## Acordes con búsqueda web: implementación (SONA-56, 2026-12-24)

- **Límites de `song.chords`:** Sonnet 5.5, 10.000 tokens de salida, esfuerzo `medium`, 3 búsquedas y 3 páginas de hasta 8.000 tokens (`web_fetch_20250910`, sin ejecución de código). Abrir páginas no tiene tarifa propia: solo se pagan los tokens leídos.
- **Estimación:** típica ≈ 0,14 USD y peor caso ≈ 0,23 USD. Las páginas solo cuentan en el peor caso.
- **Recalibrado (precisión de D3):** en las acciones con búsqueda, la mediana solo usa llamadas que buscaron. Si no, los acordes pedidos antes de memoria (≈ 0,01 USD) harían que el aviso se quedara muy corto.
- **Sin salida estructurada:** la respuesta va con etiquetas, como «rellenar», para conservar las fuentes. Vale como fuente una página que salió en la búsqueda o que se abrió de verdad.
- **Prueba de la autora en la app (2026-12-24):** "Zombie", acordes y ámbito por 0,09 USD; "Ya no siento nada", acordes sin ámbito por 0,14 USD. Con "Live Forever", los acordes ya verificados se conservaron al volver a pedirlos.

## Dependencias

Ninguna del `musicologo`.
