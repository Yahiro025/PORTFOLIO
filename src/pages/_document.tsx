import type { FC, ReactNode } from 'react'

import {
    Html,
    Head,
    Main,
    NextScript
} from 'next/document'

// Direction contract for the landing page. Kept in the emitted markup so it survives the build.
const DIRECTION_CONTRACT = `<!--
THESIS: Bennett as a gravitational body: real code pulled into large systems. Refuses the dark card-grid developer portfolio.
OWN-WORLD: ink #0e0e0d ground, bone type, one ember #ff5b2e body; ring, disc and dot geometry, orbit rings, full-bleed ember and bone floods, Gabarito display caps, Geist Mono only for coordinates and data.
STORY: the visitor learns who Bennett is and what Bennett has proven in one viewport, drags the orbit of merged PRs, opens real projects, reads the story, and sends an email.
FIRST VIEWPORT: display-size name running behind a centred photo portrait, ring/disc/dot glyph orbiting around the head, proof line and availability bottom-left, ember tagline and live orbit readout bottom-right, Get in touch in the header and hero.
FORM: user-pinned reference (gravity-design.de grammar) over the roll; seed key 17d8f271.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, and DESIGN.md
-->`

const Document: FC = (): ReactNode => {
    return (
        <Html lang='en'>
            <Head>
                <link rel='icon' href='/favicon.ico?v=3' sizes='16x16 32x32 48x48' />
                <link rel='icon' type='image/svg+xml' href='/icon.svg?v=3' sizes='any' />
                <link rel='apple-touch-icon' href='/apple-touch-icon.png?v=3' sizes='180x180' />
                <meta name='theme-color' content='#0e0e0d' />
            </Head>

            <body className='min-h-full'>
                <noscript dangerouslySetInnerHTML={{ __html: DIRECTION_CONTRACT }} />
                <Main />
                <NextScript />
            </body>
        </Html>
    )
}

export default Document
