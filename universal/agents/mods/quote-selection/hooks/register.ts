import type { EngineInterface, Register } from 'claude-code'

/** The first one that runs is used: macOS, WSL, Wayland, X11. */
const PASTE_COMMANDS = [
  ['pbpaste'],
  [
    'powershell.exe',
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard -Raw',
  ],
  ['wl-paste', '--no-newline', '--type', 'text'],
  ['xclip', '-selection', 'clipboard', '-out'],
]

const readClipboard = async ($: EngineInterface) => {
  for (const command of PASTE_COMMANDS) {
    try {
      const { exitCode, stdout } = await $.process.run(command, { timeoutMs: 5000 })
      if (exitCode === 0) return stdout.replaceAll('\r\n', '\n')
    } catch {
      // Not on this system
    }
  }
  return ''
}

const toQuote = (text: string) =>
  text
    .replace(/^(?:[^\S\n]*\n)+/, '')
    .trimEnd()
    .split('\n')
    .map(line => `> ${line}`.trimEnd())
    .join('\n')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'quote',
      description: 'Quote the selected transcript text, or the clipboard, in the prompt',
      // Quoting must also work while Claude is still responding
      immediate: true,
      isTerminalOnly: true,
    })

    return next(e)
  })

  on('command.run', { command: 'quote' }, async $ => {
    const selected = (await $.ui.selection())?.text ?? ''
    const isSelection = selected.trim() !== ''
    const quoted = isSelection ? selected : await readClipboard($)

    if (!quoted.trim()) {
      $.ui.toast('Select or copy some text first')
      return {}
    }
    // Claude can't tell its own earlier text from something pasted otherwise
    const source = isSelection ? 'this conversation' : 'the clipboard'

    // A quote only renders as one from the start of a line, and the blank line
    // after it keeps the reply out of the quote.
    const { text, cursor } = await $.prompt.read()
    const before = text.slice(0, cursor)
    const lead = before === '' || before.endsWith('\n') ? '' : '\n\n'

    const { isFilled } = await $.prompt.fill({
      text: `${lead}> [quoted from ${source}]\n${toQuote(quoted)}\n\n`,
      mode: 'insert',
    })
    if (!isFilled) $.ui.toast('Could not insert the quote into the prompt')

    return {}
  })
}
