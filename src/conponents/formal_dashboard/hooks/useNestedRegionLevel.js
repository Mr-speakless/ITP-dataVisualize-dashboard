import { useEffect, useMemo, useState } from 'react'
import { buildAggregateRegionRow, fetchRegionRows } from '../worldData.js'

const PATH_SEPARATOR = '::'
const NYC_CITY_HIERARCHY = ['United States', 'New York', 'New York City']
const EMPTY_ROWS = []
const EMPTY_LEVEL = { key: '', rows: EMPTY_ROWS, date: '', firstDate: '', error: '' }

/**
 * Loads one drill level of the region hierarchy: the children of the region named `name`, whose
 * ancestors above it are `ancestorPath` (a `::`-joined chain of raw region names, empty at the
 * country level). While another date loads, the previous rows of the same region stay available;
 * rows of a different region are never returned.
 *
 * `extraRow` is added when the fetched rows do not contain it, so a synthesised row (a live
 * "New York City") can join a real level.
 */
export function useNestedRegionLevel({
  name = '',
  ancestorPath = '',
  snapshotDate = '',
  enabled = true,
  extraRow = null,
}) {
  const [loaded, setLoaded] = useState(EMPTY_LEVEL)
  const key =
    enabled && name ? [ancestorPath, name].filter(Boolean).join(PATH_SEPARATOR) : ''

  useEffect(() => {
    if (!key || !snapshotDate) {
      return undefined
    }

    const controller = new AbortController()

    fetchRegionRows(key.split(PATH_SEPARATOR), snapshotDate, controller.signal)
      .then((level) => setLoaded({ ...level, key, error: '' }))
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') {
          setLoaded({
            ...EMPTY_LEVEL,
            key,
            error: loadError instanceof Error ? loadError.message : 'Unknown error while loading region data',
          })
        }
      })

    return () => controller.abort()
  }, [key, snapshotDate])

  const isCurrent = Boolean(key) && loaded.key === key
  const loadedRows = isCurrent ? loaded.rows : EMPTY_ROWS
  const rows = useMemo(
    () =>
      extraRow && loadedRows.length > 0
        ? [...loadedRows.filter((region) => region.name !== extraRow.name), extraRow]
        : loadedRows,
    [extraRow, loadedRows]
  )

  return {
    name,
    rows,
    date: isCurrent ? loaded.date : '',
    firstDate: isCurrent ? loaded.firstDate : '',
    error: isCurrent ? loaded.error : '',
    isLoading: Boolean(key) && !isCurrent,
  }
}

/**
 * Builds a live "New York City" county row by summing its five boroughs from the dedicated NYC
 * warehouse. JHU dropped the NYC county row in 2020, so without this the New-York-state level has
 * no way into the borough / zipcode breakdown for any recent date.
 */
export function useNycCityRow({ enabled = false, snapshotDate = '' }) {
  const [row, setRow] = useState(null)

  useEffect(() => {
    if (!enabled || !snapshotDate) {
      return undefined
    }

    const controller = new AbortController()

    fetchRegionRows(NYC_CITY_HIERARCHY, snapshotDate, controller.signal)
      .then(({ rows }) =>
        setRow(
          buildAggregateRegionRow(rows, {
            name: 'New York City',
            parentRegionName: 'New York',
            seriesPathHierarchy: ['United States', 'New York'],
          })
        )
      )
      .catch((loadError) => {
        if (loadError.name !== 'AbortError') {
          setRow(null)
        }
      })

    return () => controller.abort()
  }, [enabled, snapshotDate])

  return enabled ? row : null
}
