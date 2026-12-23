import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { CaptureState } from '@/lib/physics'

import { useEffect, useRef } from 'react'

import { addLoop, setBeforeFrame, wakeFrame } from '@/lib/frame'
import { CAPTURE, advanceVirtualClock, createVirtualClock, stepCapture } from '@/lib/physics'
import { finePointer, isLowPowerDevice, prefersReducedMotion, richMotion } from '@/lib/motion'

// Every click shifts the one accent body to the next colour; ink text stays legible on all three.
const ACCENTS = [
    { base: '#ff5b2e', hot: '#ff7a52', muted: '#3b1a0f' },
    { base: '#5b8cff', hot: '#7da3ff', muted: '#0f1d3b' },
    { base: '#e0a82e', hot: '#ebbd55', muted: '#3b2a07' }
]

const INERTIA = 8
const REST_MS = 420

const distanceToRect = (rect: DOMRect, x: number, y: number) => {
    const dx = Math.max(rect.left - x, 0, x - rect.right)
    const dy = Math.max(rect.top - y, 0, y - rect.bottom)

    return Math.hypot(dx, dy)
}

interface AccentBounds {
    rect: DOMRect
    clip: { cx: number; cy: number; radius: number } | null
}

// A trailing cursor body. Calls to action carry gravity: come close and the cursor is captured.
const GravityCursor: FC = (): ReactNode => {
    const rootRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const root = rootRef.current
        if (!root || !finePointer() || prefersReducedMotion() || isLowPowerDevice()) return

        let targetX = 0
        let targetY = 0
        let x = 0
        let y = 0
        let known = false
        let well: HTMLElement | null = null
        let nearest: HTMLElement | null = null
        let nearestDistance = Infinity
        let currentDistance = Infinity
        let onAccent = false
        let viewportWidth = window.innerWidth
        let geometryDirty = true
        let restDirty = false
        let restDue = false
        let restTimer = 0
        let releaseTimer = 0
        let releaseStartedAt = 0
        let lastStepAt = 0
        let live = false
        let resting = false
        let left = false
        let stop: (() => void) | null = null
        let capture: CaptureState = { captured: false, releaseMs: 0 }

        // Wells are static nodes; accent membership changes as stages toggle tone classes.
        // Cache viewport bounds and rebuild them only in scheduler reads after scroll/resize.
        const wells = Array.from(document.querySelectorAll<HTMLElement>('[data-gravity-well]'))
        let wellBounds: { el: HTMLElement; rect: DOMRect }[] = []
        let accentBounds: AccentBounds[] = []

        const isVisible = (style: CSSStyleDeclaration): boolean =>
            style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse'

        const refreshBounds = () => {
            viewportWidth = window.innerWidth
            wellBounds = []
            for (const node of wells) {
                // offsetParent is null for fixed targets, so test computed visibility plus size.
                if (!isVisible(getComputedStyle(node))) continue
                const rect = node.getBoundingClientRect()
                if (rect.width === 0) continue
                wellBounds.push({ el: node, rect })
            }
            // Re-query membership every refresh: a stage may add or remove tone-ember or hide.
            accentBounds = []
            for (const node of document.querySelectorAll<HTMLElement>('.tone-ember, [data-cursor-invert]')) {
                const style = getComputedStyle(node)
                if (!isVisible(style)) continue
                const clipPath = style.clipPath
                const rect = node.getBoundingClientRect()
                if (rect.width === 0 || rect.height === 0) continue
                // Parse only the exact px circle at the box centre. Unsupported clips and
                // circles already covering the box keep the conservative rect behaviour.
                const circle = /^circle\(\s*([0-9]*\.?[0-9]+)px\s+at\s+50%\s+50%\s*\)$/.exec(clipPath)
                const radius = circle ? Number(circle[1]) : Number.NaN
                const clip = Number.isFinite(radius) && radius < Math.hypot(rect.width, rect.height) / 2
                    ? { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, radius }
                    : null
                accentBounds.push({ rect, clip })
            }
            geometryDirty = false
        }

        const job: FrameJob = {
            read: () => {
                if (geometryDirty) refreshBounds()
                nearest = null
                nearestDistance = Infinity
                currentDistance = Infinity
                for (const bounds of wellBounds) {
                    const distance = distanceToRect(bounds.rect, targetX, targetY)
                    if (distance < nearestDistance) {
                        nearest = bounds.el
                        nearestDistance = distance
                    }
                    if (bounds.el === well) currentDistance = distance
                }
                // Point-in-rect plus the flood disc when the target is circle-clipped.
                onAccent = accentBounds.some(bounds => {
                    const { rect, clip } = bounds
                    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return false
                    if (!clip) return true
                    const dx = x - clip.cx
                    const dy = y - clip.cy

                    return dx * dx + dy * dy <= clip.radius * clip.radius
                })
            },
            write: () => {
                const now = performance.now()
                const dt = lastStepAt ? Math.min(0.05, (now - lastStepAt) / 1000) : 1 / 60
                lastStepAt = now
                // The hold is wall-clock. Anchor it when release starts so idle time before
                // the pointer left cannot count, and pass residual elapsed time so one timer
                // wake finishes it without a continuous RAF.
                const pendingRelease = capture.captured
                    && currentDistance > CAPTURE.releasePx
                    && !(nearest && nearestDistance <= CAPTURE.capturePx)
                if (pendingRelease) {
                    if (!releaseStartedAt) releaseStartedAt = now
                } else {
                    releaseStartedAt = 0
                }
                const releaseDt = releaseStartedAt
                    ? Math.max(0, now - releaseStartedAt - capture.releaseMs)
                    : 0
                capture = stepCapture(capture, nearest !== null, nearestDistance, currentDistance, releaseDt)
                if (capture.captured && nearest && nearestDistance <= CAPTURE.capturePx) well = nearest
                else if (!capture.captured) well = null
                if (!capture.captured) releaseStartedAt = 0

                if (releaseStartedAt) {
                    window.clearTimeout(releaseTimer)
                    releaseTimer = window.setTimeout(() => {
                        releaseTimer = 0
                        wake()
                    }, Math.max(1, CAPTURE.holdMs - (now - releaseStartedAt)))
                } else if (releaseTimer) {
                    window.clearTimeout(releaseTimer)
                    releaseTimer = 0
                }

                // Rest follows capture, so `well` is the body the cursor just settled on.
                if (restDirty) {
                    restDirty = false
                    window.clearTimeout(restTimer)
                    restTimer = 0
                    resting = false
                    if (!well) {
                        restTimer = window.setTimeout(() => {
                            restTimer = 0
                            restDue = true
                            wake()
                        }, REST_MS)
                    }
                }
                if (restDue) {
                    restDue = false
                    resting = true
                    left = targetX > viewportWidth - 220
                }

                const settled = well
                    ? wellBounds.find(bounds => bounds.el === well)
                    : undefined
                const tx = settled ? settled.rect.left + settled.rect.width / 2 : targetX
                const ty = settled ? settled.rect.bottom + 16 : targetY
                const dx = tx - x
                const dy = ty - y
                const k = Math.min(1, dt * INERTIA)
                x += dx * k
                y += dy * k
                root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
                root.classList.toggle('is-live', live)
                root.classList.toggle('is-resting', resting)
                root.classList.toggle('is-left', left)
                root.classList.toggle('is-captured', capture.captured)
                root.classList.toggle('is-on-accent', onAccent)
                if (Math.abs(dx) <= 0.3 && Math.abs(dy) <= 0.3) {
                    stop?.()
                    stop = null
                    lastStepAt = 0
                }
            }
        }

        const wake = () => {
            if (stop) return
            lastStepAt = 0
            stop = addLoop(job)
        }

        const onMove = (event: PointerEvent) => {
            if (event.pointerType === 'touch') return
            targetX = event.clientX
            targetY = event.clientY
            if (!known) {
                known = true
                x = targetX
                y = targetY
            }
            live = true
            restDirty = true
            wake()
        }

        const onDown = () => {
            resting = false
            wake()
        }

        const onLeave = () => {
            live = false
            resting = false
            wake()
        }

        const onScroll = () => {
            if (!known) return
            geometryDirty = true
            wake()
        }

        const onResize = () => {
            geometryDirty = true
            wake()
        }

        window.addEventListener('pointermove', onMove, { passive: true })
        window.addEventListener('pointerdown', onDown, { passive: true })
        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onResize)
        document.documentElement.addEventListener('pointerleave', onLeave)

        // Accordion and document-height changes resize main without a window resize.
        const main = document.getElementById('main')
        let observer: ResizeObserver | null = null
        if (main) {
            observer = new ResizeObserver(onResize)
            observer.observe(main)
        }

        return () => {
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerdown', onDown)
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onResize)
            document.documentElement.removeEventListener('pointerleave', onLeave)
            observer?.disconnect()
            window.clearTimeout(releaseTimer)
            window.clearTimeout(restTimer)
            stop?.()
        }
    }, [])

    return (
        <div ref={rootRef} aria-hidden className='gravity-cursor'>
            <span className='gravity-cursor-dot' />
            <span className='gravity-cursor-arrow'>
                <svg viewBox='0 0 24 24' className='arrow-left'><path d='M15 5 8 12l7 7' /></svg>
                <svg viewBox='0 0 24 24' className='arrow-right'><path d='m9 5 7 7-7 7' /></svg>
            </span>
            <span className='gravity-cursor-text'>click to pull</span>
        </div>
    )
}

export const Effects: FC = (): ReactNode => {
    useEffect(() => {
        const root = document.documentElement
        const reduced = prefersReducedMotion()
        const lowPower = isLowPowerDevice()

        root.classList.toggle('low-power', lowPower)
        root.classList.toggle('js-motion', !reduced && !lowPower)
        root.classList.toggle('rich-motion', richMotion())

        let accent = 0
        // The frame loop idles once Lenis settles; input has to wake it again.
        let wakeSmooth = (): void => {}
        const onClick = (event: MouseEvent) => {
            if (event.button !== 0) return
            wakeSmooth()
            accent = (accent + 1) % ACCENTS.length
            const next = ACCENTS[accent]
            root.style.setProperty('--ember', next.base)
            root.style.setProperty('--ember-hot', next.hot)
            root.style.setProperty('--muted-on-ember', next.muted)
        }
        document.addEventListener('click', onClick)

        let disposed = false
        let smoothGeneration = 0
        let smoothState: 'off' | 'loading' | 'on' = 'off'
        let disposeSmooth: (() => void) | null = null

        const stopSmooth = () => {
            smoothState = 'off'
            smoothGeneration += 1
            wakeSmooth = () => {}
            disposeSmooth?.()
            disposeSmooth = null
        }

        const startSmooth = () => {
            smoothState = 'loading'
            const generation = ++smoothGeneration
            void import('lenis')
                .then(({ default: Lenis }) => {
                    if (disposed || generation !== smoothGeneration) return
                    smoothState = 'on'
                    const lenis = new Lenis({
                        duration: 1.35,
                        wheelMultiplier: 0.65,
                        smoothWheel: true,
                        syncTouch: false,
                        anchors: true,
                        autoRaf: false,
                        prevent: node => node.hasAttribute('data-lenis-prevent')
                    })
                    // Two extra frames let the last easing step land before the loop goes idle.
                    let settleFrames = 0
                    // Lenis eases by the gap since the last timestamp it saw. The virtual clock
                    // clamps only the first delta after idle, so later real deltas stay 1x.
                    const clock = createVirtualClock()
                    setBeforeFrame(time => {
                        advanceVirtualClock(clock, time)
                        lenis.raf(clock.clock)
                        // Only smooth scrolling needs frames: Lenis drives native scrolling from
                        // events and would otherwise keep RAF alive through its 400ms timeout.
                        if (lenis.isScrolling === 'smooth') {
                            settleFrames = 2

                            return true
                        }
                        if (settleFrames > 0) {
                            settleFrames -= 1

                            return true
                        }

                        return false
                    })
                    const wake = () => {
                        settleFrames = 2
                        wakeFrame()
                    }
                    wakeSmooth = wake
                    window.addEventListener('wheel', wake, { passive: true })
                    window.addEventListener('touchstart', wake, { passive: true })
                    window.addEventListener('touchmove', wake, { passive: true })
                    window.addEventListener('keydown', wake, { passive: true })
                    disposeSmooth = () => {
                        window.removeEventListener('wheel', wake)
                        window.removeEventListener('touchstart', wake)
                        window.removeEventListener('touchmove', wake)
                        window.removeEventListener('keydown', wake)
                        setBeforeFrame(null)
                        lenis.destroy()
                    }
                })
                .catch(() => {
                    if (generation === smoothGeneration) smoothState = 'off'
                })
        }

        const syncSmooth = () => {
            if (richMotion()) {
                if (smoothState === 'off') startSmooth()
            } else if (smoothState !== 'off') {
                stopSmooth()
            }
        }

        const fineQuery = window.matchMedia('(hover: hover) and (pointer: fine)')
        const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

        syncSmooth()
        window.addEventListener('resize', syncSmooth)
        fineQuery.addEventListener('change', syncSmooth)
        reducedQuery.addEventListener('change', syncSmooth)

        return () => {
            disposed = true
            smoothGeneration += 1
            document.removeEventListener('click', onClick)
            window.removeEventListener('resize', syncSmooth)
            fineQuery.removeEventListener('change', syncSmooth)
            reducedQuery.removeEventListener('change', syncSmooth)
            disposeSmooth?.()
        }
    }, [])

    return <GravityCursor />
}
