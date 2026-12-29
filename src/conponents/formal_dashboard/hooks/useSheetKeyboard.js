import { useEffect, useRef } from 'react'

// Keeps a panel fixed to the bottom of the screen above the on-screen keyboard, and lower while typing so the chart
// stays in view.
export function useSheetKeyboard(isActive, onShowChart) {
  const ref = useRef(null)
  const onShowChartRef = useRef(onShowChart)

  useEffect(() => {
    onShowChartRef.current = onShowChart
  })

  useEffect(() => {
    const viewport = window.visualViewport
    const element = ref.current

    if (!isActive || !viewport || !element) {
      return undefined
    }

    let wasTyping = false
    let settleTimer = 0

    const update = () => {
      const covered = document.documentElement.clientHeight - viewport.height
      const isTyping = viewport.scale < 1.05 && covered > 120

      element.toggleAttribute('data-typing', isTyping)
      element.style.setProperty('--sheet-bottom', isTyping ? `${Math.max(0, covered - viewport.offsetTop)}px` : '0px')
      element.style.setProperty('--sheet-height', isTyping ? `${viewport.height * 0.52}px` : '52dvh')

      // iOS scrolls the page when the keyboard opens and leaves it there, which pushes the chart away.
      if (isTyping !== wasTyping) {
        wasTyping = isTyping
        window.clearTimeout(settleTimer)
        settleTimer = window.setTimeout(() => onShowChartRef.current?.(), 120)
      }
    }

    // Choosing something puts the keyboard away, so the whole chart shows the result.
    const hideKeyboard = (event) => {
      if (event.target.closest('button') && document.activeElement?.matches('input')) {
        document.activeElement.blur()
      }
    }

    // Turning the phone moves the chart, so it is brought back beside the panel.
    const orientation = window.matchMedia('(orientation: landscape)')
    const handleTurn = () => {
      window.clearTimeout(settleTimer)
      settleTimer = window.setTimeout(() => onShowChartRef.current?.(), 400)
    }

    update()
    orientation.addEventListener('change', handleTurn)
    element.addEventListener('click', hideKeyboard)
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)

    return () => {
      window.clearTimeout(settleTimer)
      orientation.removeEventListener('change', handleTurn)
      element.removeEventListener('click', hideKeyboard)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [isActive])

  return ref
}
