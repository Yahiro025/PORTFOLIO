import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { AccordionRow } from '@/components/landing/accordion-row'
import { projects } from '@/constants/client'
import { addLoop } from '@/lib/frame'
import { finePointer, isLowPowerDevice } from '@/lib/motion'

// Intrinsic sizes of the six WebP posters: width and height reserve the box before decode.
const POSTER_SIZE: Record<string, { width: number; height: number }> = {
    '/previews/arsenal-wheel.webp': { width: 1120, height: 700 },
    '/previews/bantayog-login.webp': { width: 1120, height: 700 },
    '/previews/bikol-dictionary-home.webp': { width: 1120, height: 700 },
    '/previews/reviewer.webp': { width: 1120, height: 597 },
    '/previews/scholaraid-home.webp': { width: 1120, height: 682 },
    '/previews/tanglaw-home.webp': { width: 1120, height: 700 }
}

export const WorkIndex: FC = (): ReactNode => {
    // Index of the one open row; null means all closed. Strict equality keeps row 0 valid.
    const [closed, setClosed] = useState<number | null>(0)
    const [poster, setPoster] = useState<string | null>(null)
    const [lensEnabled, setLensEnabled] = useState(false)
    const sectionRef = useRef<HTMLElement>(null)
    const lensRef = useRef<HTMLDivElement>(null)

    const toggle = useCallback((index: number) => {
        setClosed(current => current === index ? null : index)
        setPoster(null)
    }, [])
    const hoverPoster = useCallback((next: string | null) => {
        setPoster(lensEnabled ? next : null)
    }, [lensEnabled])

    useEffect(() => {
        setLensEnabled(!isLowPowerDevice() && finePointer())
    }, [])

    // The lens trails the pointer on devices that hover.
    useEffect(() => {
        if (!lensEnabled) return
        const lens = lensRef.current
        const section = sectionRef.current
        if (!lens || !section) return

        let tx = 0
        let ty = 0
        let x = 0
        let y = 0
        let stop: (() => void) | null = null

        const place = () => {
            lens.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
        }
        const job: FrameJob = {
            write: () => {
                x += (tx - x) * 0.18
                y += (ty - y) * 0.18
                place()
                if (Math.abs(tx - x) + Math.abs(ty - y) <= 0.5) {
                    stop?.()
                    stop = null
                }
            }
        }

        // Scrolling the section under a stationary mouse can enter without a pointermove.
        const onEnter = (event: PointerEvent) => {
            x = tx = event.clientX
            y = ty = event.clientY
            place()
        }
        const onMove = (event: PointerEvent) => {
            tx = event.clientX
            ty = event.clientY
            if (!stop) stop = addLoop(job)
        }
        const onLeave = () => {
            stop?.()
            stop = null
        }

        section.addEventListener('pointerenter', onEnter)
        section.addEventListener('pointermove', onMove, { passive: true })
        section.addEventListener('pointerleave', onLeave)

        return () => {
            section.removeEventListener('pointerenter', onEnter)
            section.removeEventListener('pointermove', onMove)
            section.removeEventListener('pointerleave', onLeave)
            stop?.()
        }
    }, [lensEnabled])

    return (
        <section ref={sectionRef} id='work' data-tone='ink' className='tone-ink relative'>
            <div className='grid gap-6 px-5 pb-14 pt-28 sm:px-10 md:grid-cols-12 md:items-end md:pt-36'>
                <h2 className='display text-display-lg font-bold md:col-span-7'>
                    Every project,<br />in detail<span aria-hidden className='ml-[0.06em] inline-block size-[0.3em] rounded-full bg-ember' />
                </h2>
                <p className='text-lead text-muted-ink md:col-span-4 md:col-start-9'>
                    Seven builds, from a hackathon podium to live deployments. Open one for the stack, the proof, and the links.
                </p>
            </div>

            <ul className='border-t border-ink-line px-5 sm:px-10' onPointerLeave={() => setPoster(null)}>
                {projects.map((project, index) => (
                    <AccordionRow
                        key={project.id}
                        project={project}
                        index={index}
                        open={closed === index}
                        posterSize={project.posterUrl ? POSTER_SIZE[project.posterUrl] : undefined}
                        onToggle={toggle}
                        onHover={hoverPoster}
                    />
                ))}
            </ul>

            {/* #work's content-visibility contains fixed descendants. Keep the lens in viewport coordinates. */}
            {lensEnabled && createPortal(
                <div
                    ref={lensRef}
                    aria-hidden
                    className='work-lens pointer-events-none fixed left-0 top-0 z-40 hidden size-[min(22vw,20rem)] overflow-hidden rounded-full bg-ink-2 [@media(hover:hover)_and_(pointer:fine)]:block'
                    data-on={poster ? 'true' : 'false'}
                >
                    {poster && (
                        <img
                            src={poster}
                            alt=''
                            width={POSTER_SIZE[poster]?.width}
                            height={POSTER_SIZE[poster]?.height}
                            decoding='async'
                            className='size-full object-cover'
                        />
                    )}
                </div>,
                document.body
            )}

            <div className='h-24 md:h-36' />
        </section>
    )
}
