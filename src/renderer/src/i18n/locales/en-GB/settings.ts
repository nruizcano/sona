import type { CatalogShape } from '@shared/i18n/catalog'
import type { settings as esSettings } from '../es/settings'

export const settings = {
  title: 'Settings',
  pageTitle: '{{section}} · Settings',
  sectionsLabel: 'Settings sections',
  sections: {
    piano: 'Piano',
    ai: 'AI',
    appearance: 'Appearance and accessibility',
    language: 'Language',
    backups: 'Backups',
    about: 'About'
  },
  piano: {
    device: 'Piano',
    connectHint: 'Connect the piano by USB and switch it on. Sona detects it without restarting.',
    select: {
      label: 'Piano used by Sona',
      description:
        'Several MIDI devices are connected: choose your piano. Sona will remember it next time you open it.',
      saveFailed:
        'Sona will use this piano now, but could not save your choice: next time you open it, it may use a different one.'
    },
    unavailable: {
      unsupported:
        'Web MIDI is not available here, so Sona cannot listen to the piano. Open Sona as a desktop app.',
      denied:
        'Sona does not have permission to use MIDI. Close Sona and open it again; if nothing changes, it is a fault in Sona.',
      error:
        'Sona could not access MIDI. Close Sona and open it again; if nothing changes, it is a fault in Sona.'
    },
    tips: {
      title: 'If Sona cannot find your piano',
      cable:
        "Check that the USB cable is firmly plugged into the computer and into the piano's computer port (on the FP-30X, 'USB Computer'), not the USB memory port.",
      power:
        'Switch the piano on. If it was already on, switch it off and on again with the cable connected.',
      otherApp:
        'Close other apps that might be using the piano, such as a DAW or other music software: on Windows, sometimes only one app at a time can use it.',
      port: 'Try another USB port on the computer or another cable: some cables only charge and do not carry data.'
    },
    test: {
      title: 'Piano test',
      intro: 'Play any key: it will light up on this keyboard.',
      keyboardLabel: '88-key piano keyboard. The keys that are sounding light up.',
      idle: 'Play a key to test.',
      received: 'Received: {{note}}',
      pedalDown: '{{pedal}}: down',
      pedalUp: '{{pedal}}: up',
      middleC:
        'Middle C is shown as {{middleC}}. Some apps call it C3: it is only the label, the note is the same.',
      troubleshoot: 'Keys not lighting up?'
    }
  },
  ai: {
    key: {
      title: 'Claude API key',
      intro:
        "Sona's AI features use your own Claude API key. It is stored encrypted on this computer and never shown again.",
      consoleLink: 'Create a key in the Anthropic console',
      statusLabel: 'Status',
      status: {
        none: 'Not set up',
        stored: 'Set up',
        environment: 'From the environment variable (development)'
      },
      statusError: 'Could not check whether a key is stored.',
      retryStatus: 'Try again',
      fieldLabel: 'API key',
      replaceLabel: 'New API key',
      fieldDescription: 'Paste it here. Sona tests it before saving it.',
      replaceDescription: 'Replaces the current key. Sona tests it before saving it.',
      errors: {
        empty: 'Type or paste your API key.',
        tooLong: 'The key is too long. Check that you pasted only the key.',
        invalid:
          'The API key is not valid or has expired. Check that you copied all of it, or create a new one in the Anthropic console.'
      },
      testAndSave: 'Test and save',
      saveWithoutTesting: 'Save without testing',
      test: 'Test the key',
      delete: {
        trigger: 'Delete the key',
        title: 'Delete the API key?',
        description: 'AI features will be turned off until you add another key.',
        confirm: 'Delete'
      },
      result: {
        saved: 'It works. The key has been saved.',
        tested: 'It works. The key is valid.',
        savedUntested:
          'The key has been saved without testing it. Test it when you are back online.',
        deleted: 'The key has been deleted.',
        deletedEnvironment:
          'The stored key has been deleted. Sona is still using the one from the environment variable (development).'
      }
    },
    spend: {
      title: 'Spending control',
      intro:
        'Sona works out what it spends on AI from each response from Claude. It is an estimate: the actual bill is in the Anthropic console.',
      account:
        'Your Anthropic account is individual and topped up manually: Sona cannot see or top up your credit. If it runs out, AI is paused until you top up your credit in the console; the rest of Sona keeps working.',
      consoleLink: 'See actual spending and top up in the Anthropic console',
      month: 'Estimated spending this month',
      limit: 'Monthly limit',
      noLimit: 'No limit',
      balance: 'Estimated credit',
      approx: '{{amount}} (approx.)',
      fx: 'Exchange rate',
      fxValue: '€1 = {{rate}} ({{source}})',
      fxSource: {
        ECB: 'ECB, {{date}}',
        ECBNoDate: 'ECB',
        manual: 'manual, {{date}}',
        manualNoDate: 'manual',
        default: 'approximate; the ECB rate could not be checked'
      },
      loadError: 'Could not read AI spending.',
      settingsError: 'Could not read the AI spending settings.',
      retry: 'Try again',
      lowBalance:
        'You are running low on credit, according to the estimate. Top up your credit in the Anthropic console before it runs out.',
      limitField: {
        label: 'Monthly limit (€)',
        description:
          'Optional. Leave it empty for no limit. When it is reached, AI is paused until next month and the rest of Sona keeps working.',
        save: 'Save the limit',
        saved: 'Limit saved: {{amount}} a month.',
        removed: 'Limit removed. AI has no monthly limit.',
        errors: {
          invalid:
            'Enter an amount in euros, for example 5 or 7.50, or leave the field empty for no limit.',
          notPositive: 'The limit must be more than €0. For no limit, leave the field empty.',
          tooLarge: 'That amount is too large. Check that you typed it correctly.'
        }
      },
      warn: {
        label: 'Warn me before costly actions',
        description:
          'Before an action that costs {{thresholdUsd}} (about {{thresholdEur}}) or more, or that searches the web, Sona tells you the approximate cost in euros and asks whether to go ahead.',
        descriptionUsdOnly:
          'Before an action that costs {{thresholdUsd}} or more, or that searches the web, Sona tells you the approximate cost in euros and asks whether to go ahead.'
      },
      creditField: {
        label: 'Credit you have added (USD)',
        description:
          'Optional. What you have added to your Anthropic account, in dollars, as shown in the console. Sona subtracts what it spends from now on to estimate your credit.',
        descriptionSince:
          'Optional. What you have added to your Anthropic account, in dollars, as shown in the console. Entered on {{date}}: Sona subtracts what it has spent since then to estimate your credit.',
        save: 'Save the credit',
        saved: 'Credit added saved: {{amount}}.',
        removed: 'The credit added has been removed.',
        errors: {
          invalid: 'Enter an amount in dollars, for example 10 or 12.50, or leave the field empty.',
          tooLarge: 'That amount is too large. Check that you typed it correctly.'
        }
      },
      fxField: {
        label: 'Manual exchange rate (USD per €1)',
        description:
          'Optional. Leave it empty to use the European Central Bank rate, which Sona checks at most once a day.',
        save: 'Save the exchange rate',
        saved: 'Exchange rate saved: €1 = {{rate}}.',
        removed: 'The ECB exchange rate will be used.',
        errors: {
          invalid: 'Enter a number, for example 1.08, or leave the field empty.',
          outOfRange:
            'It must be between {{min}} and {{max}}. Check that you entered how many dollars €1 is worth.'
        }
      }
    }
  },
  appearance: {
    intro: 'Changes are shown and saved straight away.',
    saved: 'Changes saved.',
    groups: {
      theme: 'Theme and contrast',
      text: 'Text',
      controls: 'Controls and animations'
    },
    theme: 'Theme',
    themeDescription: '‘System’ follows the Windows colour mode.',
    themeOptions: {
      system: 'System',
      light: 'Light',
      dark: 'Dark'
    },
    contrast: 'High contrast',
    contrastDescription:
      'Strengthens the contrast of text and control borders, in both the light and the dark theme. ‘System’ turns it on when Windows asks for more contrast.',
    contrastOptions: {
      system: 'System',
      high: 'On',
      standard: 'Off'
    },
    textSize: 'Text size',
    textSizeDescription:
      'The whole interface grows with the text, except the score, which has its own zoom.',
    textWeight: 'Text weight',
    textWeightOptions: {
      normal: 'Normal',
      bold: 'Bold'
    },
    font: 'Font',
    fontDescription: 'Choose the one you find most comfortable to read. The score does not change.',
    textSpacing: 'Text spacing',
    textSpacingDescription:
      '‘Wide’ adds more space between lines, letters, words and paragraphs. The score does not change.',
    textSpacingOptions: {
      normal: 'Normal',
      wide: 'Wide'
    },
    controlSize: 'Control size',
    controlSizeDescription: 'Buttons, fields, drop-down lists, checkboxes and tabs.',
    controlSizeOptions: {
      compact: 'Compact',
      normal: 'Normal',
      large: 'Large'
    },
    motion: 'Animations',
    motionDescription: '‘System’ follows Animation effects in Windows.',
    motionOptions: {
      system: 'System',
      reduce: 'Reduced',
      normal: 'Normal'
    }
  },
  language: 'Language',
  systemLanguage: 'System language ({{language}})',
  languageNames: {
    es: 'Spanish',
    enGB: 'English (UK)'
  },
  noteNaming: 'Note names',
  backups: {
    help: 'The 3 most recent weekly backups and the 3 most recent update backups are kept. Backups kept aside are never deleted.',
    listTitle: 'Available backups',
    empty:
      'There are no backups yet. Sona makes a backup every week when it opens and another before each update.',
    loadError: 'The list of backups could not be read.',
    retry: 'Try again',
    openFolder: 'Open the backups folder',
    kinds: {
      periodic: 'Weekly',
      migration: 'Before an update',
      previous: 'Kept aside'
    },
    version: 'Sona {{version}}',
    details: '{{kind}} · {{version}} · {{size}}',
    notRestorable: 'From a newer version of Sona',
    restore: 'Restore…',
    restoreName: 'Restore the backup from {{date}}',
    confirm: {
      title: 'Restore the backup from {{date}}?',
      description:
        'Sona will restart. Any changes made after that date will be lost, but your current database will be kept aside in the backups folder, in case you need it.',
      confirm: 'Restore and restart'
    },
    restarting: 'Restarting Sona…'
  },
  about: {
    tagline: 'Your right hand at the piano: arrange, play, learn',
    description:
      'Sona is a desktop app that helps you arrange piano covers and learn songs: it puts together a profile of each song, turns what you play on your piano into a score and lets you ask the assistant whenever you need to.',
    sources: {
      title: 'Data sources',
      intro:
        'Sona uses these services to complete each song profile. The links open in your browser.',
      uses: {
        getSongBpm: 'Key and tempo.',
        musicBrainz: 'Song identification: title, artist, album and year.',
        lrclib: 'Lyrics.',
        wikipedia: 'Background and history of the songs.'
      },
      wikipediaLicense:
        'Wikipedia texts are used under the Creative Commons Attribution-ShareAlike 4.0 licence (CC BY-SA 4.0).',
      wikipediaLicenseLink: 'CC BY-SA 4.0 licence'
    },
    fonts: {
      title: 'Music fonts',
      notice:
        'Scores use Bravura and Academico, by Steinberg Media Technologies GmbH, under the SIL Open Font License 1.1.',
      license: 'SIL Open Font License 1.1'
    },
    piano: {
      title: 'Piano sound',
      notice:
        'Playback uses Salamander Grand Piano by Alexander Holm, under the Creative Commons Attribution 3.0 licence (CC BY 3.0). Sona uses only some of the recordings, in a compressed format.',
      license: 'CC BY 3.0 licence'
    },
    lyrics: {
      title: 'Lyrics',
      notice:
        'Lyrics are shown for your personal use only. Do not share or publish them: their rights belong to their authors.'
    }
  }
} as const satisfies CatalogShape<typeof esSettings>
