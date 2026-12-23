import type { FC, ReactNode } from 'react'

import { ErrorPage } from '@/components/generals/error-page'

const ServerError: FC = (): ReactNode => {
    return <ErrorPage title='500 - Server error' heading='Something went wrong.' />
}

export default ServerError
