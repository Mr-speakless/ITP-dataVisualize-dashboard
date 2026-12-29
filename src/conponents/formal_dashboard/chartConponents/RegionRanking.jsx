import { formatDashboardNumber } from '../worldData.js'
import { buildMapScale, getMapValue } from '../mapScale.js'

const MAX_ROWS = 16

// Stands in for the map where no outlines match the way the data is divided (France, Denmark, New Zealand).
export default function RegionRanking({
  regionName,
  regions,
  displayMode,
  scaleRegions,
  selectedNames,
  hoveredName,
  onHover,
  onToggle,
}) {
  const scale = buildMapScale(scaleRegions ?? regions, displayMode)
  const rows = regions
    .map((region) => ({ region, value: getMapValue(region, displayMode) }))
    .filter((row) => row.value !== null)
    .sort((left, right) => right.value - left.value)
    .slice(0, MAX_ROWS)
  const max = Math.max(...rows.map((row) => row.value), 0)

  return (
    <div className="flex w-full flex-col gap-3 rounded-[4px] bg-[#dfe7ec] p-4 sm:p-5">
      <p className="ty-small text-dark-grey">
        There is no matching map for {regionName}, so its regions are ranked instead.
      </p>
      <div className="flex flex-col gap-1">
        {rows.map(({ region, value }) => (
          <button
            key={region.key}
            type="button"
            aria-pressed={selectedNames.has(region.name)}
            onClick={() => onToggle?.(region)}
            onPointerEnter={() => onHover?.(region.name)}
            onPointerLeave={() => onHover?.('')}
            className={`flex w-full items-center gap-3 rounded-[4px] border px-2 py-1 text-left ${
              selectedNames.has(region.name) ? 'border-theme' : 'border-transparent'
            } ${hoveredName === region.name ? 'bg-white/60' : ''}`}
          >
            <span className="ty-small w-[30%] shrink-0 truncate text-black">{region.name}</span>
            <span className="min-w-0 flex-1">
              <span
                className="block h-4 min-w-px rounded-r-[4px]"
                style={{
                  width: `${max > 0 ? (value / max) * 100 : 0}%`,
                  backgroundColor: scale.getColor(value),
                }}
              />
            </span>
            <span className="ty-small shrink-0 text-black">{formatDashboardNumber(value)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
