import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { Satellite } from '@/lib/physics'
import type { OpenSourceProps } from '@/types'

import { useEffect, useRef } from 'react'
import { ArrowRight } from 'lucide-react'

import { HeroPortrait } from '@/components/landing/hero-portrait'
import { addLoop, requestFrame } from '@/lib/frame'
import {
    clamp01,
    finePointer,
    isLowPowerDevice,
    prefersReducedMotion,
    smoothstep,
    splitChars
} from '@/lib/motion'
import { satelliteEnvelope, stepSatellite } from '@/lib/physics'
import { joinNames } from '@/lib/utils'

interface Transform {
    tx: number
    ty: number
    scale: number
}

const SMALL_ANGLE = Math.atan2(-111.5, 149)
const RING_ANGLE = Math.atan2(264, -1)
const DOCK_AT = 24
const UNDOCK_AT = 8
const SPINUP_MS = 850
const FLIGHT_MS = 1800
const FLIGHT_EASE = 'cubic-bezier(0.45, 0, 0.15, 1)'
const MAX_STEP = 1 / 60

const makeSatellite = (homeA: number, apoOffset: number): Satellite => ({
    homeR: 0,
    homeA,
    apoOffset,
    reachMax: 0,
    coreMin: 0,
    theta: homeA,
    vel: 0,
    apo: 0,
    peri: 0,
    apoAng: homeA,
    resting: true,
    loops: 0,
    active: 0,
    gate: 0,
    accel: 0,
    x: 0,
    y: 0,
    guide: null
})

const transformString = (t: Transform) => `translate3d(${t.tx.toFixed(2)}px, ${t.ty.toFixed(2)}px, 0) scale(${t.scale.toFixed(4)})`

export const Hero: FC<OpenSourceProps> = ({ openSource }): ReactNode => {
    const proof = `Computer Science student at PUP Manila. ${openSource.prCount} pull requests merged across ${openSource.repoCount} open-source projects including ${joinNames(openSource.contributions.slice(0, 6).map(repo => repo.project))}.`
    const heroRef = useRef<HTMLElement>(null)
    const svgRef = useRef<SVGSVGElement>(null)
    const massRef = useRef<SVGCircleElement>(null)
    const smallRef = useRef<SVGCircleElement>(null)
    const ringRef = useRef<SVGCircleElement>(null)
    const guideRefs = useRef<(SVGEllipseElement | null)[]>([])
    const focusRefs = useRef<(SVGCircleElement | null)[]>([])
    const labelRefs = useRef<(SVGTextElement | null)[]>([])
    const attractorRef = useRef<SVGCircleElement>(null)
    const taglineRef = useRef<HTMLParagraphElement>(null)
    const nameRef = useRef<HTMLSpanElement>(null)
    const proofRef = useRef<HTMLParagraphElement>(null)
    const heroFadeRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const hero = heroRef.current
        const svg = svgRef.current
        const mass = massRef.current
        const smallEl = smallRef.current
        const ringEl = ringRef.current
        const attractorEl = attractorRef.current
        if (!hero || !svg || !mass || !smallEl || !ringEl || !attractorEl) return

        const root = document.documentElement
        const reduced = prefersReducedMotion()
        const staticMode = reduced || isLowPowerDevice()
        const hasFinePointer = finePointer()
        const small = makeSatellite(SMALL_ANGLE, 0)
        const ring = makeSatellite(RING_ANGLE, 0.5)

        const dockTargetEl = document.getElementById('dock-target')

        let heroRect: DOMRect | null = null
        let dockTargetRect: DOMRect | null = null
        let dockTargetDirty = true
        let layoutPending = true
        let layoutReady = false
        let width = 0
        let height = 0
        let cx = 0
        let cy = 0
        let unit = 1
        let massR = 0
        let smallR = 0
        let ringOut = 0
        let inView = true
        let docked = false
        let flying = false
        let flight: 'dock' | 'undock' | null = null
        let dockScrollY = 0
        let dockTransform: Transform = { tx: 0, ty: 0, scale: 1 }
        let clickAt: number | null = null
        let attractor = { x: 0, y: 0 }
        let reachLimit = Infinity
        let clicked = false
        let introDone = staticMode
        let introPending = !staticMode
        let stopLoop: (() => void) | null = null
        let last = 0
        let frameTick = 0
        let animation: Animation | null = null
        let spinTimer = 0
        let pendingClick: { x: number; y: number } | null = null
        let clickPoint: { x: number; y: number } | null = null
        let cancelScroll: (() => void) | null = null
        let cancelLayout: (() => void) | null = null
        let cancelClick: (() => void) | null = null

        const home = (s: Satellite) => ({ x: cx + s.homeR * Math.cos(s.homeA), y: cy + s.homeR * Math.sin(s.homeA) })

        const bounds = () => {
            const sh = home(small)
            const rh = home(ring)
            const left = Math.min(cx - massR, sh.x - smallR, rh.x - ringOut)
            const right = Math.max(cx + massR, sh.x + smallR, rh.x + ringOut)
            const top = Math.min(cy - massR, sh.y - smallR, rh.y - ringOut)
            const bottom = Math.max(cy + massR, sh.y + smallR, rh.y + ringOut)

            return { left, top, width: right - left, height: bottom - top }
        }

        const dockedTransform = (): Transform => {
            const box = bounds()
            const boxLeft = Number.isFinite(box.left) ? box.left : 0
            const boxTop = Number.isFinite(box.top) ? box.top : 0
            const boxWidth = Number.isFinite(box.width) ? Math.max(0, box.width) : 0
            const boxHeight = Number.isFinite(box.height) ? Math.max(0, box.height) : 0
            const scroll = Number.isFinite(dockScrollY) ? dockScrollY : 0
            const offscreen: Transform = { tx: -(boxLeft + boxWidth) - 60, ty: scroll, scale: 1 }
            const target = dockTargetRect
            if (!target) return offscreen
            const targetLeft = Number.isFinite(target.left) ? target.left : 0
            const targetTop = Number.isFinite(target.top) ? target.top : 0
            const targetWidth = Number.isFinite(target.width) ? Math.max(0, target.width) : 0
            const targetHeight = Number.isFinite(target.height) ? Math.max(0, target.height) : 0
            if (targetWidth === 0 || targetHeight === 0 || boxWidth === 0 || boxHeight === 0) return offscreen
            const scale = Math.min(targetWidth / boxWidth, targetHeight / boxHeight)
            if (!Number.isFinite(scale) || scale <= 0) return offscreen
            const tx = targetLeft + (targetWidth - boxWidth * scale) / 2 - scale * boxLeft
            const ty = targetTop + (targetHeight - boxHeight * scale) / 2 - scale * boxTop + scroll

            return {
                scale,
                tx: Number.isFinite(tx) ? tx : 0,
                ty: Number.isFinite(ty) ? ty : 0
            }
        }

        const updateHint = () => {
            root.classList.toggle('hint-live', introDone && !clicked && !docked && !flying && inView && !staticMode && window.scrollY <= DOCK_AT)
        }

        const guideHidden = [true, true]
        const drawGuide = (s: Satellite, index: number, updateText: boolean) => {
            const guide = guideRefs.current[index]
            const focus = focusRefs.current[index]
            const label = labelRefs.current[index]
            if (!guide || !focus || !label) return
            const g = s.guide
            if (!g) {
                if (guideHidden[index]) return
                guideHidden[index] = true
                guide.style.opacity = '0'
                focus.style.opacity = '0'
                label.style.opacity = '0'

                return
            }
            const wasHidden = guideHidden[index]
            guideHidden[index] = false
            const op = g.opacity.toFixed(2)
            guide.setAttribute('rx', g.rx.toFixed(1))
            guide.setAttribute('ry', g.ry.toFixed(1))
            guide.style.transform = `translate3d(${g.cx.toFixed(1)}px, ${g.cy.toFixed(1)}px, 0) rotate(${g.rot.toFixed(1)}deg)`
            guide.style.opacity = op
            focus.style.transform = `translate3d(${g.fx.toFixed(1)}px, ${g.fy.toFixed(1)}px, 0)`
            focus.style.opacity = op
            label.style.transform = `translate3d(${(g.fx + 10).toFixed(1)}px, ${(g.fy + 4).toFixed(1)}px, 0)`
            label.style.opacity = op
            if (wasHidden || updateText) {
                const [xy, accel] = Array.from(label.children) as SVGTSpanElement[]
                if (xy) xy.textContent = `${Math.round(g.fx)}, ${Math.round(g.fy)}`
                if (accel) accel.textContent = `a ${s.accel.toFixed(1)}`
            }
        }

        // Move SVG bodies via CSS translate3d so active orbits trigger zero SVG layout passes.
        const paint = (env: number, updateText: boolean) => {
            const sh = home(small)
            const rh = home(ring)
            const limit = 16 * (unit / 0.525)
            const recoilX = Math.max(-limit, Math.min(limit, -((small.x - sh.x) + (ring.x - rh.x)) * 0.045))
            const recoilY = Math.max(-limit, Math.min(limit, -((small.y - sh.y) + (ring.y - rh.y)) * 0.045))
            mass.style.transform = `translate3d(${(cx + recoilX).toFixed(1)}px, ${(cy + recoilY).toFixed(1)}px, 0)`
            smallEl.style.transform = `translate3d(${small.x.toFixed(1)}px, ${small.y.toFixed(1)}px, 0)`
            ringEl.style.transform = `translate3d(${ring.x.toFixed(1)}px, ${ring.y.toFixed(1)}px, 0)`
            if (!docked) {
                drawGuide(small, 0, updateText)
                drawGuide(ring, 1, updateText)
                attractorEl.style.transform = `translate3d(${attractor.x.toFixed(1)}px, ${attractor.y.toFixed(1)}px, 0)`
                attractorEl.style.opacity = env > 0.005 ? Math.min(0.9, env * 1.8).toFixed(2) : '0'
            }
        }

        const readDockTarget = () => {
            if (!dockTargetDirty && !flying) return
            dockTargetRect = dockTargetEl?.getBoundingClientRect() ?? null
            dockTargetDirty = false
        }

        const readLayout = () => {
            if (!layoutPending) return
            heroRect = hero.getBoundingClientRect()
            layoutPending = false
            layoutReady = true
            dockTargetDirty = true
            readDockTarget()
        }

        const layout = () => {
            if (!layoutReady || !heroRect) return
            layoutReady = false
            width = heroRect.width
            height = heroRect.height
            const wide = width >= 768
            const rawUnit = 0.7 * (wide ? Math.min(width / 1920, height / 1080) : (width / 1920) * 2.1)
            unit = Number.isFinite(rawUnit) && rawUnit > 0 ? rawUnit : 0
            cx = wide ? width * 0.585 : width * 0.3
            cy = wide ? height * 0.42 : Math.max(150, height * 0.2)
            massR = 104.5 * unit
            smallR = 41.9 * unit
            ringOut = 109.65 * unit
            const ringIn = 46.44 * unit

            small.homeR = 159.6 * unit
            small.coreMin = massR + smallR + 6 * unit
            small.reachMax = 900 * unit
            ring.homeR = 227 * unit
            ring.coreMin = massR + ringOut + 6 * unit
            ring.reachMax = 900 * unit

            svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
            svg.style.width = `${width}px`
            svg.style.height = `${height}px`
            mass.setAttribute('r', massR.toFixed(1))
            smallEl.setAttribute('r', smallR.toFixed(1))
            ringEl.setAttribute('r', ((ringOut + ringIn) / 2).toFixed(1))
            ringEl.setAttribute('stroke-width', (ringOut - ringIn).toFixed(1))

            ;[small, ring].forEach(s => {
                if (!s.resting) return
                const h = home(s)
                s.x = h.x
                s.y = h.y
            })
            paint(0, false)

            if (docked && !flying) {
                dockTransform = dockedTransform()
                svg.style.transform = transformString(dockTransform)
            }
        }

        const frame = () => {
            layout()
            if (introPending && width > 0) {
                introPending = false
                const intro = (s: Satellite, offset: number, apo: number, peri: number) => {
                    s.resting = false
                    s.theta = s.homeA - offset
                    s.apo = apo
                    s.peri = peri
                    s.apoAng = s.theta
                }
                intro(small, 4.0, 1500 * unit, 500 * unit)
                intro(ring, 4.6, 1650 * unit, 600 * unit)
            }
            const now = performance.now()
            const dt = last ? Math.min(0.033, (now - last) / 1000) : 1 / 60
            last = now
            frameTick += 1
            const env = clickAt === null ? 0 : satelliteEnvelope((now - clickAt) / 1000)
            const dir = Math.atan2(attractor.y - cy, attractor.x - cx)
            const reach = Math.min(Math.hypot(attractor.x - cx, attractor.y - cy), reachLimit)

            let rest = dt
            while (rest > 1e-6) {
                const h = Math.min(rest, MAX_STEP)
                stepSatellite(small, h, env, dir, reach, unit, cx, cy)
                stepSatellite(ring, h, env, dir, reach, unit, cx, cy)
                ;[small, ring].forEach(s => {
                    if (s.resting) return
                    const dx = s.x - cx
                    const dy = s.y - cy
                    const d = Math.hypot(dx, dy)
                    if (d > 0 && d < s.coreMin) {
                        s.x = cx + dx * s.coreMin / d
                        s.y = cy + dy * s.coreMin / d
                    }
                })
                rest -= h
            }
            paint(env, frameTick % 4 === 0)

            if (!introDone && small.resting && ring.resting) {
                introDone = true
                updateHint()
            }
            if (small.resting && ring.resting && env === 0 && !flying) {
                stopLoop?.()
                stopLoop = null
                last = 0
            }
        }
        const readFrame = () => {
            readLayout()
            readDockTarget()
        }
        const heroJob: FrameJob = { read: readFrame, write: frame }

        const wake = () => {
            if (stopLoop || staticMode) return
            if (!inView && !docked && !flying) return
            last = 0
            stopLoop = addLoop(heroJob)
        }

        const pull = (x: number, y: number, limit = Infinity) => {
            attractor = { x, y }
            reachLimit = limit
            clickAt = performance.now()
            small.loops = 0
            ring.loops = 0
            wake()
        }

        let checkScroll = () => {}

        const cancelFlight = () => {
            if (!animation) return
            const anim = animation
            animation = null
            anim.onfinish = null
            anim.oncancel = null
            anim.cancel()
        }

        const land = (anim: Animation, final: () => void) => {
            animation = anim
            const done = () => {
                if (animation !== anim) return
                animation = null
                anim.onfinish = null
                anim.oncancel = null
                final()
                anim.cancel()
                flying = false
                flight = null
                root.classList.remove('glyph-flying')
                svg.classList.remove('is-flying')
                updateHint()
                checkScroll()
            }
            anim.onfinish = done
            anim.oncancel = done
        }

        const dock = () => {
            if (docked || flying || staticMode || !hasFinePointer || width < 768) return
            docked = true
            flying = true
            flight = 'dock'
            dockTargetDirty = true
            root.classList.add('glyph-flying')
            svg.classList.add('is-flying')
            updateHint()
            dockScrollY = viewY
            cancelFlight()
            svg.style.position = 'fixed'
            svg.style.top = `${-dockScrollY}px`
            svg.style.transform = transformString({ tx: 0, ty: 0, scale: 1 })
            small.resting = false
            ring.resting = false
            pull(cx - 420 * unit, cy - 320 * unit)

            window.clearTimeout(spinTimer)
            spinTimer = window.setTimeout(() => {
                const from: Transform = { tx: 0, ty: 0, scale: 1 }
                const to = dockedTransform()
                const mid: Transform = {
                    scale: from.scale + (to.scale - from.scale) * 0.2,
                    tx: from.tx + (to.tx - from.tx) * 0.8,
                    ty: from.ty + (to.ty - from.ty) * 0.8
                }
                const anim = svg.animate([
                    { transform: transformString(from), offset: 0 },
                    { transform: transformString(mid), offset: 0.6 },
                    { transform: transformString(to), offset: 1 }
                ], { duration: FLIGHT_MS, easing: FLIGHT_EASE, fill: 'forwards' })
                land(anim, () => {
                    dockTransform = to
                    svg.style.transform = transformString(to)
                    svg.classList.add('is-docked')
                    root.classList.add('glyph-docked')
                })
            }, SPINUP_MS)
        }

        const abortDock = () => {
            window.clearTimeout(spinTimer)
            cancelFlight()
            docked = false
            flying = false
            flight = null
            svg.style.position = ''
            svg.style.top = ''
            svg.style.transform = ''
            svg.classList.remove('is-flying', 'is-docked')
            root.classList.remove('glyph-flying', 'glyph-docked')
            updateHint()
            small.resting = false
            ring.resting = false
            pull(cx + 320 * unit, cy + 220 * unit)
        }

        const undock = () => {
            if (!docked || flying) return
            window.clearTimeout(spinTimer)
            docked = false
            flying = true
            flight = 'undock'
            root.classList.remove('glyph-docked')
            root.classList.add('glyph-flying')
            svg.classList.remove('is-docked')
            svg.classList.add('is-flying')
            dockScrollY = viewY
            svg.style.top = `${-dockScrollY}px`
            const from = dockedTransform()
            const to: Transform = { tx: 0, ty: 0, scale: 1 }
            const mid: Transform = {
                scale: from.scale + (to.scale - from.scale) * 0.75,
                tx: from.tx + (to.tx - from.tx) * 0.3,
                ty: from.ty + (to.ty - from.ty) * 0.3
            }
            pull(cx + 320 * unit, cy + 220 * unit)
            cancelFlight()
            const anim = svg.animate([
                { transform: transformString(from), offset: 0 },
                { transform: transformString(mid), offset: 0.4 },
                { transform: transformString(to), offset: 1 }
            ], { duration: FLIGHT_MS, easing: FLIGHT_EASE, fill: 'forwards' })
            land(anim, () => {
                svg.style.transform = ''
                svg.style.position = ''
                svg.style.top = ''
            })
        }

        const settleDock = () => {
            window.clearTimeout(spinTimer)
            cancelFlight()
            docked = true
            flying = false
            flight = null
            dockScrollY = viewY
            dockTransform = dockedTransform()
            svg.style.position = 'fixed'
            svg.style.top = `${-dockScrollY}px`
            svg.style.transform = transformString(dockTransform)
            svg.classList.remove('is-flying')
            svg.classList.add('is-docked')
            root.classList.remove('glyph-flying')
            root.classList.add('glyph-docked')
            updateHint()
            pull(cx - 420 * unit, cy - 320 * unit)
        }

        // The name dissolves letter by letter, right to left, while the portrait parallaxes on both desktop and mobile.
        let nameChars: HTMLSpanElement[] = []
        let nameSplit = false
        const ensureNameChars = () => {
            if (nameSplit || !nameRef.current) return
            nameSplit = true
            const existing = nameRef.current.querySelectorAll<HTMLSpanElement>('.dissolve')
            nameChars = existing.length ? Array.from(existing) : splitChars(nameRef.current, 'dissolve')
        }
        const portrait = hero.querySelector<HTMLElement>('.hero-portrait')
        let wasScrolled = root.classList.contains('is-scrolled')
        let viewY = 0
        let viewW = window.innerWidth
        let viewH = window.innerHeight
        let lastP = -1
        let lastY = -1

        checkScroll = () => {
            const nextScrolled = viewY > DOCK_AT
            if (nextScrolled !== wasScrolled) {
                wasScrolled = nextScrolled
                root.classList.toggle('is-scrolled', nextScrolled)
                updateHint()
            }
            if (staticMode) return
            if (!hasFinePointer || width < 768) {
                if (docked || flying) abortDock()
                return
            }
            if (viewY > DOCK_AT) {
                if (flying && flight === 'undock') settleDock()
                else if (!docked && !flying) dock()
            } else if (viewY < UNDOCK_AT && docked) {
                if (flying) abortDock()
                else undock()
            }
        }

        const scrollJob: FrameJob = {
            read: () => {
                viewY = window.scrollY
                viewW = window.innerWidth
                viewH = window.innerHeight
                readDockTarget()
            },
            write: () => {
                if (!staticMode && !(viewY > viewH * 1.4 && lastY > viewH * 1.4)) {
                    if (viewY > 0) ensureNameChars()
                    const distance = Math.max(1, Math.min(viewW, viewH) * 0.7)
                    const p = clamp01(viewY / distance)
                    if (p !== lastP) {
                        lastP = p
                        const n = nameChars.length
                        const WINDOW = 9
                        const span = WINDOW / (n + WINDOW)
                        for (let i = 0; i < n; i++) {
                            const a = clamp01((p - (n - 1 - i) / (n + WINDOW)) / span)
                            const opacity = (1 - smoothstep(a)).toFixed(2)
                            if (nameChars[i].style.opacity !== opacity) nameChars[i].style.opacity = opacity
                        }
                        const proofFade = (1 - clamp01(p * 1.4)).toFixed(2)
                        if (proofRef.current && proofRef.current.style.opacity !== proofFade) proofRef.current.style.opacity = proofFade
                        const restFade = (1 - clamp01(p * 1.6)).toFixed(2)
                        if (heroFadeRef.current && heroFadeRef.current.style.opacity !== restFade) heroFadeRef.current.style.opacity = restFade
                        const tagFade = (1 - clamp01(p * 2)).toFixed(2)
                        if (taglineRef.current && taglineRef.current.style.opacity !== tagFade) taglineRef.current.style.opacity = tagFade
                    }
                    if (portrait && viewY !== lastY && (viewY < viewH * 1.3 || lastY < viewH * 1.3)) {
                        const q = clamp01(viewY / Math.max(1, viewH))
                        const clampedY = Math.min(viewY, viewH * 1.3)
                        portrait.style.transform = `translate3d(0, ${(clampedY * 0.62).toFixed(1)}px, 0) scale(${(1 + q * 0.16).toFixed(4)})`
                    }
                }
                lastY = viewY
                checkScroll()
            }
        }
        const onScroll = () => {
            cancelScroll?.()
            cancelScroll = requestFrame(scrollJob)
        }

        const clickJob: FrameJob = {
            read: () => {
                if (!pendingClick) return
                const rect = hero.getBoundingClientRect()
                clickPoint = {
                    x: pendingClick.x - rect.left - window.scrollX,
                    y: pendingClick.y - rect.top - window.scrollY
                }
                pendingClick = null
            },
            write: () => {
                if (!clickPoint) return
                if (staticMode || docked || flying || !inView) {
                    clickPoint = null
                    return
                }
                clicked = true
                updateHint()
                pull(clickPoint.x, clickPoint.y)
                clickPoint = null
            }
        }

        const onHeroClick = (event: MouseEvent) => {
            if (staticMode || docked || flying || !inView) return
            if ((event.target as HTMLElement).closest('a, button')) return
            pendingClick = { x: event.pageX, y: event.pageY }
            cancelClick?.()
            cancelClick = requestFrame(clickJob)
        }

        // Once docked, gravity follows the visitor: every click tugs the header mark via zero-layout CSS transforms.
        const onDocumentClick = (event: MouseEvent) => {
            if (staticMode || !docked || flying) return
            const t = dockTransform
            pull((event.clientX - t.tx) / t.scale, (event.clientY + dockScrollY - t.ty) / t.scale, 360 * unit)
        }

        const onSection = () => {
            if (staticMode || !docked || flying) return
            const angle = Math.random() * Math.PI * 2
            pull(cx + Math.cos(angle) * 300 * unit, cy + Math.sin(angle) * 300 * unit, 300 * unit)
        }

        const layoutJob: FrameJob = { read: readLayout, write: layout }
        const scheduleLayout = () => {
            cancelLayout?.()
            cancelLayout = requestFrame(layoutJob)
        }
        scheduleLayout()
        onScroll()
        if (!staticMode) wake()
        const hintTimer = staticMode ? 0 : window.setTimeout(() => {
            introDone = true
            updateHint()
        }, 2400)

        const offscreen = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting
            hero.classList.toggle('is-offscreen', !inView)
            if (!inView && !docked && !flying && stopLoop) {
                stopLoop()
                stopLoop = null
                last = 0
            } else if (inView && (!small.resting || !ring.resting)) {
                wake()
            }
            updateHint()
        })
        offscreen.observe(hero)

        const observer = new ResizeObserver(() => {
            layoutPending = true
            scheduleLayout()
        })
        observer.observe(hero)
        hero.addEventListener('click', onHeroClick)
        document.addEventListener('click', onDocumentClick)
        window.addEventListener('gravity:section', onSection)
        window.addEventListener('scroll', onScroll, { passive: true })

        return () => {
            observer.disconnect()
            offscreen.disconnect()
            hero.removeEventListener('click', onHeroClick)
            document.removeEventListener('click', onDocumentClick)
            window.removeEventListener('gravity:section', onSection)
            window.removeEventListener('scroll', onScroll)
            cancelScroll?.()
            cancelLayout?.()
            cancelClick?.()
            window.clearTimeout(hintTimer)
            window.clearTimeout(spinTimer)
            cancelFlight()
            stopLoop?.()
            stopLoop = null
            pendingClick = null
            clickPoint = null
            svg.style.position = ''
            svg.style.top = ''
            svg.style.transform = ''
            svg.classList.remove('is-flying', 'is-docked')
            root.classList.remove('glyph-flying', 'glyph-docked', 'hint-live')
            nameChars.forEach(char => { char.style.opacity = '' })
            if (proofRef.current) proofRef.current.style.opacity = ''
            if (heroFadeRef.current) heroFadeRef.current.style.opacity = ''
            if (taglineRef.current) taglineRef.current.style.opacity = ''
            if (portrait) portrait.style.transform = ''
        }
    }, [])

    return (
        <section
            id='top'
            data-tone='ink'
            ref={heroRef}
            className='relative flex min-h-[100svh] cursor-crosshair flex-col overflow-hidden bg-[radial-gradient(ellipse_70%_60%_at_45%_42%,var(--ink-line)_0%,var(--ink)_68%)]'
        >
            <HeroPortrait className='hero-portrait absolute right-[-12%] top-[4.5rem] z-0 h-[54svh] [mask-image:linear-gradient(to_bottom,#000_55%,transparent_94%)] md:bottom-[4.25rem] md:left-[24%] md:right-auto md:top-auto md:h-[86svh]' />

            <svg ref={svgRef} aria-hidden className='hero-glyph pointer-events-none absolute left-0 top-0 z-10 overflow-visible'>
                {[0, 1].map(index => (
                    <ellipse key={`guide-${index}`} ref={node => { guideRefs.current[index] = node }} className='glyph-guide' cx='0' cy='0' opacity='0' />
                ))}
                {[0, 1].map(index => (
                    <circle key={`focus-${index}`} ref={node => { focusRefs.current[index] = node }} className='glyph-focus' cx='0' cy='0' r='4' opacity='0' />
                ))}
                {[0, 1].map(index => (
                    <text key={`label-${index}`} ref={node => { labelRefs.current[index] = node }} className='glyph-label' x='0' y='0' opacity='0'>
                        <tspan x='0' dy='0' />
                        <tspan x='0' dy='14' />
                    </text>
                ))}
                <circle ref={attractorRef} className='glyph-focus' cx='0' cy='0' r='7' opacity='0' />
                <circle ref={massRef} className='glyph-mass' cx='0' cy='0' />
                <circle ref={smallRef} className='glyph-small' cx='0' cy='0' />
                <circle ref={ringRef} className='glyph-ring' cx='0' cy='0' />
            </svg>

            <p
                ref={taglineRef}
                style={{ left: 'calc(58.5% + min(5.3375%, 9.489vh))', top: '42%' }}
                className='pointer-events-none absolute z-10 hidden -translate-y-1/2 whitespace-nowrap text-statement font-semibold text-ember md:block'
            >
                backend · systems · open source
            </p>

            <div className='hero-lockup relative z-20 mt-auto flex cursor-auto flex-col gap-4 bg-[linear-gradient(to_top,var(--ink)_60%,transparent)] px-5 pb-24 pt-24 sm:px-10 md:max-w-[26rem] md:bg-none md:pb-24 md:pt-0'>
                <h1 className='text-title font-semibold tracking-[-0.02em]'>
                    <span ref={nameRef}>Bennett Payoyo</span>
                </h1>
                <p ref={proofRef} className='text-body text-muted-ink'>
                    {proof}
                </p>
                <div ref={heroFadeRef} className='hero-fade flex flex-col gap-4'>
                    <p className='flex items-center gap-2.5 text-small text-bone'>
                        <span className='pulse-dot size-2 shrink-0 rounded-full bg-ember' />
                        Open to internships and freelance work
                    </p>
                    <div className='mt-2 flex flex-wrap items-center gap-3'>
                        <a
                            href='#work'
                            className='group inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3.5 font-semibold text-ink transition-[background-color,translate,scale] duration-[160ms] ease-[var(--ease-out)] hover:-translate-y-0.5 hover:bg-ember-hot active:scale-[0.97]'
                        >
                            See the work
                            <ArrowRight className='size-4 transition-transform duration-300 group-hover:translate-x-0.5' aria-hidden />
                        </a>
                        <a
                            href='#contact'
                            className='inline-flex items-center rounded-full border border-bone/35 px-6 py-3.5 font-semibold transition-[background-color,border-color,color,scale] duration-[160ms] ease-[var(--ease-out)] hover:border-bone hover:bg-bone hover:text-ink active:scale-[0.97]'
                        >
                            Get in touch
                        </a>
                    </div>
                </div>
            </div>

            <p className='hero-tap-hint pointer-events-none absolute left-5 top-[calc(10.5rem+38vw)] z-10 text-small text-muted-ink md:hidden'>
                tap anywhere to pull
            </p>
        </section>
    )
}
