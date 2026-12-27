import type { CatalogShape } from '@shared/i18n/catalog'
import type { uiCatalog as esUiCatalog } from '../es/uiCatalog'

export const uiCatalog = {
  testEdit: 'Raise the tempo (test)',
  testNotes: 'Add sample notes (test)',
  title: 'Interface sample page',
  intro:
    'Development only. The appearance controls change this window locally: they do not touch the saved settings.',
  appearance: {
    title: 'Appearance (local)',
    contrast: 'Contrast',
    contrastOptions: {
      system: 'System',
      standard: 'Standard',
      high: 'High'
    },
    textSize: 'Text size',
    textWeight: 'Text weight',
    textWeightOptions: {
      normal: 'Normal',
      bold: 'Bold'
    },
    font: 'Font',
    textSpacing: 'Text spacing',
    textSpacingOptions: {
      normal: 'Normal',
      wide: 'Wide'
    },
    controlSize: 'Control size',
    controlSizeOptions: {
      compact: 'Compact',
      normal: 'Normal',
      large: 'Large'
    },
    motion: 'Animations',
    motionOptions: {
      system: 'System',
      reduce: 'Reduced',
      normal: 'Normal'
    },
    language: 'Page language'
  },
  themes: {
    light: 'Light theme',
    dark: 'Dark theme'
  },
  buttons: {
    title: 'Buttons',
    primary: 'Save',
    secondary: 'Cancel',
    danger: 'Delete',
    quietDanger: 'Delete song',
    quiet: 'View details',
    disabled: 'Not available',
    loading: 'Saving',
    withIcon: 'Export',
    ai: 'Generate with AI',
    iconOnly: 'Add song'
  },
  fields: {
    title: 'Fields and selectors',
    name: 'Arrangement title',
    nameDescription: 'You will see it in your library.',
    nameError: 'The title cannot be empty. Type at least one character.',
    disabled: 'Disabled field',
    select: 'Native selector',
    selectCustom: 'Selector with appearance: base-select',
    options: {
      first: 'First option',
      second: 'Second option, with quite a lot more text',
      third: 'Third option'
    },
    checkbox: 'Show chord symbols',
    checkboxDescription: 'Above the stave.',
    checkboxDisabled: 'Disabled checkbox',
    switch: 'Metronome',
    switchDescription: 'Applies straight away.'
  },
  tabs: {
    title: 'Tabs',
    label: 'Song sections',
    profile: 'Profile',
    score: 'Score',
    notes: 'Notes',
    profileText: 'Profile content.',
    scoreText: 'Score content.',
    notesText: 'Notes content.'
  },
  list: {
    title: 'Cards and list rows',
    firstSong: 'A song with a long title to see how the line wraps',
    secondSong: 'Another song',
    meta: 'Edited 2 days ago',
    delete: 'Delete',
    deleteTitle: 'Delete the arrangement?',
    deleteDescription: 'It will be deleted with its takes. This cannot be undone.',
    deleteConfirm: 'Delete arrangement'
  },
  alerts: {
    title: 'Notices',
    danger: 'It could not be saved. Please try again.',
    warning: 'The piano is not connected.',
    success: 'Saved.',
    info: 'AI is paused until next month.',
    retry: 'Try again'
  },
  dialogs: {
    title: 'Dialogues',
    open: 'Open dialogue',
    dialogTitle: 'Take details',
    dialogText: 'A normal dialogue: Escape closes it and focus returns to the button.',
    confirmOpen: 'Generate profile',
    confirmTitle: 'Generate the profile with AI?',
    confirmDescription: 'It will cost about USD 0.15 (€0.14). Focus starts on Cancel.',
    confirmAction: 'Generate'
  },
  provenance: {
    title: 'Provenance labels'
  },
  effects: {
    title: 'Light effects',
    text: 'Decorative only: they disappear with high contrast and with Windows contrast themes.',
    hover: 'Hover over the primary button to see its glow.'
  },
  score: {
    title: 'Score colours',
    ink: 'Ink',
    inkMuted: 'Muted ink (inactive voice)',
    noteActive: 'Sounding note',
    cursor: 'Cursor',
    selection: 'Selection (background box)',
    draft: 'Draft in preview'
  },
  scoreSample: {
    title: 'Sample score',
    link: 'Open the sample score',
    intro:
      'Development only. Difficult cases drawn with Sona’s engine. Click a note to see which one is recognised.',
    selected: 'Recognised note: {{noteId}}',
    noSelection: 'No note selected',
    ballad: {
      title: 'Eight bars with two voices per hand',
      text: 'Beams per voice, dots, accidentals, and ties across barlines and line breaks.'
    },
    preview: {
      title: 'Draft preview',
      text: 'The same score, with a draft in place of bar 3.'
    },
    second: {
      title: 'Neighbouring notes together',
      text: 'The voice 2 note moves to the right.'
    },
    unison: {
      title: 'The same note in both voices',
      text: 'Bar 1: one notehead with two stems. Bar 2: different note values, two noteheads side by side.'
    },
    rests: {
      title: 'Rests in each voice',
      text: 'Voice 1 rests go up and voice 2 rests go down, also below high notes.'
    },
    hiddenRest: {
      title: 'Hidden rests',
      text: 'Both bars sound the same. In the second one, the voice 2 rests are hidden.'
    },
    sharedRests: {
      title: 'Shared rests and empty voice 1',
      text: 'Bar 1: when both voices rest together, a single centred rest. Bar 2: the voice 1 rest stays up.'
    },
    dots: {
      title: 'Dots',
      text: 'Voice 2 dots move to the space below. Bar 2: the dots stay to the right of both noteheads.'
    },
    chordTie: {
      title: 'Ties',
      text: 'Bar 1: only one note of the chord is tied. Bar 2: each voice curves to its own side.'
    },
    triplet: {
      title: 'Imported triplets',
      text: 'Quavers and crotchets in voice 1, with voice 2 below.'
    },
    changes: {
      title: 'Anacrusis and changes',
      text: 'It starts with an anacrusis in 6/8, then the key signature, time signature and tempo change. Whole-bar rests are centred.'
    },
    extremes: {
      title: 'Very high and very low notes',
      text: 'The staves move apart so that nothing is cut off or overlaps.'
    },
    long: {
      title: 'Long score',
      text: '{{count, number}} bars. Only the lines in view are drawn, plus one above and one below.'
    },
    times: {
      title: 'Timings',
      text: 'With a score of {{count, number}} bars. The window freezes for a moment while measuring.',
      measure: 'Run timings',
      layoutCold: 'Lay out every bar: {{ms}} ms (target: under 300)',
      layoutCached: 'Lay out again when the width changes: {{ms}} ms',
      drawAll: 'Draw the whole score: {{ms}} ms',
      drawSystem: 'Redraw one line: {{ms}} ms (target: under 16)'
    }
  },
  loaders: {
    title: 'Light loading indicators',
    text: 'Decorative only: they always sit next to a text. With reduced motion or high contrast they are hidden and only the text remains.',
    wave: 'Wave of glows',
    wheel: 'Wheel of glows',
    ring: 'Ring of light',
    line: 'Line of light',
    use: {
      wave: 'For whole screens or large areas: search, data sources and filling in the song sheet.',
      wheel: 'For small boxes: AI chords and context.',
      ring: 'While the score is being saved, at a small size.',
      line: 'Kept for other places. Not used yet.'
    }
  },
  stage: {
    title: 'Stage: waterfall and keyboard',
    text: 'Always dark, also in the light theme. Colours first, then the waterfall in motion.',
    noHand: 'no hand',
    keys: 'Pressed keys (with the ink mark at the bottom)',
    keyboard: 'Keyboard (as in Settings › Piano): LH hatched, RH solid and no hand',
    glows: 'Magic waterfall glows, from low to high'
  },
  waterfall: {
    title: 'Waterfall in motion',
    text: 'It moves until you press the button again. To reach 60 frames per second, each one must be drawn in under 16.7 ms.',
    demos: {
      up: 'Rising notes',
      magic: 'Magic',
      magicFast: 'Magic, very fast notes',
      down: 'Falling notes',
      full: 'The whole keyboard sounding'
    },
    times: 'Drawing each frame: {{median}} ms typical, {{worst}} ms slowest.'
  },
  contrast: {
    title: 'Token contrast',
    caption: 'tokens.css pairs in the four sets, calculated live (ADR 0014 D9).',
    onlyFailing: 'Show only the failing ones',
    set: 'Set',
    pair: 'Pair',
    ratio: 'Contrast',
    required: 'Minimum',
    result: 'Result',
    passes: 'Passes',
    fails: 'Fails',
    sets: {
      light: 'Light',
      dark: 'Dark',
      highLight: 'Light, high contrast',
      highDark: 'Dark, high contrast'
    }
  },
  checks: {
    title: 'Manual checks (ADR 0014, step 8)',
    intro: 'Try them in the app with npm run dev and write the result in ADR 0014.',
    baseSelect: {
      title: 'Selector with appearance: base-select',
      text: 'Open the selector below: the list should use the Sona colours and borders and work with the keyboard and Narrator.',
      supported: 'The browser says it supports it: {{value}}'
    },
    localFont: {
      title: 'local() with the CSP',
      text: 'The Sona Accidentals family comes from Segoe UI Symbol through local(). If the CSP blocks it, a warning will appear in the DevTools console.',
      loaded: 'Sona Accidentals faces loaded: {{count, number}}',
      violations: 'CSP warnings since you opened this page: {{count, number}}'
    },
    boldSymbol: {
      title: 'Segoe UI Symbol in bold',
      text: 'Segoe UI Symbol only has Regular: in bold, Chromium thickens it. Compare the two lines and decide whether it looks right.',
      normal: 'Normal:',
      bold: 'Bold:'
    },
    windowsTextSize: {
      title: 'Windows text size',
      text: 'Settings → Accessibility → Text size, for example at 150%. Open the app again and see whether the root font size changes.',
      rootFontSize: 'Root font size: {{value}}',
      pixelRatio: 'Display scale (devicePixelRatio): {{value}}'
    },
    yes: 'yes',
    no: 'no'
  }
} as const satisfies CatalogShape<typeof esUiCatalog>
