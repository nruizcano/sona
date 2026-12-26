/**
 * Nombres de los canales IPC (ADR 0008 D2). Única fuente de verdad.
 *
 * Propiedad de `back`. Cualquier cambio aquí debe comunicarse a `front`.
 *
 * Este fichero **no importa zod** ni nada con efectos: lo importa el preload
 * (que se ejecuta con `sandbox: true`) como valor.
 *
 * Convenciones:
 * - Petición/respuesta: `<dominio>:<acción>` (p. ej. `app:getVersion`) →
 *   `window.sona.<dominio>.<acción>(input?)`. Cada canal recibe 0 o 1 argumento
 *   y, si lo recibe, es un objeto.
 * - Evento de `main` → renderer: `<dominio>:<hecho>` en pasado o `…Progress`
 *   (p. ej. `ai:spendChanged`) → `window.sona.<dominio>.on<Hecho>(listener)`,
 *   que devuelve la función para darse de baja.
 */

/** Forma de los mapas de canales: dominio → acción → nombre del canal. */
export type ChannelMap = Readonly<Record<string, Readonly<Record<string, string>>>>

/** Canales de petición/respuesta (`ipcRenderer.invoke` / `ipcMain.handle`). */
export const IPC_CHANNELS = {
  app: {
    getVersion: 'app:getVersion'
  },
  // Idioma y notación (ADR 0012 D4).
  i18n: {
    getSettings: 'i18n:getSettings',
    setSettings: 'i18n:setSettings'
  },
  // Apariencia y accesibilidad (ADR 0014 D6).
  appearance: {
    getSettings: 'appearance:getSettings',
    setSettings: 'appearance:setSettings'
  },
  // IA (ADR 0006 D10). Clave de la API de Claude en Ajustes (SONA-29, H-070).
  // `main` nunca devuelve la clave: solo su estado.
  // Gasto de IA (SONA-31, H-073): gasto del mes, ajustes (límite, avisos,
  // saldo, tipo de cambio) y estimación previa de una acción.
  ai: {
    getKeyStatus: 'ai:getKeyStatus',
    setKey: 'ai:setKey',
    deleteKey: 'ai:deleteKey',
    testKey: 'ai:testKey',
    getSpend: 'ai:getSpend',
    getSettings: 'ai:getSettings',
    setSettings: 'ai:setSettings',
    estimate: 'ai:estimate'
  },
  // Canciones (ADR 0002 D1; SONA-24: H-021 y H-022; SONA-25: H-010).
  // Buscar en MusicBrainz y crear desde la grabación elegida (SONA-28, H-020).
  // Ficha de canción (SONA-35, H-030 y H-031): leerla, consultar las fuentes
  // y elegir otro valor de un dato. Corregir la ficha (SONA-36, H-032): editar
  // un dato, quitar la edición, verificar un valor y corregir la cabecera.
  // Borrar una canción entera (SONA-50).
  // IA (SONA-38, H-033, H-035 y H-022 CA2): generar acordes o contexto,
  // rellenar un cover introducido a mano y coste de IA de la ficha.
  songs: {
    createCover: 'songs:createCover',
    createOriginal: 'songs:createOriginal',
    list: 'songs:list',
    searchRecordings: 'songs:searchRecordings',
    createCoverFromRecording: 'songs:createCoverFromRecording',
    getSheet: 'songs:getSheet',
    fetchSheetFacts: 'songs:fetchSheetFacts',
    selectFieldValue: 'songs:selectFieldValue',
    editFieldValue: 'songs:editFieldValue',
    removeFieldEdit: 'songs:removeFieldEdit',
    setFieldValueVerified: 'songs:setFieldValueVerified',
    updateHeader: 'songs:updateHeader',
    delete: 'songs:delete',
    generateChords: 'songs:generateChords',
    generateContext: 'songs:generateContext',
    fillWithAi: 'songs:fillWithAi',
    findFactsWithAi: 'songs:findFactsWithAi',
    getAiCost: 'songs:getAiCost'
  },
  // Arreglos de una canción (SONA-27, H-025).
  arrangements: {
    get: 'arrangements:get',
    saveDocument: 'arrangements:saveDocument',
    create: 'arrangements:create',
    rename: 'arrangements:rename',
    duplicate: 'arrangements:duplicate',
    delete: 'arrangements:delete'
  },
  // Copias de seguridad en Ajustes (SONA-41, ADR 0017 D5). Sin rutas: cada
  // copia tiene un id opaco. `restore` reinicia Sona tras responder.
  backups: {
    list: 'backups:list',
    restore: 'backups:restore',
    openFolder: 'backups:openFolder'
  },
  // Piano MIDI (SONA-48, P7). `main` solo guarda el piano preferido; elegir
  // entre las entradas conectadas lo hace el renderer.
  midi: {
    getPreferredInput: 'midi:getPreferredInput',
    setPreferredInput: 'midi:setPreferredInput'
  },
  // Ajustes del espacio de trabajo (SONA-67, P4).
  workspace: {
    getSettings: 'workspace:getSettings',
    setSettings: 'workspace:setSettings'
  }
} as const satisfies ChannelMap

/** Eventos de `main` → renderer (`webContents.send` / `ipcRenderer.on`). */
export const IPC_EVENTS = {
  // Los ajustes de apariencia han cambiado (ADR 0014 D6).
  appearance: {
    settingsChanged: 'appearance:settingsChanged'
  },
  // El gasto de IA ha cambiado: tras cada llamada a Claude o al cambiar los
  // ajustes del gasto (ADR 0006 D1 paso 6).
  ai: {
    spendChanged: 'ai:spendChanged'
  },
  // La ficha de una canción ha cambiado (SONA-35): llega un valor de una
  // fuente, empieza o termina una consulta, o la autora elige, edita o
  // verifica un valor o corrige la cabecera (SONA-36), o empieza o termina una
  // generación con IA (SONA-38). Lleva la ficha completa.
  songs: {
    sheetChanged: 'songs:sheetChanged'
  }
} as const satisfies ChannelMap

type ValuesOf<T> = T[keyof T]

/** Unión de los nombres de canal de un mapa. */
export type ChannelNames<M extends ChannelMap> = ValuesOf<{
  [D in keyof M]: ValuesOf<M[D]>
}>

/** Unión de todos los canales de petición. */
export type IpcChannel = ChannelNames<typeof IPC_CHANNELS>

/** Unión de todos los eventos. */
export type IpcEvent = ChannelNames<typeof IPC_EVENTS>

function flatten<M extends ChannelMap>(map: M): readonly ChannelNames<M>[] {
  return Object.values(map).flatMap((domain) => Object.values(domain)) as ChannelNames<M>[]
}

/** Lista plana de todos los canales de petición. */
export const ALL_IPC_CHANNELS: readonly IpcChannel[] = flatten(IPC_CHANNELS)

/** Lista plana de todos los eventos. */
export const ALL_IPC_EVENTS: readonly IpcEvent[] = flatten(IPC_EVENTS)

/** Comprueba en tiempo de ejecución si un valor es un canal de petición conocido. */
export function isIpcChannel(value: unknown): value is IpcChannel {
  return typeof value === 'string' && (ALL_IPC_CHANNELS as readonly string[]).includes(value)
}

/** Comprueba en tiempo de ejecución si un valor es un evento conocido. */
export function isIpcEvent(value: unknown): value is IpcEvent {
  return typeof value === 'string' && (ALL_IPC_EVENTS as readonly string[]).includes(value)
}

/** Nombre del método de suscripción de un evento: `spendChanged` → `onSpendChanged`. */
export function eventListenerName<A extends string>(action: A): `on${Capitalize<A>}` {
  return `on${action.charAt(0).toUpperCase()}${action.slice(1)}` as `on${Capitalize<A>}`
}
