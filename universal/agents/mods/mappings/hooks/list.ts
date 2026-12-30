import type { MappingsEntry } from '../types'

export type Mapping = MappingsEntry & { mod: string }

type Command = { name: string; description: string; plugin?: string }

/** The commands that `keybindings.json` binds to keys, each under its mod. */
export const boundCommands = (keybindings: string, commands: readonly Command[]): Mapping[] => {
  const { bindings = [] } = JSON.parse(keybindings) as {
    bindings?: { bindings?: Record<string, string | null> }[]
  }

  return bindings.flatMap(block =>
    Object.entries(block.bindings ?? {}).flatMap(([keys, action]) => {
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
}

/** Grouped by mod, with mods and keys in alphabetical order. */
export const groupByMod = (mappings: readonly Mapping[]) =>
  [...new Set(mappings.map(({ mod }) => mod))].sort().map(mod => ({
    mod,
    entries: mappings
      .filter(mapping => mapping.mod === mod)
      .sort((a, b) => a.keys.localeCompare(b.keys)),
  }))
