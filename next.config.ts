import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
    poweredByHeader: false,
    devIndicators: false,
    typescript: {
        ignoreBuildErrors: true
    },
    productionBrowserSourceMaps: false,
    turbopack: {
        root: __dirname
    },
    experimental: {
        optimizePackageImports: ['lucide-react'],
        cpus: 1,
        workerThreads: false
    },
    // The static PDF is only the fallback, so the live resume must win over public/.
    async rewrites() {
        return {
            beforeFiles: [{ source: '/resume.pdf', destination: '/api/resume' }],
            afterFiles: [],
            fallback: []
        }
    },
    outputFileTracingIncludes: {
        '/api/resume': ['./src/assets/resume/template.pdf', './src/assets/resume/Carlito-Bold.ttf', './public/resume.pdf']
    },
    async headers() {
        return [
            {
                source: '/:path*(webp|png|jpg|jpeg|svg|ico|woff2)',
                headers: [
                    { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }
                ]
            },
            {
                source: '/og.jpg',
                headers: [
                    { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }
                ]
            },
            {
                source: '/(.*)',
                headers: [
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'Referrer-Policy', value: 'origin-when-cross-origin' },
                    { key: 'X-DNS-Prefetch-Control', value: 'on' },
                    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
                    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }
                ]
            }
        ]
    }
}

export default nextConfig