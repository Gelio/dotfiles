import { expect, test } from 'claude-code/testing'

const border = (isScrolledBack: boolean) =>
  ({
    plugin: 'transcript-nav',
    component: 'BesidePrompt',
    requestId: 'transcript-nav',
    surface: 'terminal',
    props: { maxColumns: 40, floatRows: 20, floatColumns: 40, isWorking: false, view: { isScrolledBack } },
  }) as const

test('hides a position left over from before Claude Code replaced the module', async ($, on) => {
  on('state.get', () => ({ value: { value: '~333/482 69%, 149 lines below', version: 1 } }))
  on('state.set', () => ({ value: { isSet: true, version: 2 } }))
  // The second one is the wait for new rows, which would go on
  on('clock.sleep', (_, e) => (e.ms < 1000 ? { value: undefined } : new Promise<never>(() => {})))
  on('session.info', () => ({ value: { transcriptPath: '' } }))

  const scrolled = await $.ui.mount(border(true))
  expect((await scrolled.find({ type: 'Text' }))?.text).toMatch(/333\/482/)
  await scrolled.unmount()

  const atBottom = await $.ui.mount(border(false))
  expect(await atBottom.find({ type: 'Text', text: /482/ })).toBe(undefined)
  await atBottom.unmount()
})

test('keeps updating after a wait fails', async ($, on) => {
  let sleeps = 0
  on('session.info', () => ({ value: { transcriptPath: '' } }))
  on('clock.sleep', (_, e) => {
    if (e.ms >= 1000) return new Promise<never>(() => {})
    sleeps++
    if (sleeps === 1) throw new Error('the wait failed')
    return { value: undefined }
  })

  // Each time the scrolling starts or ends, the position is updated
  for (const isScrolledBack of [true, false, true]) await (await $.ui.mount(border(isScrolledBack))).unmount()
  expect(sleeps).toBe(3)
})
