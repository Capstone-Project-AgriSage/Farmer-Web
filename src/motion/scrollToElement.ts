import type Lenis from 'lenis'

let lenis: Lenis | null = null

/** SmoothScroll registers its Lenis here, so code that scrolls on purpose goes through Lenis instead of fighting it. */
export function registerLenis(instance: Lenis | null) {
  lenis = instance
}

/** How far below the top of the window the element should end: its CSS scroll-margin-top (room for the header). */
export function scrollMarginOf(element: HTMLElement) {
  return parseFloat(getComputedStyle(element).scrollMarginTop) || 0
}

/**
 * Scrolls the page so the element's top sits just under the header. With Lenis running (full motion) the scroll goes
 * through it: a native scroll would be taken over by Lenis halfway and land elsewhere.
 */
export function scrollToElement(element: HTMLElement, { smooth }: { smooth: boolean }) {
  if (lenis) {
    // Lenis subtracts the element's scroll-margin-top itself: no offset here.
    lenis.scrollTo(element, { immediate: !smooth, force: true })
    return
  }
  const top = element.getBoundingClientRect().top + window.scrollY - scrollMarginOf(element)
  window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
}
