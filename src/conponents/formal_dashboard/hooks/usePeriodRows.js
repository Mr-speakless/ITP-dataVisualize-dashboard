import { useEffect, useState } from 'react'
import { fetchRegionRows, fetchWorldNestedMeta } from '../worldData.js'

const SAMPLE_COUNT = 10

/**
 * Rows of one level sampled across the selected period. Fitting the map colours to them keeps the
 * colours comparable while the timeline moves. Returns null until the samples are loaded.
 */
export function usePeriodRows({ hierarchy, startDate, endDate, enabled }) {
  const [sample, setSample] = useState({ key: '', rows: null })
  const hierarchyKey = hierarchy.join('::')
  const key = `${hierarchyKey}|${startDate}|${endDate}`

  useEffect(() => {
    if (!enabled || !startDate || !endDate) {
      return undefined
    }

    let isActive = true
    const path = hierarchyKey ? hierarchyKey.split('::') : []

    async function load() {
      const meta = await fetchWorldNestedMeta(path)
      const dates = meta.c_dates.filter((date) => date >= startDate && date <= endDate)
      const picked = new Set(
        Array.from(
          { length: SAMPLE_COUNT },
          (_, index) => dates[Math.round(((dates.length - 1) * (index + 1)) / SAMPLE_COUNT)]
        ).filter(Boolean)
      )
      const frames = await Promise.all([...picked].map((date) => fetchRegionRows(path, date)))

      if (isActive) {
        setSample({ key, rows: frames.flatMap((frame) => frame.rows) })
      }
    }

    // Without samples the map simply keeps fitting the date on screen.
    load().catch(() => {})

    return () => {
      isActive = false
    }
  }, [enabled, endDate, hierarchyKey, key, startDate])

  return enabled && sample.key === key ? sample.rows : null
}
