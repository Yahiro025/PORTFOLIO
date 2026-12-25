import type { FC, ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { PORTRAIT } from '@/constants/client'

interface HeroPortraitProps {
    className?: string
}

export const HeroPortrait: FC<HeroPortraitProps> = ({ className }): ReactNode => (
    <div className={cn('aspect-[3/4]', className || 'relative')}>
        <picture className='contents'>
            <source media='(pointer:coarse)' srcSet={PORTRAIT.src} />
            <img
                src={PORTRAIT.src}
                srcSet={PORTRAIT.srcSet}
                sizes={PORTRAIT.sizes}
                width={PORTRAIT.width}
                height={PORTRAIT.height}
                alt='Photo of Bennett Payoyo'
                fetchPriority='high'
                draggable={false}
                className='size-full object-contain'
            />
        </picture>
    </div>
)
