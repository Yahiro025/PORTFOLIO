import type { FC, ReactNode } from 'react'
import type { OpenSourceContribution } from '@/types'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

import { formatStars } from '@/lib/utils'

interface PullRequestSheetProps {
    open: boolean
    onClose: () => void
    contributions: OpenSourceContribution[]
    prCount: number
}

const formatDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export const PullRequestSheet: FC<PullRequestSheetProps> = ({ open, onClose, contributions, prCount }): ReactNode => {
    const dialogRef = useRef<HTMLDialogElement>(null)
    const listRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog || !open) return
        if (!dialog.open) dialog.showModal()

        const hold = (event: Event) => {
            if (!listRef.current?.contains(event.target as Node)) event.preventDefault()
        }
        dialog.addEventListener('wheel', hold, { passive: false })
        dialog.addEventListener('touchmove', hold, { passive: false })

        return () => {
            dialog.removeEventListener('wheel', hold)
            dialog.removeEventListener('touchmove', hold)
        }
    }, [open])

    // Lazily mounted on demand so 50+ KB of hidden archive markup stays out of initial HTML and DOM.
    if (!open) return null

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby='pr-sheet-title'
            onClose={onClose}
            onClick={event => {
                if (event.target === event.currentTarget) event.currentTarget.close()
            }}
            className='pr-sheet'
        >
            <div className='pr-sheet-panel tone-bone flex flex-col'>
                <div className='flex items-center justify-between gap-4 px-5 py-5 sm:px-8'>
                    <h3 id='pr-sheet-title' className='text-title font-bold tracking-[-0.02em]'>{prCount} pull requests</h3>
                    <button
                        type='button'
                        aria-label='Close'
                        onClick={() => dialogRef.current?.close()}
                        className='grid size-10 shrink-0 place-items-center rounded-full bg-ink text-bone transition-transform duration-150 ease-out active:scale-[0.97]'
                    >
                        <X className='size-5' aria-hidden />
                    </button>
                </div>

                <div ref={listRef} tabIndex={0} role='region' aria-label='All merged pull requests' className='pr-sheet-list min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 sm:px-8'>
                    <ul className='border-t border-ink/20'>
                        {contributions.map(repo => (
                            <li key={repo.id} className='border-b border-ink/20 py-4'>
                                <div className='flex items-baseline justify-between gap-4'>
                                    <h4 className='text-lead font-bold tracking-[-0.01em]'>{repo.project}</h4>
                                    <span className='shrink-0 font-mono text-data tabular text-muted-bone'>{formatStars(repo.stars)} stars</span>
                                </div>
                                <ul className='mt-1 flex flex-col'>
                                    {repo.prs.map(pr => (
                                        <li key={pr.number}>
                                            <a href={pr.url} target='_blank' rel='noreferrer' className='group flex items-baseline justify-between gap-4 py-1.5 text-small'>
                                                <span className='underline decoration-transparent underline-offset-4 transition-colors duration-150 group-hover:decoration-current'>{pr.title}</span>
                                                <span className='shrink-0 font-mono text-data tabular text-muted-bone'>#{pr.number} · {formatDate(pr.mergedAt)}</span>
                                            </a>
                                            {pr.points && (
                                                <ul className='flex flex-col gap-1 pb-2 text-small text-muted-bone'>
                                                    {pr.points.map(point => <li key={point}>{point}</li>)}
                                                </ul>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </dialog>
    )
}
