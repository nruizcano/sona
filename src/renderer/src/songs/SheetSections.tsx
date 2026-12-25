import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { beatUnitOf } from '@shared/domain/score'
import type {
  ChordsValue,
  ContextTextValue,
  KeyValue,
  LyricsValue,
  MelodyRangeValue,
  TimeSignatureValue
} from '@shared/domain/songFacts'
import type {
  Citation,
  ContextSheetValue,
  EditableSheetField,
  SheetProvenance,
  SheetSourceName,
  SongSheet,
  SourceFailure
} from '@shared/domain/songSheet'
import {
  ArrangementActions,
  type ArrangementActionsProps
} from '../arrangements/ArrangementActions'
import { NewArrangement } from '../arrangements/NewArrangement'
import { useFormatters } from '../i18n/format'
import { useLocale } from '../i18n/useLocale'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { formatLastEdited } from '../library/lastEdited'
import { paths } from '../router/paths'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ExternalLink } from '../ui/ExternalLink'
import type { IconComponent } from '../ui/Icon'
import { ClipboardPaste, Pencil, Plus } from '../ui/icons'
import { ChordsEditor } from './ChordsEditor'
import { ChordsView } from './ChordsView'
import {
  ORIGINAL_VIEW,
  resolveKeyView,
  SheetKeyViewContext,
  type KeyView,
  type SheetKeyView
} from './keyView'
import { KeyViewSelector, TransposedNote } from './KeyViewSelector'
import { MelodyRangeEditor, MelodyRangeHints, MelodyRangeText } from './MelodyRange'
import { AiFactsAction, AiFillProgress, AiRangeNote, AiSectionAction } from './SheetAiActions'
import { useSheetAnnouncer } from './sheetAnnouncer'
import {
  ContextEditor,
  KeyEditor,
  LyricsEditor,
  TempoEditor,
  TimeSignatureEditor,
  type ContextField
} from './SheetFieldEditors'
import { SheetFieldValues, type SheetValueLike } from './SheetFieldValues'
import { FIELD_TEXT_ID, httpsUrl, lyricsText, sourceStatus, type SourceStatus } from './sheetState'
import { notFoundWithChords } from './sheetAiState'
import { SourceList } from './SourceList'
import { Spoken } from './Spoken'
import { useSongSheets } from '../stores/songSheetStore'

// --- Piezas comunes ---------------------------------------------------------------

interface SheetSectionProps {
  title: string
  /**
   * Su fuente no ha respondido aún (`aria-busy`). Con la IA no se usa: tarda
   * minutos y un lector de pantalla podría saltarse la sección mientras tanto.
   */
  busy?: boolean
  /** Para llevar el foco al encabezado por código. */
  headingRef?: React.Ref<HTMLHeadingElement>
  children: ReactNode
}

/** Sección de la ficha: `<section>` con su `<h2>` y su tarjeta. Siempre visible (H-030 CA1). */
function SheetSection({
  title,
  busy = false,
  headingRef,
  children
}: SheetSectionProps): React.JSX.Element {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      aria-busy={busy || undefined}
      className="flex flex-col gap-3"
    >
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="text-lg"
      >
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
  source: SheetSourceName | null
  children: string
}): React.JSX.Element {
  const { t } = useTranslation('song')
  return <p className="text-muted">{pending && source ? t('pending', { source }) : children}</p>
}

/** Cómo se edita un dato (SONA-36). */
interface FieldEdit {
  field: EditableSheetField
  /** "Quitar mi edición" en el valor de la autora (no en composiciones). */
  canRemoveEdit: boolean
  /**
   * El botón de un dato vacío dice su nombre completo ("Pegar la letra",
   * "Escribir los acordes") en vez de "Añadir", con este icono.
   */
  namedAddIcon?: IconComponent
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
  pending?: boolean
  /** Fuente que da el dato, o nada si ninguna lo da (acordes). */
  source?: SheetSourceName
  empty: string
  showSourceLink?: boolean
  othersHint?: string
  describeBy?: 'value' | 'provenance'
  /** La procedencia, antes del valor (ver `SheetFieldValues`). */
  provenanceFirst?: boolean
  /** Dato editable (con `label`): botón "Editar" (o "Añadir" si está vacío) y formulario en el sitio. */
  edit?: FieldEdit
  /** Texto antes y después de los valores. No se ven al editar. */
  beforeValues?: ReactNode
  afterValues?: ReactNode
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
  pending = false,
  source,
  empty,
  showSourceLink,
  othersHint,
  describeBy,
  provenanceFirst,
  edit,
  headingHidden = false,
  beforeValues,
  afterValues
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
      icon={hasValues ? Pencil : (edit.namedAddIcon ?? Plus)}
      onClick={() => {
        clearError(songId, 'saveError')
        setEditing(true)
      }}
    >
      {!hasValues && edit.namedAddIcon ? (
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
        <>
          {beforeValues}
          <SheetFieldValues
            songId={songId}
            values={values}
            renderValue={renderValue}
            showSourceLink={showSourceLink}
            othersHint={othersHint}
            describeBy={describeBy}
            provenanceFirst={provenanceFirst}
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
          {afterValues}
        </>
      ) : (
        <>
          <EmptyValue pending={pending} source={source ?? null}>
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

/** Datos musicales (tonalidad, tempo y compás), de GetSongBPM, de la IA o de la autora. */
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
  const headingRef = useRef<HTMLHeadingElement>(null)

  return (
    <SheetSection title={t('sections.musicalData')} busy={status.pending} headingRef={headingRef}>
      <AiFillProgress />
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
      <AiFactsAction
        sheet={sheet}
        sourcePending={status.pending}
        onFocusLost={() => headingRef.current?.focus()}
      />
    </SheetSection>
  )
}

/**
 * Estructura y acordes (H-033 y H-036): la lista ordenada de secciones, con sus
 * acordes si se conocen. Es un solo dato (`chords`). La sugiere la IA o la
 * escribe la autora.
 */
function ChordsSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const values = sheet.fields.chords
  return (
    <SheetSection title={t('sections.chords')}>
      <Field
        songId={sheet.song.id}
        label={t('sections.chords')}
        headingHidden
        values={values}
        renderValue={(value: ChordsValue) => <ChordsView value={value} />}
        beforeValues={<TransposedNote />}
        empty={t('empty.chords')}
        othersHint={t('value.othersHintNeutral')}
        describeBy="provenance"
        provenanceFirst
        edit={{
          field: 'chords',
          canRemoveEdit: sheet.song.kind === 'cover',
          namedAddIcon: Pencil,
          renderEditor: (close) => (
            <ChordsEditor songId={sheet.song.id} current={selectedValue(values)} onClose={close} />
          )
        }}
      />
      {/* La misma petición propone también el ámbito (H-037). */}
      <AiSectionAction
        kind="chords"
        values={[...values, ...sheet.fields.melodyRange]}
        notFound={notFoundWithChords(sheet)}
      />
    </SheetSection>
  )
}

/**
 * Ámbito de la melodía (H-037): lo sugiere la IA junto con los acordes o lo
 * escribe la autora. Se ve en la tonalidad de «Ver en».
 */
function MelodyRangeSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const values = sheet.fields.melodyRange
  const selected = selectedValue(values)
  return (
    <SheetSection title={t('sections.range')}>
      <Field
        songId={sheet.song.id}
        label={t('sections.range')}
        headingHidden
        values={values}
        renderValue={(value: MelodyRangeValue) => <MelodyRangeText value={value} />}
        empty={t('empty.range')}
        othersHint={t('value.othersHintNeutral')}
        beforeValues={
          <>
            <TransposedNote />
            <p className="text-sm text-muted">{t('range.realPitch')}</p>
          </>
        }
        afterValues={selected && <MelodyRangeHints value={selected} />}
        edit={{
          field: 'melodyRange',
          canRemoveEdit: sheet.song.kind === 'cover',
          namedAddIcon: Pencil,
          renderEditor: (close) => (
            <MelodyRangeEditor songId={sheet.song.id} current={selected} onClose={close} />
          )
        }}
      />
      <AiRangeNote isEmpty={values.length === 0} />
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
          namedAddIcon: ClipboardPaste,
          renderEditor: (close) => (
            <LyricsEditor songId={sheet.song.id} current={selectedValue(values)} onClose={close} />
          )
        }}
      />
    </SheetSection>
  )
}

/** Lo que hace falta de un valor de contexto para pintarlo. */
interface ContextTextProps {
  value: ContextTextValue
  field: ContextField
  locale: ContextSheetValue['locale']
  provenance: SheetProvenance
  citations: readonly Citation[] | null
}

/** Fuentes de un texto: sus citas o, si no hay, la página de la que sale. */
function contextLinks({ value, provenance, citations }: ContextTextProps): Citation[] {
  if (citations && citations.length > 0) {
    return citations.map((citation, index) =>
      index === 0 && value.articleTitle ? { ...citation, title: value.articleTitle } : citation
    )
  }
  if (provenance.kind !== 'source' || !provenance.sourceUrl) return []
  return [
    { url: provenance.sourceUrl, title: value.articleTitle ?? new URL(provenance.sourceUrl).host }
  ]
}

/**
 * Texto de contexto con sus fuentes enlazadas (H-031 CA3, H-035 CA2) y la
 * licencia junto al texto (CC BY-SA en Wikipedia). "Curiosidades" es una
 * lista, una por línea. Si está en otro idioma que la interfaz, se marca con
 * `lang` (WCAG 3.1.2) y, si lo generó la IA, se dice (ADR 0012 D9).
 */
function ContextText(props: ContextTextProps): React.JSX.Element {
  const { value, field, locale, provenance } = props
  const { t } = useTranslation('song')
  const uiLocale = useLocale()
  const links = contextLinks(props)
  const licenseUrl = httpsUrl(value.licenseUrl)
  const otherLocale = locale !== null && locale !== uiLocale ? locale : null
  const isTrivia = field === 'context.trivia'
  const parts = value.text.split(isTrivia ? /\n+/ : /\n{2,}/).filter((part) => part.trim() !== '')
  return (
    <div className="flex flex-col gap-3">
      {isTrivia ? (
        <ul lang={otherLocale ?? undefined} className="flex list-disc flex-col gap-1 ps-5">
          {parts.map((part, index) => (
            <li key={index}>{part}</li>
          ))}
        </ul>
      ) : (
        <div lang={otherLocale ?? undefined}>
          {parts.map((part, index) => (
            <p key={index} className="whitespace-pre-line">
              {part}
            </p>
          ))}
        </div>
      )}
      {otherLocale && provenance.kind === 'ai' && (
        <p className="text-sm text-muted">{t(`context.generatedIn.${otherLocale}`)}</p>
      )}
      <SourceList citations={links} />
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

const CONTEXT_FIELDS = [
  'context.about',
  'context.composition',
  'context.trivia'
] as const satisfies readonly ContextField[]

/**
 * Contexto (H-035): "De qué trata" (de Wikipedia, la IA o la autora), "Cómo se
 * compuso" y "Curiosidades". Los tres se piden a la IA a la vez.
 */
function ContextSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const source = 'Wikipedia'
  const status = sourceStatus(sheet.sourceFetch, source)
  return (
    <SheetSection title={t('sections.context')} busy={status.pending}>
      <SourceFailureNotice status={status} source={source} />
      {CONTEXT_FIELDS.map((field) => {
        const values = sheet.fields[field]
        const textId = FIELD_TEXT_ID[field]
        // Wikipedia solo da "De qué trata".
        const fromSource = field === 'context.about'
        return (
          <Field
            key={field}
            songId={sheet.song.id}
            label={t(`fields.${textId}`)}
            values={values.map((value) => ({
              ...value,
              // El texto se pinta con su idioma y sus fuentes.
              value: {
                value: value.value,
                field,
                locale: value.locale,
                provenance: value.provenance,
                citations: value.citations
              }
            }))}
            renderValue={(value: ContextTextProps) => <ContextText {...value} />}
            pending={fromSource && status.pending}
            source={fromSource ? source : undefined}
            empty={t(`empty.${textId}`)}
            othersHint={t('value.othersHintNeutral')}
            describeBy="provenance"
            // Las fuentes van con el texto (lista "Fuentes"): no se repite el enlace.
            showSourceLink={false}
            edit={{
              field,
              canRemoveEdit: sheet.song.kind === 'cover',
              renderEditor: (close) => (
                <ContextEditor
                  songId={sheet.song.id}
                  field={field}
                  current={selectedValue(values)}
                  onClose={close}
                />
              )
            }}
          />
        )
      })}
      <AiSectionAction
        kind="context"
        values={CONTEXT_FIELDS.flatMap((field) => sheet.fields[field])}
      />
    </SheetSection>
  )
}

function ArrangementItem({ arrangement, ...actions }: ArrangementActionsProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const music = useMusicFormatter()
  const { key } = arrangement
  return (
    <li className="flex flex-col gap-1 border-t-thin border-border pt-3 first:border-t-0 first:pt-0">
      <h3 className="font-strong wrap-break-word">
        <Link to={paths.arrangement(arrangement.id)} className="text-accent underline">
          {arrangement.name}
        </Link>
      </h3>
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
      <ArrangementActions arrangement={arrangement} {...actions} />
    </li>
  )
}

/** Arreglos de la canción (H-030 CA4), con sus acciones y "Nuevo arreglo" (H-025). */
function ArrangementsSection({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation(['song', 'arrangements'])
  const announce = useSheetAnnouncer()
  const newArrangementRef = useRef<HTMLButtonElement>(null)
  const { song, arrangements } = sheet
  return (
    <SheetSection title={t('sections.arrangements')}>
      {arrangements.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {arrangements.map((arrangement) => (
            <ArrangementItem
              key={arrangement.id}
              songId={song.id}
              arrangement={arrangement}
              siblings={arrangements}
              afterDeleteRef={newArrangementRef}
            />
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t('empty.arrangements')}</p>
      )}
      <div>
        <NewArrangement
          song={song}
          sheet={sheet}
          buttonRef={newArrangementRef}
          onCreated={({ name }) => announce(t('arrangements:create.done', { name }))}
        />
      </div>
    </SheetSection>
  )
}

/**
 * Todas las secciones de la ficha, en el orden de P3 y siempre visibles
 * (H-030 CA1), cada una con su estado: consultando su fuente, con datos,
 * vacía o con el fallo de su fuente (CA2). La tonalidad de «Ver en» (H-038)
 * vive aquí: quien la usa monta otra ficha con `key` al cambiar de canción.
 */
export function SheetSections({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const original = selectedValue(sheet.fields.key)
  const [choice, setChoice] = useState(ORIGINAL_VIEW)
  const resolved = resolveKeyView(choice, original, sheet.arrangements)
  // La elección ya no vale (otra tonalidad original, arreglo borrado): se
  // olvida, para que no reaparezca sola más tarde.
  if (!resolved) setChoice(ORIGINAL_VIEW)
  const view: KeyView = resolved ?? { status: 'original' }
  const keyView: SheetKeyView = {
    original,
    transposition: view.status === 'transposed' ? view.transposition : null
  }
  return (
    <SheetKeyViewContext value={keyView}>
      <MusicalDataSection sheet={sheet} />
      <KeyViewSelector
        arrangements={sheet.arrangements}
        choice={choice}
        view={view}
        onChange={setChoice}
      />
      <ChordsSection sheet={sheet} />
      <MelodyRangeSection sheet={sheet} />
      <LyricsSection sheet={sheet} />
      <ContextSection sheet={sheet} />
      <ArrangementsSection sheet={sheet} />
    </SheetKeyViewContext>
  )
}
