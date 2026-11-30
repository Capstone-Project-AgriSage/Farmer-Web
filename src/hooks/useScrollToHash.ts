import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useMotionPolicy } from '../motion/useMotionPolicy'
import { scrollMarginOf, scrollToElement } from '../motion/scrollToElement'

const WAIT_FOR_TARGET_MS = 10_000
const SETTLE_CHECKS_MS = [300, 800, 1500, 2500]

/**
 * Scrolls to the element named by the URL's #hash (e.g. /chinh-sach#dieu-khoan, /#tai-ung-dung). ScrollToTop leaves a
 * URL with a hash alone, so a page with anchors calls this; give the target scroll-margin for the header.
 *
 * Opening the page: the target may appear late (lazy page, slow network), so it is waited for up to 10 s. The page lands
 * on it at once, then is put back on it while images and data above it still change the layout, unless the visitor
 * has started scrolling. A later link to a place on the same page (footer) glides there, unless reduced motion is asked.
 */
export function useScrollToHash() {
  const { hash, key } = useLocation()
  // A scroll the visitor asked for may glide; only prefers-reduced-motion jumps.
  const smooth = useMotionPolicy() !== 'none'
  const landed = useRef(false)

  useEffect(() => {
    if (!hash) return
    const id = decodeURIComponent(hash.slice(1))
    const glide = landed.current && smooth
    const started = Date.now()
    const timers: number[] = []
    let stopped = false
    const stop = () => {
      stopped = true
    }
    const userInput = ['wheel', 'touchstart', 'keydown'] as const
    userInput.forEach((name) => window.addEventListener(name, stop, { passive: true }))

    const land = () => {
      if (stopped) return
      const target = document.getElementById(id)
      if (!target) {
        if (Date.now() - started < WAIT_FOR_TARGET_MS) timers.push(window.setTimeout(land, 100))
        return
      }
      scrollToElement(target, { smooth: glide })
      landed.current = true
      if (glide) return
      for (const delay of SETTLE_CHECKS_MS) {
        timers.push(
          window.setTimeout(() => {
            if (stopped) return
            if (Math.abs(target.getBoundingClientRect().top - scrollMarginOf(target)) > 8) scrollToElement(target, { smooth: false })
          }, delay),
        )
      }
    }
    land()

    return () => {
      stopped = true
      timers.forEach((timer) => window.clearTimeout(timer))
      userInput.forEach((name) => window.removeEventListener(name, stop))
    }
  }, [hash, key, smooth])
}
