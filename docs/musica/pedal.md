# Pedal de resonancia: de CC64 a partitura

> Agente `musicologo`. Fase F3 (H-404). Versión breve. Responde a la pregunta 7 de `producto`.
> En el MVP el pedal **no** se escribe, pero el CC64 **se guarda en la toma** (y en el MIDI importado) para poder escribirlo después sin regrabar.

## 1. Lectura del controlador

- CC64, valores 0–127. El FP-30X con un pedal continuo puede enviar valores intermedios (medio pedal). Con la indicación "Con pedal" ya no importa qué pedal use la autora: la histéresis funciona con un pedal continuo y con un interruptor.
- Estado binario con histéresis para evitar parpadeos: **pisado** al superar 64; **levantado** al bajar de 40.
- Se descartan cambios de estado que duran < 50 ms.
- Medio pedal: fuera de alcance de la notación (se puede conservar el valor para la reproducción).

## 2. Cuantización del pedal

El pedal se pisa **después** del ataque del acorde (pedal sincopado o "de legato"): se levanta y se vuelve a pisar justo tras el cambio de armonía. Si se cuantizara el instante físico, todos los cambios de pedal caerían una semicorchea tarde.

Reglas:
1. **Cambio de pedal:** un levantar seguido de pisar en < 300 ms → un evento `change`. Si hay un ataque en los 0–250 ms anteriores al levantar, el cambio se coloca **en la posición de ese ataque** (es lo que se escribe).
2. **Pisar** aislado: se coloca en el ataque más cercano si está a < 1/4 de pulso; si no, en el punto de rejilla más cercano.
3. **Levantar** aislado: en el punto de rejilla más cercano, preferentemente en el final de una nota o en la barra.

## 3. Notación

**Decisión de la autora (2026-12-04): basta con la indicación "Con pedal".** Por tanto:

- **Por defecto, indicación de texto:** "Con pedal" debajo del pentagrama de la MI, al principio de cada tramo donde se usa el pedal. Regla de tramos: un tramo empieza en el primer compás con pedal pisado y acaba cuando hay **≥ 2 compases seguidos** sin pedal; el tramo siguiente vuelve a llevar "Con pedal". Si un tramo empieza a mitad de compás, la indicación va en ese punto. En los tramos sin pedal de ≥ 2 compases se puede escribir "Sin pedal" (opcional, desactivado por defecto).
- Exportación a MusicXML: `<direction><words>Con pedal</words></direction>` (texto, porque MusicXML no tiene una marca estándar para "con pedal").
- Las reglas de la sección 2 siguen siendo necesarias: deciden dónde empiezan y acaban los tramos, y guardan los cambios exactos en el modelo para la reproducción y para una vista detallada futura.
- **Vista detallada (opcional, posterior):** líneas de pedal (corchete con muesca en cada cambio, `<pedal type="start|change|stop" line="yes"/>`) o `Ped.` y `*`. Solo si la autora la pide más adelante.

## 4. Modelo
Los eventos de pedal son del **pentagrama de la MI** (no de una voz): `{ measure, offset, type: 'down' | 'change' | 'up' }`. Las duraciones de las notas no se alargan por el pedal (ver [cuantizacion.md](cuantizacion.md), 7.6).
