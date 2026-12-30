export type MappingsEntry = {
  /** The keys as `keybindings.json` spells them, such as `ctrl+x k`. */
  keys: string
  /** What they do, in a few words. */
  description: string
}

export type Mappings = {
  /**
   * Lists the calling mod's own key handling (its `ui.key` hooks) in
   * `/mappings`. Call it in `session.start`. A command bound in
   * `keybindings.json` is listed without it.
   */
  register: (entry: MappingsEntry) => Promise<void>
}

declare module 'claude-code' {
  interface EngineInterface {
    mappings: Mappings
  }
}
