import '@/styles/globals.css'

import type { FC, ReactNode } from 'react'
import type { AppProps } from 'next/app'

import dynamic from 'next/dynamic'
import { Gabarito, Geist_Mono } from 'next/font/google'

const SpeedInsights = dynamic(() => import('@vercel/speed-insights/react').then(mod => mod.SpeedInsights), { ssr: false })

const gabarito = Gabarito({
    variable: '--font-sans',
    subsets: ['latin'],
    display: 'swap'
})

const geistMono = Geist_Mono({
    variable: '--font-geist-mono',
    subsets: ['latin'],
    weight: '400',
    display: 'swap'
})

const App: FC<AppProps> = ({ Component, pageProps }): ReactNode => {
    return (
        <div className={`${gabarito.variable} ${geistMono.variable} min-h-full font-sans antialiased`}>
            <Component {...pageProps} />
            <SpeedInsights />
        </div>
    )
}

export default App
