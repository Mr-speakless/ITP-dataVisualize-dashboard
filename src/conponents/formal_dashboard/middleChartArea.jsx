import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getRegionColor } from './countryFlags.js'
import ChartViewToggle from './chartConponents/ChartViewToggle.jsx'
import CountryTrendChart from './chartConponents/CountryTrendChart.jsx'
import DataFilterBar from './chartConponents/DataFilterBar.jsx'
import SelectedCountryChips from './chartConponents/SelectedCountryChips.jsx'
import TimeProgressBar from './chartConponents/TimeProgressBar.jsx'
import ViewSwitcher from './chartConponents/ViewSwitcher.jsx'
import WorldProjectionMap from './chartConponents/WorldProjectionMap.jsx'
import NycBoroughMap from './chartConponents/NycBoroughMap.jsx'
import NycZipcodeMap from './chartConponents/NycZipcodeMap.jsx'
import RegionBreadcrumb from './chartConponents/RegionBreadcrumb.jsx'
import { useNestedRegionLevel, useNycCityRow } from './hooks/useNestedRegionLevel.js'
import { useSheetLayout } from './hooks/useMediaQuery.js'
import { usePeriodRows } from './hooks/usePeriodRows.js'
import {
  DEFAULT_WORLD_DATE,
  buildCountryTrendSeriesPoints,
  buildTrendDateRange,
  buildWorldCountryRows,
  fetchRegionRows,
  fetchWorldNestedSeries,
  fetchWorldRegionSeries,
  fetchWorldDaySnapshot,
  fetchWorldMeta,
  getFallbackWorldDate,
  getSortValue,
  isDateAvailable,
} from './worldData.js'

const initialDisplayMode = {
  metric: 'cases',
  timeMode: 'to-date',
  scale: 'per-100k',
}

const initialSortMode = 'total'
const initialSortDirection = 'desc'

const EMPTY_ROWS = []
const PATH_SEPARATOR = '::'

function getLevelNoun(path) {
  if (path.length === 0) {
    return 'countries'
  }

  return path[0] === 'United States'
    ? ['states', 'counties', 'boroughs', 'zip codes'][path.length - 1]
    : 'regions'
}

function sortCountries(countries, metric, timeMode, sortMode, sortDirection) {
  return [...countries].sort((left, right) => {
    const rightValue = getSortValue(right, metric, sortMode, timeMode)
    const leftValue = getSortValue(left, metric, sortMode, timeMode)

    if (rightValue === leftValue) {
      return sortDirection === 'asc'
        ? left.name.localeCompare(right.name)
        : right.name.localeCompare(left.name)
    }

    return sortDirection === 'asc'
      ? leftValue - rightValue
      : rightValue - leftValue
  })
}

function getEarliestAvailableWorldDate(meta) {
  return meta?.c_dates?.[0] ?? DEFAULT_WORLD_DATE
}

const MiddleChartArea = () => {
  const [chart, setChart] = useState(true)
  const [displayMode, setDisplayMode] = useState(initialDisplayMode)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [meta, setMeta] = useState(null)
  const [countries, setCountries] = useState([])
  const [loadedSelectedDate, setLoadedSelectedDate] = useState('')
  const [selectedDate, setSelectedDate] = useState(DEFAULT_WORLD_DATE)
  const [timelineStartDate, setTimelineStartDate] = useState('')
  const [timelineDate, setTimelineDate] = useState(DEFAULT_WORLD_DATE)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortMode, setSortMode] = useState(initialSortMode)
  const [sortDirection, setSortDirection] = useState(initialSortDirection)
  // Selected rows from any level. `null` keeps the default, the ten countries with the most cases.
  // Rows are stored rather than names: many counties share a name, and a selection has to survive
  // while its level is closed.
  const [selectedRegions, setSelectedRegions] = useState(null)
  // Names of the opened regions, e.g. ['United States', 'New York', 'New York City', 'Queens'].
  const [path, setPath] = useState([])
  // Once the timeline has been moved, the map colours are fitted to the whole period.
  const [isPeriodScale, setIsPeriodScale] = useState(false)
  const [hoveredCountryName, setHoveredCountryName] = useState('')
  const [countrySeriesByName, setCountrySeriesByName] = useState({})
  const [worldSnapshotByDate, setWorldSnapshotByDate] = useState({})
  const [displayedMapCountries, setDisplayedMapCountries] = useState([])
  const [displayedMapDate, setDisplayedMapDate] = useState('')
  const [isDayLoading, setIsDayLoading] = useState(true)
  const [isSeriesLoading, setIsSeriesLoading] = useState(false)
  const [error, setError] = useState('')
  const [seriesError, setSeriesError] = useState('')
  const pendingMapDatesRef = useRef(new Set())
  const controlsRowRef = useRef(null)
  const chartAreaRef = useRef(null)
  // Phones list the values below the timeline instead of over the chart.
  const [valuesSlot, setValuesSlot] = useState(null)
  const isSheet = useSheetLayout()
  const isSheetOpen = isSidebarOpen && isSheet

  // The panel covers the lower half of a phone, so the chart moves into the upper half when it opens.
  const showChartArea = useCallback(() => {
    chartAreaRef.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }, [])

  useEffect(() => {
    if (isSheetOpen) {
      showChartArea()
    }
  }, [isSheetOpen, showChartArea])

  const regionalSnapshotDate = useMemo(
    () => (chart ? selectedDate : timelineDate || selectedDate),
    [chart, selectedDate, timelineDate]
  )

  const [level2Name = '', level3Name = '', level4Name = '', level5Name = ''] = path

  // JHU stopped emitting the "New York City" county row in 2020, so synthesise
  // a live one from the NYC warehouse and splice it into the New York counties.
  const nycCityRow = useNycCityRow({
    enabled: level2Name === 'United States' && level3Name === 'New York',
    snapshotDate: regionalSnapshotDate,
  })

  // Level 2..5 of the region drill-down. Each level loads the children of its
  // own `name` (a row shown one level up); its ancestors form `ancestorPath`.
  const level2 = useNestedRegionLevel({
    name: level2Name,
    snapshotDate: regionalSnapshotDate,
  })
  const level3 = useNestedRegionLevel({
    name: level3Name,
    ancestorPath: level2Name,
    snapshotDate: regionalSnapshotDate,
    extraRow: nycCityRow,
  })
  const level4 = useNestedRegionLevel({
    name: level4Name,
    ancestorPath: path.slice(0, 2).join(PATH_SEPARATOR),
    snapshotDate: regionalSnapshotDate,
  })
  const level5 = useNestedRegionLevel({
    name: level5Name,
    ancestorPath: path.slice(0, 3).join(PATH_SEPARATOR),
    snapshotDate: regionalSnapshotDate,
  })
  const openLevel = [level2, level3, level4, level5][path.length - 1] ?? null

  useEffect(() => {
    const controller = new AbortController()

    async function loadMeta() {
      setError('')

      try {
        const nextMeta = await fetchWorldMeta(controller.signal)
        setMeta(nextMeta)
        setSelectedDate((currentDate) =>
          isDateAvailable(nextMeta, currentDate)
            ? currentDate
            : getFallbackWorldDate(nextMeta)
        )
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unknown error while loading world metadata'
          )
        }
      }
    }

    loadMeta()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!meta) {
      return
    }

    if (!isDateAvailable(meta, selectedDate)) {
      setIsDayLoading(false)
      setCountries([])
      setError(`Date ${selectedDate} is not available in the world-level dataset`)
      return
    }

    const controller = new AbortController()

    async function loadWorldSnapshot() {
      setIsDayLoading(true)
      setError('')

      try {
        const daySnapshot = await fetchWorldDaySnapshot(selectedDate, controller.signal)
        const countryRows = buildWorldCountryRows(meta, daySnapshot)

        setCountries(countryRows)
        setLoadedSelectedDate(selectedDate)
        setWorldSnapshotByDate((currentSnapshots) => ({
          ...currentSnapshots,
          [selectedDate]: countryRows,
        }))
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unknown error while loading the world snapshot'
          )
          setCountries([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsDayLoading(false)
        }
      }
    }

    loadWorldSnapshot()

    return () => controller.abort()
  }, [meta, selectedDate])

  useEffect(() => {
    if (chart || !meta || !timelineDate || timelineDate === selectedDate) {
      return
    }

    if (!isDateAvailable(meta, timelineDate)) {
      return
    }

    if (
      Array.isArray(worldSnapshotByDate[timelineDate]) ||
      pendingMapDatesRef.current.has(timelineDate)
    ) {
      return
    }

    const pendingMapDates = pendingMapDatesRef.current
    pendingMapDates.add(timelineDate)

    const controller = new AbortController()
    let isActive = true

    fetchWorldDaySnapshot(timelineDate, controller.signal)
      .then((daySnapshot) => {
        if (!isActive) {
          return
        }

        const countryRows = buildWorldCountryRows(meta, daySnapshot)

        setWorldSnapshotByDate((currentSnapshots) => {
          if (Array.isArray(currentSnapshots[timelineDate])) {
            return currentSnapshots
          }

          return {
            ...currentSnapshots,
            [timelineDate]: countryRows,
          }
        })
      })
      .catch((loadError) => {
        if (loadError.name !== 'AbortError' && isActive) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unknown error while loading the map snapshot'
          )
        }
      })
      .finally(() => {
        pendingMapDates.delete(timelineDate)
      })

    return () => {
      isActive = false
      controller.abort()
      pendingMapDates.delete(timelineDate)
    }
  }, [chart, meta, timelineDate, selectedDate, worldSnapshotByDate])

  useEffect(() => {
    if (!Array.isArray(meta?.c_dates) || meta.c_dates.length === 0) {
      return
    }

    const boundedDates = meta.c_dates.filter((date) => date <= selectedDate)

    if (boundedDates.length === 0) {
      return
    }

    setTimelineStartDate((currentStartDate) => {
      if (!currentStartDate) {
        return boundedDates[0]
      }

      if (boundedDates.includes(currentStartDate)) {
        return currentStartDate
      }

      return (
        boundedDates.find(
          (date) => date.split('-')[0] === String(selectedDate).split('-')[0]
        ) ?? boundedDates[0]
      )
    })
  }, [meta, selectedDate])

  useEffect(() => {
    if (!Array.isArray(meta?.c_dates) || meta.c_dates.length === 0 || !timelineStartDate) {
      return
    }

    const rangedDates = meta.c_dates.filter(
      (date) => date >= timelineStartDate && date <= selectedDate
    )

    if (rangedDates.length === 0) {
      return
    }

    setTimelineDate((currentTimelineDate) => {
      if (rangedDates.includes(currentTimelineDate)) {
        return currentTimelineDate
      }

      if (currentTimelineDate && currentTimelineDate < rangedDates[0]) {
        return rangedDates[0]
      }

      return rangedDates[rangedDates.length - 1]
    })
  }, [meta, selectedDate, timelineStartDate])

  const levelRows = openLevel ? openLevel.rows : countries
  const listedRegions = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase()
    const sortedRows = sortCountries(
      levelRows,
      displayMode.metric,
      displayMode.timeMode,
      sortMode,
      sortDirection
    )

    return normalizedSearch
      ? sortedRows.filter((region) =>
          `${region.name} ${region.caption ?? ''}`.toLowerCase().includes(normalizedSearch)
        )
      : sortedRows
  }, [displayMode.metric, displayMode.timeMode, levelRows, searchQuery, sortDirection, sortMode])
  const topTenRegions = listedRegions.slice(0, 10)

  const defaultRegions = useMemo(
    () => sortCountries(countries, 'cases', 'to-date', 'total', 'desc').slice(0, 10),
    [countries]
  )
  const currentSelection = selectedRegions ?? defaultRegions
  const selectedKeys = useMemo(
    () => new Set(currentSelection.map((region) => region.seriesKey)),
    [currentSelection]
  )
  const isTopTenSelected =
    topTenRegions.length > 0 &&
    topTenRegions.every((region) => selectedKeys.has(region.seriesKey))
  // The maps show one level, so they only need the names selected on that level.
  const openPathKey = path.join(PATH_SEPARATOR)
  const selectedNamesOnMap = useMemo(
    () =>
      currentSelection
        .filter((region) => region.seriesPathHierarchy.join(PATH_SEPARATOR) === openPathKey)
        .map((region) => region.name),
    [currentSelection, openPathKey]
  )
  // Regions of the same name (Queens the county and Queens the borough) also show where they are.
  const selectedCountryRows = useMemo(
    () =>
      currentSelection.map((region) => {
        const isAmbiguous =
          currentSelection.filter((candidate) => candidate.name === region.name).length > 1

        return {
          ...region,
          label:
            isAmbiguous && region.parentRegionName
              ? `${region.name}, ${region.parentRegionName}`
              : region.name,
        }
      }),
    [currentSelection]
  )

  const handleToggleRegionSelection = (region) => {
    setSelectedRegions(
      selectedKeys.has(region.seriesKey)
        ? currentSelection.filter((selected) => selected.seriesKey !== region.seriesKey)
        : [...currentSelection, region]
    )
  }

  // At the end of the timeline, a new view starts with colours fitted to the date on screen.
  const restartScale = () => {
    if (timelineDate === selectedDate) {
      setIsPeriodScale(false)
    }
  }

  const handleOpenPath = (nextPath) => {
    setPath(nextPath)
    setSearchQuery('')
    setHoveredCountryName('')
    restartScale()
  }

  const handleTimelineDateChange = useCallback(
    (nextDate) => {
      setTimelineDate(nextDate)

      if (nextDate !== selectedDate) {
        setIsPeriodScale(true)
      }
    },
    [selectedDate]
  )

  const periodRows = usePeriodRows({
    hierarchy: path,
    startDate: timelineStartDate,
    endDate: selectedDate,
    enabled: !chart && isPeriodScale,
  })

  // Playback waits for every file the open map needs.
  const prepareMapDate = useCallback(
    (date) => Promise.all(path.reduce(
      (requests, _name, index) => [...requests, fetchRegionRows(path.slice(0, index + 1), date)],
      [fetchWorldDaySnapshot(date)]
    )),
    [path]
  )

  const levelMessage = !openLevel
    ? ''
    : openLevel.error
      ? `Unable to load regions: ${openLevel.error}`
      : openLevel.isLoading
        ? 'Loading regions...'
        : openLevel.rows.length === 0
          ? 'No further region breakdown is available here.'
          : openLevel.date > regionalSnapshotDate
            ? `The data for ${openLevel.name} starts on ${openLevel.firstDate}.`
            : ''

  const requestedMapCountries = useMemo(() => {
    if (timelineDate === selectedDate && loadedSelectedDate === selectedDate) {
      return countries
    }

    return worldSnapshotByDate[timelineDate] ?? null
  }, [countries, loadedSelectedDate, selectedDate, timelineDate, worldSnapshotByDate])

  useEffect(() => {
    if (chart || !Array.isArray(requestedMapCountries) || requestedMapCountries.length === 0) {
      return
    }

    setDisplayedMapCountries(requestedMapCountries)
    setDisplayedMapDate(timelineDate)
  }, [chart, requestedMapCountries, timelineDate])

  const mapCountries = useMemo(() => {
    if (chart) {
      return countries
    }

    if (Array.isArray(requestedMapCountries)) {
      return requestedMapCountries
    }

    return displayedMapCountries
  }, [chart, countries, displayedMapCountries, requestedMapCountries])

  const mapDisplayDate = useMemo(() => {
    if (chart) {
      return selectedDate
    }

    return Array.isArray(requestedMapCountries)
      ? timelineDate
      : displayedMapDate || timelineDate
  }, [chart, displayedMapDate, requestedMapCountries, selectedDate, timelineDate])

  const isMapSnapshotLoading = useMemo(
    () =>
      !chart &&
      Boolean(meta) &&
      Boolean(timelineDate) &&
      timelineDate !== selectedDate &&
      !Array.isArray(worldSnapshotByDate[timelineDate]),
    [chart, meta, selectedDate, timelineDate, worldSnapshotByDate]
  )

  useEffect(() => {
    if (!chart || selectedCountryRows.length === 0) {
      setIsSeriesLoading(false)
      setSeriesError('')
      return
    }

    const missingCountries = selectedCountryRows.filter(
      (country) => !Array.isArray(countrySeriesByName[country.seriesKey ?? country.name])
    )

    if (missingCountries.length === 0) {
      setIsSeriesLoading(false)
      setSeriesError('')
      return
    }

    const controller = new AbortController()

    async function loadCountrySeries() {
      setIsSeriesLoading(true)
      setSeriesError('')

      try {
        const results = await Promise.all(
          missingCountries.map(async (country) => {
            const seriesPathHierarchy = Array.isArray(country.seriesPathHierarchy)
              ? country.seriesPathHierarchy
              : []

            return {
              name: country.name,
              seriesKey: country.seriesKey ?? country.name,
              series:
                seriesPathHierarchy.length > 0
                  ? await fetchWorldNestedSeries(
                      seriesPathHierarchy,
                      country.name,
                      controller.signal
                    )
                  : await fetchWorldRegionSeries(country.name, controller.signal),
            }
          })
        )

        setCountrySeriesByName((currentSeries) => {
          const nextSeries = { ...currentSeries }

          results.forEach((result) => {
            nextSeries[result.seriesKey] = result.series
          })

          return nextSeries
        })
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setSeriesError(
            loadError instanceof Error
              ? loadError.message
              : 'Unknown error while loading country trend series'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSeriesLoading(false)
        }
      }
    }

    loadCountrySeries()

    return () => controller.abort()
  }, [chart, countrySeriesByName, selectedCountryRows])

  const trendDates = useMemo(
    () => buildTrendDateRange(meta, timelineDate, timelineStartDate),
    [meta, timelineDate, timelineStartDate]
  )

  const trendSeries = useMemo(
    () =>
      selectedCountryRows
        .map((country) => {
          const rawSeries = countrySeriesByName[country.seriesKey ?? country.name]

          if (!Array.isArray(rawSeries)) {
            return null
          }

          return {
            color: getRegionColor(country),
            name: country.label,
            points: buildCountryTrendSeriesPoints(country, rawSeries, displayMode, trendDates),
          }
        })
        .filter(Boolean),
    [countrySeriesByName, displayMode, selectedCountryRows, trendDates]
  )

  const worldwideDeaths = countries.reduce((sum, country) => sum + country.totals.deaths, 0)

  return (
    <section className={`w-full bg-white py-6 sm:py-10 ${isSheetOpen ? 'has-region-panel' : ''}`}>
      <div className="mx-auto flex w-full max-w-[1240px] flex-col items-start gap-5 px-4 sm:gap-6 sm:px-5">
        <div className="ty-h2 w-full text-left">
          {(worldwideDeaths || 6881804).toLocaleString('en-US')} Worldwide Deaths to date{' '}
          {loadedSelectedDate || DEFAULT_WORLD_DATE} - Uncover the Trends
        </div>
        <ChartViewToggle value={chart} onChange={setChart} />

        <div className="flex w-full max-w-[1200px] flex-col gap-4 rounded-xl p-4 shadow-[0_0_8px_0_rgba(0,0,0,0.15)] sm:gap-5 sm:p-5">
          <div
            ref={controlsRowRef}
            className="grid w-full grid-cols-4 items-center gap-2 md:flex md:flex-row md:flex-wrap md:items-center md:justify-between"
          >
            <ViewSwitcher
              value={displayMode}
              onChange={(nextMode) => {
                setDisplayMode(nextMode)
                restartScale()
              }}
            />
            <DataFilterBar
              isSidebarOpen={isSidebarOpen}
              onToggleSidebar={setIsSidebarOpen}
              sidebarAnchorRef={controlsRowRef}
              sidebarProps={{
                selectedDate,
                onDateChange: (nextDate) => {
                  if (isDateAvailable(meta, nextDate)) {
                    setSelectedDate(nextDate)
                  }
                },
                searchQuery,
                onSearchQueryChange: setSearchQuery,
                onShowChart: showChartArea,
                sortMode,
                onSortModeChange: setSortMode,
                sortDirection,
                onToggleSortDirection: () =>
                  setSortDirection((currentDirection) =>
                    currentDirection === 'asc' ? 'desc' : 'asc'
                  ),
                countries: listedRegions,
                path,
                onOpenPath: handleOpenPath,
                levelNoun: getLevelNoun(path),
                levelMessage,
                selectedKeys,
                onToggleCountry: handleToggleRegionSelection,
                onHoverCountry: setHoveredCountryName,
                onClearSelection: () => setSelectedRegions([]),
                // Picks the first ten of the open level; pressed again, it removes them.
                onSelectTopTen: () =>
                  setSelectedRegions(
                    isTopTenSelected
                      ? currentSelection.filter(
                          (region) =>
                            !topTenRegions.some((top) => top.seriesKey === region.seriesKey)
                        )
                      : topTenRegions
                  ),
                isTopTenSelected,
                onResetSidebar: () => {
                  setSearchQuery('')
                  setSortMode(initialSortMode)
                  setSortDirection(initialSortDirection)
                  setSelectedDate(getFallbackWorldDate(meta))
                  setTimelineStartDate(getEarliestAvailableWorldDate(meta))
                  setTimelineDate(getFallbackWorldDate(meta))
                  setPath([])
                  setSelectedRegions(null)
                  setIsPeriodScale(false)
                },
                metric: displayMode.metric,
                timeMode: displayMode.timeMode,
              }}
            />
          </div>
          <SelectedCountryChips
            countries={selectedCountryRows}
            onRemove={handleToggleRegionSelection}
          />
          <div ref={chartAreaRef} className="flex w-full scroll-mt-3 flex-col gap-4 sm:gap-5">
          <div className={`w-full flex-wrap gap-x-10 gap-y-1 text-left ${chart ? 'hidden sm:flex' : 'flex'}`}>
            {chart ? null : <RegionBreadcrumb path={path} onOpen={handleOpenPath} />}
            <div className="ty-small hidden text-dark-grey sm:block">Start Date: {timelineStartDate}</div>
            <div className="ty-small hidden text-dark-grey sm:block">Chart Showing Date: {timelineDate}</div>
          </div>
          {chart ? (
            <CountryTrendChart
              series={trendSeries}
              dates={trendDates}
              displayMode={displayMode}
              isLoading={isSeriesLoading && trendSeries.length === 0}
              error={error || seriesError}
              highlightedCountryName={hoveredCountryName}
              valuesSlot={valuesSlot}
            />
          ) : level4Name === 'New York City' && level5Name ? (
            <NycZipcodeMap
              regions={level5.rows}
              boroughName={level5Name}
              displayMode={displayMode}
              scaleRegions={periodRows}
              selectedCountries={selectedNamesOnMap}
              timelineDate={mapDisplayDate}
              isLoading={level5.isLoading && level5.rows.length === 0}
              error={level5.error}
              hoveredCountryName={hoveredCountryName}
              onHoverCountryChange={setHoveredCountryName}
              onToggleCountry={handleToggleRegionSelection}
            />
          ) : level4Name === 'New York City' ? (
            <NycBoroughMap
              regions={level4.rows}
              displayMode={displayMode}
              scaleRegions={periodRows}
              selectedCountries={selectedNamesOnMap}
              timelineDate={mapDisplayDate}
              isLoading={level4.isLoading && level4.rows.length === 0}
              error={level4.error}
              hoveredCountryName={hoveredCountryName}
              onHoverCountryChange={setHoveredCountryName}
              onToggleCountry={handleToggleRegionSelection}
            />
          ) : (
            <WorldProjectionMap
              countries={mapCountries}
              regionalCountries={level2.rows}
              subregionalCountries={level3.rows}
              focusedCountryName={level2.name}
              focusedSubregionName={level3.name}
              displayMode={displayMode}
              scaleRegions={periodRows}
              selectedCountries={selectedNamesOnMap}
              timelineDate={mapDisplayDate}
              isLoading={isDayLoading && mapCountries.length === 0}
              isUpdating={isMapSnapshotLoading}
              valuesSlot={valuesSlot}
              error={error}
              hoveredCountryName={hoveredCountryName}
              onHoverCountryChange={setHoveredCountryName}
              onToggleCountry={handleToggleRegionSelection}
            />
          )}
          {/* <p className="ty-small text-dark-grey">
            Debug: metric={displayMode.metric} | timeMode={displayMode.timeMode} |
            scale={displayMode.scale} | sortMode={sortMode} |
            sortDirection={sortDirection} | maxDate={selectedDate} |
            startDate={timelineStartDate} | timelineDate={timelineDate} |
            sidebarOpen={String(isSidebarOpen)} | {statusText}
          </p> */}
          <TimeProgressBar
            dates={meta?.c_dates ?? []}
            startDate={timelineStartDate}
            endDate={selectedDate}
            valueDate={timelineDate}
            onStartDateChange={setTimelineStartDate}
            onEndDateChange={setSelectedDate}
            onValueDateChange={handleTimelineDateChange}
            prepareDate={chart ? undefined : prepareMapDate}
          />
          </div>
          <div ref={setValuesSlot} className="w-full empty:hidden" />
        </div>
      </div>
    </section>
  )
}

export default MiddleChartArea
