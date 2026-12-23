import type { NextApiRequest, NextApiResponse } from 'next'

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { loadOpenSource } from '@/lib/open-source'
import { renderResume } from '@/lib/resume'

const asset = (name: string) => readFile(join(process.cwd(), 'src/assets/resume', name))

// Served as /resume.pdf through a rewrite in next.config.ts.
const handler = async (req: NextApiRequest, res: NextApiResponse): Promise<void> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD')
        res.status(405).json({ error: 'Method not allowed' })
        return
    }

    let pdf: Uint8Array | null = null

    try {
        const openSource = await loadOpenSource([])

        if (openSource) {
            const [template, font] = await Promise.all([asset('template.pdf'), asset('Carlito-Bold.ttf')])

            pdf = await renderResume(template, font, { ...openSource, date: new Date() })
        }
    } catch (error) {
        console.error('[resume] failed to render:', error instanceof Error ? error.message : 'unknown error')
    }

    // No stale-while-revalidate: after five minutes the next reader waits for current totals.
    // The static copy carries its own "as of" date and is retried sooner.
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${pdf ? 300 : 30}`)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', 'inline; filename="Bennett-Payoyo-Resume.pdf"')
    res.status(200).send(Buffer.from(pdf ?? await readFile(join(process.cwd(), 'public/resume.pdf'))))
}

export default handler
