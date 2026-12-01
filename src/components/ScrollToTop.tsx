import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/** A new page starts at the top, unless its URL names a place on it (#hash): that page scrolls there (useScrollToHash). */
export default function ScrollToTop() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) return
    window.scrollTo(0, 0)
  }, [pathname, hash])

  return null
}
