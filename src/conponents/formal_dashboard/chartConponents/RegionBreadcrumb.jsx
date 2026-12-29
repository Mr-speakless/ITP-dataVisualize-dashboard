// Where the map and the region list currently are. Every step but the last leads back up.
export default function RegionBreadcrumb({ path, onOpen, className = '' }) {
  const steps = ['World', ...path]

  return (
    <nav className={`flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 ${className}`} aria-label="Region level">
      {steps.map((name, index) => {
        const isCurrent = index === steps.length - 1

        return (
          <span key={`${index}-${name}`} className="flex items-center gap-1.5">
            {index > 0 ? (
              <span className="ty-small text-medium-grey" aria-hidden="true">/</span>
            ) : null}
            {isCurrent ? (
              <span className="ty-small text-black" aria-current="page">{name}</span>
            ) : (
              <button
                type="button"
                onClick={() => onOpen(path.slice(0, index))}
                className="ty-small rounded-[4px] text-theme underline underline-offset-2 transition-colors duration-150 hover:text-black"
              >
                {name}
              </button>
            )}
          </span>
        )
      })}
    </nav>
  )
}
