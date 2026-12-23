import type { FC, ReactNode } from 'react'

import { ErrorPage } from '@/components/generals/error-page'

const NotFound: FC = (): ReactNode => {
    return <ErrorPage title='404 - Page not found' heading='404' message='Page not found.' />
}

export default NotFound
