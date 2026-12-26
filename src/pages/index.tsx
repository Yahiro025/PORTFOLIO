import type { FC, ReactNode } from 'react'
import type { GetStaticProps } from 'next'
import type { HomeProps } from '@/types'

import Head from 'next/head'

import { Seo } from '@/components/generals/seo'
import { Activity } from '@/components/landing/activity'
import { Constellation } from '@/components/landing/constellation'
import { Effects } from '@/components/landing/effects'
import { Finale, SiteFooter } from '@/components/landing/finale'
import { Hero } from '@/components/landing/hero'
import { Sequence } from '@/components/landing/sequence'
import { SiteHeader } from '@/components/landing/site-header'
import { Story } from '@/components/landing/story'
import { WorkIndex } from '@/components/landing/work-index'
import { loadGitHubSnapshot } from '@/lib/github'
import { loadOpenSource } from '@/lib/open-source'
import { openSource as curatedOpenSource } from '@/constants/folio'
import { PORTRAIT } from '@/constants/client'

const Home: FC<HomeProps> = ({ github, openSource }): ReactNode => (
    <>
        <Seo description={`Bennett Payoyo, Computer Science student at PUP Manila with ${openSource.prCount} pull requests merged across ${openSource.repoCount} open-source repositories (${openSource.stars} combined stars). Backend, systems, and full-stack builds. Open to internships and freelance work.`} />

        <Head>
            <link
                rel='preload'
                as='image'
                href={PORTRAIT.src}
                type='image/webp'
                fetchPriority='high'
                imageSrcSet={PORTRAIT.srcSet}
                imageSizes={PORTRAIT.sizes}
                media='(pointer:fine)'
            />
            <link
                rel='preload'
                as='image'
                href={PORTRAIT.src}
                type='image/webp'
                fetchPriority='high'
                media='(pointer:coarse)'
            />
        </Head>

        <Effects />
        <SiteHeader />

        <div id='top-sentinel' aria-hidden className='pointer-events-none absolute left-0 top-0 h-6 w-px' />

        <main id='main'>
            <Hero openSource={openSource} />
            <Sequence openSource={openSource} />
            <Constellation openSource={openSource} />
            <WorkIndex />
            {github && <Activity github={github} openSource={openSource} />}
            <Story />
            <Finale />
        </main>

        <SiteFooter />
    </>
)

export const getStaticProps: GetStaticProps<HomeProps> = async () => {
    const [github, openSource] = await Promise.all([loadGitHubSnapshot(), loadOpenSource(curatedOpenSource)])

    // Throwing keeps the last successful page instead of publishing an empty snapshot.
    if (!github) {
        throw new Error('Unable to load the GitHub snapshot for the homepage')
    }
    if (!openSource) {
        throw new Error('Unable to load the merged pull requests for the homepage')
    }

    return {
        props: {
            github,
            openSource
        },
        // Refreshes in the background at most every five minutes; a failed fetch throws above and keeps the last good page.
        revalidate: 300
    }
}

export default Home
