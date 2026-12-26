import type { IpcHandlers } from './dispatch'
import { createAiHandlers, type AiHandlersDeps } from './handlers/ai'
import { createAiSpendHandlers, type AiSpendHandlersDeps } from './handlers/aiSpend'
import { createAppHandlers, type AppHandlersDeps } from './handlers/app'
import { createAppearanceHandlers, type AppearanceHandlersDeps } from './handlers/appearance'
import { createArrangementsHandlers, type ArrangementsHandlersDeps } from './handlers/arrangements'
import { createBackupsHandlers, type BackupsHandlersDeps } from './handlers/backups'
import { createI18nHandlers, type I18nHandlersDeps } from './handlers/i18n'
import { createMidiHandlers, type MidiHandlersDeps } from './handlers/midi'
import { createSongsHandlers, type SongsHandlersDeps } from './handlers/songs'
import { createWorkspaceHandlers, type WorkspaceHandlersDeps } from './handlers/workspace'

export { registerIpcHandlers } from './router'

/** Dependencias de todos los handlers (BD, clientes, `emit`…), inyectadas al crearlos. */
export interface IpcHandlersDeps {
  app: AppHandlersDeps
  i18n: I18nHandlersDeps
  appearance: AppearanceHandlersDeps
  ai: AiHandlersDeps
  aiSpend: AiSpendHandlersDeps
  songs: SongsHandlersDeps
  arrangements: ArrangementsHandlersDeps
  backups: BackupsHandlersDeps
  midi: MidiHandlersDeps
  workspace: WorkspaceHandlersDeps
}

/** Junta los handlers de todos los dominios. Si falta un canal, el typecheck falla. */
export function createIpcHandlers(deps: IpcHandlersDeps): IpcHandlers {
  return {
    ...createAppHandlers(deps.app),
    ...createI18nHandlers(deps.i18n),
    ...createAppearanceHandlers(deps.appearance),
    ...createAiHandlers(deps.ai),
    ...createAiSpendHandlers(deps.aiSpend),
    ...createSongsHandlers(deps.songs),
    ...createArrangementsHandlers(deps.arrangements),
    ...createBackupsHandlers(deps.backups),
    ...createMidiHandlers(deps.midi),
    ...createWorkspaceHandlers(deps.workspace)
  }
}
