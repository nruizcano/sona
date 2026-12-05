/**
 * Nombre de la app. Es una marca: no se traduce y es igual en los dos idiomas
 * (ADR 0012 D6, "Título de la ventana": "Sona"). Por eso no está en los
 * catálogos; al ser una constante y no texto escrito en el JSX, `i18n:lint` no
 * lo señala.
 */
export const APP_NAME = 'Sona'
