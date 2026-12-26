import type { IpcHandlers } from './dispatch'

/**
 * Handlers para los tests del despacho y del router: cada canal falla si se
 * llama. Cada test sustituye solo los que usa. Así, al añadir un canal al
 * contrato, estos tests no cambian.
 */
export function failingHandlers(overrides: Partial<IpcHandlers> = {}): IpcHandlers {
  const fail = (channel: string) => () => {
    throw new Error(`handler de test sin implementar: ${channel}`)
  }
  return {
    'app:getVersion': fail('app:getVersion'),
    'i18n:getSettings': fail('i18n:getSettings'),
    'i18n:setSettings': fail('i18n:setSettings'),
    'appearance:getSettings': fail('appearance:getSettings'),
    'appearance:setSettings': fail('appearance:setSettings'),
    'ai:getKeyStatus': fail('ai:getKeyStatus'),
    'ai:setKey': fail('ai:setKey'),
    'ai:deleteKey': fail('ai:deleteKey'),
    'ai:testKey': fail('ai:testKey'),
    'ai:getSpend': fail('ai:getSpend'),
    'ai:getSettings': fail('ai:getSettings'),
    'ai:setSettings': fail('ai:setSettings'),
    'ai:estimate': fail('ai:estimate'),
    'songs:createCover': fail('songs:createCover'),
    'songs:createOriginal': fail('songs:createOriginal'),
    'songs:list': fail('songs:list'),
    'songs:searchRecordings': fail('songs:searchRecordings'),
    'songs:createCoverFromRecording': fail('songs:createCoverFromRecording'),
    'songs:getSheet': fail('songs:getSheet'),
    'songs:fetchSheetFacts': fail('songs:fetchSheetFacts'),
    'songs:selectFieldValue': fail('songs:selectFieldValue'),
    'songs:editFieldValue': fail('songs:editFieldValue'),
    'songs:removeFieldEdit': fail('songs:removeFieldEdit'),
    'songs:setFieldValueVerified': fail('songs:setFieldValueVerified'),
    'songs:updateHeader': fail('songs:updateHeader'),
    'songs:delete': fail('songs:delete'),
    'songs:generateChords': fail('songs:generateChords'),
    'songs:generateContext': fail('songs:generateContext'),
    'songs:fillWithAi': fail('songs:fillWithAi'),
    'songs:findFactsWithAi': fail('songs:findFactsWithAi'),
    'songs:getAiCost': fail('songs:getAiCost'),
    'arrangements:get': fail('arrangements:get'),
    'arrangements:saveDocument': fail('arrangements:saveDocument'),
    'arrangements:create': fail('arrangements:create'),
    'arrangements:rename': fail('arrangements:rename'),
    'arrangements:duplicate': fail('arrangements:duplicate'),
    'arrangements:delete': fail('arrangements:delete'),
    'backups:list': fail('backups:list'),
    'backups:restore': fail('backups:restore'),
    'backups:openFolder': fail('backups:openFolder'),
    'midi:getPreferredInput': fail('midi:getPreferredInput'),
    'midi:setPreferredInput': fail('midi:setPreferredInput'),
    'workspace:getSettings': fail('workspace:getSettings'),
    'workspace:setSettings': fail('workspace:setSettings'),
    ...overrides
  }
}
