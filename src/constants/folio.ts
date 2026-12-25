import type {
    FeaturedPullRequest,
    OpenSourceContribution,
    OrbitCard,
    ProjectItem
} from '@/types'

import { validatePortfolioData } from '@/lib/portfolio'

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

// Display copy for known repositories and pull requests. The live list, dates, stars, and totals come from
// GitHub (src/lib/open-source.ts), so a new merge appears without an entry here. Add one only to give it a
// nicer name, area, title, or bullet points.
export const openSource: OpenSourceContribution[] = [
    {
        id: 'tabby',
        project: 'Tabby',
        repo: 'Eugeny/tabby',
        stars: 75958,
        area: 'Electron · desktop UX',
        prs: [
            { number: 11811, title: 'Keep pane drag drop zones alive with focus-follows-mouse', url: 'https://github.com/Eugeny/tabby/pull/11811', mergedAt: '2026-11-23' },
            { number: 11757, title: 'Add option to disable macOS right-click word select', url: 'https://github.com/Eugeny/tabby/pull/11757', mergedAt: '2026-11-23' },
            {
                number: 11651,
                title: 'Flash taskbar/dock icon when the terminal bell rings',
                url: 'https://github.com/Eugeny/tabby/pull/11651',
                mergedAt: '2026-09-11',
                points: [
                    'Taskbar flashing on Windows and Linux, dock bounce on macOS, via Electron flashFrame when the bell rings in an unfocused window.',
                    'Shipped as an opt-in terminal.bellFlashFrame setting, off by default and hidden on the web build.'
                ]
            }
        ]
    },
    {
        id: 'chartjs',
        project: 'Chart.js',
        repo: 'chartjs/Chart.js',
        stars: 67902,
        area: 'Charts · time scales',
        prs: [
            { number: 12406, title: 'Fix extra ticks on a single-point time series scale', url: 'https://github.com/chartjs/Chart.js/pull/12406', mergedAt: '2026-12-23' }
        ]
    },
    {
        id: 'rails',
        project: 'Rails',
        repo: 'rails/rails',
        stars: 59164,
        area: 'Ruby · routing docs',
        prs: [
            { number: 60137, title: 'Explain what rails routes --unused checks', url: 'https://github.com/rails/rails/pull/60137', mergedAt: '2026-12-05' }
        ]
    },
    {
        id: 'prettier',
        project: 'Prettier',
        repo: 'prettier/prettier',
        stars: 52852,
        area: 'Parsers · formatting',
        prs: [
            {
                number: 20015,
                title: 'Angular: support @boundary / @error error boundaries',
                url: 'https://github.com/prettier/prettier/pull/20015',
                mergedAt: '2026-09-15',
                points: [
                    'Parsing and printing for Angular 22.2 error-boundary blocks, reusing the pairing rules of @if/@else and @defer.',
                    'Upgraded angular-html-parser and iterated with a maintainer through review, adopting Angular’s official examples as fixtures.'
                ]
            }
        ]
    },
    {
        id: 'leaflet',
        project: 'Leaflet',
        repo: 'Leaflet/Leaflet',
        stars: 46114,
        area: 'Pointer events · inertia',
        prs: [
            { number: 10386, title: 'Fix map jumping when dragging after pointerdown during inertia', url: 'https://github.com/Leaflet/Leaflet/pull/10386', mergedAt: '2026-10-21' }
        ]
    },
    {
        id: 'swiper',
        project: 'Swiper',
        repo: 'nolimits4web/swiper',
        stars: 41930,
        area: 'Core · DOM events',
        prs: [
            { number: 8232, title: 'Keep elementTransitionEnd until the element’s own event', url: 'https://github.com/nolimits4web/swiper/pull/8232', mergedAt: '2026-09-28' }
        ]
    },
    {
        id: 'oh-my-pi',
        project: 'oh-my-pi',
        repo: 'can1357/oh-my-pi',
        stars: 41861,
        area: 'Coding agent · terminal UI',
        prs: [
            { number: 23147, title: 'Filter Agent Hub rows by task summary', url: 'https://github.com/can1357/oh-my-pi/pull/23147', mergedAt: '2026-12-18' },
            { number: 23146, title: 'Collapse SVG source on text-only terminals', url: 'https://github.com/can1357/oh-my-pi/pull/23146', mergedAt: '2026-12-18' },
            { number: 23143, title: 'Explain composer predictions and how to turn them off', url: 'https://github.com/can1357/oh-my-pi/pull/23143', mergedAt: '2026-12-18' },
            { number: 23141, title: 'Let completion menus navigate in Vim Normal mode', url: 'https://github.com/can1357/oh-my-pi/pull/23141', mergedAt: '2026-12-18' },
            { number: 22428, title: 'Time out stalled runtime installs', url: 'https://github.com/can1357/oh-my-pi/pull/22428', mergedAt: '2026-12-11' },
            { number: 22427, title: 'Honor the browser setting for URL reads', url: 'https://github.com/can1357/oh-my-pi/pull/22427', mergedAt: '2026-12-11' }
        ]
    },
    {
        id: 'tiptap',
        project: 'Tiptap',
        repo: 'ueberdosis/tiptap',
        stars: 39374,
        area: 'Editor · tables · Markdown',
        prs: [
            { number: 8433, title: 'Escape allowedPrefixes in suggestion prefix regex', url: 'https://github.com/ueberdosis/tiptap/pull/8433', mergedAt: '2026-10-08' },
            { number: 8427, title: 'Join heading markdown children without commas', url: 'https://github.com/ueberdosis/tiptap/pull/8427', mergedAt: '2026-10-08' },
            { number: 8319, title: 'Stop leaking U+001F into table markdown', url: 'https://github.com/ueberdosis/tiptap/pull/8319', mergedAt: '2026-09-22' },
            { number: 8322, title: 'Keep table CellSelection when opening the context menu', url: 'https://github.com/ueberdosis/tiptap/pull/8322', mergedAt: '2026-09-21' }
        ]
    },
    {
        id: 'marked',
        project: 'Marked',
        repo: 'markedjs/marked',
        stars: 37379,
        area: 'Lexer · Markdown parsing',
        prs: [
            { number: 4101, title: 'Keep text after empty nested blockquote', url: 'https://github.com/markedjs/marked/pull/4101', mergedAt: '2026-09-22' }
        ]
    },
    {
        id: 'pnpm',
        project: 'pnpm',
        repo: 'pnpm/pnpm',
        stars: 37339,
        area: 'Rust · shell · package managers',
        prs: [
            {
                number: 14878,
                title: 'Use printf instead of echo for POSIX path normalization',
                url: 'https://github.com/pnpm/pnpm/pull/14878',
                mergedAt: '2026-09-15',
                points: [
                    'POSIX bin shims were corrupting Windows-style paths: echo turned \\n and \\t inside C:\\node_modules\\.bin into control characters.',
                    'Switched the Rust cmd-shim header to printf, added regression tests, and made warm reinstalls rewrite stale shims.'
                ]
            }
        ]
    },
    {
        id: 'solid',
        project: 'Solid',
        repo: 'solidjs/solid',
        stars: 37172,
        area: 'Solid 2.0 · web renderer',
        prs: [
            { number: 3573, title: 'Remove falsy sole-child primitives when replacing content', url: 'https://github.com/solidjs/solid/pull/3573', mergedAt: '2026-09-22' }
        ]
    },
    {
        id: 'hono',
        project: 'Hono',
        repo: 'honojs/hono',
        stars: 33592,
        area: 'Routing · TypeScript',
        prs: [
            { number: 5423, title: 'Keep first value for duplicate path params in TrieRouter', url: 'https://github.com/honojs/hono/pull/5423', mergedAt: '2026-10-16' }
        ]
    },
    {
        id: 'actual',
        project: 'Actual',
        repo: 'actualbudget/actual',
        stars: 31011,
        area: 'Keyboard focus · TypeScript',
        prs: [
            { number: 9421, title: 'Don’t let the isapprox match window hide due or missed daily occurrences', url: 'https://github.com/actualbudget/actual/pull/9421', mergedAt: '2026-12-13' },
            { number: 8894, title: 'Keep focus on parent payment when enabling split', url: 'https://github.com/actualbudget/actual/pull/8894', mergedAt: '2026-10-05' }
        ]
    },
    {
        id: 'immer',
        project: 'Immer',
        repo: 'immerjs/immer',
        stars: 28994,
        area: 'Regression tests · JavaScript',
        prs: [
            { number: 1309, title: 'Cover circular symbol references in produce', url: 'https://github.com/immerjs/immer/pull/1309', mergedAt: '2026-10-02' }
        ]
    },
    {
        id: 'recharts',
        project: 'Recharts',
        repo: 'recharts/recharts',
        stars: 27956,
        area: 'Charts · bundle size',
        prs: [
            { number: 8541, title: 'Enforce gzip budgets for three production chart examples', url: 'https://github.com/recharts/recharts/pull/8541', mergedAt: '2026-12-10' }
        ]
    },
    {
        id: 'highlightjs',
        project: 'highlight.js',
        repo: 'highlightjs/highlight.js',
        stars: 25034,
        area: 'Syntax highlighting · grammars',
        prs: [
            { number: 4665, title: 'Highlight url and data-uri consistently in CSS-like grammars', url: 'https://github.com/highlightjs/highlight.js/pull/4665', mergedAt: '2026-12-15' },
            { number: 4575, title: 'Remove ReDoS-vulnerable patterns from LiveScript and C# grammars', url: 'https://github.com/highlightjs/highlight.js/pull/4575', mergedAt: '2026-12-06' }
        ]
    },
    {
        id: 'excelize',
        project: 'Excelize',
        repo: 'qax-os/excelize',
        stars: 21192,
        area: 'Go · spreadsheet formulas',
        prs: [
            { number: 2530, title: 'Return #DIV/0! for ATAN2 with zero coordinates', url: 'https://github.com/qax-os/excelize/pull/2530', mergedAt: '2026-12-02' }
        ]
    },
    {
        id: 'plotly',
        project: 'Plotly.js',
        repo: 'plotly/plotly.js',
        stars: 18435,
        area: 'Charts · TypeScript',
        prs: [
            { number: 8069, title: 'Honor discrete marker.color arrays in quiver traces', url: 'https://github.com/plotly/plotly.js/pull/8069', mergedAt: '2026-10-19' },
            { number: 8080, title: 'Make downloadImage opts optional in TypeScript types', url: 'https://github.com/plotly/plotly.js/pull/8080', mergedAt: '2026-09-27' }
        ]
    },
    {
        id: 'shiki',
        project: 'Shiki',
        repo: 'shikijs/shiki',
        stars: 13987,
        area: 'Syntax highlighting · TypeScript',
        prs: [
            { number: 1390, title: 'Resolve unregistered language ids and aliases in Monaco', url: 'https://github.com/shikijs/shiki/pull/1390', mergedAt: '2026-12-22' },
            { number: 1333, title: 'Apply injections loaded after their target grammar', url: 'https://github.com/shikijs/shiki/pull/1333', mergedAt: '2026-11-02' },
            { number: 1316, title: 'Avoid crash when Twoslash @errors nodes land past EOF', url: 'https://github.com/shikijs/shiki/pull/1316', mergedAt: '2026-10-01' }
        ]
    },
    {
        id: 'pdfmake',
        project: 'pdfmake',
        repo: 'bpampuch/pdfmake',
        stars: 12379,
        area: 'PDF layout · tables',
        prs: [
            { number: 2990, title: 'Keep the configured height when a table row moves to the next page', url: 'https://github.com/bpampuch/pdfmake/pull/2990', mergedAt: '2026-12-20' }
        ]
    },
    {
        id: 'compromise',
        project: 'compromise',
        repo: 'spencermountain/compromise',
        stars: 12177,
        area: 'Natural language · plugins',
        prs: [
            { number: 1403, title: 'Run a replaced plugin compute hook only once', url: 'https://github.com/spencermountain/compromise/pull/1403', mergedAt: '2026-12-22' }
        ]
    },
    {
        id: 'vega',
        project: 'Vega',
        repo: 'vega/vega',
        stars: 12084,
        area: 'Data visualization · crossfilter',
        prs: [
            { number: 4432, title: 'Order null values consistently in the crossfilter index', url: 'https://github.com/vega/vega/pull/4432', mergedAt: '2026-12-08' }
        ]
    },
    {
        id: 'pdfkit',
        project: 'PDFKit',
        repo: 'foliojs/pdfkit',
        stars: 10752,
        area: 'PDF generation · text layout',
        prs: [
            { number: 1921, title: 'Honor lineBreak: false when text has an explicit width', url: 'https://github.com/foliojs/pdfkit/pull/1921', mergedAt: '2026-12-16' }
        ]
    },
    {
        id: 'pypdf',
        project: 'pypdf',
        repo: 'py-pdf/pypdf',
        stars: 10340,
        area: 'Python · PDF forms',
        prs: [
            { number: 4629, title: 'Measure multiline form text using glyph widths', url: 'https://github.com/py-pdf/pypdf/pull/4629', mergedAt: '2026-12-14' }
        ]
    },
    {
        id: 'conventional-changelog',
        project: 'conventional-changelog',
        repo: 'conventional-changelog/conventional-changelog',
        stars: 8540,
        area: 'Release tooling · commit parsing',
        prs: [
            { number: 1611, title: 'Parse hyphenated and non-ASCII commit types', url: 'https://github.com/conventional-changelog/conventional-changelog/pull/1611', mergedAt: '2026-12-20' }
        ]
    },
    {
        id: 'sccache',
        project: 'sccache',
        repo: 'mozilla/sccache',
        stars: 8169,
        area: 'Rust · compiler caching',
        prs: [
            { number: 3081, title: 'Treat -G as an nvcc flag without an argument', url: 'https://github.com/mozilla/sccache/pull/3081', mergedAt: '2026-12-02' }
        ]
    },
    {
        id: 'undici',
        project: 'Undici',
        repo: 'nodejs/undici',
        stars: 7850,
        area: 'Node.js · HTTP caching',
        prs: [
            { number: 5927, title: 'Add fetch-level regression test settling h2 internal stream errors', url: 'https://github.com/nodejs/undici/pull/5927', mergedAt: '2026-10-08' },
            {
                number: 5819,
                title: 'Do not report aborted on successful cache hits',
                url: 'https://github.com/nodejs/undici/pull/5819',
                mergedAt: '2026-09-15',
                points: [
                    'The cache interceptor reported aborted=true on successful hits because the flag aliased stream.destroyed.',
                    'Tracked cancellation with an explicit flag set only in abort(), with regression tests for both paths.'
                ]
            }
        ]
    },
    {
        id: 'turbo',
        project: 'Turbo',
        repo: 'hotwired/turbo',
        stars: 7412,
        area: 'Navigation · Forms · JavaScript',
        prs: [
            { number: 1614, title: 'Ignore late responses from superseded form submissions', url: 'https://github.com/hotwired/turbo/pull/1614', mergedAt: '2026-12-12' },
            { number: 1610, title: 'Decode response bodies in the charset the Content-Type declares', url: 'https://github.com/hotwired/turbo/pull/1610', mergedAt: '2026-12-11' },
            { number: 1620, title: 'Preserve Turbo Drive visit timings across redirects', url: 'https://github.com/hotwired/turbo/pull/1620', mergedAt: '2026-12-11' },
            { number: 1615, title: 'Don’t dispatch turbo:load when a visit force-reloads the page', url: 'https://github.com/hotwired/turbo/pull/1615', mergedAt: '2026-12-11' },
            { number: 1624, title: 'Read form fields after confirmation', url: 'https://github.com/hotwired/turbo/pull/1624', mergedAt: '2026-12-11' },
            { number: 1619, title: 'Preserve text when restoring a Turbo Frame from history', url: 'https://github.com/hotwired/turbo/pull/1619', mergedAt: '2026-12-11' },
            { number: 1606, title: 'Don’t abort a form submission when a page refresh arrives', url: 'https://github.com/hotwired/turbo/pull/1606', mergedAt: '2026-11-18' },
            { number: 1605, title: 'Resolve relative URLs after a redirected visit', url: 'https://github.com/hotwired/turbo/pull/1605', mergedAt: '2026-11-17' },
            { number: 1571, title: 'Fix morph focus crash when saved id is no longer an input', url: 'https://github.com/hotwired/turbo/pull/1571', mergedAt: '2026-11-12' },
            { number: 1578, title: 'Ignore SecurityError when restoring scrollRestoration on pagehide', url: 'https://github.com/hotwired/turbo/pull/1578', mergedAt: '2026-11-11' },
            { number: 1577, title: 'Fix prefetch cache misses for non-URLSearchParams query strings', url: 'https://github.com/hotwired/turbo/pull/1577', mergedAt: '2026-11-11' },
            { number: 1574, title: 'Fix stream focus preservation overriding a newly focused input', url: 'https://github.com/hotwired/turbo/pull/1574', mergedAt: '2026-11-11' }
        ]
    },
    {
        id: 'fonttools',
        project: 'fontTools',
        repo: 'fonttools/fonttools',
        stars: 5376,
        area: 'Python · type annotations',
        prs: [
            { number: 4543, title: 'Type existing file names as a Container in ufoLib', url: 'https://github.com/fonttools/fonttools/pull/4543', mergedAt: '2026-12-19' }
        ]
    },
    {
        id: 'zag',
        project: 'Zag',
        repo: 'chakra-ui/zag',
        stars: 5329,
        area: 'UI state machines · dates',
        prs: [
            { number: 3712, title: 'Show zoned date-input values in their own time zone', url: 'https://github.com/chakra-ui/zag/pull/3712', mergedAt: '2026-12-02' }
        ]
    },
    {
        id: 'recast',
        project: 'Recast',
        repo: 'benjamn/recast',
        stars: 5259,
        area: 'AST printing · JavaScript',
        prs: [
            { number: 1495, title: 'Keep single-line blocks beside control clauses', url: 'https://github.com/benjamn/recast/pull/1495', mergedAt: '2026-12-21' }
        ]
    },
    {
        id: 'tablewriter',
        project: 'tablewriter',
        repo: 'olekukonko/tablewriter',
        stars: 4832,
        area: 'Go · CLI tables',
        prs: [
            { number: 425, title: 'Keep the header row in csv2table streaming mode', url: 'https://github.com/olekukonko/tablewriter/pull/425', mergedAt: '2026-12-23' }
        ]
    },
    {
        id: 'vfox',
        project: 'vfox',
        repo: 'version-fox/vfox',
        stars: 4027,
        area: 'Go · version management',
        prs: [
            { number: 879, title: 'Move local PreInstall files across file systems', url: 'https://github.com/version-fox/vfox/pull/879', mergedAt: '2026-12-08' }
        ]
    },
    {
        id: 'trimesh',
        project: 'trimesh',
        repo: 'mikedh/trimesh',
        stars: 3788,
        area: 'Python · 3D meshes',
        prs: [
            { number: 2754, title: 'Drop faces that reference vertices removed by a boolean mask', url: 'https://github.com/mikedh/trimesh/pull/2754', mergedAt: '2026-12-18' }
        ]
    },
    {
        id: 'vis-network',
        project: 'vis-network',
        repo: 'visjs/vis-network',
        stars: 3657,
        area: 'Network graphs · editing',
        prs: [
            { number: 2616, title: 'Make edge style configurable while adding an edge', url: 'https://github.com/visjs/vis-network/pull/2616', mergedAt: '2026-12-18' }
        ]
    },
    {
        id: 'json-c',
        project: 'json-c',
        repo: 'json-c/json-c',
        stars: 3305,
        area: 'C · JSON parsing',
        prs: [
            { number: 1066, title: 'Distinguish top-level null from end of input in fd parsing', url: 'https://github.com/json-c/json-c/pull/1066', mergedAt: '2026-12-21' }
        ]
    },
    {
        id: 'turbo-rails',
        project: 'turbo-rails',
        repo: 'hotwired/turbo-rails',
        stars: 2391,
        area: 'Ruby · Turbo Streams',
        prs: [
            { number: 800, title: 'Honor explicit layouts for inline Turbo Streams on Rails 8 and later', url: 'https://github.com/hotwired/turbo-rails/pull/800', mergedAt: '2026-12-12' }
        ]
    },
    {
        id: 'django-constance',
        project: 'django-constance',
        repo: 'django-commons/django-constance',
        stars: 1859,
        area: 'Django · Redis settings',
        prs: [
            { number: 684, title: 'Refresh cached Redis values before sending config_updated', url: 'https://github.com/django-commons/django-constance/pull/684', mergedAt: '2026-12-17' }
        ]
    },
    {
        id: 'ruby-git',
        project: 'ruby-git',
        repo: 'ruby-git/ruby-git',
        stars: 1797,
        area: 'Ruby · Git output parsing',
        prs: [
            { number: 1983, title: 'Parse SHA-256 object IDs in fsck output', url: 'https://github.com/ruby-git/ruby-git/pull/1983', mergedAt: '2026-12-15' }
        ]
    },
    {
        id: 'flake8-bugbear',
        project: 'flake8-bugbear',
        repo: 'PyCQA/flake8-bugbear',
        stars: 1127,
        area: 'Python · linting',
        prs: [
            { number: 712, title: 'Detect slice assignments when loops unpack elements (B909)', url: 'https://github.com/PyCQA/flake8-bugbear/pull/712', mergedAt: '2026-12-17' }
        ]
    },
    {
        id: 'peg',
        project: 'peg',
        repo: 'pointlander/peg',
        stars: 1123,
        area: 'Go · parser generator',
        prs: [
            { number: 208, title: 'Preserve ordered choice for alternatives without a starting rune', url: 'https://github.com/pointlander/peg/pull/208', mergedAt: '2026-12-23' }
        ]
    },
    {
        id: 'rubocop-rails',
        project: 'RuboCop Rails',
        repo: 'rubocop/rubocop-rails',
        stars: 876,
        area: 'Ruby · linting',
        prs: [
            { number: 1722, title: 'Invalidate cached migration checks on adapter changes', url: 'https://github.com/rubocop/rubocop-rails/pull/1722', mergedAt: '2026-12-19' }
        ]
    },
    {
        id: 'pytensor',
        project: 'PyTensor',
        repo: 'pymc-devs/pytensor',
        stars: 660,
        area: 'Python · tensor graphs',
        prs: [
            { number: 2801, title: 'Preserve intermediate dtypes in chained reductions', url: 'https://github.com/pymc-devs/pytensor/pull/2801', mergedAt: '2026-12-15' }
        ]
    },
    {
        id: 'django-recurrence',
        project: 'django-recurrence',
        repo: 'django-commons/django-recurrence',
        stars: 546,
        area: 'Django · recurring dates',
        prs: [
            { number: 322, title: 'Store zero for weekdays without an ordinal', url: 'https://github.com/django-commons/django-recurrence/pull/322', mergedAt: '2026-12-20' }
        ]
    },
    {
        id: 'approx',
        project: 'approx',
        repo: 'brendanzab/approx',
        stars: 193,
        area: 'Rust · derive macros',
        prs: [
            { number: 117, title: 'Parse comma-separated struct options in approx derives', url: 'https://github.com/brendanzab/approx/pull/117', mergedAt: '2026-12-23' }
        ]
    },
    {
        id: 'node-ical',
        project: 'node-ical',
        repo: 'jens-maus/node-ical',
        stars: 175,
        area: 'Calendars · TypeScript types',
        prs: [
            { number: 621, title: 'Preserve named fields on recurrence overrides', url: 'https://github.com/jens-maus/node-ical/pull/621', mergedAt: '2026-12-20' }
        ]
    },
    {
        id: 'rdf-construct',
        project: 'rdf-construct',
        repo: 'aigora-de/rdf-construct',
        stars: 7,
        area: 'Python · RDF tooling',
        prs: [
            { number: 167, title: 'Count distinct class URIs in puml2rdf conversion summary', url: 'https://github.com/aigora-de/rdf-construct/pull/167', mergedAt: '2026-10-12' }
        ]
    },
    {
        id: 'ph-tax-directory',
        project: 'PH Tax Directory',
        repo: 'bettergovph/ph-tax-directory',
        stars: 6,
        area: 'Civic tech · navigation',
        prs: [
            { number: 28, title: 'Use centralized CDN URL for header logo', url: 'https://github.com/bettergovph/ph-tax-directory/pull/28', mergedAt: '2026-12-18' }
        ]
    }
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

validatePortfolioData({ projects, openSource, orbitCards: ORBIT_CARDS, contact: CONTACT })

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
