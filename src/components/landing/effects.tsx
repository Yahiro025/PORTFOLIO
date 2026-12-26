import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { CaptureState } from '@/lib/physics'

import { useEffect, useRef } from 'react'

import { addLoop } from '@/lib/frame'
import { CAPTURE, stepCapture } from '@/lib/physics'
import { finePointer, isLowPowerDevice, prefersReducedMotion, richMotion } from '@/lib/motion'

// Every click shifts the one accent body to the next colour; ink text stays legible on all three.
const ACCENTS = [
    { name: 'ember', base: '#ff5b2e', hot: '#ff7a52', muted: '#3b1a0f' },
    { name: 'blue', base: '#5b8cff', hot: '#7da3ff', muted: '#0f1d3b' },
    { name: 'amber', base: '#e0a82e', hot: '#ebbd55', muted: '#3b2a07' }
]

const INERTIA = 8
const REST_MS = 420

interface CachedRect {
    el: HTMLElement
    left: number
    right: number
    top: number
    bottom: number
    fixed: boolean
}

const distanceToBox = (box: CachedRect, scrollY: number, x: number, y: number): number => {
    const top = box.fixed ? box.top : box.top - scrollY
    const bottom = box.fixed ? box.bottom : box.bottom - scrollY
    const dx = Math.max(box.left - x, 0, x - box.right)
    const dy = Math.max(top - y, 0, y - bottom)

    return Math.hypot(dx, dy)
}

// A trailing cursor body on capable desktop pointers. Calls to action carry gravity.
const GravityCursor: FC = (): ReactNode => {
    const rootRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const root = rootRef.current
        if (!root || !finePointer() || prefersReducedMotion() || isLowPowerDevice()) return

        let targetX = 0
        let targetY = 0
        let x = 0
        let y = 0
        let scrollY = window.scrollY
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
        let resizeTimer = 0
        let releaseStartedAt = 0
        let lastStepAt = 0
        let live = false
        let resting = false
        let left = false
        let stop: (() => void) | null = null
        let capture: CaptureState = { captured: false, releaseMs: 0 }

        const wells = Array.from(document.querySelectorAll<HTMLElement>('[data-gravity-well]'))
        const seqFlood = document.querySelector<HTMLElement>('.seq-flood')
        const seqDisc = document.querySelector<HTMLElement>('.seq-disc')
        const seqStage = document.querySelector<HTMLElement>('.seq-stage')
        let wellBounds: CachedRect[] = []
        let accentBounds: CachedRect[] = []
        let viewportHeight = window.innerHeight

        // Document-relative bounds refresh only on mount/resize, never during scrolling.
        const refreshBounds = () => {
            viewportWidth = window.innerWidth
            viewportHeight = window.innerHeight
            scrollY = window.scrollY
            wellBounds = []
            for (const node of wells) {
                const rect = node.getBoundingClientRect()
                if (rect.width === 0 || rect.height === 0) continue
                const fixed = node.closest('header') !== null
                wellBounds.push({
                    el: node,
                    left: rect.left,
                    right: rect.right,
                    top: fixed ? rect.top : rect.top + scrollY,
                    bottom: fixed ? rect.bottom : rect.bottom + scrollY,
                    fixed
                })
            }
            accentBounds = []
            for (const node of document.querySelectorAll<HTMLElement>('[data-cursor-invert], .bg-ember, .cn-center')) {
                if (node.closest('header')) continue
                const rect = node.getBoundingClientRect()
                if (rect.width === 0 || rect.height === 0) continue
                accentBounds.push({
                    el: node,
                    left: rect.left,
                    right: rect.right,
                    top: rect.top + scrollY,
                    bottom: rect.bottom + scrollY,
                    fixed: false
                })
            }
            geometryDirty = false
        }

        const isOverAccentStage = (): boolean => {
            if (!seqStage || seqStage.style.visibility === 'hidden') return false
            if (seqFlood && seqFlood.style.visibility !== 'hidden') {
                const rect = seqFlood.getBoundingClientRect()
                if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                    const clip = seqFlood.style.clipPath
                    if (!clip || clip === 'none') return true
                    const match = clip.match(/circle\(([\d.]+)px/)
                    if (match) {
                        const r = Number(match[1])
                        return Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2)) <= r
                    }
                    return true
                }
            }
            if (seqDisc && seqDisc.style.visibility === 'visible' && seqStage.dataset.tone !== 'bone') {
                const match = seqDisc.style.transform.match(/scale\(([\d.]+)\)/)
                const r = match ? 78 * Number(match[1]) : 78
                return Math.hypot(x - viewportWidth / 2, y - viewportHeight / 2) <= r
            }
            return false
        }

        const job: FrameJob = {
            read: () => {
                if (geometryDirty) refreshBounds()
                scrollY = window.scrollY
                nearest = null
                nearestDistance = Infinity
                currentDistance = Infinity
                // The header's call to action is hidden inside the contact section.
                const atContact = document.documentElement.dataset.section === 'contact'
                for (const box of wellBounds) {
                    if (box.fixed && atContact) continue
                    const distance = distanceToBox(box, scrollY, targetX, targetY)
                    if (distance < nearestDistance) {
                        nearest = box.el
                        nearestDistance = distance
                    }
                    if (box.el === well) currentDistance = distance
                }
                const headerTone = document.documentElement.dataset.headerTone
                onAccent = (headerTone === 'ember' && y < 76)
                    || isOverAccentStage()
                    || accentBounds.some(box => {
                        const top = box.top - scrollY
                        const bottom = box.bottom - scrollY
                        return x >= box.left && x <= box.right && y >= top && y <= bottom
                    })
            },
            write: () => {
                const now = performance.now()
                const dt = lastStepAt ? Math.min(0.05, (now - lastStepAt) / 1000) : 1 / 60
                lastStepAt = now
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

                const settled = well ? wellBounds.find(box => box.el === well) : undefined
                const tx = settled ? (settled.left + settled.right) / 2 : targetX
                const ty = settled ? (settled.fixed ? settled.bottom : settled.bottom - scrollY) + 16 : targetY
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
            if (!known || !live) return
            wake()
        }

        const onResize = () => {
            window.clearTimeout(resizeTimer)
            resizeTimer = window.setTimeout(() => {
                geometryDirty = true
                if (known) wake()
            }, 150)
        }

        window.addEventListener('pointermove', onMove, { passive: true })
        window.addEventListener('pointerdown', onDown, { passive: true })
        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onResize, { passive: true })
        document.documentElement.addEventListener('pointerleave', onLeave)

        return () => {
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerdown', onDown)
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onResize)
            document.documentElement.removeEventListener('pointerleave', onLeave)
            window.clearTimeout(releaseTimer)
            window.clearTimeout(restTimer)
            window.clearTimeout(resizeTimer)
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
        const onClick = (event: MouseEvent) => {
            if (event.button !== 0) return
            accent = (accent + 1) % ACCENTS.length
            const next = ACCENTS[accent]
            root.dataset.accent = next.name
            root.style.setProperty('--ember', next.base)
            root.style.setProperty('--ember-hot', next.hot)
            root.style.setProperty('--muted-on-ember', next.muted)
        }
        document.addEventListener('click', onClick)

        // Skipped sections only estimate their height, which would leave an in-page jump short of its target.
        // They lay out for real while the page travels.
        let jumpTimer = 0
        const endJump = () => {
            window.clearTimeout(jumpTimer)
            root.classList.remove('is-jumping')
        }
        const onJump = (event: MouseEvent) => {
            if (!(event.target instanceof Element) || !event.target.closest('a[href^="#"]')) return
            root.classList.add('is-jumping')
            window.clearTimeout(jumpTimer)
            jumpTimer = window.setTimeout(endJump, 4000)
        }
        document.addEventListener('click', onJump, true)
        document.addEventListener('scrollend', endJump)

        // Adaptive downgrade: if a device still hits sustained severe long tasks after intro settles,
        // switch CSS animations off automatically without probing WebGL synchronously at startup.
        let perfObserver: PerformanceObserver | null = null
        if (!lowPower && !reduced && typeof PerformanceObserver !== 'undefined') {
            let slowStreak = 0
            const armedAt = performance.now() + 3500
            try {
                perfObserver = new PerformanceObserver(list => {
                    for (const entry of list.getEntries()) {
                        if (entry.startTime < armedAt) continue
                        if (entry.duration >= 300) {
                            slowStreak += 1
                            if (slowStreak >= 8) {
                                root.classList.add('low-power')
                                perfObserver?.disconnect()
                                perfObserver = null
                                break
                            }
                        }
                    }
                })
                perfObserver.observe({ type: 'longtask' })
            } catch {
                perfObserver = null
            }
        }

        return () => {
            document.removeEventListener('click', onClick)
            document.removeEventListener('click', onJump, true)
            document.removeEventListener('scrollend', endJump)
            endJump()
            perfObserver?.disconnect()
        }
    }, [])

    return <GravityCursor />
}
