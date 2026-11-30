import { useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const MOBILE_SHEET_MEDIA_QUERY = '(max-width: 767px)'

function subscribeMobileSheet(callback: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined
  }
  const mql = window.matchMedia(MOBILE_SHEET_MEDIA_QUERY)
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', callback)
    return () => mql.removeEventListener('change', callback)
  }
  mql.addListener(callback)
  return () => mql.removeListener(callback)
}

function getMobileSheetSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia(MOBILE_SHEET_MEDIA_QUERY).matches
}

export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null
  return createPortal(children, document.body)
}

export function MobileSheetPortal({ children }: { children: ReactNode }) {
  const isMobileSheet = useSyncExternalStore(
    subscribeMobileSheet,
    getMobileSheetSnapshot,
    () => false,
  )
  if (isMobileSheet) {
    return <Portal>{children}</Portal>
  }
  return <>{children}</>
}
