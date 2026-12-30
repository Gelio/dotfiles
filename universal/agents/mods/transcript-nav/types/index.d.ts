/** The position shown on the prompt's top border, or null at the bottom of the transcript. */
export type TranscriptNavPosition = string | null

declare module 'claude-code' {
  interface PluginState {
    'transcript-nav': { position: TranscriptNavPosition }
  }
}
