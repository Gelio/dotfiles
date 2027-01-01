import { expect, test } from 'claude-code/testing'

const here = '> [quoted from this conversation]\n'
const copied = '> [quoted from the clipboard]\n'
const cases = [
  { name: 'an empty prompt', draft: '', selected: 'one\n\ntwo\n', filled: `${here}> one\n>\n> two\n\n` },
  { name: 'a draft', draft: 'hi', selected: 'one', filled: `\n\n${here}> one\n\n` },
  { name: 'a draft ending in a newline', draft: 'hi\n', selected: 'one', filled: `${here}> one\n\n` },
  { name: 'nothing selected', draft: '', selected: undefined, clipboard: 'a\r\nb\n', filled: `${copied}> a\n> b\n\n` },
  { name: 'nothing selected or copied', draft: 'hi', selected: undefined, filled: undefined },
]

for (const { name, draft, selected, clipboard, filled } of cases) {
  test(`quotes into ${name}`, async ($, on) => {
    let got: string | undefined
    on('ui.selection', () => ({
      value: selected === undefined ? undefined : { text: selected },
    }))
    on('process.run', (_, e) => {
      if (e.argv[0] !== 'powershell.exe') throw new Error('not found')
      const run = { exitCode: 0, stdout: clipboard ?? '', stderr: '' }
      return { value: { ...run, isStdoutTruncated: false, isStderrTruncated: false } }
    })
    on('ui.toast', () => ({ value: undefined }))
    on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } }))
    on('prompt.fill', (_, e) => {
      got = e.text
      return { isFilled: true }
    })

    await $.command.run({
      command: 'quote',
      args: '',
      origin: { kind: 'composer' },
      presentation: { isFullscreen: true, columns: 120 },
    })

    expect(got).toBe(filled)
  })
}
