import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { TextField } from '../ui/Field'
import { Select } from '../ui/Select'
import {
  ALL_KEYS,
  encodeKey,
  KIND_FILTERS,
  LIBRARY_SORTS,
  NO_KEY,
  ORIGIN_FILTERS,
  type KeyFilter,
  type LibraryFilters,
  type LibraryKeyOptions
} from './libraryFilters'

export interface LibraryFilterBarProps {
  filters: LibraryFilters
  /** Filtro de tonalidad efectivo (`effectiveKeyFilter`). */
  keyFilter: KeyFilter
  keyOptions: LibraryKeyOptions
  onChange: (patch: Partial<LibraryFilters>) => void
  /** Referencia al campo de búsqueda (el foco vuelve aquí tras "Limpiar filtros"). */
  searchRef?: Ref<HTMLInputElement>
}

/** Busca el valor elegido entre los permitidos (los `<select>` devuelven `string`). */
function pick<T extends string>(values: readonly T[], value: string): T | undefined {
  return values.find((candidate) => candidate === value)
}

/**
 * Búsqueda, filtros y orden de P1 (SONA-26, H-011). Controles nativos
 * (`TextField` y `Select`) con etiqueta visible, en un formulario con
 * `role="search"`. Los cambios se aplican al momento (no hay botón de buscar):
 * el resultado lo anuncia la región viva de la pantalla.
 *
 * El filtro de tonalidad se oculta si en la librería no hay ninguna tonalidad
 * (solo tendría "Sin tonalidad", que coincidiría con todas).
 */
export function LibraryFilterBar({
  filters,
  keyFilter,
  keyOptions,
  onChange,
  searchRef
}: LibraryFilterBarProps): React.JSX.Element {
  const { t } = useTranslation('library')
  const fmt = useMusicFormatter()
  const showKeyFilter = keyOptions.keys.length > 0

  return (
    <form
      role="search"
      aria-label={t('filters.label')}
      noValidate
      onSubmit={(event) => event.preventDefault()}
      className="flex flex-col gap-4"
    >
      <TextField
        ref={searchRef}
        type="search"
        label={t('filters.search')}
        value={filters.query}
        onChange={(event) => onChange({ query: event.target.value })}
        autoComplete="off"
        spellCheck={false}
      />
      <div className="flex flex-wrap gap-4">
        <Select
          label={t('filters.origin.label')}
          value={filters.origin}
          onChange={(event) => {
            const origin = pick(ORIGIN_FILTERS, event.target.value)
            if (origin) onChange({ origin })
          }}
          className="min-w-40 flex-1"
        >
          {ORIGIN_FILTERS.map((origin) => (
            <option key={origin} value={origin}>
              {t(`filters.origin.${origin}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t('filters.kind.label')}
          value={filters.kind}
          onChange={(event) => {
            const kind = pick(KIND_FILTERS, event.target.value)
            if (kind) onChange({ kind })
          }}
          className="min-w-40 flex-1"
        >
          {KIND_FILTERS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`filters.kind.${kind}`)}
            </option>
          ))}
        </Select>
        {showKeyFilter && (
          <Select
            label={t('filters.key.label')}
            value={keyFilter}
            onChange={(event) => onChange({ key: event.target.value })}
            className="min-w-40 flex-1"
          >
            <option value={ALL_KEYS}>{t('filters.key.all')}</option>
            {keyOptions.keys.map((key) => (
              // El nombre accesible usa la forma larga ("mi bemol mayor", terminologia.md §1).
              <option key={encodeKey(key)} value={encodeKey(key)} aria-label={fmt.key(key, 'long')}>
                {fmt.key(key, 'label')}
              </option>
            ))}
            {keyOptions.hasSongsWithoutKey && (
              <option value={NO_KEY}>{t('filters.key.none')}</option>
            )}
          </Select>
        )}
        <Select
          label={t('filters.sort.label')}
          value={filters.sort}
          onChange={(event) => {
            const sort = pick(LIBRARY_SORTS, event.target.value)
            if (sort) onChange({ sort })
          }}
          className="min-w-40 flex-1"
        >
          {LIBRARY_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t(`filters.sort.${sort}`)}
            </option>
          ))}
        </Select>
      </div>
    </form>
  )
}
