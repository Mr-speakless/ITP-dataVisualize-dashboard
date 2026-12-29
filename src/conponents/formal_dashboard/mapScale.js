import { formatDashboardNumber, getDisplayValue } from './worldData.js'

/**
 * Colour classes shared by the world, regional and New York City maps.
 *
 * Fixed classes gave every US state the same colour, because a number means something else for a
 * country, a county and a zip code. The classes are fitted to the regions on the map instead:
 * - breaks are quantiles, rounded to readable numbers;
 * - the number of classes and the range of colours follow the real spread, so close values get
 *   neighbouring tones rather than a false light-to-dark contrast.
 * Zero and "no data" have their own colours.
 */
const heatScaleColors = ['#eaf6fb', '#c4e0ed', '#87bfd4', '#3a88a8', '#0b4662']
export const noDataFillColor = '#dde7ec'
export const zeroFillColor = '#ffffff'
// Every extra class needs the values to spread by another 25%.
const SPREAD_PER_CLASS = 1.25

/** Displayed value of a region, or null when it cannot be computed (a rate without a population). */
export function getMapValue(region, displayMode) {
  if (!region || region.isBeforeData || (displayMode?.scale === 'per-100k' && !region.population)) {
    return null
  }

  return getDisplayValue(region, displayMode)
}

export function formatMapValue(value) {
  if (value === null || !Number.isFinite(value)) {
    return 'No data'
  }

  if (value >= 1000000) {
    return `${(value / 1000000).toLocaleString('en-US', { maximumFractionDigits: 2 })}M`
  }

  if (value >= 10000) {
    return `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K`
  }

  return value.toLocaleString(
    'en-US',
    value > 0 && value < 1
      ? { maximumSignificantDigits: 2 }
      : { maximumFractionDigits: value < 100 ? 1 : 0 }
  )
}

/** Exact value for tooltips and lists. */
export function formatRegionValue(region, displayMode) {
  const value = getMapValue(region, displayMode)
  return value === null ? 'No data' : value > 0 && value < 1 ? formatMapValue(value) : formatDashboardNumber(value)
}

function quantile(sorted, ratio) {
  const position = (sorted.length - 1) * ratio
  const low = Math.floor(position)
  const high = Math.min(low + 1, sorted.length - 1)
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low)
}

/** Rounds a break as coarsely as the distance to its neighbours allows. */
function roundBreak(value, gap) {
  if (!(gap > 0)) {
    return Number(value.toPrecision(2))
  }

  const magnitude = 10 ** Math.floor(Math.log10(gap))
  const step = [5, 2, 1].find((factor) => gap / magnitude >= factor) * magnitude
  return Number((Math.round(value / step) * step).toPrecision(6))
}

export function buildMapScale(regions, displayMode) {
  const sorted = (Array.isArray(regions) ? regions : [])
    .filter((region) => region.population > 0)
    .map((region) => getMapValue(region, displayMode))
    .filter((value) => value > 0)
    .sort((left, right) => left - right)

  const getColor = (colorAt) => (value) => {
    if (value === null || !Number.isFinite(value)) {
      return noDataFillColor
    }

    return value <= 0 ? zeroFillColor : colorAt(value)
  }

  if (sorted.length === 0) {
    return { levels: [], getColor: getColor(() => heatScaleColors[0]) }
  }

  const low = sorted[0]
  const high = sorted[sorted.length - 1]
  const spread =
    sorted.length < 12 ? high / low : quantile(sorted, 0.95) / quantile(sorted, 0.05)
  const classesBySpread =
    spread < 1.05
      ? 1
      : Math.min(
          heatScaleColors.length,
          2 + Math.floor(Math.log(spread) / Math.log(SPREAD_PER_CLASS))
        )
  const classCount = Math.min(classesBySpread, new Set(sorted).size)
  const rawBreaks = Array.from({ length: classCount - 1 }, (_, index) =>
    quantile(sorted, (index + 1) / classCount)
  )
  const edges = [low, ...rawBreaks, high]
  const breaks = rawBreaks
    .map((value, index) => roundBreak(value, Math.min(value - edges[index], edges[index + 2] - value)))
    .filter((value, index, all) => value > low && value <= high && all.indexOf(value) === index)
    // Rounding can leave a class without any region in it.
    .filter((value, index, all) => sorted.some((item) => item < value && item >= (all[index - 1] ?? 0)))

  const firstColor = Math.floor((heatScaleColors.length - classesBySpread) / 2)
  const colors = Array.from({ length: breaks.length + 1 }, (_, index) => {
    const offset =
      breaks.length > 0
        ? Math.round((index * (classesBySpread - 1)) / breaks.length)
        : Math.floor((classesBySpread - 1) / 2)
    return heatScaleColors[firstColor + offset]
  })

  const labelFor = (index) => {
    if (breaks.length === 0) {
      return low === high ? formatMapValue(low) : `${formatMapValue(low)} - ${formatMapValue(high)}`
    }

    if (index === 0) {
      return `< ${formatMapValue(breaks[0])}`
    }

    return index === breaks.length
      ? `≥ ${formatMapValue(breaks[index - 1])}`
      : `${formatMapValue(breaks[index - 1])} - ${formatMapValue(breaks[index])}`
  }

  return {
    levels: colors.map((color, index) => ({ color, label: labelFor(index) })),
    getColor: getColor((value) => colors[breaks.filter((edge) => value >= edge).length]),
  }
}

/** Rows of the legend, including zero and "no data". */
export function getLegendItems(scale) {
  return [
    { color: noDataFillColor, label: 'No data' },
    { color: zeroFillColor, label: '0' },
    ...scale.levels,
  ]
}
