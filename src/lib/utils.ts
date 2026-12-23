type ClassValue = string | false | null | undefined

export const cn = (...inputs: ClassValue[]): string => inputs.filter(Boolean).join(' ')

export const joinNames = (names: string[]): string =>
    names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
