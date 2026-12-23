import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb } from 'pdf-lib'

export interface ResumeTotals {
    prCount: number
    repoCount: number
    date: Date
}

// Position and size of the blank totals line in template.pdf, in points from the bottom left.
const TOTALS = { x: 51.02, y: 694.92, size: 11.8 }

export const totalsLine = ({ prCount, repoCount, date }: ResumeTotals): string => {
    const day = date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Manila'
    })

    return `${prCount} merged pull requests across ${repoCount} upstream repositories (as of ${day})`
}

export const renderResume = async (
    template: Uint8Array,
    font: Uint8Array,
    totals: ResumeTotals
): Promise<Uint8Array> => {
    const pdf = await PDFDocument.load(template)

    pdf.registerFontkit(fontkit)
    // fontkit's subsetter drops this font's outlines and the line renders blank, so embed all of it.
    const bold = await pdf.embedFont(font, { subset: false })

    pdf.getPage(0).drawText(totalsLine(totals), { ...TOTALS, font: bold, color: rgb(24 / 255, 40 / 255, 42 / 255) })

    return pdf.save()
}
