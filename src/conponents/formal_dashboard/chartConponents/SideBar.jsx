import { useEffect, useState } from 'react'
import { useSheetLayout } from '../hooks/useMediaQuery.js'
import { useSheetKeyboard } from '../hooks/useSheetKeyboard.js'
import RegionBreadcrumb from './RegionBreadcrumb.jsx'
import ascendingIcon from '../../../assets/ascendingIcon.svg?raw'
import descendingIcon from '../../../assets/descendingIcon.svg?raw'
import expendIcon from '../../../assets/ExpendIcon.svg?raw'
import resetDataIcon from '../../../assets/ResetData.svg?raw'
import searchIcon from '../../../assets/searchIcon.svg?raw'
import sortIcon from '../../../assets/sortIcon.svg?raw'
import toggleIcon from '../../../assets/Toggle.svg?raw'
import {
  formatDashboardNumber,
  getMetricLabel,
  getSortValue,
} from '../worldData.js'
import { getFlagUrlForRegion, getRegionColor } from '../countryFlags.js'

const iconClassName =
  'shrink-0 text-inherit [&>svg]:h-full [&>svg]:w-full [&>svg]:fill-current'

// The row selects a region; the arrow at its end opens the level below. They used to share one
// target, which made it easy to open a region by accident.
function CountryRow({ country, metric, sortMode, timeMode, isSelected, isTopLevel, onToggle, onOpen, onHover }) {
  const value = getSortValue(country, metric, sortMode, timeMode)
  const flagUrl = isTopLevel ? getFlagUrlForRegion(country.name) : null
  const nationalColor = getRegionColor(country)
  const [failedFlagUrl, setFailedFlagUrl] = useState('')
  const hasFlagLoadError = Boolean(flagUrl) && failedFlagUrl === flagUrl
  const hasValue = !country.isBeforeData && (sortMode === 'total' || country.population > 0)

  return (
    <div
      className="flex w-full items-stretch gap-1"
      data-name="CountryRow"
      onPointerEnter={() => onHover?.(country.name)}
      onPointerLeave={() => onHover?.('')}
    >
      <button
        type="button"
        onClick={() => onToggle(country)}
        className={`grid min-w-0 flex-1 ${
          isTopLevel
            ? 'grid-cols-[20px_30px_minmax(0,1fr)_auto]'
            : 'grid-cols-[20px_minmax(0,1fr)_auto]'
        } items-center gap-2 rounded-[5px] px-1 py-1 text-left text-black transition-colors duration-150 hover:bg-grey-bg`}
        aria-pressed={isSelected}
        aria-label={`Select ${country.name}`}
      >
        <span
          className={`h-[18px] w-[18px] rounded-[5px] border border-medium-grey ${isSelected ? '' : 'bg-white'}`}
          style={isSelected ? { backgroundColor: nationalColor } : undefined}
          aria-hidden="true"
        />
        {isTopLevel ? (
          <span
            className="flex h-[18px] w-[29px] shrink-0 items-center overflow-hidden rounded-[2px] border border-grey bg-grey"
            aria-hidden="true"
          >
            {flagUrl && !hasFlagLoadError ? (
              <img
                key={flagUrl}
                src={flagUrl}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
                onError={() => setFailedFlagUrl(flagUrl)}
              />
            ) : null}
          </span>
        ) : null}
        <span className="ty-small min-w-0 break-words text-black sm:truncate" title={country.caption || undefined}>
          {country.name}
          {country.caption ? <span className="text-medium-grey"> · {country.caption}</span> : null}
        </span>
        <span className="ty-small text-right text-black">
          {hasValue ? formatDashboardNumber(value) : 'No data'}
        </span>
      </button>
      {country.hasSubregions ? (
        <button
          type="button"
          onClick={() => onOpen(country)}
          className="flex w-8 shrink-0 items-center justify-center rounded-[5px] text-medium-grey transition-colors duration-150 hover:bg-theme hover:text-white"
          aria-label={`Open ${country.name}`}
          title={`Open ${country.name}`}
        >
          <span
            className="h-[10px] w-[5px] rotate-180 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: toggleIcon }}
          />
        </button>
      ) : (
        <span className="w-8 shrink-0" />
      )}
    </div>
  )
}

function DateInput({ value, onChange }) {
  // Half-typed dates stay in the field; only dates that exist in the data are passed on.
  const [draft, setDraft] = useState({ value, text: value })
  const text = draft.value === value ? draft.text : value

  return (
    <input
      type="date"
      value={text}
      onChange={(event) => {
        setDraft({ value, text: event.target.value })
        onChange(event.target.value)
      }}
      onBlur={() => setDraft({ value, text: value })}
      className="min-w-0 rounded-[4px] border border-grey bg-grey-bg px-2 py-1 text-black outline-none transition-colors duration-150 focus:border-theme"
    />
  )
}

const SideBar = ({
  isOpen,
  onClose,
  onShowChart,
  mobileLayout,
  selectedDate,
  onDateChange,
  searchQuery,
  onSearchQueryChange,
  sortMode,
  onSortModeChange,
  sortDirection,
  onToggleSortDirection,
  countries,
  path,
  onOpenPath,
  levelNoun,
  levelMessage,
  selectedKeys,
  onToggleCountry,
  onHoverCountry,
  onClearSelection,
  onSelectTopTen,
  isTopTenSelected,
  onResetSidebar,
  metric,
  timeMode,
}) => {
  const isSheet = useSheetLayout()
  const sheetRef = useSheetKeyboard(isOpen && isSheet, onShowChart)

  useEffect(() => {
    if (!isOpen || !isSheet) {
      return undefined
    }

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isOpen, isSheet, onClose])

  if (!isOpen) {
    return null
  }

  const resetButton = (
    <button
      type="button"
      onClick={onResetSidebar}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-grey bg-white text-[var(--color-medium-grey)] opacity-100 transition-colors duration-150 hover:border-theme hover:text-theme"
      aria-label="Reset sidebar filters"
      title="Reset sidebar filters"
    >
      <span
        className={`${iconClassName} h-[18px] w-[18px]`}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: resetDataIcon }}
      />
    </button>
  )

  const sortDirectionIcon = sortDirection === 'asc' ? ascendingIcon : descendingIcon
  const sortDirectionLabel = sortDirection === 'asc' ? 'Ascending order' : 'Descending order'
  const sortLabel = sortMode === 'per-100k' ? 'Per 100k' : 'Total'
  const sidebarStyle = {
    '--sidebar-mobile-left': `${mobileLayout?.left ?? 0}px`,
    '--sidebar-mobile-width': mobileLayout?.width
      ? `${mobileLayout.width}px`
      : 'calc(100vw - 2rem)',
    zIndex: 3001,
  }

  return (
    <aside
      ref={sheetRef}
      aria-label={`Choose ${levelNoun}`}
      className="region-panel absolute left-[var(--sidebar-mobile-left)] top-[calc(100%+12px)] isolate w-[var(--sidebar-mobile-width)] max-w-[var(--sidebar-mobile-width)] opacity-100 md:left-auto md:right-0 md:w-full md:max-w-[460px]"
      style={sidebarStyle}
    >
      <div
        className="flex max-h-[min(max(70vh,440px),560px)] flex-col gap-3 overflow-hidden rounded-[4px] border border-grey bg-white px-4 py-3 text-black opacity-100 shadow-[0_0_4px_0_rgba(0,0,0,0.25)]"
        data-name="RegionSelecting Bar"
        data-node-id="75:446"
      >
        {isSheet ? (
          <div className="flex items-center gap-3">
            <RegionBreadcrumb path={path} onOpen={onOpenPath} className="min-w-0 flex-1" />
            {resetButton}
            <button
              type="button"
              onClick={onClose}
              className="ty-small h-9 shrink-0 rounded-[5px] bg-theme px-4 text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3" data-node-id="75:447">
              <label className="flex min-w-0 items-center gap-2 ty-small text-black" data-node-id="75:448">
                <span className="shrink-0">On Date:</span>
                <DateInput value={selectedDate} onChange={onDateChange} />
              </label>
              <button
                type="button"
                onClick={onClose}
                className="-m-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] text-[var(--color-medium-grey)] opacity-100 transition-colors duration-150 hover:bg-grey-bg hover:text-black"
                aria-label="Close side bar"
                data-node-id="75:449"
              >
                <span className="ty-small leading-none">x</span>
              </button>
            </div>

            <RegionBreadcrumb path={path} onOpen={onOpenPath} className="border-b border-grey pb-2" />
          </>
        )}

        <div className={isSheet ? 'flex items-center gap-2' : 'contents'}>
        <div className={`flex items-center gap-2 ${isSheet ? 'min-w-0 flex-1' : ''}`}>
          <label
            className="flex h-8 min-w-0 flex-1 items-center gap-[10px] rounded-[5px] border-2 border-grey bg-white px-2 py-1 text-[var(--color-medium-grey)] opacity-100 transition-colors duration-150 focus-within:border-theme focus-within:text-theme"
            data-node-id="75:450"
          >
            <span
              className={`${iconClassName} h-4 w-4`}
              aria-hidden="true"
              data-node-id="75:451"
              dangerouslySetInnerHTML={{ __html: searchIcon }}
            />
            <input
              type="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder={`Search ${levelNoun}`}
              aria-label={`Search ${levelNoun}`}
              className="ty-small w-full bg-transparent text-black outline-none placeholder:text-medium-grey"
            />
          </label>
          {isSheet ? null : resetButton}
        </div>

        <div className={`flex items-center gap-2 ${isSheet ? 'w-[48%] shrink-0' : ''}`} data-node-id="75:453">
          <div
            className="relative flex h-8 min-w-0 flex-1 items-center rounded-[5px] border-2 border-grey bg-white px-2 py-1 text-[var(--color-dark-grey)] opacity-100 transition-colors duration-150 focus-within:border-theme"
            data-node-id="75:454"
          >
            <span
              className={`${iconClassName} pointer-events-none h-4 w-4 text-[var(--color-medium-grey)] opacity-100`}
              aria-hidden="true"
              data-node-id="75:455"
              dangerouslySetInnerHTML={{ __html: sortIcon }}
            />
            <select
              value={sortMode}
              onChange={(event) => onSortModeChange(event.target.value)}
              className="ty-small h-full w-full appearance-none bg-transparent pl-2 pr-7 text-dark-grey outline-none"
              aria-label={`Sort ${levelNoun} by`}
            >
              <option value="total">{isSheet ? 'Total' : 'Sort by Total'}</option>
              <option value="per-100k">{isSheet ? 'Per 100k' : 'Sort by Per 100k'}</option>
            </select>
            <span
              className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-dark-grey)] opacity-100 [&>svg]:h-full [&>svg]:w-full [&>svg]:stroke-current [&>svg]:fill-none"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: expendIcon }}
            />
          </div>

          <button
            type="button"
            onClick={onToggleSortDirection}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-grey bg-white text-[var(--color-medium-grey)] opacity-100 transition-colors duration-150 hover:border-theme hover:text-theme"
            aria-label={sortDirectionLabel}
            title={sortDirectionLabel}
            data-node-id="75:459"
          >
            <span
              className={`${iconClassName} h-[18px] w-[18px]`}
              aria-hidden="true"
              data-node-id="75:460"
              dangerouslySetInnerHTML={{ __html: sortDirectionIcon }}
            />
          </button>
        </div>
        </div>

        <div className="region-panel__bulk flex flex-wrap items-center justify-between gap-x-2 gap-y-1" data-node-id="75:466">
          <button
            type="button"
            onClick={onSelectTopTen}
            className="flex shrink-0 items-center gap-2 rounded-[4px] px-1 py-1 text-black transition-colors duration-150 hover:bg-grey-bg"
          >
            <span
              className={`h-[18px] w-[18px] shrink-0 rounded-[5px] border border-medium-grey ${
                isTopTenSelected ? 'bg-theme' : 'bg-white'
              }`}
              aria-hidden="true"
            />
            <span className="ty-small whitespace-nowrap">Select Top 10</span>
          </button>
          <button
            type="button"
            onClick={onClearSelection}
            disabled={selectedKeys.size === 0}
            className="ty-small mr-auto shrink-0 whitespace-nowrap rounded-[4px] px-1 py-1 text-theme transition-colors duration-150 enabled:hover:bg-grey-bg disabled:text-medium-grey"
          >
            Clear all
          </button>
          <span className="ty-small ml-auto shrink-0 whitespace-nowrap text-black">
            {getMetricLabel(metric)} {sortLabel}
          </span>
        </div>

        <div key={path.join('/')} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
          <div className="flex flex-col gap-1">
            {countries.map((country) => (
              <CountryRow
                key={country.seriesKey}
                country={country}
                metric={metric}
                sortMode={sortMode}
                timeMode={timeMode}
                isSelected={selectedKeys.has(country.seriesKey)}
                isTopLevel={path.length === 0}
                onToggle={onToggleCountry}
                onOpen={(region) => onOpenPath([...path, region.name])}
                onHover={onHoverCountry}
              />
            ))}
            {levelMessage ? (
              <p className="ty-small text-medium-grey">{levelMessage}</p>
            ) : countries.length === 0 ? (
              <p className="ty-small text-medium-grey">No {levelNoun} match the search.</p>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  )
}

export default SideBar
