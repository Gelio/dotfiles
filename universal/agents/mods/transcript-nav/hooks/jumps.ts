// Neovim's jump list: where jumps started, to go back to and forward from.

/** A row's id, or null for the bottom of the transcript. */
export type Place = string | null

export type JumpList = {
  /** Remembers where a jump starts. Places ahead of the current one are dropped. */
  record(from: Place): void
  back(from: Place): { to: Place } | undefined
  forward(): { to: Place } | undefined
}

export const createJumpList = (): JumpList => {
  let places: Place[] = []
  // `places.length` until you go back
  let index = 0

  return {
    record(from) {
      places = places.slice(0, index)
      if (places.at(-1) !== from) places.push(from)
      index = places.length
    },
    back(from) {
      if (index === 0) return undefined
      // So that `forward` can return here
      if (index === places.length) places.push(from)
      index--
      return { to: places[index] ?? null }
    },
    forward() {
      if (index >= places.length - 1) return undefined
      index++
      return { to: places[index] ?? null }
    },
  }
}
