import type {
    FeaturedPullRequest,
    OrbitCard,
    ProjectItem
} from '@/types'

export const PORTRAIT = {
    src: '/portrait-600.webp',
    srcSet: '/portrait-600.webp 600w, /portrait.webp 1080w',
    sizes: '(max-width: 767px) 72vw, 65vh',
    width: 1080,
    height: 1440
} as const

export const CONTACT = {
    email: 'bennettpayoyo3.14@gmail.com',
    linkedin: 'https://www.linkedin.com/in/bennett-payoyo/',
    github: 'https://github.com/Yahiro025',
    x: 'https://x.com/yahiro025',
    // Numeric account id. X's compose link only accepts this, not the handle; empty falls back to the profile.
    xUserId: '2099037854009802752',
    resume: '/resume.pdf',
    location: 'Metro Manila, Philippines',
    timeZone: 'Asia/Manila'
} as const

// The six shown beside the orbit, picked for the engineering rather than the star count.
export const FEATURED_PULL_REQUESTS: FeaturedPullRequest[] = [
    { id: 'tabby', number: 11811 },
    { id: 'chartjs', number: 12406 },
    { id: 'prettier', number: 20015 },
    { id: 'leaflet', number: 10386 },
    { id: 'pnpm', number: 14878 },
    { id: 'hono', number: 5423 }
]

export const projects: ProjectItem[] = [
    {
        id: 'bantayog',
        kind: 'project',
        title: 'BANTAYOG',
        descriptor: 'Blockchain-backed nutrition subsidy',
        year: 'Jul 2026',
        meta: 'Backend developer · team of 4',
        summary: 'A nutrition-subsidy prototype for LGUs, guardians, and sari-sari merchants. QR Nutri-Passes restrict redemptions to approved food purchases, Gemini helps recognise products at checkout, purchases are recorded on the Stellar testnet, and store claims are invoiced through the PayPal sandbox.',
        liveUrl: 'https://admin-bantayog.vercel.app',
        posterUrl: '/previews/bantayog-login.webp',
        stack: ['Next.js', 'Hono', 'Supabase', 'Stellar testnet', 'PayPal sandbox', 'Gemini API'],
        highlights: [
            'Server-enforced purchase rules behind QR Nutri-Pass credits',
            'Gemini product recognition and store-claim review summaries'
        ],
        role: 'Backend developer',
        awards: [
            { placement: '1st Runner-Up', organizer: 'GDG on Campus PUP', event: 'SparkFest Hackathon' },
            { placement: 'Top 20 Finalist', organizer: 'CrypTita Plays', event: 'Builder Showcase' }
        ]
    },
    {
        id: 'arsenal',
        kind: 'project',
        title: 'Arsenal',
        descriptor: 'Desktop pet for coding agents',
        year: 'Oct 2026',
        meta: 'Backend developer · team of 5',
        summary: 'Goo sits in the corner of the screen and watches Codex and Claude Code. When an agent needs you, one click opens a weapon wheel of sessions, shows exactly what would run, and sends your answer back without switching apps. Built with four teammates in one afternoon.',
        sourceUrl: 'https://github.com/Yahiro025/arsenal',
        posterUrl: '/previews/arsenal-wheel.webp',
        stack: ['Swift', 'SwiftUI', 'C#', 'WPF', 'Codex app-server', 'Claude Code hooks'],
        highlights: [
            'Codex over an authenticated local WebSocket, Claude Code through its permission hooks',
            'Every request can be answered only once, and stale ones close themselves',
            'Started on macOS, then rebuilt as a native Windows app'
        ],
        role: 'Backend developer',
        awards: [
            { placement: 'Top 5', organizer: 'UX+ PH', event: 'Codex Hackathon Manila' }
        ]
    },
    {
        id: 'bikol-dictionary',
        kind: 'project',
        title: 'Bikol Dictionary',
        descriptor: 'Bicol–Tagalog–English dictionary',
        year: 'May 2026 – now',
        meta: 'Solo build',
        summary: 'A searchable dictionary and learning app for the Bikol language, bringing together Mintz’s Bikol Dictionary, Wiktionary, LearnBikol, and community submissions, with flashcards, verb conjugations, and substitution drills.',
        sourceUrl: 'https://github.com/Yahiro025/bicol-app',
        liveUrl: 'https://bicol-app.vercel.app/',
        posterUrl: '/previews/bikol-dictionary-home.webp',
        stack: ['Next.js', 'TypeScript', 'PostgreSQL', 'Supabase', 'Prisma'],
        highlights: [
            'Full-text search across 10,000+ entries',
            'PostgreSQL indexing for sub-second queries',
            'Data model ready for more Philippine regional languages'
        ]
    },
    {
        id: 'tanglaw',
        kind: 'project',
        title: 'TANGLAW',
        descriptor: 'AI scholarship navigator',
        year: 'May 2026 – now',
        meta: 'Co-developer · team of 3',
        summary: 'A scholarship portal for Filipino tertiary students: a filterable directory, readiness assessments, an exam reviewer, and Owel, a retrieval-augmented chatbot that answers from verified scholarship records instead of model recall.',
        sourceUrl: 'https://github.com/Yahiro025/tanglaw',
        liveUrl: 'https://tanglaw-project.vercel.app/',
        posterUrl: '/previews/tanglaw-home.webp',
        stack: ['Next.js', 'Express', 'pgvector', 'LangChain', 'Gemini'],
        highlights: [
            'RAG answers grounded in curated scholarship data',
            'Unit tests in Vitest, end-to-end in Playwright'
        ]
    },
    {
        id: 'c-labs',
        kind: 'project',
        title: 'C-LABS',
        descriptor: 'C programming practice platform',
        year: '2025',
        meta: 'Solo build',
        summary: 'A browser-based C practice platform: 60 challenges across 12 core topics and five tiers from Novice to Expert, with progress tracking and real GCC output.',
        sourceUrl: 'https://github.com/Yahiro025/reviewer',
        liveUrl: 'https://reviewer-peach-three.vercel.app/',
        posterUrl: '/previews/reviewer.webp',
        stack: ['Next.js', 'Monaco Editor', 'Piston API'],
        highlights: [
            'Monaco, VS Code’s editor engine, with C syntax highlighting',
            'Compiles through the Piston API and returns real terminal output'
        ]
    },
    {
        id: 'scholaraid',
        kind: 'project',
        title: 'ScholarAid',
        descriptor: 'AI scholarship assistance',
        year: 'May 2026',
        meta: 'Full-stack build',
        summary: 'A scholarship assistant for PUP Iskolars ng Bayan with personalised matching, eligibility checks, and application review, built on Next.js route handlers with Gemini and Groq through LangChain.',
        sourceUrl: 'https://github.com/Yahiro025/ScholarAid',
        liveUrl: 'https://scholar-aid-rho.vercel.app',
        posterUrl: '/previews/scholaraid-home.webp',
        stack: ['Next.js', 'Prisma', 'PostgreSQL', 'NextAuth', 'LangChain'],
        highlights: [
            'Separate API routes for chat, matching, eligibility, and review',
            'Prisma schema on PostgreSQL, deployable to Vercel'
        ]
    },
    {
        id: 'booth',
        kind: 'project',
        title: 'Booth',
        descriptor: 'Two-player gaming platform',
        year: '2026',
        meta: 'Co-developer · team of 4',
        summary: 'A fully client-side, two-player local multiplayer platform for CWTS: split-screen panels, shared-keyboard controls, and four canvas games — Parkour, Bowling, Duck Pond, and a sky-battle shooter.',
        sourceUrl: 'https://github.com/Jimuelle07/Booth-cwts-web',
        stack: ['React', 'Vite', 'Zustand', 'HTML5 Canvas'],
        highlights: [
            'A game registry: new games plug in through one component interface',
            'No changes to core platform code to add a game'
        ]
    }
]

// Real screens from the live deployments and the merged pull requests, in orbit order.
export const ORBIT_CARDS: OrbitCard[] = [
    { id: 'bantayog-d1', src: '/orbit/bantayog-d1.webp', thumbSrc: '/orbit/thumb/bantayog-d1.webp', width: 1100, height: 688, ref: 'bantayog', label: 'BANTAYOG · LGU portal' },
    { id: 'arsenal-wheel', src: '/orbit/arsenal-wheel.webp', thumbSrc: '/orbit/thumb/arsenal-wheel.webp', width: 1100, height: 688, ref: 'arsenal', label: 'Arsenal · agent wheel' },
    { id: 'bikol-word', src: '/orbit/bikol-word.webp', thumbSrc: '/orbit/thumb/bikol-word.webp', width: 1100, height: 688, ref: 'bikol-dictionary', label: 'Bikol Dictionary · word entry' },
    { id: 'pr-prettier', src: '/orbit/pr-prettier.webp', thumbSrc: '/orbit/thumb/pr-prettier.webp', width: 1100, height: 705, ref: 'prettier', prNumber: 20015, label: 'Prettier #20015 · merged' },
    { id: 'tanglaw-d1', src: '/orbit/tanglaw-d1.webp', thumbSrc: '/orbit/thumb/tanglaw-d1.webp', width: 1100, height: 688, ref: 'tanglaw', label: 'TANGLAW · home' },
    { id: 'clabs-dash', src: '/orbit/clabs-dash.webp', thumbSrc: '/orbit/thumb/clabs-dash.webp', width: 1100, height: 688, ref: 'c-labs', label: 'C-LABS · topic picker' },
    { id: 'scholaraid-d1', src: '/orbit/scholaraid-d1.webp', thumbSrc: '/orbit/thumb/scholaraid-d1.webp', width: 1100, height: 688, ref: 'scholaraid', label: 'ScholarAid · home' },
    { id: 'pr-pnpm-files', src: '/orbit/pr-pnpm-files.webp', thumbSrc: '/orbit/thumb/pr-pnpm-files.webp', width: 1100, height: 705, ref: 'pnpm', prNumber: 14878, label: 'pnpm #14878 · the diff' },
    { id: 'bikol-m1', src: '/orbit/bikol-m1.webp', thumbSrc: '/orbit/thumb/bikol-m1.webp', width: 390, height: 844, ref: 'bikol-dictionary', label: 'Bikol Dictionary · mobile' },
    { id: 'pr-tabby', src: '/orbit/pr-tabby.webp', thumbSrc: '/orbit/thumb/pr-tabby.webp', width: 1100, height: 705, ref: 'tabby', prNumber: 11651, label: 'Tabby #11651 · merged' },
    { id: 'tanglaw-about', src: '/orbit/tanglaw-about.webp', thumbSrc: '/orbit/thumb/tanglaw-about.webp', width: 1100, height: 688, ref: 'tanglaw', label: 'TANGLAW · about' },
    { id: 'scholaraid-d2', src: '/orbit/scholaraid-d2.webp', thumbSrc: '/orbit/thumb/scholaraid-d2.webp', width: 1100, height: 688, ref: 'scholaraid', label: 'ScholarAid · matcher' },
    { id: 'bantayog-m1', src: '/orbit/bantayog-m1.webp', thumbSrc: '/orbit/thumb/bantayog-m1.webp', width: 390, height: 844, ref: 'bantayog', label: 'BANTAYOG · mobile' },
    { id: 'pr-undici', src: '/orbit/pr-undici.webp', thumbSrc: '/orbit/thumb/pr-undici.webp', width: 1100, height: 705, ref: 'undici', prNumber: 5819, label: 'Undici #5819 · merged' },
    { id: 'bikol-flash', src: '/orbit/bikol-flash.webp', thumbSrc: '/orbit/thumb/bikol-flash.webp', width: 1100, height: 688, ref: 'bikol-dictionary', label: 'Bikol Dictionary · flashcards' },
    { id: 'clabs-d1', src: '/orbit/clabs-d1.webp', thumbSrc: '/orbit/thumb/clabs-d1.webp', width: 1100, height: 688, ref: 'c-labs', label: 'C-LABS · home' },
    { id: 'pr-prettier-files', src: '/orbit/pr-prettier-files.webp', thumbSrc: '/orbit/thumb/pr-prettier-files.webp', width: 1100, height: 705, ref: 'prettier', prNumber: 20015, label: 'Prettier #20015 · the diff' },
    { id: 'scholaraid-m1', src: '/orbit/scholaraid-m1.webp', thumbSrc: '/orbit/thumb/scholaraid-m1.webp', width: 390, height: 844, ref: 'scholaraid', label: 'ScholarAid · mobile' },
    { id: 'bikol-d1', src: '/orbit/bikol-d1.webp', thumbSrc: '/orbit/thumb/bikol-d1.webp', width: 1100, height: 688, ref: 'bikol-dictionary', label: 'Bikol Dictionary · home' },
    { id: 'pr-pnpm', src: '/orbit/pr-pnpm.webp', thumbSrc: '/orbit/thumb/pr-pnpm.webp', width: 1100, height: 705, ref: 'pnpm', prNumber: 14878, label: 'pnpm #14878 · merged' },
    { id: 'tanglaw-m1', src: '/orbit/tanglaw-m1.webp', thumbSrc: '/orbit/thumb/tanglaw-m1.webp', width: 390, height: 844, ref: 'tanglaw', label: 'TANGLAW · mobile' },
    { id: 'scholaraid-d3', src: '/orbit/scholaraid-d3.webp', thumbSrc: '/orbit/thumb/scholaraid-d3.webp', width: 1100, height: 688, ref: 'scholaraid', label: 'ScholarAid · eligibility check' },
    { id: 'pr-tabby-files', src: '/orbit/pr-tabby-files.webp', thumbSrc: '/orbit/thumb/pr-tabby-files.webp', width: 1100, height: 705, ref: 'tabby', prNumber: 11651, label: 'Tabby #11651 · the diff' },
    { id: 'clabs-m1', src: '/orbit/clabs-m1.webp', thumbSrc: '/orbit/thumb/clabs-m1.webp', width: 390, height: 844, ref: 'c-labs', label: 'C-LABS · mobile' },
    { id: 'bikol-browse', src: '/orbit/bikol-browse.webp', thumbSrc: '/orbit/thumb/bikol-browse.webp', width: 1100, height: 688, ref: 'bikol-dictionary', label: 'Bikol Dictionary · browse' }
]

export const TOOLBOX = [
    'TypeScript',
    'JavaScript',
    'C',
    'Next.js',
    'React',
    'Node.js',
    'PostgreSQL',
    'Supabase',
    'Prisma',
    'Tailwind CSS',
    'Gemini API',
    'RAG',
    'Vercel',
    'Railway',
    'Render'
] as const
