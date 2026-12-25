import { expect, it } from 'vitest'
import { createEditorUiStore } from './editorUiStore'

const BARS = ['m1', 'm2', 'm3']

it('cambiar de modo no toca el cursor, la selección ni la voz (H-040 CA3)', () => {
  const store = createEditorUiStore()
  const { open, setMode, setCursor, setSelection, setActiveVoice } = store.getState()
  open('a', BARS)
  expect(store.getState()).toMatchObject({ mode: 'play', cursorMeasureId: 'm1', activeVoice: 1 })
  setCursor('m2')
  setSelection(['n1', 'n2'])
  setActiveVoice(2)
  for (const mode of ['edit', 'playback', 'play'] as const) {
    setMode(mode)
    expect(store.getState()).toMatchObject({
      mode,
      cursorMeasureId: 'm2',
      selection: ['n1', 'n2'],
      activeVoice: 2
    })
  }
})

it('al volver al mismo arreglo sigue donde estaba; con otro, empieza de nuevo', () => {
  const store = createEditorUiStore()
  const { open, setMode, setCursor, setSelection } = store.getState()
  open('a', BARS)
  setMode('edit')
  setCursor('m3')
  setSelection(['n1'])
  open('a', BARS)
  expect(store.getState()).toMatchObject({
    mode: 'edit',
    cursorMeasureId: 'm3',
    selection: ['n1']
  })
  // El compás del cursor ya no está.
  open('a', ['m1', 'm2'])
  expect(store.getState()).toMatchObject({ mode: 'edit', cursorMeasureId: 'm1', selection: [] })
  open('b', ['x1'])
  expect(store.getState()).toMatchObject({ mode: 'play', cursorMeasureId: 'x1' })
})
