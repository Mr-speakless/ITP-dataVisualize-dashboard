import { useEffect, useMemo, useRef, useState } from 'react'
import pauseIcon from '../../../assets/Pause.svg'
import playButtonIcon from '../../../assets/playButton.svg'
import virusIcon from '../../../assets/VirusIcon.svg'

const playbackFrames = 240
const playbackFrameMs = 48
// Dates requested ahead of the one on screen.
const playbackPreload = 6
const handleSize = 40
const handleInset = handleSize / 2
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function isValidDateInput(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) {
    return false
  }

  const [year, month, day] = String(value).split('-').map(Number)
  const candidate = new Date(Date.UTC(year, month - 1, day))

  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  )
}

function resolveStartDateInput(dates, nextDate, maxDate) {
  if (!isValidDateInput(nextDate)) {
    return ''
  }

  const boundedDates = dates.filter((date) => !maxDate || date <= maxDate)

  if (boundedDates.length === 0) {
    return ''
  }

  return boundedDates.includes(nextDate) ? nextDate : ''
}

function resolveEndDateInput(dates, nextDate, minDate) {
  if (!isValidDateInput(nextDate)) {
    return ''
  }

  const boundedDates = dates.filter((date) => !minDate || date >= minDate)

  if (boundedDates.length === 0) {
    return ''
  }

  return boundedDates.includes(nextDate) ? nextDate : ''
}

export default function TimeProgressBar({
  dates = [],
  startDate = '',
  endDate = '',
  valueDate = '',
  onStartDateChange,
  onEndDateChange,
  onValueDateChange,
  // Resolves once the data of a date is loaded; playback waits for it instead of skipping frames.
  prepareDate,
}) {
  const trackRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isHandleHovered, setIsHandleHovered] = useState(false)
  const [startDateInput, setStartDateInput] = useState(startDate)
  const [endDateInput, setEndDateInput] = useState(endDate)
  const playbackRef = useRef({ prepareDate, valueDate })

  const boundedDates = useMemo(
    () =>
      dates.filter(
        (date) => (!startDate || date >= startDate) && (!endDate || date <= endDate)
      ),
    [dates, endDate, startDate]
  )

  const safeValueDate = useMemo(() => {
    if (boundedDates.length === 0) {
      return ''
    }

    if (boundedDates.includes(valueDate)) {
      return valueDate
    }

    if (valueDate && valueDate < boundedDates[0]) {
      return boundedDates[0]
    }

    return boundedDates[boundedDates.length - 1]
  }, [boundedDates, valueDate])

  const currentIndex = Math.max(boundedDates.indexOf(safeValueDate), 0)
  const trackProgress =
    boundedDates.length <= 1 ? 0 : currentIndex / Math.max(boundedDates.length - 1, 1)
  const playbackStep = Math.max(
    1,
    Math.ceil(Math.max(boundedDates.length - 1, 1) / playbackFrames)
  )

  useEffect(() => {
    setStartDateInput(startDate)
  }, [startDate])

  useEffect(() => {
    setEndDateInput(endDate)
  }, [endDate])

  useEffect(() => {
    if (boundedDates.length > 0) {
      return
    }

    setIsPlaying(false)
  }, [boundedDates.length])

  useEffect(() => {
    if (safeValueDate && safeValueDate !== valueDate) {
      onValueDateChange?.(safeValueDate)
    }
  }, [onValueDateChange, safeValueDate, valueDate])

  useEffect(() => {
    playbackRef.current = { prepareDate, valueDate: safeValueDate }
  })

  useEffect(() => {
    if (!isPlaying || boundedDates.length === 0) {
      return undefined
    }

    let isActive = true
    const lastIndex = boundedDates.length - 1
    const prepare = (index) =>
      index <= lastIndex ? playbackRef.current.prepareDate?.(boundedDates[index]) : undefined

    async function play() {
      let index = Math.max(boundedDates.indexOf(playbackRef.current.valueDate), 0)

      while (isActive && index < lastIndex) {
        index = Math.min(index + playbackStep, lastIndex)

        for (let ahead = 1; ahead <= playbackPreload; ahead += 1) {
          prepare(index + ahead * playbackStep)?.catch(() => {})
        }

        await Promise.all([
          prepare(index),
          new Promise((resolve) => setTimeout(resolve, playbackFrameMs)),
        ])

        if (isActive) {
          onValueDateChange?.(boundedDates[index])
        }
      }
    }

    // A date that cannot be loaded stops the playback on the last one that could.
    play()
      .catch(() => {})
      .finally(() => {
        if (isActive) {
          setIsPlaying(false)
        }
      })

    return () => {
      isActive = false
    }
  }, [boundedDates, isPlaying, onValueDateChange, playbackStep])

  useEffect(() => {
    if (!isDragging) {
      return
    }

    function updateValueFromClientX(clientX) {
      if (!trackRef.current || boundedDates.length === 0) {
        return
      }

      const bounds = trackRef.current.getBoundingClientRect()
      const nextRatio = clamp((clientX - bounds.left) / Math.max(bounds.width, 1), 0, 1)
      const nextIndex =
        boundedDates.length === 1
          ? 0
          : Math.round(nextRatio * (boundedDates.length - 1))

      onValueDateChange?.(boundedDates[nextIndex])
    }

    function handlePointerMove(event) {
      updateValueFromClientX(event.clientX)
    }

    function handlePointerUp() {
      setIsDragging(false)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    // A drag that turns into page scrolling ends with a cancel instead of an up.
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [boundedDates, isDragging, onValueDateChange])

  useEffect(() => {
    if (!isDragging) {
      return
    }

    setIsPlaying(false)
  }, [isDragging])

  function handlePlayToggle() {
    if (isPlaying) {
      setIsPlaying(false)
      return
    }

    if (boundedDates.length === 0) {
      return
    }

    // At the end of the range, play again from the start.
    if (!safeValueDate || safeValueDate === boundedDates[boundedDates.length - 1]) {
      playbackRef.current.valueDate = boundedDates[0]
      onValueDateChange?.(boundedDates[0])
    }

    setIsPlaying(true)
  }

  function handleTrackPointerDown(event) {
    if (boundedDates.length === 0 || !trackRef.current) {
      return
    }

    const bounds = trackRef.current.getBoundingClientRect()
    const nextRatio = clamp((event.clientX - bounds.left) / Math.max(bounds.width, 1), 0, 1)
    const nextIndex =
      boundedDates.length === 1 ? 0 : Math.round(nextRatio * (boundedDates.length - 1))

    setIsPlaying(false)
    onValueDateChange?.(boundedDates[nextIndex])
    setIsDragging(true)
  }

  function handleStartDateCommit() {
    const nextStartDate = resolveStartDateInput(dates, startDateInput, endDate)

    if (!nextStartDate) {
      setStartDateInput(startDate)
      return
    }

    setIsPlaying(false)
    onStartDateChange?.(nextStartDate)
  }

  function handleEndDateCommit() {
    const nextEndDate = resolveEndDateInput(dates, endDateInput, startDate)

    if (!nextEndDate) {
      setEndDateInput(endDate)
      return
    }

    setIsPlaying(false)
    onEndDateChange?.(nextEndDate)
  }

  return (
    <div
      className="timeline-bar relative flex w-full flex-col gap-3 rounded-[14px] bg-[var(--color-grey-bg)] px-3 py-3 sm:grid sm:grid-cols-[auto_132px_minmax(0,1fr)_132px] sm:items-center sm:gap-3 sm:px-4"
      style={{ zIndex: 1 }}
    >
      <div className="flex w-full items-center gap-3 sm:contents">
        <button
          type="button"
          onClick={handlePlayToggle}
          disabled={boundedDates.length === 0}
          className={`order-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] transition-colors duration-150 ${
            isPlaying
              ? 'bg-[var(--color-theme)]'
              : 'bg-[var(--color-cold-grey)] hover:bg-[var(--color-medium-grey)] active:bg-[var(--color-theme)]'
          } disabled:cursor-not-allowed disabled:bg-[var(--color-medium-grey)] sm:order-1`}
          aria-label={isPlaying ? 'Pause time progress' : 'Play time progress'}
        >
          <img
            src={isPlaying ? pauseIcon : playButtonIcon}
            alt=""
            className="h-[18px] w-[18px]"
          />
        </button>

        <div
          className="order-2 relative flex h-10 min-w-0 touch-pan-y flex-1 items-center overflow-visible sm:order-3"
          onPointerDown={handleTrackPointerDown}
        >
          <div
            ref={trackRef}
            className="absolute inset-y-0 overflow-visible"
            style={{ left: `${handleInset}px`, right: `${handleInset}px` }}
          >
            <div className="absolute left-0 right-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[var(--color-medium-grey)]" />
            <div
              className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[var(--color-theme)]"
              style={{ width: `${trackProgress * 100}%` }}
            />
            <div
              className="absolute inset-y-0 flex items-center"
              style={{
                left: `${trackProgress * 100}%`,
                transform:
                  isHandleHovered && !isDragging
                    ? 'translateX(-50%) scale(1.08)'
                    : 'translateX(-50%) scale(1)',
                filter:
                  isHandleHovered && !isDragging
                    ? 'drop-shadow(0 6px 12px rgba(0, 119, 159, 0.28))'
                    : 'none',
              }}
            >
              <button
                type="button"
                onPointerDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setIsDragging(true)
                }}
                onMouseEnter={() => setIsHandleHovered(true)}
                onMouseLeave={() => setIsHandleHovered(false)}
                onKeyDown={(event) => {
                  if (boundedDates.length === 0) {
                    return
                  }

                  if (event.key === 'ArrowLeft') {
                    event.preventDefault()
                    const nextIndex = Math.max(currentIndex - 1, 0)
                    onValueDateChange?.(boundedDates[nextIndex])
                  }

                  if (event.key === 'ArrowRight') {
                    event.preventDefault()
                    const nextIndex = Math.min(currentIndex + 1, boundedDates.length - 1)
                    onValueDateChange?.(boundedDates[nextIndex])
                  }
                }}
                className="flex h-10 w-10 items-center justify-center border-0 bg-transparent p-0 outline-none"
                aria-label={`Current timeline date ${safeValueDate || endDate}`}
              >
                <img src={virusIcon} alt="" className="block h-9 w-9" draggable="false" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="timeline-dates grid w-full grid-cols-2 gap-3 sm:contents">
        <div className="order-3 flex flex-col gap-1 sm:order-2 sm:block">
          <span className="ty-small shrink-0 text-dark-grey sm:hidden">From:</span>
          <label className="group flex h-10 w-full items-center justify-center rounded-[6px] border border-grey bg-white px-1 transition-colors duration-150 hover:bg-white focus-within:bg-white sm:w-[132px] sm:px-2 sm:shrink-0">
            <input
              type="text"
              inputMode="text"
              value={startDateInput}
              onChange={(event) => setStartDateInput(String(event.target.value ?? '').slice(0, 10))}
              onBlur={handleStartDateCommit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur()
                }
              }}
              className="ty-small w-full bg-transparent text-center text-black outline-none"
              aria-label="Timeline start date"
              placeholder="2020-01-01"
            />
          </label>
        </div>

        <div className="order-4 flex flex-col gap-1 sm:order-4 sm:block">
          <span className="ty-small shrink-0 text-dark-grey sm:hidden">To:</span>
          <label className="group flex h-10 w-full items-center justify-center rounded-[6px] border border-grey bg-white px-1 transition-colors duration-150 hover:bg-white focus-within:bg-white sm:w-[132px] sm:px-2 sm:shrink-0">
            <input
              type="text"
              inputMode="text"
              value={endDateInput}
              onChange={(event) => setEndDateInput(String(event.target.value ?? '').slice(0, 10))}
              onBlur={handleEndDateCommit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur()
                }
              }}
              className="ty-small w-full bg-transparent text-center text-black outline-none"
              aria-label="Timeline end date"
              placeholder="2023-03-09"
            />
          </label>
        </div>
      </div>
    </div>
  )
}
