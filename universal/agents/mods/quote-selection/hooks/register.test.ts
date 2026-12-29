import { expect, test } from 'claude-code/testing'

const cases = [
  { name: 'an empty prompt', draft: '', selected: 'one\n\ntwo\n', filled: '> one\n>\n> two\n\n' },
  { name: 'a draft', draft: 'hi', selected: 'one', filled: '\n\n> one\n\n' },
  { name: 'a draft ending in a newline', draft: 'hi\n', selected: 'one', filled: '> one\n\n' },
  { name: 'nothing selected', draft: 'hi', selected: undefined, filled: undefined },
]

for (const { name, draft, selected, filled } of cases) {
  test(`quotes into ${name}`, async ($, on) => {
    let got: string | undefined
    on('ui.selection', () => ({
      value: selected === undefined ? undefined : { text: selected },
    }))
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
