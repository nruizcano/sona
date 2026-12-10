import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { LibraryArrangement } from '@shared/domain/library'
import type {
  ContextTextValue,
  KeyValue,
  LyricsValue,
  TimeSignatureValue
} from '@shared/domain/songFacts'
import type {
  EditableSheetField,
  SheetSourceName,
  SongSheet,
  SourceFailure
} from '@shared/domain/songSheet'
import { useFormatters } from '../i18n/format'
import { useLocale } from '../i18n/useLocale'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { formatLastEdited } from '../library/lastEdited'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ExternalLink } from '../ui/ExternalLink'
import { ClipboardPaste, Pencil, Plus } from '../ui/icons'
import { useSheetAnnouncer } from './sheetAnnouncer'
import {
  AboutEditor,
  KeyEditor,
  LyricsEditor,
  TempoEditor,
  TimeSignatureEditor
} from './SheetFieldEditors'
import { SheetFieldValues, type SheetValueLike } from './SheetFieldValues'
import { FIELD_TEXT_ID, httpsUrl, lyricsText, sourceStatus, type SourceStatus } from './sheetState'
import { beatUnitOf } from './songFacts'
import { Spoken } from './Spoken'
import { useSongSheets } from '../stores/songSheetStore'

// --- Piezas comunes ---------------------------------------------------------------

interface SheetSectionProps {
  title: string
  /** La fuente de la sección no ha respondido aún (`aria-busy`). */
  busy?: boolean
  children: ReactNode
}

/** Sección de la ficha: `<section>` con su `<h2>` y su tarjeta. Siempre visible (H-030 CA1). */
function SheetSection({ title, busy = false, children }: SheetSectionProps): React.JSX.Element {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      aria-busy={busy || undefined}
      className="flex flex-col gap-3"
    >
      <h2 id={headingId} className="text-lg">
        {title}
      </h2>
      <Card className="flex flex-col gap-4">{children}</Card>
    </section>
  )
}

/** Texto comprensible de un fallo de fuente (`SourceFailureCode`), sin culpar a la usuaria. */
function useFailureText(): (failure: SourceFailure, source: SheetSourceName) => string {
  const { t } = useTranslation('song')
  return (failure, source) => {
    if (failure.code === 'NOT_FOUND') return t(`failure.notFound.${source}`)
    if (
      source === 'GetSongBPM' &&
      (failure.code === 'NO_API_KEY' || failure.code === 'INVALID_API_KEY')
    ) {
      // La clave va incluida en la app (ADR 0016).
      return t(`failure.getSongBpm.${failure.code}`)
    }
    return t(`failure.${failure.code}`, { source })
  }
}

/** Fallo de la fuente de una sección (el resto de la ficha sigue funcionando, H-030 CA2). */
function SourceFailureNotice({
  status,
  source
}: {
  status: SourceStatus
  source: SheetSourceName
}): React.JSX.Element | null {
  const failureText = useFailureText()
  if (!status.failure || status.pending) return null
  // Sin rol vivo: lo anuncia la región de la pantalla al terminar la consulta.
  return (
    <Alert tone={status.failure.code === 'NOT_FOUND' ? 'info' : 'warning'} live="off">
      {failureText(status.failure, source)}
    </Alert>
  )
}

/** Dato sin valores: "Consultando…" mientras su fuente no responde; si no, el texto de vacío. */
function EmptyValue({
  pending,
  source,
  children
}: {
  pending: boolean
  source: SheetSourceName
  children: string
}): React.JSX.Element {
  const { t } = useTranslation('song')
  return <p className="text-muted">{pending ? t('pending', { source }) : children}</p>
}

/** Cómo se edita un dato (SONA-36). */
interface FieldEdit {
  field: EditableSheetField
  /** "Quitar mi edición" en el valor de la autora (no en composiciones). */
  canRemoveEdit: boolean
  /**
   * El botón de un dato vacío dice su nombre completo ("Pegar la letra") en
   * vez de "Añadir", con el icono de pegar (la letra, SONA-37).
   */
  pasteToAdd?: boolean
  /** Formulario de edición; `close(saved)` vuelve al modo lectura. */
  renderEditor: (close: (saved: boolean) => void) => ReactNode
}

interface FieldProps<V> {
  songId: string
  /** Encabezado del dato (`<h3>`), o nada si la sección tiene un solo dato. */
  label?: string
  /**
   * Sección de un solo dato editable (la letra): `label` nombra el dato en
   * los anuncios, pero no se pinta como `<h3>` (repetiría el `<h2>`). El botón
   * va antes del valor o, si está vacío, después del texto de vacío.
   */
  headingHidden?: boolean
  values: readonly SheetValueLike<V>[]
  renderValue: (value: V) => ReactNode
  pending: boolean
  source: SheetSourceName
  empty: string
  showSourceLink?: boolean
  /** Dato editable (con `label`): botón "Editar" (o "Añadir" si está vacío) y formulario en el sitio. */
  edit?: FieldEdit
}

/** Pinta el formulario de un dato (`FieldEdit.renderEditor`). */
function FieldEditorSlot({
  render,
  onClose
}: {
  render: FieldEdit['renderEditor']
  onClose: (saved: boolean) => void
}): React.JSX.Element {
  return <>{render(onClose)}</>
}

/**
 * Un dato de la ficha. Si es editable, "Editar" (o "Añadir") junto a su
 * encabezado cambia los valores por el formulario en el mismo sitio (edición
 * en línea): se sigue viendo la sección y el dato, y el foco no salta lejos.
 * El foco va al primer control al abrir y vuelve al botón al guardar o
 * cancelar (también con `Escape`).
 */
function Field<V>({
  songId,
  label,
  values,
  renderValue,
  pending,
  source,
  empty,
  showSourceLink,
  edit,
  headingHidden = false
}: FieldProps<V>): React.JSX.Element {
  const { t } = useTranslation('song')
  const announce = useSheetAnnouncer()
  const headingId = useId()
  const [editing, setEditing] = useState(false)
  const editButtonRef = useRef<HTMLButtonElement>(null)
  /** Al volver al modo lectura (o tras quitar la edición), el foco va a "Editar". */
  const focusEditButton = useRef(false)
  const clearError = useSongSheets((state) => state.clearError)

  useEffect(() => {
    if (focusEditButton.current && editButtonRef.current) {
      focusEditButton.current = false
      editButtonRef.current.focus()
    }
  })

  function close(saved: boolean): void {
    focusEditButton.current = true
    setEditing(false)
    if (saved && label) announce(t('announce.saved', { field: label }))
  }

  const textId = edit ? FIELD_TEXT_ID[edit.field] : null
  const hasValues = values.length > 0
  const heading = label && !headingHidden

  const editButton = edit && textId && !editing && (
    <Button
      ref={editButtonRef}
      variant="quiet"
      icon={hasValues ? Pencil : edit.pasteToAdd ? ClipboardPaste : Plus}
      onClick={() => {
        clearError(songId, 'saveError')
        setEditing(true)
      }}
    >
      {!hasValues && edit.pasteToAdd ? (
        t(`edit.addName.${textId}`)
      ) : (
        <>
          {/* Se ve "Editar"; se oye "Editar tonalidad" (contiene lo visible, WCAG 2.5.3). */}
          <span aria-hidden="true">{hasValues ? t('edit.edit') : t('edit.add')}</span>
          <span className="sr-only">
            {hasValues ? t(`edit.editName.${textId}`) : t(`edit.addName.${textId}`)}
          </span>
        </>
      )}
    </Button>
  )

  return (
    <div
      role={heading ? 'group' : undefined}
      aria-labelledby={heading ? headingId : undefined}
      className="flex flex-col gap-2"
    >
      {heading ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 id={headingId} className="font-strong">
            {label}
          </h3>
          {editButton}
        </div>
      ) : (
        hasValues && editButton && <div>{editButton}</div>
      )}
      {edit && editing ? (
        <FieldEditorSlot render={edit.renderEditor} onClose={close} />
      ) : hasValues ? (
        <SheetFieldValues
          songId={songId}
          values={values}
          renderValue={renderValue}
          showSourceLink={showSourceLink}
          editable={
            edit && label
              ? {
                  field: edit.field,
                  label,
                  canRemoveEdit: edit.canRemoveEdit,
                  // El botón "Editar" sigue montado: recibe el foco en seguida.
                  onEditRemoved: () => editButtonRef.current?.focus()
                }
              : undefined
          }
        />
      ) : (
        <>
          <EmptyValue pending={pending} source={source}>
            {empty}
          </EmptyValue>
          {!heading && editButton && <div>{editButton}</div>}
        </>
      )}
    </div>
  )
}

// --- Secciones ---------------------------------------------------------------------

/** Valor elegido de un dato (el primero, lo garantiza `main`), o `null` si está vacío. */
function selectedValue<V>(values: readonly SheetValueLike<V>[]): V | null {
  return (values.find((value) => value.isSelected) ?? values[0])?.value ?? null
}

/** Datos musicales (tonalidad, tempo y compás), de GetSongBPM o de la autora. */
function MusicalDataSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const source = 'GetSongBPM'
  const status = sourceStatus(sheet.sourceFetch, source)
  const { key, tempo, timeSignature } = sheet.fields
  // El pulso del tempo depende del compás elegido (negra con puntillo en 6/8).
  const selectedTime = selectedValue(timeSignature)
  const beatUnit = selectedTime ? beatUnitOf(selectedTime) : { base: 4 as const, dots: 0 as const }
  const id = sheet.song.id
  const canRemoveEdit = sheet.song.kind === 'cover'

  return (
    <SheetSection title={t('sections.musicalData')} busy={status.pending}>
      <SourceFailureNotice status={status} source={source} />
      <Field
        songId={id}
        label={t('fields.key')}
        values={key}
        renderValue={(value: KeyValue) => (
          <span className="music-text">
            <Spoken visible={fmt.key(value)} spoken={fmt.key(value, 'long')} />
          </span>
        )}
        pending={status.pending}
        source={source}
        empty={t('empty.field')}
        edit={{
          field: 'key',
          canRemoveEdit,
          renderEditor: (close) => (
            <KeyEditor songId={id} current={selectedValue(key)} onClose={close} />
          )
        }}
      />
      <Field
        songId={id}
        label={t('fields.tempo')}
        values={tempo}
        renderValue={(value: { bpm: number }) => (
          <span className="music-text">
            <Spoken
              visible={fmt.tempo({ bpm: value.bpm, beatUnit }, 'score')}
              spoken={fmt.tempo({ bpm: value.bpm, beatUnit }, 'text')}
            />
          </span>
        )}
        pending={status.pending}
        source={source}
        empty={t('empty.field')}
        edit={{
          field: 'tempo',
          canRemoveEdit,
          renderEditor: (close) => (
            <TempoEditor
              songId={id}
              current={selectedValue(tempo)}
              timeSignature={selectedTime}
              onClose={close}
            />
          )
        }}
      />
      <Field
        songId={id}
        label={t('fields.timeSignature')}
        values={timeSignature}
        renderValue={(value: TimeSignatureValue) => `${value.beats}/${value.beatType}`}
        pending={status.pending}
        source={source}
        empty={t('empty.field')}
        edit={{
          field: 'timeSignature',
          canRemoveEdit,
          renderEditor: (close) => (
            <TimeSignatureEditor
              songId={id}
              current={selectedValue(timeSignature)}
              onClose={close}
            />
          )
        }}
      />
    </SheetSection>
  )
}

/** Secciones que aún no tienen datos en M1 (acordes, estructura, ámbito): solo el texto de vacío. */
function NotYetSection({ title, text }: { title: string; text: string }): React.JSX.Element {
  return (
    <SheetSection title={title}>
      <p className="text-muted">{text}</p>
    </SheetSection>
  )
}

function LyricsText({ lyrics }: { lyrics: LyricsValue }): React.JSX.Element {
  const { t } = useTranslation('song')
  const text = lyricsText(lyrics)
  if (text === null) return <p>{t('lyrics.instrumental')}</p>
  // Completa y con sus saltos de línea (H-034 CA1); sin compartir ni exportar (CA2).
  // Sin `lang`: la letra no lleva idioma (`locale: null`, ADR 0012 D10).
  return <p className="whitespace-pre-line">{text}</p>
}

/**
 * Letra (H-034), de LRCLIB o pegada por la autora (SONA-37). Si LRCLIB no la
 * tiene, "No encontrada: pégala aquí" y "Pegar la letra". Sin copiar,
 * compartir ni exportar (CA2: uso personal).
 */
function LyricsSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const source = 'LRCLIB'
  const status = sourceStatus(sheet.sourceFetch, source)
  const values = sheet.fields.lyrics
  // "No encontrada" solo si LRCLIB ha respondido sin letra; si ha fallado por
  // otra razón (o es una composición), el texto de vacío de siempre.
  const notFound =
    status.failure?.code === 'NOT_FOUND' ||
    (sheet.song.kind === 'cover' && sheet.sourceFetch.status === 'done' && !status.failure)
  return (
    <SheetSection title={t('sections.lyrics')} busy={status.pending}>
      <SourceFailureNotice status={status} source={source} />
      <Field
        songId={sheet.song.id}
        label={t('sections.lyrics')}
        headingHidden
        values={values}
        renderValue={(value: LyricsValue) => <LyricsText lyrics={value} />}
        pending={status.pending}
        source={source}
        empty={notFound ? t('lyrics.notFound') : t('empty.lyrics')}
        edit={{
          field: 'lyrics',
          canRemoveEdit: sheet.song.kind === 'cover',
          pasteToAdd: true,
          renderEditor: (close) => (
            <LyricsEditor songId={sheet.song.id} current={selectedValue(values)} onClose={close} />
          )
        }}
      />
    </SheetSection>
  )
}

/**
 * Texto de contexto con sus fuentes enlazadas (H-031 CA3) y la licencia junto
 * al texto (CC BY-SA en Wikipedia). Si está en otro idioma que la interfaz,
 * se marca con `lang` (WCAG 3.1.2).
 */
function ContextText({
  value,
  locale,
  sourceUrl
}: {
  value: ContextTextValue
  locale: string | null
  sourceUrl: string | null
}): React.JSX.Element {
  const { t } = useTranslation('song')
  const uiLocale = useLocale()
  const sourcesId = useId()
  const article = httpsUrl(sourceUrl)
  const licenseUrl = httpsUrl(value.licenseUrl)
  const paragraphs = value.text.split(/\n{2,}/).filter((paragraph) => paragraph.trim() !== '')
  return (
    <div className="flex flex-col gap-3">
      <div lang={locale !== null && locale !== uiLocale ? locale : undefined}>
        {paragraphs.map((paragraph, index) => (
          <p key={index} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>
      {article && (
        <div className="flex flex-col gap-1">
          <p id={sourcesId} className="text-sm font-strong">
            {t('context.sources')}
          </p>
          <ul aria-labelledby={sourcesId} className="text-sm">
            <li>
              <ExternalLink href={article}>{value.articleTitle ?? article}</ExternalLink>
            </li>
          </ul>
        </div>
      )}
      {value.license && (
        <p className="text-sm">
          {licenseUrl ? (
            <ExternalLink href={licenseUrl}>
              {t('context.license', { license: value.license })}
            </ExternalLink>
          ) : (
            t('context.license', { license: value.license })
          )}
        </p>
      )}
    </div>
  )
}

/** Contexto (H-035): "De qué trata", de Wikipedia; el resto llega con la IA (SONA-40). */
function ContextSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const source = 'Wikipedia'
  const status = sourceStatus(sheet.sourceFetch, source)
  const values = sheet.fields['context.about']
  return (
    <SheetSection title={t('sections.context')} busy={status.pending}>
      <SourceFailureNotice status={status} source={source} />
      <Field
        songId={sheet.song.id}
        label={t('fields.about')}
        values={values.map((value) => ({
          ...value,
          // El texto necesita su idioma y la página de origen para enlazarla.
          value: {
            text: value.value,
            locale: value.locale,
            sourceUrl:
              value.citations?.[0]?.url ??
              (value.provenance.kind === 'source' ? value.provenance.sourceUrl : null)
          }
        }))}
        renderValue={({ text, locale, sourceUrl }) => (
          <ContextText value={text} locale={locale} sourceUrl={sourceUrl} />
        )}
        pending={status.pending}
        source={source}
        empty={t('empty.context')}
        // Las fuentes van con el texto (lista "Fuentes"): no se repite el enlace.
        showSourceLink={false}
        edit={{
          field: 'context.about',
          canRemoveEdit: sheet.song.kind === 'cover',
          renderEditor: (close) => (
            <AboutEditor songId={sheet.song.id} current={selectedValue(values)} onClose={close} />
          )
        }}
      />
    </SheetSection>
  )
}

function ArrangementItem({ arrangement }: { arrangement: LibraryArrangement }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const music = useMusicFormatter()
  const { key } = arrangement
  // Los arreglos aún no se abren (P4 llega en M2): sin enlace.
  return (
    <li className="flex flex-col gap-1 border-t-thin border-border pt-3 first:border-t-0 first:pt-0">
      <h3 className="font-strong wrap-break-word">{arrangement.name}</h3>
      <dl className="flex flex-wrap gap-x-6 gap-y-1">
        <div className="flex flex-col">
          <dt className="text-sm text-muted">{t('arrangement.key')}</dt>
          <dd className="music-text">
            {key ? (
              <Spoken visible={music.key(key)} spoken={music.key(key, 'long')} />
            ) : (
              t('arrangement.noKey')
            )}
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-sm text-muted">{t('arrangement.lastEdited')}</dt>
          <dd>
            <time dateTime={arrangement.updatedAt}>
              {formatLastEdited(arrangement.updatedAt, fmt)}
            </time>
          </dd>
        </div>
      </dl>
    </li>
  )
}

/** Arreglos de la canción (H-030 CA4). En M1, vacío; "Nuevo arreglo" llega en M2. */
function ArrangementsSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  return (
    <SheetSection title={t('sections.arrangements')}>
      {sheet.arrangements.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {sheet.arrangements.map((arrangement) => (
            <ArrangementItem key={arrangement.id} arrangement={arrangement} />
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t('empty.arrangements')}</p>
      )}
    </SheetSection>
  )
}

/**
 * Todas las secciones de la ficha, en el orden de P3 y siempre visibles
 * (H-030 CA1), cada una con su estado: consultando su fuente, con datos,
 * vacía o con el fallo de su fuente (CA2).
 */
export function SheetSections({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  return (
    <>
      <MusicalDataSection sheet={sheet} />
      <NotYetSection title={t('sections.chords')} text={t('empty.chords')} />
      <NotYetSection title={t('sections.structure')} text={t('empty.structure')} />
      <NotYetSection title={t('sections.range')} text={t('empty.range')} />
      <LyricsSection sheet={sheet} />
      <ContextSection sheet={sheet} />
      <ArrangementsSection sheet={sheet} />
    </>
  )
}
