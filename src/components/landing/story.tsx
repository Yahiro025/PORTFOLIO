import type { CSSProperties, FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'

import { Fragment, useEffect, useRef } from 'react'

import { requestFrame } from '@/lib/frame'
import { useRangeObserver } from '@/lib/hooks'
import { isLowPowerDevice, prefersReducedMotion, splitChars } from '@/lib/motion'
import { computeWindowDiff } from '@/lib/physics'
import { TOOLBOX } from '@/constants/client'

interface Chapter {
    key: string
    plain: string
    body: ReactNode
}

const CHAPTERS: Chapter[] = [
    {
        key: 'My story',
        plain: 'I’m from Bicol. I studied STEM at Bicol Regional Science High School, then came to Metro Manila for Computer Science at PUP, where I hold a 1.32 GPA, with 1.00 the top mark. I learn by building real things and reading the systems underneath them. Backend, databases and architecture pull hardest. I use AI to move faster, and tests and code review to stay honest.',
        body: <>I’m from Bicol. I studied STEM at Bicol Regional Science High School, then came to Metro Manila for Computer Science at PUP, where I hold a 1.32 GPA, with 1.00 the top mark. I learn by building real things and reading the systems underneath them. Backend, databases and architecture pull hardest. I use AI to move faster, and tests and code review to <span className='bio-underline'>stay honest.</span></>
    },
    {
        key: 'Now & before',
        plain: 'Media Partnership Lead at Seekers Guild since August 2026. Backend AI Engineering in FlyRank AI’s educational program since July 2026. Member of the Junior Blockchain Education Consortium at PUP Manila and of AWS Cloud Club PUP, October 2025 to August 2026. BS Computer Science at PUP since 2025, after a STEM diploma from Bicol Regional Science High School.',
        body: <><span className='bio-underline'>Media Partnership Lead</span> at Seekers Guild since August 2026. Backend AI Engineering in FlyRank AI’s educational program since July 2026. Member of the Junior Blockchain Education Consortium at PUP Manila and of AWS Cloud Club PUP, October 2025 to August 2026. BS Computer Science at PUP since 2025, after a STEM diploma from Bicol Regional Science High School.</>
    },
    {
        key: 'Awards',
        plain: '1st Runner-Up at the GDG on Campus PUP SparkFest Hackathon with BANTAYOG, out of 15 teams and 10 finalists, July 2026. Top 20 Finalist at the CrypTita Plays Builder Showcase at WOCEE, also with BANTAYOG.',
        body: <><span className='bio-underline'>1st Runner-Up</span> at the GDG on Campus PUP SparkFest Hackathon with BANTAYOG, out of 15 teams and 10 finalists, July 2026. Top 20 Finalist at the CrypTita Plays Builder Showcase at WOCEE, also with BANTAYOG.</>
    },
    {
        key: 'Toolbox',
        plain: TOOLBOX.join(', '),
        body: <>{TOOLBOX.join(' · ')}</>
    }
]

const WINDOW = 14

export const Story: FC = (): ReactNode => {
    const sectionRef = useRef<HTMLElement>(null)
    const inviteRef = useRef<HTMLParagraphElement>(null)
    const waveJob = useRef<FrameJob>({})
    const splitJob = useRef<FrameJob>({})
    const inviteJob = useRef<FrameJob>({})

    useRangeObserver(sectionRef, { read: () => waveJob.current.read?.(), write: () => waveJob.current.write?.() }, '80% 0px')
    useRangeObserver(sectionRef, { write: () => splitJob.current.write?.() }, '600px 0px')
    useRangeObserver(inviteRef, { write: () => inviteJob.current.write?.() }, '0px 0px -20% 0px')

    // Each chapter's text holds still while a short accent wave reads through it character-by-character.
    useEffect(() => {
        const section = sectionRef.current
        if (!section) return
        const staticMode = prefersReducedMotion() || isLowPowerDevice()
        const slots = Array.from(section.querySelectorAll<HTMLElement>('[data-slot]'))
        const keys = Array.from(section.querySelectorAll<HTMLElement>('[data-key]'))
        const posts = slots.map(slot => ({
            slot,
            text: slot.querySelector<HTMLElement>('[data-wave]'),
            hold: slot.querySelector<HTMLElement>('[data-hold]'),
            chars: [] as HTMLSpanElement[],
            underline: slot.querySelector<HTMLElement>('.bio-underline'),
            underAt: -1,
            lo: 0,
            hi: -1
        }))

        let vw = window.innerWidth
        let vh = window.innerHeight
        let holdTops: number[] = []
        let holdHeights: number[] = []
        let measurePending = false
        const measure = () => {
            holdTops = posts.map(post => post.hold ? parseFloat(getComputedStyle(post.hold).top) || 0 : 0)
            holdHeights = posts.map(post => post.hold?.offsetHeight ?? 0)
        }
        if (!staticMode && vw > 720) measure()

        let lastCurrent = -1
        let rects: DOMRect[] = []

        const setCurrent = (current: number) => {
            if (current === lastCurrent) return
            lastCurrent = current
            keys.forEach((key, index) => key.classList.toggle('is-current', index === current))
        }

        const setWindow = (post: typeof posts[number], lo: number, hi: number) => {
            if (lo === post.lo && hi === post.hi) return
            const { add, remove } = computeWindowDiff(post.lo, post.hi, lo, hi, post.chars.length)
            for (const index of remove) post.chars[index].classList.remove('is-hot')
            for (const index of add) post.chars[index].classList.add('is-hot')
            post.lo = lo
            post.hi = hi
        }

        const update = () => {
            const stacked = vw <= 720
            let current = -1

            posts.forEach((post, index) => {
                const rect = rects[index]
                if (!rect) return
                if (rect.top < vh * 0.5) current = index
                if (stacked || !post.hold || staticMode) {
                    setWindow(post, 0, -1)
                    post.underline?.classList.toggle('is-drawn', rect.top < vh * 0.55)

                    return
                }
                const holdTop = holdTops[index]
                const travel = rect.height - holdHeights[index]
                const t = travel > 0 ? Math.min(1, Math.max(0, (holdTop - rect.top) / travel)) : 0
                const front = Math.floor(t * (post.chars.length + WINDOW * 2)) - WINDOW
                setWindow(post, front - WINDOW + 1, front)
                post.underline?.classList.toggle('is-drawn', post.underAt >= 0 && front >= post.underAt)
            })
            setCurrent(current)
        }

        const wave: FrameJob = {
            read: () => {
                vw = window.innerWidth
                vh = window.innerHeight
                if (measurePending && !staticMode && vw > 720) {
                    measure()
                    measurePending = false
                }
                rects = posts.map(post => post.slot.getBoundingClientRect())
            },
            write: update
        }
        waveJob.current = wave

        let splitDone = staticMode
        let frameCancel: (() => void) | null = null
        const schedule = () => {
            frameCancel?.()
            frameCancel = requestFrame(wave)
        }
        const reflow: FrameJob = { write: schedule }
        splitJob.current = {
            write: () => {
                if (splitDone || window.innerWidth <= 720) return
                splitDone = true
                posts.forEach(post => {
                    if (!post.text) return
                    post.chars = splitChars(post.text, 'z')
                    for (const char of post.chars) char.classList.remove('is-hot')
                    const firstUnder = post.underline?.querySelector<HTMLElement>('.z')
                    post.underAt = firstUnder ? post.chars.indexOf(firstUnder) : -1
                    post.lo = 0
                    post.hi = -1
                })
                measurePending = true
                frameCancel?.()
                frameCancel = requestFrame(reflow)
            }
        }
        inviteJob.current = {
            write: () => {
                if (inviteRef.current?.classList.contains('is-risen')) return
                inviteRef.current?.classList.add('is-risen')
            }
        }

        let resizeTimer = 0
        const onResize = () => {
            window.clearTimeout(resizeTimer)
            resizeTimer = window.setTimeout(() => {
                measurePending = true
                schedule()
            }, 150)
        }
        window.addEventListener('resize', onResize, { passive: true })

        return () => {
            window.removeEventListener('resize', onResize)
            window.clearTimeout(resizeTimer)
            frameCancel?.()
            waveJob.current = {}
            splitJob.current = {}
            inviteJob.current = {}
        }
    }, [])

    const rows = CHAPTERS.length

    return (
        <section ref={sectionRef} id='about' data-tone='ink' className='bio tone-ink relative px-5 pb-[18svh] pt-[16svh] sm:px-10'>
            <div className='bio-grid'>
                <div className='bio-label-halt' style={{ gridRow: `1 / ${rows + 1}` }}>
                    <h2 className='bio-label display text-heading font-bold'>About/</h2>
                </div>

                {CHAPTERS.map((chapter, i) => (
                    <Fragment key={chapter.key}>
                        <div className='bio-key-halt' style={{ gridRow: `${i + 1} / ${rows + 1}`, ['--i' as string]: i } as CSSProperties}>
                            <h3 data-key className='bio-key display text-heading font-bold'>{chapter.key}</h3>
                        </div>
                        <div data-slot className='bio-slot' style={{ gridRow: i + 1 }}>
                            <div data-hold className='bio-hold'>
                                <p className='sr-only'>{chapter.plain}</p>
                                <p data-wave aria-hidden className='bio-text text-statement'>{chapter.body}</p>
                            </div>
                        </div>
                    </Fragment>
                ))}
            </div>

            <p ref={inviteRef} className='bio-invite display mx-auto mt-[22svh] max-w-[18ch] text-center text-display font-bold'>
                {'Want to build something together?'.split(' ').map((word, i) => (
                    <Fragment key={word}>
                        <span className='rise-mask'>
                            <span className='rise' style={{ transitionDelay: `${(i * 0.06).toFixed(2)}s` }}>{word}</span>
                        </span>{' '}
                    </Fragment>
                ))}
            </p>
        </section>
    )
}
