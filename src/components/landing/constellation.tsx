import type { ComponentType, FC, ReactNode, Ref } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { OpenSourceProps } from '@/types'

import { useEffect, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { ArrowUpRight, BellRing } from 'lucide-react'

import { cn } from '@/lib/utils'
import { addLoop, requestFrame } from '@/lib/frame'
import { useRangeObserver } from '@/lib/hooks'
import { finePointer, isLowPowerDevice, prefersReducedMotion, richMotion } from '@/lib/motion'
import { centerReducer } from '@/lib/physics'

const mark = (d: string): FC<{ className?: string }> => ({ className }) => (
    <svg viewBox='0 0 24 24' fill='currentColor' aria-hidden className={className}>
        <path d={d} />
    </svg>
)

const PrettierMark = mark('M8.571 23.429A.571.571 0 0 1 8 24H2.286a.571.571 0 0 1 0-1.143H8c.316 0 .571.256.571.572zM8 20.57H6.857a.571.571 0 0 0 0 1.143H8a.571.571 0 0 0 0-1.143zm-5.714 1.143H4.57a.571.571 0 0 0 0-1.143H2.286a.571.571 0 0 0 0 1.143zM8 18.286H2.286a.571.571 0 0 0 0 1.143H8a.571.571 0 0 0 0-1.143zM16 16H5.714a.571.571 0 0 0 0 1.143H16A.571.571 0 0 0 16 16zM2.286 17.143h1.143a.571.571 0 0 0 0-1.143H2.286a.571.571 0 0 0 0 1.143zm17.143-3.429H16a.571.571 0 0 0 0 1.143h3.429a.571.571 0 0 0 0-1.143zM9.143 14.857h4.571a.571.571 0 0 0 0-1.143H9.143a.571.571 0 0 0 0 1.143zm-6.857 0h4.571a.571.571 0 0 0 0-1.143H2.286a.571.571 0 0 0 0 1.143zM20.57 11.43H11.43a.571.571 0 0 0 0 1.142h9.142a.571.571 0 0 0 0-1.142zM9.714 12a.571.571 0 0 0-.571-.571H5.714a.571.571 0 0 0 0 1.142h3.429A.571.571 0 0 0 9.714 12zm-7.428.571h1.143a.571.571 0 0 0 0-1.142H2.286a.571.571 0 0 0 0 1.142zm19.428-3.428H16a.571.571 0 0 0 0 1.143h5.714a.571.571 0 0 0 0-1.143zM2.286 10.286H8a.571.571 0 0 0 0-1.143H2.286a.571.571 0 0 0 0 1.143zm13.143-2.857c0 .315.255.571.571.571h5.714a.571.571 0 0 0 0-1.143H16a.571.571 0 0 0-.571.572zm-8.572-.572a.571.571 0 0 0 0 1.143H8a.571.571 0 0 0 0-1.143H6.857zM2.286 8H4.57a.571.571 0 0 0 0-1.143H2.286a.571.571 0 0 0 0 1.143zm16.571-2.857c0 .315.256.571.572.571h1.142a.571.571 0 0 0 0-1.143H19.43a.571.571 0 0 0-.572.572zm-1.143 0a.571.571 0 0 0-.571-.572H12.57a.571.571 0 0 0 0 1.143h4.572a.571.571 0 0 0 .571-.571zm-15.428.571h8a.571.571 0 0 0 0-1.143h-8a.571.571 0 0 0 0 1.143zm5.143-2.857c0 .316.255.572.571.572h11.429a.571.571 0 0 0 0-1.143H8a.571.571 0 0 0-.571.571zm-5.143.572h3.428a.571.571 0 0 0 0-1.143H2.286a.571.571 0 0 0 0 1.143zm0-2.286H16A.571.571 0 0 0 16 0H2.286a.571.571 0 0 0 0 1.143z')
const PnpmMark = mark('M0 0v7.5h7.5V0zm8.25 0v7.5h7.498V0zm8.25 0v7.5H24V0zM2 2h3.5v3.5H2zm8.25 0h3.498v3.5H10.25zm8.25 0H22v3.5h-3.5zM8.25 8.25v7.5h7.498v-7.5zm8.25 0v7.5H24v-7.5zm2 2H22v3.5h-3.5zM0 16.5V24h7.5v-7.5zm8.25 0V24h7.498v-7.5zm8.25 0V24H24v-7.5z')
const ChartMark = mark('M12 0L1.605 6v12L12 24l10.395-6V6zm0 1.41l9.172 5.295v10.59L12 22.59l-9.172-5.295V6.705zM5.902 8.334c-1.306 0-1.983.956-2.574 2.41v6.262L12 22.014l8.672-5.008v-5.971c-.447-.264-.894-.412-1.336-.412-4.275 0-3.97 4.885-6.717 5.8-2.748.917-3.511-8.089-6.717-8.089zm12.364.457c-2.9 0-2.137 4.732-5.342 4.732-1.63 0-2.52-1.317-3.477-1.981.148.326.3.655.442.98.467 1.068.922 2.09 1.379 2.734.228.322.455.541.644.644a.595.595 0 0 0 .549.05c.558-.187.968-.571 1.36-1.112.39-.541.74-1.228 1.154-1.916.413-.688.894-1.385 1.59-1.918.695-.534 1.607-.881 2.77-.881.465 0 .908.136 1.337.352v-.121c-.633-.849-1.348-1.563-2.406-1.563zm-6.68.152c-.868 0-1.491.82-2.076 2.06.094.055.192.106.277.167 1.06.761 1.798 1.853 3.137 1.853.678 0 1.067-.218 1.418-.585-.722-1.546-1.432-3.492-2.756-3.495Z')
const RailsMark = mark('M.741 19.365h8.36s-1.598-7.291 3.693-10.243l.134-.066c1.286-.637 4.907-2.431 10.702 1.854.19-.159.37-.286.37-.286s-5.503-5.492-11.63-4.878c-3.079.275-6.867 3.079-9.09 6.783C1.058 16.233.741 19.365.741 19.365Zm8.804-.783a10.682 10.682 0 0 1-.127-1.333l1.143.412c.063.498.159.963.254 1.376l-1.27-.455Zm-7.799-4.317L.529 13.82c-.201.455-.423.984-.529 1.27l1.217.444c.137-.359.36-.878.529-1.269Zm7.831.296.857.677c.042-.413.116-.825.222-1.238l-.762-.603c-.137.391-.233.783-.317 1.164Zm2.042-2.646-.508-.762c.191-.243.413-.486.656-.709l.476.72a5.958 5.958 0 0 0-.624.751ZM4.19 8.878l.752.656c-.254.265-.498.551-.72.836l-.815-.698c.244-.265.508-.529.783-.794Zm9.799 1.027-.243-.73c.265-.117.571-.233.931-.339l.233.698a6.82 6.82 0 0 0-.921.371Zm3.122-.656.042-.667c.339.021.688.064 1.048.138l-.042.656a5.859 5.859 0 0 0-1.048-.127ZM8.942 6.392l-.476-.731c-.265.138-.54.286-.826.455l.487.741c.275-.169.54-.328.815-.465Zm9.217-.053.042-.709c-.095-.053-.36-.18-1.026-.371l-.043.699c.349.116.688.243 1.027.381ZM13.238 5.28h.106l-.212-.645c-.328 0-.666.021-1.016.063l.201.625a8.87 8.87 0 0 1 .921-.043Z')
const SwiperMark = mark('M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm4.884 17.908a4.328 4.328 0 0 1-1.092 1.488 4.817 4.817 0 0 1-1.644.936c-.632.216-1.308.324-2.028.324s-1.368-.1-1.944-.3c-.576-.2-1.088-.464-1.536-.792s-.832-.704-1.152-1.128a6.563 6.563 0 0 1-.768-1.284l1.68-1.008c.144.336.332.66.564.972.232.312.5.588.804.828a3.697 3.697 0 0 0 2.328.792c.4 0 .788-.056 1.164-.168.376-.112.708-.28.996-.504.288-.224.52-.5.696-.828.176-.328.264-.716.264-1.164 0-.432-.084-.804-.252-1.116a2.955 2.955 0 0 0-.684-.84 5 5 0 0 0-1.032-.672c-.4-.2-.832-.412-1.296-.636a44.725 44.725 0 0 1-1.644-.816 7.592 7.592 0 0 1-1.488-1.008 4.752 4.752 0 0 1-1.068-1.332c-.272-.504-.408-1.092-.408-1.764 0-.56.104-1.116.312-1.668a4.474 4.474 0 0 1 .912-1.476c.4-.432.9-.784 1.5-1.056s1.3-.408 2.1-.408c.592 0 1.14.076 1.644.228a5.98 5.98 0 0 1 2.412 1.38c.304.288.552.568.744.84l-1.512 1.224a4.172 4.172 0 0 0-1.284-1.188 4.204 4.204 0 0 0-.924-.408 3.634 3.634 0 0 0-1.08-.156c-.464 0-.868.072-1.212.216a2.692 2.692 0 0 0-.876.576c-.24.24-.42.516-.54.828-.12.312-.18.628-.18.948 0 .4.088.748.264 1.044.176.296.424.572.744.828s.712.504 1.176.744c.464.24.984.488 1.56.744.64.288 1.22.588 1.74.9.52.312.96.652 1.32 1.02.36.368.636.784.828 1.248.192.464.288 1.008.288 1.632 0 .736-.132 1.396-.396 1.98z')
const SolidMark = mark('M11.558.788A9.082 9.082 0 0 0 9.776.99l-.453.15c-.906.303-1.656.755-2.1 1.348l-.301.452-2.035 3.528c.426-.387.974-.698 1.643-.894h.001l.613-.154h.001a8.82 8.82 0 0 1 1.777-.206c2.916-.053 6.033 1.148 8.423 2.36 2.317 1.175 3.888 2.32 3.987 2.39L24 5.518c-.082-.06-1.66-1.21-3.991-2.386-2.393-1.206-5.521-2.396-8.45-2.343zM8.924 5.366a8.634 8.634 0 0 0-1.745.203l-.606.151c-1.278.376-2.095 1.16-2.43 2.108-.334.948-.188 2.065.487 3.116.33.43.747.813 1.216 1.147L12.328 10h.001a6.943 6.943 0 0 1 6.013 1.013l2.844-.963c-.17-.124-1.663-1.2-3.91-2.34-2.379-1.206-5.479-2.396-8.352-2.344zm5.435 4.497a6.791 6.791 0 0 0-1.984.283L2.94 13.189 0 18.334l9.276-2.992a6.945 6.945 0 0 1 7.408 2.314v.001c.695.903.89 1.906.66 2.808l2.572-4.63c.595-1.041.45-2.225-.302-3.429a6.792 6.792 0 0 0-5.255-2.543zm-3.031 5.341a6.787 6.787 0 0 0-2.006.283L.008 18.492c.175.131 2.02 1.498 4.687 2.768 2.797 1.332 6.37 2.467 9.468 1.712l.454-.152h.002c1.278-.376 2.134-1.162 2.487-2.09.353-.93.207-2.004-.541-2.978a6.791 6.791 0 0 0-5.237-2.548z')
const LeafletMark = mark('M17.69 0c-.355.574-8.432 4.74-10.856 8.649-2.424 3.91-3.116 6.988-2.237 9.882.879 2.893 2.559 2.763 3.516 3.717.958.954 2.257 2.113 4.332 1.645 2.717-.613 5.335-2.426 6.638-7.508 1.302-5.082.448-9.533-.103-11.99A35.395 35.395 0 0 0 17.69 0zm-.138.858l-9.22 21.585-.574-.577Z')

type Variant = 'accent' | 'ink' | 'ring'

interface OrbitNode {
    radius: number
    duration: number
    restAngle: number
    size: number
    variant: Variant
    labelled?: boolean
    moon?: number
}

interface OrbitPhase {
    radius: number
    duration: number
    phase: number
}

// The most-starred repositories fill these tracks in order; the inner four name their latest merged PR.
const NODES: OrbitNode[] = [
    { radius: 130, duration: 12, restAngle: -42, size: 25, variant: 'accent', labelled: true },
    { radius: 195, duration: 21.6, restAngle: 28, size: 20, variant: 'ink', labelled: true, moon: 18 },
    { radius: 285, duration: 24, restAngle: -132, size: 18, variant: 'accent', labelled: true },
    { radius: 355, duration: 27, restAngle: 118, size: 26, variant: 'ring', labelled: true },
    { radius: 425, duration: 36, restAngle: -12, size: 19, variant: 'ring' },
    { radius: 480, duration: 54, restAngle: -86, size: 25, variant: 'ink', moon: 14.4 },
    { radius: 540, duration: 72, restAngle: 156, size: 26, variant: 'ring', moon: 43.2 }
]
// Keyed by contribution id. A repository without a mark shows its initial.
const MARKS = new Map<string, ComponentType<{ className?: string }>>([
    ['tabby', BellRing],
    ['chartjs', ChartMark],
    ['rails', RailsMark],
    ['prettier', PrettierMark],
    ['leaflet', LeafletMark],
    ['swiper', SwiperMark],
    ['pnpm', PnpmMark],
    ['solid', SolidMark]
])
const RINGS = [130, 195, 285, 355, 425, 480, 540]
// The most-starred projects named around the text orbit.
const CASES_LIMIT = 18
// Repositories listed before the panel is expanded; the data is sorted by stars.
const PANEL_LIMIT = 16
const LINK_REACH = 0.5
const LINK_STRENGTH = 0.5

const formatDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const formatStars = (count: number) => count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count)

const Dot: FC<{ dotRef?: Ref<HTMLSpanElement> }> = ({ dotRef }): ReactNode => (
    <span ref={dotRef} aria-hidden className='cn-dot ml-[0.06em] inline-block size-[0.3em] rounded-full bg-ember' />
)

export const Constellation: FC<OpenSourceProps> = ({ openSource }): ReactNode => {
    const { contributions, prCount, repoCount, stars, period } = openSource
    const cases = contributions.slice(0, CASES_LIMIT).map(repo => `${repo.project} · `).join('')
    const [activeId, setActiveId] = useState('prettier')
    const [showAll, setShowAll] = useState(false)
    const [centerOpen, dispatchCenter] = useReducer(centerReducer, false)
    const sectionRef = useRef<HTMLElement>(null)
    const stickyRef = useRef<HTMLDivElement>(null)
    const fieldRef = useRef<HTMLDivElement>(null)
    const plexusRef = useRef<HTMLCanvasElement>(null)
    const casesRef = useRef<HTMLCanvasElement>(null)
    const guestRef = useRef<HTMLDivElement>(null)
    const centerRef = useRef<HTMLDivElement>(null)
    const moreRef = useRef<HTMLButtonElement>(null)
    const titleRef = useRef<HTMLHeadingElement>(null)
    const titleDotRef = useRef<HTMLSpanElement>(null)
    const bornRef = useRef({ top: 0, rich: false, viewport: 0, born: false })
    const flyJobRef = useRef<FrameJob>({})
    const fieldRefreshRef = useRef(new Set<() => void>())

    // The system is born once visible, and rests while off-screen.
    useEffect(() => {
        const section = sectionRef.current
        const field = fieldRef.current
        if (!section || !field) return
        bornRef.current.rich = richMotion()

        const visibility = new IntersectionObserver(([entry]) => {
            field.classList.toggle('is-paused', !entry.isIntersecting)
        }, { rootMargin: '20% 0px' })
        visibility.observe(section)

        return () => visibility.disconnect()
    }, [])

    const bornJob: FrameJob = {
        read: () => {
            bornRef.current.top = sectionRef.current?.getBoundingClientRect().top ?? 0
            bornRef.current.viewport = window.innerHeight
        },
        write: () => {
            const field = fieldRef.current
            if (!field) return
            const { top, rich, viewport } = bornRef.current
            const born = rich ? top < viewport * 0.05 : top < viewport * 0.7
            if (born === bornRef.current.born) return
            bornRef.current.born = born
            field.classList.toggle('is-born', born)
            for (const refresh of fieldRefreshRef.current) refresh()
        }
    }
    useRangeObserver(sectionRef, bornJob, '60% 0px')
    useRangeObserver(sectionRef, flyJobRef.current, '60% 0px')

    // Plexus: faint lines between bodies that drift within reach, the cursor included.
    useEffect(() => {
        const sticky = stickyRef.current
        const field = fieldRef.current
        const canvas = plexusRef.current
        const section = sectionRef.current
        if (!sticky || !field || !canvas || !section || prefersReducedMotion() || isLowPowerDevice()) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        let tracks: OrbitPhase[] | null = null
        let guest: OrbitPhase | null = null
        let ink = '#0e0e0d'
        let styled = false

        let pointer: { x: number; y: number } | null = null
        const onMove = (event: PointerEvent) => {
            pointer = { x: event.clientX, y: event.clientY }
        }
        const onLeave = () => {
            pointer = null
        }
        const fine = finePointer()
        if (fine) {
            sticky.addEventListener('pointermove', onMove, { passive: true })
            sticky.addEventListener('pointerleave', onLeave)
        }

        let boxLeft = 0
        let boxTop = 0
        let boxWidth = 0
        let boxHeight = 0
        let fieldHeight = 0
        let reach = 0
        let backingWidth = 0
        let backingHeight = 0
        let dpr = 1
        let resize = false
        let last = 0
        // The sticky box only moves while it is still in flow, so its rect survives until a scroll or resize.
        let stop: (() => void) | null = null
        let layoutDirty = true
        const onLayout = () => {
            if (!stop) return
            layoutDirty = true
        }
        window.addEventListener('scroll', onLayout, { passive: true })
        window.addEventListener('resize', onLayout, { passive: true })

        let scaling = false
        const onTransitionRun = (event: TransitionEvent) => {
            if (event.propertyName !== 'scale') return
            scaling = true
            layoutDirty = true
        }
        const onTransitionEnd = (event: TransitionEvent) => {
            if (event.propertyName !== 'scale') return
            scaling = false
            layoutDirty = true
        }
        const refresh = () => {
            layoutDirty = true
        }
        fieldRefreshRef.current.add(refresh)
        field.addEventListener('transitionrun', onTransitionRun)
        field.addEventListener('transitionend', onTransitionEnd)
        field.addEventListener('transitioncancel', onTransitionEnd)

        let points: { x: number; y: number }[] = []
        let live = false
        let due = false
        let skip = 0
        const plexusJob: FrameJob = {
            read: () => {
                if (!tracks) {
                    tracks = Array.from(field.querySelectorAll<HTMLElement>('[data-track]')).map(el => ({
                        radius: Number(el.style.getPropertyValue('--r')),
                        duration: Number(el.dataset.dur) || 1,
                        phase: 0
                    }))
                    const guestTrack = field.querySelector<HTMLElement>('[data-guest-track]')
                    guest = guestTrack
                        ? { radius: 165, duration: Number(guestTrack.dataset.dur) || 1, phase: 0 }
                        : null
                }

                // CSS drives the bodies; the plexus only needs their phase, advanced by elapsed frame time while unpaused.
                const now = performance.now()
                const paused = field.classList.contains('is-paused')
                if (!last) last = now
                const dt = (now - last) / 1000
                last = now
                if (!paused) {
                    for (const track of tracks) track.phase = (track.phase + dt / track.duration) % 1
                    if (guest) guest.phase = (guest.phase + dt / guest.duration) % 1
                }

                live = !paused && field.classList.contains('is-born')
                if (!live) return
                if (scaling) layoutDirty = true
                if (layoutDirty) {
                    layoutDirty = false
                    const box = sticky.getBoundingClientRect()
                    boxLeft = box.left
                    boxTop = box.top
                    boxWidth = box.width
                    boxHeight = box.height
                    fieldHeight = field.getBoundingClientRect().height
                    reach = fieldHeight * LINK_REACH
                    if (!styled) {
                        styled = true
                        ink = getComputedStyle(sticky).getPropertyValue('--ink').trim() || '#0e0e0d'
                    }
                    dpr = Math.min(window.devicePixelRatio || 1, 2)
                    backingWidth = Math.round(boxWidth * dpr)
                    backingHeight = Math.round(boxHeight * dpr)
                    // Resizing the backing store clears it, so only touch it when the box really changed.
                    resize = canvas.width !== backingWidth || canvas.height !== backingHeight
                }
                // Orbit periods run 12s to 72s: a 20Hz sample moves under 2px, so two frames in three are wasted.
                due = resize || skip++ % 3 === 0
                if (!due) return
                const cx = boxWidth / 2
                const cy = boxHeight / 2
                const scale = fieldHeight / 640
                points = []
                for (const track of tracks) {
                    const a = track.phase * Math.PI * 2
                    points.push({ x: cx + Math.cos(a) * track.radius * scale, y: cy + Math.sin(a) * track.radius * scale })
                }
                if (guest && guestRef.current?.classList.contains('is-in')) {
                    const a = guest.phase * Math.PI * 2
                    points.push({ x: cx + Math.cos(a) * guest.radius * scale, y: cy + Math.sin(a) * guest.radius * scale })
                }
                points.push({ x: cx, y: cy })
                if (pointer) points.push({ x: pointer.x - boxLeft, y: pointer.y - boxTop })
            },
            write: () => {
                if (!live || !due) return
                if (resize) {
                    canvas.width = backingWidth
                    canvas.height = backingHeight
                    resize = false
                }
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
                ctx.strokeStyle = ink
                ctx.lineWidth = 1
                ctx.clearRect(0, 0, boxWidth, boxHeight)
                for (let a = 0; a < points.length; a++) {
                    for (let b = a + 1; b < points.length; b++) {
                        const d = Math.hypot(points[b].x - points[a].x, points[b].y - points[a].y)
                        if (d < 16 || d >= reach) continue
                        const t = 1 - d / reach
                        ctx.globalAlpha = t * Math.sqrt(t) * LINK_STRENGTH
                        ctx.beginPath()
                        ctx.moveTo(points[a].x, points[a].y)
                        ctx.lineTo(points[b].x, points[b].y)
                        ctx.stroke()
                    }
                }
                ctx.globalAlpha = 1
            }
        }
        // Lines are drawn only while the section is on screen.
        const visible = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && !stop) {
                layoutDirty = true
                last = 0
                stop = addLoop(plexusJob)
            } else if (!entry.isIntersecting && stop) {
                stop()
                stop = null
                last = 0
            }
        }, { rootMargin: '20% 0px' })
        visible.observe(section)

        return () => {
            stop?.()
            visible.disconnect()
            fieldRefreshRef.current.delete(refresh)
            field.removeEventListener('transitionrun', onTransitionRun)
            field.removeEventListener('transitionend', onTransitionEnd)
            field.removeEventListener('transitioncancel', onTransitionEnd)
            sticky.removeEventListener('pointermove', onMove)
            sticky.removeEventListener('pointerleave', onLeave)
            window.removeEventListener('scroll', onLayout)
            window.removeEventListener('resize', onLayout)
        }
    }, [])

    // Circular case list: drawn once into a canvas, rotated by the compositor.
    useEffect(() => {
        const field = fieldRef.current
        const canvas = casesRef.current
        if (!field || !canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        let disposed = false
        let cancel: (() => void) | null = null
        let size = 0
        let style: CSSStyleDeclaration | null = null
        const glyphs = new Map<string, number>()
        let measuredFont = -1

        const drawJob: FrameJob = {
            read: () => {
                if (disposed) return
                size = field.getBoundingClientRect().width
                if (!size) return
                style = getComputedStyle(field)
            },
            write: () => {
                if (disposed || !size || !style) return
                const dpr = isLowPowerDevice() ? 1 : 2
                const width = Math.round(size * dpr)
                if (canvas.width !== width) {
                    canvas.width = width
                    canvas.height = width
                }
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
                ctx.clearRect(0, 0, size, size)
                const scale = size / 640
                const radius = 240 * scale
                const circumference = Math.PI * 2 * radius
                const chars = Array.from(cases.repeat(2))
                const family = style.fontFamily || 'sans-serif'
                ctx.fillStyle = style.getPropertyValue('--ink').trim() || '#0e0e0d'
                ctx.globalAlpha = 0.38
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                const measure = (fontSize: number) => {
                    if (fontSize !== measuredFont) {
                        measuredFont = fontSize
                        glyphs.clear()
                    }
                    ctx.font = `400 ${fontSize}px ${family}`
                    return chars.map(char => {
                        const key = `${fontSize}:${char}`
                        const cached = glyphs.get(key)
                        if (cached !== undefined) return cached
                        const width = ctx.measureText(char).width
                        glyphs.set(key, width)
                        return width
                    })
                }
                let widths = measure(9 * scale)
                let advance = widths.reduce((sum, width) => sum + width, 0)
                // If the fallback face is wider than the orbit, fit the ring rather than overlap at the seam.
                if (advance > circumference) {
                    widths = measure(9 * scale * (circumference / advance))
                    advance = widths.reduce((sum, width) => sum + width, 0)
                }
                // Share the leftover arc evenly so the seam closes without touching glyphs.
                const gap = Math.max(0, (circumference - advance) / chars.length)
                ctx.translate(size / 2, size / 2)
                let angle = 0
                for (let i = 0; i < chars.length; i++) {
                    const step = ((widths[i] + gap) / circumference) * Math.PI * 2
                    angle += step / 2
                    ctx.save()
                    ctx.rotate(angle)
                    ctx.fillText(chars[i], 0, -radius)
                    ctx.restore()
                    angle += step / 2
                }
            }
        }
        const schedule = () => {
            if (disposed) return
            cancel?.()
            cancel = requestFrame(drawJob)
        }

        const onTransitionEnd = (event: TransitionEvent) => {
            if (event.propertyName === 'scale') schedule()
        }
        const refresh = () => schedule()
        fieldRefreshRef.current.add(refresh)
        field.addEventListener('transitionend', onTransitionEnd)
        field.addEventListener('transitioncancel', onTransitionEnd)

        const observer = new ResizeObserver(schedule)
        observer.observe(field)
        document.fonts?.ready.then(() => {
            measuredFont = -1
            glyphs.clear()
            schedule()
        })

        return () => {
            disposed = true
            cancel?.()
            fieldRefreshRef.current.delete(refresh)
            field.removeEventListener('transitionend', onTransitionEnd)
            field.removeEventListener('transitioncancel', onTransitionEnd)
            observer.disconnect()
        }
    }, [cases])

    // The headline's full stop leaves the sentence and joins the orbit as a guest body.
    useEffect(() => {
        const dot = titleDotRef.current
        const guest = guestRef.current
        const title = titleRef.current
        const field = fieldRef.current
        if (!dot || !guest || !title || !field || prefersReducedMotion() || isLowPowerDevice() || window.innerWidth < 640) return

        const fly = document.createElement('div')
        fly.className = 'cn-fly'
        fly.setAttribute('aria-hidden', 'true')
        document.body.appendChild(fly)

        const DURATION = 750
        let state: 'text' | 'out' | 'orbit' | 'back' = 'text'
        let start = 0
        let fromX = 0
        let fromY = 0
        let size = 10
        let stop: (() => void) | null = null

        let pending: 'out' | 'back' | null = null
        let progress = 0
        let targetX = 0
        let targetY = 0
        const center = (el: Element) => {
            const r = el.getBoundingClientRect()

            return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
        }
        const flightJob: FrameJob = {
            read: () => {
                progress = Math.min(1, (performance.now() - start) / DURATION)
                const target = state === 'out' ? center(guest) : center(dot)
                targetX = target.x
                targetY = target.y
            },
            write: () => {
                const e = 1 - Math.pow(1 - progress, 3)
                const x = fromX + (targetX - fromX) * e
                const y = fromY + (targetY - fromY) * e
                fly.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0)`
                if (progress < 1) return
                stop?.()
                stop = null
                fly.classList.remove('is-flying')
                if (state === 'out') {
                    state = 'orbit'
                    guest.classList.add('is-in')
                } else {
                    state = 'text'
                    dot.classList.remove('is-away')
                }
            }
        }
        const flyJob = flyJobRef.current
        flyJob.read = () => {
            const r = title.getBoundingClientRect()
            const middle = (r.top + r.bottom) / 2 / window.innerHeight
            const born = field.classList.contains('is-born')
            pending = null
            if (state === 'text' && born && middle < 0.62) pending = 'out'
            else if (state === 'orbit' && (!born || middle > 0.72)) pending = 'back'
            if (!pending) return
            const from = pending === 'out' ? center(dot) : center(guest)
            fromX = from.x
            fromY = from.y
            size = Math.max(6, (field.getBoundingClientRect().width / 640) * 12)
        }
        flyJob.write = () => {
            if (!pending) return
            const direction = pending
            pending = null
            fly.style.width = `${size}px`
            fly.style.height = `${size}px`
            fly.style.transform = `translate3d(${(fromX - size / 2).toFixed(1)}px, ${(fromY - size / 2).toFixed(1)}px, 0)`
            fly.classList.add('is-flying')
            if (direction === 'out') dot.classList.add('is-away')
            else guest.classList.remove('is-in')
            state = direction
            start = performance.now()
            stop?.()
            stop = addLoop(flightJob)
        }

        return () => {
            flyJob.read = undefined
            flyJob.write = undefined
            stop?.()
            fly.remove()
        }
    }, [])

    // The centre disc opens in place; Escape or an outside press closes it.
    useEffect(() => {
        if (!centerOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') dispatchCenter({ type: 'escape' })
        }
        const onDown = (event: PointerEvent) => {
            if (!centerRef.current?.contains(event.target as Node)) dispatchCenter({ type: 'outside' })
        }
        window.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onDown)

        return () => {
            window.removeEventListener('keydown', onKey)
            document.removeEventListener('pointerdown', onDown)
        }
    }, [centerOpen])

    // Collapsing removes a tall block above the button, so bring the button back into view.
    const toggleAll = () => {
        flushSync(() => setShowAll(!showAll))
        if (showAll) moreRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
    }

    return (
        <section ref={sectionRef} id='open-source' data-tone='bone' className='cn-section tone-bone relative'>
            <svg aria-hidden className='hidden'>
                <defs>
                    <ArrowUpRight id='open-source-pr-arrow' />
                </defs>
            </svg>

            <div ref={stickyRef} className='cn-sticky'>
                <canvas ref={plexusRef} aria-hidden className='cn-plexus pointer-events-none absolute inset-0 size-full' />

                <div className='cn-anchor' aria-hidden>
                    <div ref={fieldRef} className='cn-field is-paused'>
                        <svg viewBox='-320 -320 640 640' className='absolute inset-0 size-full overflow-visible'>
                            {RINGS.map(r => <circle key={r} className='cn-ring' r={r} />)}
                        </svg>

                        <canvas ref={casesRef} aria-hidden className='cn-cases pointer-events-none absolute inset-0 size-full' />

                        <div data-guest-track data-dur='13.5' className='cn-track' style={{ ['--r' as string]: '165', ['--dur' as string]: '13.5s' }}>
                            <div className='cn-offset'>
                                <div ref={guestRef} className='cn-guest' />
                            </div>
                        </div>

                        {NODES.slice(0, repoCount).map((node, index) => {
                            const repo = contributions[index]
                            const Icon = MARKS.get(repo.id)

                            return (
                                <div
                                    key={node.radius}
                                    data-track
                                    data-dur={node.duration}
                                    className='cn-track'
                                    style={{
                                        ['--r' as string]: String(node.radius),
                                        ['--s' as string]: String(node.size),
                                        ['--dur' as string]: `${node.duration}s`,
                                        ['--a' as string]: `${node.restAngle}deg`
                                    }}
                                >
                                    <div className='cn-offset'>
                                        <div className='cn-counter' style={{ ['--dur' as string]: `${node.duration}s` }}>
                                            <div aria-hidden className={cn('cn-body', `is-${node.variant}`)}>
                                                {Icon
                                                    ? <Icon className='size-[48%] stroke-[1.8]' />
                                                    : (
                                                        <span className='font-bold leading-none' style={{ fontSize: `calc(${node.size} * var(--u))` }}>
                                                            {repo.project.charAt(0).toUpperCase()}
                                                        </span>
                                                    )}
                                            </div>
                                            {node.labelled && <span className='cn-label'>{repo.project.toLowerCase()} #{repo.prs[0].number}</span>}
                                        </div>
                                        {node.moon && (
                                            <div
                                                className='cn-track'
                                                style={{
                                                    ['--r' as string]: String(node.size + 13),
                                                    ['--dur' as string]: `${node.moon}s`
                                                }}
                                            >
                                                <div className='cn-offset'>
                                                    <div className='cn-moon' />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                <div
                    ref={centerRef}
                    role='button'
                    tabIndex={0}
                    aria-expanded={centerOpen}
                    aria-label='Your team next?'
                    onClick={() => dispatchCenter({ type: 'toggle' })}
                    onKeyDown={event => {
                        if (event.target !== event.currentTarget) return
                        if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            dispatchCenter({ type: 'toggle' })
                        }
                    }}
                    className={cn(
                        'cn-center absolute left-1/2 top-1/2 z-10 grid place-items-center rounded-full bg-ember text-ink',
                        centerOpen && 'is-open'
                    )}
                >
                    <span className='cn-center-inner flex flex-col items-center text-center opacity-0 pointer-events-none'>
                        <span className='text-small font-bold leading-tight'>Your team next?</span>
                        <a
                            href='#contact'
                            onClick={event => {
                                event.stopPropagation()
                                dispatchCenter({ type: 'cta' })
                            }}
                            className='mt-1.5 rounded-full bg-ink px-2.5 py-1 text-micro font-semibold text-bone transition-transform duration-150 hover:-translate-y-px active:scale-[0.97]'
                        >
                            Contact &darr;
                        </a>
                    </span>
                </div>
            </div>

            <div className='cn-flow relative z-20 grid gap-10 px-5 pb-[30svh] sm:px-10 md:grid-cols-12'>
                <h2 ref={titleRef} className='cn-title display text-display font-bold md:col-span-6'>
                    {prCount} merges<Dot dotRef={titleDotRef} />
                    <br />
                    {stars} stars of pull<Dot />
                </h2>

                <div className='cn-panel tone-ember rounded-[14px] p-6 sm:p-8 md:col-span-6 md:col-start-7 lg:col-span-5 lg:col-start-8'>
                    <p className='text-body leading-relaxed'>
                        {prCount} pull requests merged across {repoCount} open-source repositories with {stars} combined GitHub stars ({period}). Each one ships a targeted change verified through maintainer review.
                    </p>
                    <ul id='open-source-repos' className='mt-6 flex flex-col border-t border-ink/25'>
                        {contributions.map((repo, index) => {
                            const open = repo.id === activeId

                            return (
                                <li key={repo.id} hidden={!showAll && index >= PANEL_LIMIT} className='border-b border-ink/25'>
                                    <button
                                        type='button'
                                        aria-expanded={open}
                                        aria-controls={`pr-${repo.id}`}
                                        onClick={() => setActiveId(current => current === repo.id ? '' : repo.id)}
                                        className='flex w-full items-baseline gap-4 py-4 text-left'
                                    >
                                        <span className={cn('size-3 shrink-0 self-center rounded-full border-2 border-ink transition-colors duration-300', open && 'bg-ink')} />
                                        <span className='text-title font-semibold tracking-[-0.02em]'>{repo.project}</span>
                                        <span className='ml-auto font-mono text-data tabular text-muted-ember'>
                                            {repo.prs.length > 1 ? `${repo.prs.length} PRs` : `#${repo.prs[0].number}`} · {formatStars(repo.stars)}
                                        </span>
                                    </button>
                                    <div id={`pr-${repo.id}`} className='expand' data-open={open} inert={!open || undefined} aria-hidden={!open} role='region' aria-label={`${repo.project} pull requests`}>
                                        <div>
                                            <div className='flex flex-col gap-4 pb-6 pl-7'>
                                                <p className='font-mono text-data text-muted-ember'>{repo.repo} · {repo.area}</p>
                                                {repo.prs.map(pr => (
                                                    <div key={pr.number} className='flex flex-col gap-3'>
                                                        <a href={pr.url} target='_blank' rel='noreferrer' className='link-underline inline-flex items-center gap-1 text-body font-semibold leading-snug'>
                                                            #{pr.number} · {pr.title} ({formatDate(pr.mergedAt)})
                                                            <svg viewBox='0 0 24 24' className='size-4 shrink-0' aria-hidden>
                                                                <use href='#open-source-pr-arrow' />
                                                            </svg>
                                                        </a>
                                                        {pr.points && (
                                                            <ul className='flex flex-col gap-2 text-body'>
                                                                {pr.points.map(point => (
                                                                    <li key={point} className='flex gap-3'>
                                                                        <span aria-hidden className='mt-[0.6em] size-1.5 shrink-0 rounded-full bg-ink' />
                                                                        {point}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                    {repoCount > PANEL_LIMIT && (
                        <button
                            ref={moreRef}
                            type='button'
                            aria-expanded={showAll}
                            aria-controls='open-source-repos'
                            onClick={toggleAll}
                            className='link-underline mt-6 text-body font-semibold'
                        >
                            {showAll ? 'Show fewer' : `Show all ${repoCount} repositories`}
                        </button>
                    )}
                </div>
            </div>
        </section>
    )
}
