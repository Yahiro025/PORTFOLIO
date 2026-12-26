import type { FrameJob } from '@/lib/frame'
import type { FocusEvent as FocusAction, FocusState } from '@/lib/physics'
import type { InfiniteMenuHandle } from '@/components/landing/infinite-menu'
import type { OrbitCard } from '@/types'

import { requestFrame } from '@/lib/frame'
import {
    clamp01,
    easeInOutCubic,
    easeOutCubic,
    pinProgress,
    prefersReducedMotion
} from '@/lib/motion'
import {
    FLOOD_MASK,
    floodCollapse,
    floodProgress,
    floodRadius,
    floodRgb,
    focusReducer,
    hexToRgb,
    initialFocusState
} from '@/lib/physics'

import { ORBIT_CARDS } from '@/constants/client'
import { tileCrop } from '@/lib/orbit-items'

interface Box {
    left: number
    top: number
    width: number
    height: number
}

export interface OrbitStageElements {
    wrap: HTMLDivElement
    stage: HTMLDivElement
    flood: HTMLElement
    disc: HTMLDivElement
    manifest: HTMLDivElement
    ringField: HTMLDivElement
    ringEl: HTMLDivElement
    ringSpin: HTMLDivElement
    layer: HTMLDivElement
    hint: HTMLDivElement
    getMenu: () => InfiniteMenuHandle | null
    getOverlay: () => HTMLDivElement | null
    getSlideCount: () => number
    setFocused: (card: OrbitCard | null) => void
    stepSlide: (delta: number) => void
    registerFloodJob: (job: FrameJob) => void
    registerControls: (controls: {
        openFocus: (index: number) => void
        closeFocus: () => void
        placeFocus: () => void
        // The sphere mounts later than the stage, so it asks for the current scroll state once it is ready.
        sync: () => void
    }) => void
}

// Scroll choreography, as fractions of the pinned wrapper's travel.
const TEXT_GROW_START = 0.15
const TEXT_GROW_MAX = 11
const TEXT_TILT = 24
// The accent disc lands with its label, then shrinks away and hands the centre to the front tile.
const DISC_HOLD = 0.012
const DISC_LEAVE = 0.07
// Leaving: the sphere swells, then falls into the centre as the disc returns for the big bang.
const BUMP_END = 0.2
const BUMP = 0.18
const SUCK_END = 0.74
const DISC_RETURN = 0.45

const FOCUS_FILL = 0.62

export const mountOrbitStage = (els: OrbitStageElements): (() => void) => {
    const {
        wrap,
        stage,
        flood,
        disc,
        manifest,
        ringField,
        ringEl,
        ringSpin,
        layer,
        hint
    } = els

    const root = document.documentElement
    const rows = Array.from(manifest.querySelectorAll<HTMLElement>('[data-row]'))
    let rowOffsets = rows.map(() => 0)
    const measureRows = () => {
        if (!rows.length) return
        const boxes = rows.map(row => ({ top: row.offsetTop, bottom: row.offsetTop + row.offsetHeight }))
        const top = Math.min(...boxes.map(box => box.top))
        const bottom = Math.max(...boxes.map(box => box.bottom))
        const center = (top + bottom) / 2
        rowOffsets = boxes.map(box => (box.top + box.bottom) / 2 - center)
    }

    let vw = window.innerWidth
    let vh = window.innerHeight

    let focus: FocusState = initialFocusState
    let pending: { box: Box; from: Box | null } | null = null
    let placed: Box | null = null
    let overlayAnim: Animation | null = null
    let closeCancel: (() => void) | null = null
    let liveBox: Box | null = null

    const targetBox = (index: number): Box => {
        const card = ORBIT_CARDS[index]
        const aspect = card ? card.width / card.height : 1
        let h = vh * FOCUS_FILL
        let w = h * aspect
        if (w > vw * 0.8) {
            w = vw * 0.8
            h = w / aspect
        }

        return { left: (vw - w) / 2, top: (vh - h) / 2 - vh * 0.06, width: w, height: h }
    }
    // The front tile shows a square crop, so the preview starts as the whole screenshot lined up behind that crop.
    const cardBox = (index: number): Box | null => {
        const tile = els.getMenu()?.tileBox(index)
        const card = ORBIT_CARDS[index]
        if (!tile || !card || !(tile.size > 0)) return null
        const aspect = card.width / card.height
        const width = aspect > 1 ? tile.size * aspect : tile.size
        const height = aspect > 1 ? tile.size : tile.size / aspect

        return { left: tile.left - (width - tile.size) * tileCrop(card), top: tile.top, width, height }
    }
    const dispatchFocus = (event: FocusAction) => {
        focus = focusReducer(focus, event)
        if (focus.phase === 'closed') {
            els.setFocused(null)
            syncMenu()
        }
    }
    const applyBox = (box: Box) => {
        const overlay = els.getOverlay()
        if (!overlay) return
        overlay.style.left = `${box.left}px`
        overlay.style.top = `${box.top}px`
        overlay.style.width = `${box.width}px`
        overlay.style.height = `${box.height}px`
        placed = box
    }
    const placeOverlay = () => {
        const overlay = els.getOverlay()
        if (!overlay || !pending) return
        const { box, from } = pending
        pending = null
        applyBox(box)
        overlayAnim?.cancel()
        overlayAnim = null
        const session = focus.session
        if (!from || from.width <= 0 || from.height <= 0 || box.width <= 0 || box.height <= 0 || prefersReducedMotion()) {
            dispatchFocus({ type: 'finish', session })

            return
        }
        const anim = overlay.animate([
            { transform: `translate(${from.left - box.left}px, ${from.top - box.top}px) scale(${from.width / box.width}, ${from.height / box.height})` },
            { transform: 'none' }
        ], { duration: 600, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
        overlayAnim = anim
        anim.onfinish = () => {
            if (overlayAnim !== anim) return
            overlayAnim = null
            if (focus.phase === 'closing') return
            dispatchFocus({ type: 'finish', session })
        }
    }
    const openFocus = (index: number) => {
        const card = ORBIT_CARDS[index]
        if (!card) return
        const from = cardBox(index)
        closeCancel?.()
        closeCancel = null
        overlayAnim?.cancel()
        overlayAnim = null
        dispatchFocus({ type: 'open', index })
        els.setFocused(card)
        pending = { box: targetBox(index), from }
        placeOverlay()
        syncMenu()
    }
    const startClose = (index: number, from: Box | null, session: number) => {
        overlayAnim?.cancel()
        overlayAnim = null
        const target = cardBox(index)
        const base = placed ?? targetBox(index)
        const overlay = els.getOverlay()
        if (!overlay || !target || !from || target.width <= 0 || target.height <= 0 || from.width <= 0 || from.height <= 0 || base.width <= 0 || base.height <= 0 || prefersReducedMotion()) {
            dispatchFocus({ type: 'finish', session })

            return
        }
        const anim = overlay.animate([
            {
                transform: `translate(${from.left - base.left}px, ${from.top - base.top}px) scale(${from.width / base.width}, ${from.height / base.height})`,
                opacity: 1
            },
            {
                transform: `translate(${target.left - base.left}px, ${target.top - base.top}px) scale(${target.width / base.width}, ${target.height / base.height})`,
                opacity: 0.6
            }
        ], { duration: 520, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' })
        overlayAnim = anim
        anim.onfinish = () => {
            if (overlayAnim !== anim) return
            overlayAnim = null
            dispatchFocus({ type: 'finish', session })
        }
    }
    const closeFocus = () => {
        const index = focus.index
        if (index === null || focus.phase === 'closing') return
        const session = focus.session
        const base = placed
        pending = null
        dispatchFocus({ type: 'close' })
        closeCancel?.()
        closeCancel = null
        if (overlayAnim && els.getOverlay()) {
            closeCancel = requestFrame({
                read: () => {
                    const overlay = els.getOverlay()
                    if (!overlay) {
                        liveBox = null
                        return
                    }
                    const r = overlay.getBoundingClientRect()
                    liveBox = { left: r.left, top: r.top, width: r.width, height: r.height }
                },
                write: () => {
                    closeCancel = null
                    if (focus.phase !== 'closing' || focus.session !== session) return
                    startClose(index, liveBox, session)
                }
            })

            return
        }
        startClose(index, base, session)
    }
    const repositionFocus = () => {
        if (focus.index === null || focus.phase === 'closing') return
        const box = targetBox(focus.index)
        if (pending) {
            pending = { box, from: null }
            return
        }
        const overlay = els.getOverlay()
        if (!overlay) return
        closeCancel?.()
        closeCancel = null
        overlayAnim?.cancel()
        overlayAnim = null
        applyBox(box)
        dispatchFocus({ type: 'finish', session: focus.session })
    }

    let raw = 0
    let active = false
    let interactive = false
    let rect: DOMRect | null = null
    let accentRgb: [number, number, number] = [255, 91, 46]
    let accentDirty = true
    let wasFar = false
    let wasClosed = false
    let lastDiscBg = ''
    let lastClip = ''
    let lastHint = ''
    let lastStageOp = ''
    let lastStageVis = ''
    let rowsDirty = true
    let preserveFocus = false

    const refreshAccent = () => {
        accentRgb = hexToRgb(root.style.getPropertyValue('--ember') || getComputedStyle(root).getPropertyValue('--ember'))
    }

    // The sphere renders only while it is on show and no preview covers it.
    const syncMenu = () => {
        const menu = els.getMenu()
        if (!menu) return
        const col = floodCollapse(raw)
        let scale = 1
        if (col > 0) {
            scale = col < BUMP_END
                ? 1 + BUMP * Math.sin((col / BUMP_END) * Math.PI / 2)
                : (1 + BUMP) * Math.pow(1 - clamp01((col - BUMP_END) / (SUCK_END - BUMP_END)), 3)
        }
        menu.setScale(Number(scale.toFixed(4)))
        menu.setRunning(active && focus.index === null)
    }

    const writeFlood = (keepFocus = false) => {
        if (!rect) return
        const progress = floodProgress(raw)
        const col = floodCollapse(raw)
        const closed = progress >= 1
        const maxR = Math.hypot(vw, vh) / 2 * 1.05
        const discShare = col > 0
            ? easeOutCubic(clamp01(col / DISC_RETURN))
            : 1 - easeInOutCubic(clamp01((raw - FLOOD_MASK.done - DISC_HOLD) / DISC_LEAVE))
        const r = floodRadius(progress, col, maxR) * discShare

        // Use GPU-composited scale() disc once the manifesto has closed (col > 0 or closed)
        // instead of full-viewport clip-path rasterization.
        if (closed) {
            if (lastClip !== 'hidden') {
                lastClip = 'hidden'
                flood.style.visibility = 'hidden'
                flood.style.clipPath = 'none'
            }
            const discScale = (r / FLOOD_MASK.minRadius).toFixed(4)
            disc.style.visibility = r > 0.5 ? 'visible' : 'hidden'
            disc.style.transform = `scale(${discScale})`
            const color = col > 0 ? `rgb(${floodRgb(col, accentRgb).join(',')})` : ''
            if (color !== lastDiscBg) {
                lastDiscBg = color
                disc.style.transition = col > 0 ? 'none' : ''
                disc.style.backgroundColor = color
            }
        } else {
            disc.style.visibility = 'hidden'
            if (flood.style.visibility === 'hidden') flood.style.visibility = ''
            const clip = progress <= 0.001 ? 'none' : `circle(${r.toFixed(1)}px at 50% 50%)`
            if (clip !== lastClip) {
                lastClip = clip
                flood.style.clipPath = clip
            }
        }
        flood.classList.toggle('is-collapsing', col > 0)
        flood.classList.toggle('is-closed', closed)

        if (!closed || !wasClosed) {
            const grow = clamp01((progress - TEXT_GROW_START) / (1 - TEXT_GROW_START))
            const eased = grow * grow * grow
            const scale = 1 + eased * TEXT_GROW_MAX
            const fade = 1 - clamp01((progress - 0.94) / 0.06)
            const center = (rows.length - 1) / 2
            rows.forEach((row, i) => {
                const d = center ? (i - center) / center : 0
                row.style.transform = grow > 0
                    ? `translate3d(0, ${((rowOffsets[i] ?? 0) * (scale - 1)).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateX(${(d * TEXT_TILT * eased).toFixed(2)}deg)`
                    : ''
                row.style.opacity = fade < 1 ? fade.toFixed(3) : ''
            })

            const ringT = clamp01((vh - rect.top) / (vh + FLOOD_MASK.start * (rect.height - vh)))
            const ringE = easeOutCubic(ringT)
            const grown = 0.62 + 0.38 * ringE
            ringField.style.transform = `translate3d(0, ${((1 - ringE) * -0.24 * vh).toFixed(1)}px, 0)`
            ringEl.style.transform = `scale(${(Math.pow(clamp01(1 - progress / 0.5), 1.3) * grown).toFixed(3)})`
            ringSpin.style.transform = `scale(${(Math.pow(clamp01(1 - Math.max(0, progress - 0.1) / 0.5), 1.3) * grown).toFixed(3)})`
        }
        wasClosed = closed

        const hintIn = clamp01((progress - 0.9) / 0.1)
        const hintOut = col > 0 ? 0 : clamp01((discShare - 0.55) / 0.35)
        const hintOpacity = (hintIn * hintOut).toFixed(2)
        if (hintOpacity !== lastHint) {
            lastHint = hintOpacity
            hint.style.opacity = hintOpacity
        }
        interactive = closed && col < 0.04
        if (!interactive && !keepFocus) closeFocus()

        const stageOpacity = (1 - clamp01((col - 0.95) / 0.05)).toFixed(2)
        if (stageOpacity !== lastStageOp) {
            lastStageOp = stageOpacity
            stage.style.opacity = stageOpacity
        }
        const stageVis = Number(stageOpacity) < 0.02 ? 'hidden' : ''
        let toneChanged = false
        if (stageVis !== lastStageVis) {
            lastStageVis = stageVis
            stage.style.visibility = stageVis
            toneChanged = true
        }
        const headerCovered = r > Math.hypot(vw / 2, vh / 2 - 40)
        const tone = col > FLOOD_MASK.explodeStart && headerCovered ? 'bone' : headerCovered && col === 0 ? 'ember' : 'ink'
        if (stage.dataset.tone !== tone) {
            stage.dataset.tone = tone
            toneChanged = true
        }
        if (toneChanged) window.dispatchEvent(new CustomEvent('gravity:tone'))

        const shouldRun = rect.top < 80 && rect.bottom > -200 && progress > 0.06 && col < SUCK_END
        if (shouldRun !== active) {
            active = shouldRun
            layer.style.visibility = active ? 'visible' : 'hidden'
            // Arriving from the manifesto spins the sphere into place; coming back up finds it where it was left.
            if (active && col === 0 && progress < 1) els.getMenu()?.playIntro()
        }
        const events = interactive ? '' : 'none'
        if (layer.style.pointerEvents !== events) layer.style.pointerEvents = events
        syncMenu()
    }

    const floodJob: FrameJob = {
        read: () => {
            rect = wrap.getBoundingClientRect()
            raw = pinProgress(wrap, rect)
            if (rowsDirty) {
                measureRows()
                rowsDirty = false
            }
            if (accentDirty) {
                refreshAccent()
                accentDirty = false
            }
        },
        write: () => {
            if (!rect) return
            const far = rect.bottom < -vh || rect.top > vh * 2
            if (far && wasFar) return
            wasFar = far
            const preserve = preserveFocus
            preserveFocus = false
            writeFlood(preserve)
        }
    }
    els.registerFloodJob(floodJob)

    let floodCancel: (() => void) | null = null
    const updateFlood = (preserve = false) => {
        if (preserve) preserveFocus = true
        floodCancel?.()
        floodCancel = requestFrame(floodJob)
    }

    const resizeJob: FrameJob = {
        read: () => {
            rect = wrap.getBoundingClientRect()
            raw = pinProgress(wrap, rect)
            measureRows()
        },
        write: () => {
            wasFar = false
            wasClosed = false
            vw = window.innerWidth
            vh = window.innerHeight
            repositionFocus()
            writeFlood(focus.index !== null)
        }
    }
    let resizeCancel: (() => void) | null = null
    const onResize = () => {
        resizeCancel?.()
        resizeCancel = requestFrame(resizeJob)
    }

    const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            closeFocus()
            return
        }
        if (focus.index === null) return
        const total = els.getSlideCount()
        if (total < 1) return
        if (event.key === 'ArrowRight') {
            event.preventDefault()
            els.stepSlide(1)
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault()
            els.stepSlide(-1)
        }
    }
    const onAccent = () => {
        accentDirty = true
        updateFlood(true)
    }

    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('keydown', onKey)
    document.addEventListener('click', onAccent)
    els.registerControls({
        openFocus,
        closeFocus,
        placeFocus: placeOverlay,
        sync: () => {
            if (active && floodCollapse(raw) === 0) els.getMenu()?.playIntro()
            syncMenu()
        }
    })
    updateFlood()
    window.dispatchEvent(new CustomEvent('gravity:tone', { detail: { dirty: true } }))

    return () => {
        floodCancel?.()
        resizeCancel?.()
        closeCancel?.()
        overlayAnim?.cancel()
        els.registerFloodJob({})
        window.removeEventListener('resize', onResize)
        window.removeEventListener('keydown', onKey)
        document.removeEventListener('click', onAccent)
        els.getMenu()?.setRunning(false)
        layer.style.visibility = ''
        disc.style.visibility = 'hidden'
        flood.style.visibility = ''
        flood.style.clipPath = ''
    }
}
