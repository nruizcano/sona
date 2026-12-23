import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card, ListRow } from '../ui/Card'
import { Checkbox } from '../ui/Checkbox'
import { ConfirmDialog, Dialog } from '../ui/Dialog'
import { TextField } from '../ui/Field'
import { Download, Plus, Sparkles, Trash2 } from '../ui/icons'
import { ProvenanceTag } from '../ui/ProvenanceTag'
import { Select } from '../ui/Select'
import { Switch } from '../ui/Switch'
import { Tabs } from '../ui/Tabs'

/** Nombre de una fuente de datos de ejemplo (es un dato: no se traduce). */
const SAMPLE_SOURCE = 'MusicBrainz'

/** Figuras de muestra (símbolos, no texto que traducir). */
const NOTE_GLYPHS = '♩♪♫'

function Block({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <Card as="section" className="flex flex-col gap-3">
      <h3 className="text-lg">{title}</h3>
      {children}
    </Card>
  )
}

/** Muestra de colores de la partitura sobre `score-bg` (no hay VexFlow todavía). */
function ScoreSwatches(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const samples = [
    { key: 'ink', label: t('score.ink'), color: 'var(--sona-color-score-ink)' },
    { key: 'inkMuted', label: t('score.inkMuted'), color: 'var(--sona-color-score-ink-muted)' },
    { key: 'noteActive', label: t('score.noteActive'), color: 'var(--sona-color-note-active)' },
    { key: 'cursor', label: t('score.cursor'), color: 'var(--sona-color-score-cursor)' }
  ]
  return (
    <div
      className="flex flex-col gap-2 rounded-md border-thin border-border p-3"
      style={{ backgroundColor: 'var(--sona-color-score-bg)' }}
    >
      {samples.map((sample) => (
        <p key={sample.key} className="flex items-center gap-2" style={{ color: sample.color }}>
          <span aria-hidden="true" className="music-text text-2xl">
            {NOTE_GLYPHS}
          </span>
          <span>{sample.label}</span>
        </p>
      ))}
      <p
        className="rounded-sm px-2"
        style={{
          backgroundColor: 'var(--sona-color-score-selection)',
          color: 'var(--sona-color-score-ink)'
        }}
      >
        {t('score.selection')}
      </p>
      <p
        className="rounded-sm px-2"
        style={{
          backgroundColor: 'var(--sona-color-score-draft-bg)',
          color: 'var(--sona-color-score-ink)'
        }}
      >
        {t('score.draft')}
      </p>
    </div>
  )
}

/**
 * Todos los componentes de `ui/` en sus estados (ADR 0014 D7). Se pinta dos
 * veces, una con `color-scheme: light` y otra con `dark`.
 */
export function Gallery(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const [title, setTitle] = useState('')
  const [metronome, setMetronome] = useState(true)

  return (
    <div className="grid gap-4">
      <Block title={t('buttons.title')}>
        <div className="flex flex-wrap gap-control-gap">
          <Button variant="primary">{t('buttons.primary')}</Button>
          <Button>{t('buttons.secondary')}</Button>
          <Button variant="danger" icon={Trash2}>
            {t('buttons.danger')}
          </Button>
          <Button variant="quiet-danger" icon={Trash2}>
            {t('buttons.quietDanger')}
          </Button>
          <Button variant="quiet">{t('buttons.quiet')}</Button>
          <Button disabled>{t('buttons.disabled')}</Button>
          <Button variant="primary" loading>
            {t('buttons.loading')}
          </Button>
          <Button icon={Download}>{t('buttons.withIcon')}</Button>
          <Button light icon={Sparkles}>
            {t('buttons.ai')}
          </Button>
          <Button iconOnly icon={Plus} label={t('buttons.iconOnly')} />
        </div>
      </Block>

      <Block title={t('fields.title')}>
        <TextField
          label={t('fields.name')}
          description={t('fields.nameDescription')}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={title.trim() === '' ? t('fields.nameError') : undefined}
        />
        <TextField label={t('fields.disabled')} disabled defaultValue={t('fields.disabled')} />
        <Select label={t('fields.select')} defaultValue="first">
          <option value="first">{t('fields.options.first')}</option>
          <option value="second">{t('fields.options.second')}</option>
          <option value="third">{t('fields.options.third')}</option>
        </Select>
        <Checkbox
          label={t('fields.checkbox')}
          description={t('fields.checkboxDescription')}
          defaultChecked
        />
        <Checkbox label={t('fields.checkboxDisabled')} disabled />
        <Switch
          label={t('fields.switch')}
          description={t('fields.switchDescription')}
          checked={metronome}
          onCheckedChange={setMetronome}
        />
      </Block>

      <Block title={t('tabs.title')}>
        <Tabs
          label={t('tabs.label')}
          items={[
            { value: 'profile', label: t('tabs.profile'), content: <p>{t('tabs.profileText')}</p> },
            { value: 'score', label: t('tabs.score'), content: <p>{t('tabs.scoreText')}</p> },
            { value: 'notes', label: t('tabs.notes'), content: <p>{t('tabs.notesText')}</p> }
          ]}
        />
      </Block>

      <Block title={t('list.title')}>
        <ul>
          {[t('list.firstSong'), t('list.secondSong')].map((song) => (
            <ListRow
              key={song}
              primary={
                <Button variant="quiet" className="justify-start text-start">
                  {song}
                </Button>
              }
              meta={t('list.meta')}
              actions={
                <ConfirmDialog
                  triggerLabel={t('list.delete')}
                  triggerIcon={Trash2}
                  title={t('list.deleteTitle')}
                  description={t('list.deleteDescription')}
                  confirmLabel={t('list.deleteConfirm')}
                  onConfirm={() => {}}
                />
              }
            />
          ))}
        </ul>
      </Block>

      <Block title={t('alerts.title')}>
        <Alert tone="danger" live="polite" action={<Button>{t('alerts.retry')}</Button>}>
          {t('alerts.danger')}
        </Alert>
        <Alert tone="warning">{t('alerts.warning')}</Alert>
        <Alert tone="success">{t('alerts.success')}</Alert>
        <Alert tone="info">{t('alerts.info')}</Alert>
      </Block>

      <Block title={t('dialogs.title')}>
        <div className="flex flex-wrap gap-control-gap">
          <Dialog triggerLabel={t('dialogs.open')} title={t('dialogs.dialogTitle')}>
            <p>{t('dialogs.dialogText')}</p>
          </Dialog>
          <ConfirmDialog
            tone="primary"
            triggerLabel={t('dialogs.confirmOpen')}
            title={t('dialogs.confirmTitle')}
            description={t('dialogs.confirmDescription')}
            confirmLabel={t('dialogs.confirmAction')}
            onConfirm={() => {}}
          />
        </div>
      </Block>

      <Block title={t('provenance.title')}>
        <div className="flex flex-wrap gap-control-gap">
          <ProvenanceTag kind="ai" />
          <ProvenanceTag kind="ai" verified />
          <ProvenanceTag kind="user" />
          <ProvenanceTag kind="source" source={SAMPLE_SOURCE} />
        </div>
      </Block>

      <Block title={t('effects.title')}>
        <div aria-hidden="true" className="h-1 rounded-full bg-gradient-accent" />
        <div className="rounded-md border-thin border-border bg-gradient-surface p-4">
          <p>{t('effects.text')}</p>
        </div>
        <p className="text-sm text-muted">{t('effects.hover')}</p>
      </Block>

      <Block title={t('score.title')}>
        <ScoreSwatches />
      </Block>
    </div>
  )
}
