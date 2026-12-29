import { getLegendItems } from '../mapScale.js'

export default function MapLegend({ scale, className = '' }) {
  return (
    <ul className={className}>
      {getLegendItems(scale).map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-black/10"
            style={{ backgroundColor: item.color }}
          />
          <span className="ty-small whitespace-nowrap text-dark-grey">{item.label}</span>
        </li>
      ))}
    </ul>
  )
}
