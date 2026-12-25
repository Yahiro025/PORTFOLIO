import type { ReactNode } from 'react'
import type { ProjectItem } from '@/types'

import { memo, useState } from 'react'
import { ArrowUpRight, Plus } from 'lucide-react'

import { ProjectAwards } from '@/components/landing/project-awards'
import { cn } from '@/lib/utils'

// Intrinsic sizes of the five WebP posters are supplied by the index that renders them.
interface AccordionRowProps {
    project: ProjectItem
    index: number
    open: boolean
    posterSize?: { width: number; height: number }
    onToggle: (index: number) => void
    onHover: (poster: string | null) => void
}

export const AccordionRow = memo(({ project, index, open, posterSize, onToggle, onHover }: AccordionRowProps): ReactNode => {
    const [seen, setSeen] = useState(open)
    if (open && !seen) setSeen(true)

    return (
        <li className='border-b border-ink-line'>
            <h3>
                <button
                    type='button'
                    aria-expanded={open}
                    aria-controls={`project-${project.id}`}
                    onClick={() => onToggle(index)}
                    onPointerEnter={event => {
                        if (event.pointerType !== 'mouse') return
                        if (!seen) setSeen(true)
                        onHover(open ? null : project.posterUrl ?? null)
                    }}
                    onPointerLeave={() => onHover(null)}
                    className='group grid w-full grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-7 text-left md:grid-cols-[minmax(0,1fr)_19rem_auto] md:py-9'
                >
                    <span
                        className={cn(
                            'display text-display-lg font-bold transition-[color,translate] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-3',
                            open ? 'text-ember' : 'group-hover:text-ember'
                        )}
                    >
                        {project.title}
                    </span>
                    <span className='col-start-1 row-start-2 flex flex-col text-small leading-snug text-muted-ink md:col-start-2 md:row-start-1'>
                        <span className='text-bone'>{project.descriptor}</span>
                        <span>{project.year} · {project.meta}</span>
                    </span>
                    <span
                        className={cn(
                            'col-start-2 row-span-2 row-start-1 grid size-12 place-items-center rounded-full border transition-[rotate,background-color,border-color,color] duration-[250ms] ease-[var(--ease-out)] md:col-start-3 md:row-span-1',
                            open ? 'rotate-45 border-ember bg-ember text-ink' : 'border-bone/30 group-hover:border-bone'
                        )}
                    >
                        <Plus className='size-5' aria-hidden />
                    </span>
                </button>
            </h3>

            <div id={`project-${project.id}`} role='region' aria-label={project.title} className='expand' data-open={open} inert={!open || undefined} aria-hidden={!open}>
                <div>
                    <div className='grid gap-8 pb-12 md:grid-cols-12 md:gap-10'>
                        {project.posterUrl && (
                            seen ? (
                                <img
                                    src={project.posterUrl}
                                    alt={`${project.title} interface`}
                                    width={posterSize?.width}
                                    height={posterSize?.height}
                                    loading='lazy'
                                    decoding='async'
                                    className='max-h-[72svh] h-auto w-full rounded-[14px] object-cover object-top md:col-span-6'
                                />
                            ) : (
                                <div
                                    aria-hidden
                                    style={posterSize ? { aspectRatio: `${posterSize.width} / ${posterSize.height}` } : undefined}
                                    className='max-h-[72svh] w-full rounded-[14px] bg-ink-2 md:col-span-6'
                                />
                            )
                        )}
                        <div className={cn('flex flex-col gap-6', project.posterUrl ? 'md:col-span-5 md:col-start-8' : 'md:col-span-7')}>
                            {project.awards?.length ? <ProjectAwards awards={project.awards} /> : null}
                            <p className='text-lead leading-relaxed'>{project.summary}</p>
                            <ul className='flex flex-col gap-2.5 text-body leading-relaxed text-muted-ink'>
                                {project.highlights.map(item => (
                                    <li key={item} className='flex gap-3'>
                                        <span aria-hidden className='mt-[0.6em] size-1.5 shrink-0 rounded-full bg-ember' />
                                        {item}
                                    </li>
                                ))}
                            </ul>
                            <p className='font-mono text-data text-muted-ink'>
                                {project.stack.join(' · ')}
                            </p>
                            <div className='flex flex-wrap gap-3'>
                                {project.liveUrl && (
                                    <a
                                        href={project.liveUrl}
                                        target='_blank'
                                        rel='noreferrer'
                                        className='inline-flex items-center gap-1.5 rounded-full bg-ember px-5 py-3 font-semibold text-ink transition-[background-color,scale] duration-[160ms] ease-[var(--ease-out)] hover:bg-ember-hot active:scale-[0.97]'
                                    >
                                        Open live site
                                        <ArrowUpRight className='size-4' aria-hidden />
                                    </a>
                                )}
                                {project.sourceUrl && (
                                    <a
                                        href={project.sourceUrl}
                                        target='_blank'
                                        rel='noreferrer'
                                        className='inline-flex items-center gap-1.5 rounded-full border border-bone/35 px-5 py-3 font-semibold transition-[background-color,border-color,color,scale] duration-[160ms] ease-[var(--ease-out)] hover:border-bone hover:bg-bone hover:text-ink active:scale-[0.97]'
                                    >
                                        Source
                                        <ArrowUpRight className='size-4' aria-hidden />
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </li>
    )
})
AccordionRow.displayName = 'AccordionRow'
