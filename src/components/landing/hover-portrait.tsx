import type { FC, MouseEvent, ReactNode } from 'react'
import { useReducer, useState } from 'react'
import { initialPortraitState, portraitReducer } from '@/lib/physics'
import { cn } from '@/lib/utils'
import { PORTRAIT } from '@/constants/folio'

interface HoverPortraitProps {
    className?: string
}

export const HoverPortrait: FC<HoverPortraitProps> = ({ className }): ReactNode => {
    const [state, dispatch] = useReducer(portraitReducer, initialPortraitState)
    // The photo is a cut-out, so it has to fade away, but only once the illustration can replace it.
    const [illustrationReady, setIllustrationReady] = useState(false)
    // Keyboard activation reports detail 0, so it must toggle even after a stale mouse pointerdown.
    const onClick = (event: MouseEvent<HTMLButtonElement>) => {
        const click = { type: 'click' as const, keyboard: event.detail === 0 }

        dispatch(click)
    }

    return (
        <button
            type='button'
            aria-pressed={state.revealed}
            aria-label={state.revealed ? 'Show real photo' : 'Show illustrated portrait'}
            onPointerDown={event => dispatch({ type: 'pointerdown', pointerType: event.pointerType })}
            onPointerEnter={() => dispatch({ type: 'pointerenter' })}
            onFocus={() => dispatch({ type: 'focus' })}
            onTouchStart={() => dispatch({ type: 'touchstart' })}
            onClick={onClick}
            className={cn(
                'group block aspect-[3/4] cursor-pointer rounded-lg border-0 bg-transparent p-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                className || 'relative'
            )}
        >
            <picture className='contents'>
                <source media='(pointer:coarse)' srcSet={PORTRAIT.real.src} />
                <img
                    src={PORTRAIT.real.src}
                    srcSet={PORTRAIT.real.srcSet}
                    sizes={PORTRAIT.sizes}
                    width={PORTRAIT.width}
                    height={PORTRAIT.height}
                    alt='Photo of Bennett Payoyo'
                    fetchPriority='high'
                    className={cn(
                        'size-full object-contain transition-opacity duration-200 ease-out motion-reduce:transition-none',
                        illustrationReady && (state.revealed ? 'opacity-0' : 'group-hover:opacity-0')
                    )}
                />
            </picture>
            {state.shouldLoadIllustration && (
                <picture className='contents'>
                    <source media='(pointer:coarse)' srcSet={PORTRAIT.cartoon.src} />
                    <img
                        src={PORTRAIT.cartoon.src}
                        srcSet={PORTRAIT.cartoon.srcSet}
                        sizes={PORTRAIT.sizes}
                        width={PORTRAIT.width}
                        height={PORTRAIT.height}
                        alt='Illustrated portrait of Bennett Payoyo'
                        loading='eager'
                        decoding='async'
                        fetchPriority='low'
                        onLoad={() => setIllustrationReady(true)}
                        className={cn(
                            'absolute inset-0 size-full object-contain transition-opacity ease-out motion-reduce:transition-none',
                            state.revealed
                                ? 'opacity-100 duration-[250ms]'
                                : 'opacity-0 duration-200 group-hover:opacity-100'
                        )}
                    />
                </picture>
            )}
        </button>
    )
}
