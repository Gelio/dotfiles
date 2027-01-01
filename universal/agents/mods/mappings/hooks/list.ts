import type { MappingsEntry } from '../types'

export type Mapping = MappingsEntry & { mod: string }

type Command = { name: string; description: string; plugin?: string }

/** Claude Code's own actions that `keybindings.json` binds, by the group they are listed in. */
const ACTIONS: Record<string, { mod: string; description: string }> = {
  'abovePrompt:focus': { mod: 'panes', description: 'From the prompt, go to the open pane' },
  'abovePrompt:leave': { mod: 'panes', description: 'Go back to the prompt' },
  'pane:next': { mod: 'panes', description: 'From a pane, go to the next one' },
  'pane:previous': { mod: 'panes', description: 'From a pane, go to the previous one' },
  'chat:undo': { mod: 'prompt', description: 'Undo the last change to the prompt' },
  'scroll:halfPageUp': { mod: 'scrolling', description: 'Scroll the transcript up by half a page' },
  'scroll:halfPageDown': { mod: 'scrolling', description: 'Scroll the transcript down by half a page' },
  'scroll:top': { mod: 'scrolling', description: "Go to the transcript's start" },
  'scroll:bottom': { mod: 'scrolling', description: "Go to the transcript's end" },
}

/**
 * The commands and the `ACTIONS` that `keybindings.json` binds to keys. One bound
 * the same way in several contexts is listed once.
 */
export const boundCommands = (keybindings: string, commands: readonly Command[]): Mapping[] => {
  const { bindings = [] } = JSON.parse(keybindings) as {
    bindings?: { bindings?: Record<string, string | null> }[]
  }

  const found = bindings.flatMap(block =>
    Object.entries(block.bindings ?? {}).flatMap(([keys, action]) => {
      const known = action ? ACTIONS[action] : undefined
      if (known) return { keys, ...known }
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
