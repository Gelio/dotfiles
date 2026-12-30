import type { MappingsEntry } from '../types'

export type Mapping = MappingsEntry & { mod: string }

type Command = { name: string; description: string; plugin?: string }

/** The actions that move the keyboard between the prompt and a pane. */
const FOCUS_ACTIONS: Record<string, string> = {
  'abovePrompt:focus': 'Go to the open pane',
  'abovePrompt:leave': 'Go back to the prompt',
}

/**
 * The commands and focus actions that `keybindings.json` binds to keys. One bound
 * the same way in several contexts is listed once.
 */
export const boundCommands = (keybindings: string, commands: readonly Command[]): Mapping[] => {
  const { bindings = [] } = JSON.parse(keybindings) as {
    bindings?: { bindings?: Record<string, string | null> }[]
  }

  const found = bindings.flatMap(block =>
    Object.entries(block.bindings ?? {}).flatMap(([keys, action]) => {
      const move = action ? FOCUS_ACTIONS[action] : undefined
      if (move) return { keys, description: move, mod: 'panes' }
      if (!action?.startsWith('command:')) return []
      const name = action.slice('command:'.length)
      const command = commands.find(one => one.name === name)
      return {
        keys,
        description: command?.description ?? `/${name} (not available)`,
        mod: command?.plugin ?? 'commands',
      }
    }),
  )
  return [...new Map(found.map(one => [`${one.keys} ${one.description}`, one])).values()]
}

/** Grouped by mod, with mods and keys in alphabetical order. */
export const groupByMod = (mappings: readonly Mapping[]) =>
  [...new Set(mappings.map(({ mod }) => mod))].sort().map(mod => ({
    mod,
    entries: mappings.filter(mapping => mapping.mod === mod).sort((a, b) => a.keys.localeCompare(b.keys)),
  }))
