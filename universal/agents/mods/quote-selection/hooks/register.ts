import type { Register } from 'claude-code'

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
      description: 'Quote the selected transcript text in the prompt',
      // Quoting must also work while Claude is still responding
      immediate: true,
      isTerminalOnly: true,
    })

    return next(e)
  })

  on('command.run', { command: 'quote' }, async $ => {
    const selection = await $.ui.selection()

    if (!selection?.text.trim()) {
      $.ui.toast('Select some transcript text first')
      return {}
    }

    // A quote only renders as one from the start of a line, and the blank line
    // after it keeps the reply out of the quote.
    const { text, cursor } = await $.prompt.read()
    const before = text.slice(0, cursor)
    const lead = before === '' || before.endsWith('\n') ? '' : '\n\n'

    const { isFilled } = await $.prompt.fill({
      text: `${lead}${toQuote(selection.text)}\n\n`,
      mode: 'insert',
    })
    if (!isFilled) $.ui.toast('Could not insert the quote into the prompt')

    return {}
  })
}
