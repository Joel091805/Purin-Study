import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type RefCallback,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from 'react'

export interface UseSheetDragDismissOptions {
  isOpen: boolean
  onClose: () => void
}

export interface SheetGrabZoneProps {
  onTouchStart: (event: ReactTouchEvent<HTMLElement>) => void
  onTouchMove: (event: ReactTouchEvent<HTMLElement>) => void
  onTouchEnd: (event: ReactTouchEvent<HTMLElement>) => void
  onTouchCancel: (event: ReactTouchEvent<HTMLElement>) => void
}

export interface UseSheetDragDismissResult {
  sheetRef: RefObject<HTMLDivElement | null>
  backdropRef: RefCallback<HTMLElement>
  grabZoneProps: SheetGrabZoneProps
}

const DISMISS_DISTANCE_PX = 80
const DISMISS_VELOCITY_PX_PER_MS = 0.55
const MIN_FLICK_DISTANCE_PX = 16
const DISMISS_DURATION_MS = 200
const SPRING_BACK_DURATION_MS = 220
const MOBILE_SHEET_BREAKPOINT_PX = 768

function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false
  return window.innerWidth < MOBILE_SHEET_BREAKPOINT_PX
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface DragGestureState {
  active: boolean
  moved: boolean
  startY: number
  lastY: number
  lastTime: number
  deltaY: number
  velocity: number
}

/**
 * Header-only touch drag-to-dismiss hook for mobile bottom sheets (< 768px).
 * Attach `grabZoneProps` exclusively to the top header/grab-zone (never `.modal-body`)
 * so inner sheet scrolling remains 100% native momentum scrolling.
 */
export function useSheetDragDismiss({
  isOpen,
  onClose,
}: UseSheetDragDismissOptions): UseSheetDragDismissResult {
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const backdropElRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  const dismissTimerRef = useRef<number | null>(null)
  const resetTimerRef = useRef<number | null>(null)

  const gestureRef = useRef<DragGestureState>({
    active: false,
    moved: false,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    deltaY: 0,
    velocity: 0,
  })

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  const backdropRef = useCallback((node: HTMLElement | null) => {
    backdropElRef.current = node
  }, [])

  const clearPendingTimers = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current)
      dismissTimerRef.current = null
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }, [])

  const resetSheetStyles = useCallback(() => {
    const sheet = sheetRef.current
    if (sheet) {
      sheet.style.transform = ''
      sheet.style.transition = ''
      sheet.style.animation = ''
    }
    const backdrop = backdropElRef.current
    if (backdrop) {
      backdrop.style.opacity = ''
      backdrop.style.transition = ''
    }
  }, [])

  useEffect(() => {
    clearPendingTimers()
    gestureRef.current.active = false
    gestureRef.current.moved = false
    gestureRef.current.deltaY = 0
    gestureRef.current.velocity = 0
    resetSheetStyles()

    return () => {
      clearPendingTimers()
    }
  }, [clearPendingTimers, isOpen, resetSheetStyles])

  const onTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      if (!isOpen || !isMobileViewport() || event.touches.length !== 1) return

      // Keep interactive controls inside the header (e.g. Close button) tappable without interference
      const target = event.target as HTMLElement | null
      if (target?.closest('button, a, input, select, textarea')) {
        return
      }

      clearPendingTimers()
      const touch = event.touches[0]
      const now = performance.now()
      gestureRef.current = {
        active: true,
        moved: false,
        startY: touch.clientY,
        lastY: touch.clientY,
        lastTime: now,
        deltaY: 0,
        velocity: 0,
      }
    },
    [clearPendingTimers, isOpen],
  )

  const onTouchMove = useCallback((event: ReactTouchEvent<HTMLElement>) => {
    const gesture = gestureRef.current
    if (!gesture.active || event.touches.length !== 1) return

    const sheet = sheetRef.current
    if (!sheet) return

    const touch = event.touches[0]
    const now = performance.now()
    const rawDeltaY = touch.clientY - gesture.startY
    const dt = now - gesture.lastTime
    if (dt > 0) {
      gesture.velocity = (touch.clientY - gesture.lastY) / dt
    }
    gesture.lastY = touch.clientY
    gesture.lastTime = now

    const clampedY = Math.max(0, rawDeltaY)
    gesture.deltaY = clampedY

    if (clampedY > 0) {
      gesture.moved = true
      // Clear CSS open animation so inline translate3d takes immediate visual precedence
      sheet.style.animation = 'none'
      sheet.style.transition = 'none'
      sheet.style.transform = `translate3d(0, ${clampedY}px, 0)`

      const backdrop = backdropElRef.current
      if (backdrop) {
        const sheetHeight = Math.max(sheet.getBoundingClientRect().height, 240)
        const progress = Math.min(1, clampedY / sheetHeight)
        backdrop.style.transition = 'none'
        backdrop.style.opacity = String(Math.max(0.15, 1 - progress * 0.85))
      }
    } else if (gesture.moved) {
      sheet.style.animation = 'none'
      sheet.style.transition = 'none'
      sheet.style.transform = 'translate3d(0, 0, 0)'
      const backdrop = backdropElRef.current
      if (backdrop) {
        backdrop.style.transition = 'none'
        backdrop.style.opacity = '1'
      }
    }
  }, [])

  const finishDrag = useCallback(
    (allowDismiss: boolean) => {
      const gesture = gestureRef.current
      if (!gesture.active) return
      gesture.active = false

      if (!gesture.moved) {
        return
      }
      gesture.moved = false

      const sheet = sheetRef.current
      const backdrop = backdropElRef.current
      const reducedMotion = prefersReducedMotion()
      const shouldDismiss =
        allowDismiss &&
        (gesture.deltaY >= DISMISS_DISTANCE_PX ||
          (gesture.deltaY >= MIN_FLICK_DISTANCE_PX &&
            gesture.velocity >= DISMISS_VELOCITY_PX_PER_MS))

      if (shouldDismiss) {
        if (reducedMotion || !sheet) {
          resetSheetStyles()
          onCloseRef.current()
          return
        }

        sheet.style.animation = 'none'
        sheet.style.transition = `transform ${DISMISS_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
        sheet.style.transform = 'translate3d(0, 100%, 0)'
        if (backdrop) {
          backdrop.style.transition = `opacity ${DISMISS_DURATION_MS}ms ease`
          backdrop.style.opacity = '0'
        }

        dismissTimerRef.current = window.setTimeout(() => {
          dismissTimerRef.current = null
          onCloseRef.current()
        }, DISMISS_DURATION_MS)
        return
      }

      // Spring back cleanly to rest
      if (!sheet) {
        resetSheetStyles()
        return
      }

      if (reducedMotion) {
        resetSheetStyles()
        return
      }

      sheet.style.animation = 'none'
      sheet.style.transition = `transform ${SPRING_BACK_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
      sheet.style.transform = 'translate3d(0, 0, 0)'
      if (backdrop) {
        backdrop.style.transition = `opacity ${SPRING_BACK_DURATION_MS}ms ease`
        backdrop.style.opacity = '1'
      }

      resetTimerRef.current = window.setTimeout(() => {
        resetTimerRef.current = null
        if (sheetRef.current) {
          sheetRef.current.style.transition = ''
        }
        if (backdropElRef.current) {
          backdropElRef.current.style.opacity = ''
          backdropElRef.current.style.transition = ''
        }
      }, SPRING_BACK_DURATION_MS + 20)
    },
    [resetSheetStyles],
  )

  const onTouchEnd = useCallback(() => {
    finishDrag(true)
  }, [finishDrag])

  const onTouchCancel = useCallback(() => {
    finishDrag(false)
  }, [finishDrag])

  const grabZoneProps = useMemo<SheetGrabZoneProps>(
    () => ({
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    }),
    [onTouchCancel, onTouchEnd, onTouchMove, onTouchStart],
  )

  return { sheetRef, backdropRef, grabZoneProps }
}
