import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'

import { useCallback, useEffect, useRef, useState } from 'react'

import { AccordionRow } from '@/components/landing/accordion-row'
import { projects } from '@/constants/folio'
import { addLoop } from '@/lib/frame'
import { isLowPowerDevice } from '@/lib/motion'

// Intrinsic sizes of the five WebP posters: width and height reserve the box before decode.
const POSTER_SIZE: Record<string, { width: number; height: number }> = {
    '/previews/bantayog-login.webp': { width: 1600, height: 1000 },
    '/previews/bikol-dictionary-home.webp': { width: 1600, height: 1000 },
    '/previews/reviewer.webp': { width: 1512, height: 806 },
    '/previews/scholaraid-home.webp': { width: 1600, height: 975 },
    '/previews/tanglaw-home.webp': { width: 1600, height: 1000 }
}

export const WorkIndex: FC = (): ReactNode => {
    // Index of the one open row; null means all closed. Strict equality keeps row 0 valid.
    const [closed, setClosed] = useState<number | null>(0)
    const [poster, setPoster] = useState<string | null>(null)
    const [lensEnabled, setLensEnabled] = useState(false)
    const lensRef = useRef<HTMLDivElement>(null)

    const toggle = useCallback((index: number) => {
        setClosed(current => current === index ? null : index)
        setPoster(null)
    }, [])
    const hoverPoster = useCallback((next: string | null) => {
        setPoster(lensEnabled ? next : null)
    }, [lensEnabled])

    useEffect(() => {
        setLensEnabled(!isLowPowerDevice() && window.matchMedia('(hover: hover) and (pointer: fine)').matches)
    }, [])

    // The lens trails the pointer on devices that hover.
    useEffect(() => {
        if (!lensEnabled) return
        const lens = lensRef.current
        if (!lens) return
        const section = lens.closest('section')
        if (!section) return

        let tx = 0
        let ty = 0
        let x = 0
        let y = 0
        let near = false
        let primed = false
        let stop: (() => void) | null = null

        const place = () => {
            lens.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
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

        // Off-screen the lens is invisible: keep it on the pointer without animating.
        const observer = new IntersectionObserver(([entry]) => {
            near = entry.isIntersecting
        }, { rootMargin: '25% 0px' })
        observer.observe(section)

        const onMove = (event: PointerEvent) => {
            tx = event.clientX
            ty = event.clientY
            if (!near || !primed) {
                x = tx
                y = ty
                primed = true
                place()
                return
            }
            if (!stop) stop = addLoop(job)
        }
        const onLeave = () => {
            primed = false
        }

        section.addEventListener('pointermove', onMove, { passive: true })
        section.addEventListener('pointerleave', onLeave)

        return () => {
            section.removeEventListener('pointermove', onMove)
            section.removeEventListener('pointerleave', onLeave)
            observer.disconnect()
            stop?.()
        }
    }, [lensEnabled])

    return (
        <section id='work' data-tone='ink' className='tone-ink relative'>
            <div className='grid gap-6 px-5 pb-14 pt-28 sm:px-10 md:grid-cols-12 md:items-end md:pt-36'>
                <h2 className='display text-display-lg font-bold md:col-span-7'>
                    Every project,<br />in detail<span aria-hidden className='ml-[0.06em] inline-block size-[0.3em] rounded-full bg-ember' />
                </h2>
                <p className='text-lead text-muted-ink md:col-span-4 md:col-start-9'>
                    Six builds, from a hackathon podium to live deployments. Open one for the stack, the proof, and the links.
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

            {lensEnabled && (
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
                </div>
            )}

            <div className='h-24 md:h-36' />
        </section>
    )
}
