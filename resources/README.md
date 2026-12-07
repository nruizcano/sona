# resources

Recursos que se empaquetan con la app (fuera del bundle de Vite):

- `icon.ico` / `icon.png`: icono de Sona. Son ficheros generados: no se editan a
  mano. Las fuentes están en `assets/logo/` y se regeneran con
  `npm run logo:icons`. electron-builder usa `icon.ico` para el ejecutable, el
  instalador y los accesos directos; la ventana usa `icon.png`.
- Más adelante, muestras de piano locales para Tone.js (ADR 0001 D4).
