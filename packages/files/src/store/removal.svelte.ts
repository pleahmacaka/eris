export const removal = $state<{ names: string[] | null; drive: boolean }>({
  names: null,
  drive: false,
})

let settle: ((confirmed: boolean) => void) | null = null

export const answerRemoval = (confirmed: boolean) => {
  settle?.(confirmed)
  settle = null
  removal.names = null
}

export const confirmRemoval = (names: string[], drive = false) => {
  answerRemoval(false)

  return new Promise<boolean>(resolve => {
    settle = resolve
    removal.drive = drive
    removal.names = names
  })
}
