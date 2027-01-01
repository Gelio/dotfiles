import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Place } from './jumps'
import { createJumpList } from './jumps'
import type { OnScreen, Row, RowKind } from './transcript'
import { addRows, formatPosition, inView, placeOf, positionOf, rowId, targetsFrom } from './transcript'

/** The most that one `$.fs.read` returns. */
const MAX_READ = 4 * 1024 * 1024

/** The border shows through plain spaces. */
const NBSP = '\u00a0'

/** How often to look for new rows while scrolled back. Nothing reports those below. */
const WATCH_MS = 1000

const MESSAGES: readonly RowKind[] = ['prompt', 'reply']
const JUMPS = [
  { keys: 'ctrl+x k', direction: 'previous', kinds: ['prompt'], description: 'Scroll to your previous prompt' },
  { keys: 'ctrl+x j', direction: 'next', kinds: ['prompt'], description: 'Scroll to your next prompt, or to the bottom' },
  { keys: 'ctrl+x e', direction: 'previous', kinds: MESSAGES, description: "Scroll to the earlier message, yours or Claude's" },
  { keys: 'ctrl+x f', direction: 'next', kinds: MESSAGES, description: 'Scroll to the following message, or to the bottom' },
] as const
// Neovim's ctrl+o isn't possible, see below. Its ctrl+t goes back in the tag stack
const BACK = 'ctrl+x t'
const FORWARD = 'ctrl+x i'
const MAPPINGS = [
  ...JUMPS.map(({ keys, description }) => ({ keys, description })),
  { keys: BACK, description: 'Go back to where the last jump started' },
  { keys: FORWARD, description: 'Go forward again' },
]

const status = atom({ plugin: 'transcript-nav', key: 'position' } as const, null)

let file = { path: '', offset: 0, rest: '' }
let rows: Row[] = []
let columns = 80
let heights = new Map<string, number>()
/** The rows last reported as on screen, the latest report last. See `inView`. */
const reported = new Map<string, OnScreen>()
let isScrolledBack = false
let isUpdateQueued = false
let isWatching = false
/** The first row that arrived since the scrolling started, once the file was read. */
let firstNew: number | undefined
const jumps = createJumpList()
let lastTarget: string | undefined
// Until Claude Code reports what is on screen after a jump, keys pressed in quick
// succession continue from its target
let isJumping = false

/** Reads what was added to the transcript file since the last call. */
const readRows = async ($: EngineInterface) => {
  const { transcriptPath: path } = await $.session.info()
  if (!path) return
  // A session that was only just started or forked has no file yet
  if (!(await $.fs.exists(path))) return
  const { size } = await $.fs.stat(path)
  if (path !== file.path || size < file.offset) {
    file = { path, offset: 0, rest: '' }
    rows = []
    firstNew = undefined
  }
  while (file.offset < size) {
    const length = Math.min(MAX_READ, size - file.offset)
    const { offset } = file
    const text = file.rest + (await $.fs.read(path, { offset, length }))
    // Another call read the same part while this one waited
    if (file.path !== path || file.offset !== offset) return
    const lines = text.split('\n')
    file = { path, offset: offset + length, rest: lines.pop() ?? '' }
    addRows(rows, lines, columns)
  }
}

const updateStatus = async ($: EngineInterface) => {
  if (isUpdateQueued) return
  isUpdateQueued = true
  // One scroll reports several rows. A failed wait must not leave the flag set,
  // which would stop every later update.
  await $.clock.sleep(50).catch(() => {})
  isUpdateQueued = false
  if (isScrolledBack) await readRows($)
  if (isScrolledBack) firstNew ??= rows.length
  const position = isScrolledBack ? positionOf(rows, heights, inView(rows, heights, reported), firstNew) : undefined
  await update($, status, () => (position ? formatPosition(position) : null))
}

const watch = async ($: EngineInterface) => {
  if (isWatching) return
  isWatching = true
  try {
    while (isScrolledBack) {
      await $.clock.sleep(WATCH_MS)
      await updateStatus($)
    }
  } catch {
    // Scrolling still updates the position
  }
  isWatching = false
}

const currentPlace = (): Place => {
  if (isJumping && lastTarget) return lastTarget
  return isScrolledBack ? (placeOf(rows, inView(rows, heights, reported)) ?? null) : null
}

const scrollTo = async ($: EngineInterface, requestId: string) => {
  // Refused for a message that is no longer shown, such as a rewound one
  const { deny } = await $.ui.scroll({ to: { requestId }, block: 'start' })
  if (deny !== undefined) return false
  lastTarget = requestId
  isJumping = true
  return true
}

const jump = async ($: EngineInterface, direction: 'previous' | 'next', kinds: readonly RowKind[]) => {
  await readRows($)
  const start = currentPlace()
  const from =
    isJumping && lastTarget ? new Map([[lastTarget, { first: 0, last: 0, of: 1 }]]) : inView(rows, heights, reported)
  for (const requestId of targetsFrom(rows, from, direction, kinds, lastTarget)) {
    if (await scrollTo($, requestId)) {
      jumps.record(start)
      return true
    }
  }
  // The caller goes to the bottom then
  if (direction === 'next' && start !== null) {
    jumps.record(start)
    isJumping = false
  }
  return false
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // `ui.key` hooks have 50 ms, too little to read a long transcript whole
    void readRows($)
    try {
      for (const mapping of MAPPINGS) await $.mappings.register(mapping)
    } catch {
      // The mappings mod is not loaded, and the keys work without it
    }
    return next(e)
  })

  on('ui.render', ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const onScreen = 'onScreen' in e.props ? e.props.onScreen : undefined
    if (onScreen === undefined) return next(e)

    if (e.viewport && e.viewport.columns !== columns) {
      columns = e.viewport.columns
      // Everything wraps differently now
      heights = new Map()
    }
    const id = rowId(e.component, e.requestId)
    reported.delete(id)
    if (onScreen !== null) {
      reported.set(id, onScreen)
      heights.set(id, onScreen.of)
    }
    isJumping = false
    if (isScrolledBack) void updateStatus($)
    return next(e)
  })

  // Floats over the prompt's top border. A row of its own, or one in the status
  // line, would push the transcript up whenever scrolling starts.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const position = await read($, status)
    if (e.surface !== 'terminal') return next(e)
    const { view, maxColumns } = e.props
    const was = isScrolledBack
    // An agent's transcript is in another file
    isScrolledBack = view.isScrolledBack === true && view.agentId === undefined
    if (was !== isScrolledBack) {
      firstNew = undefined
      // The view is no longer at it, even if it is just above
      if (!isScrolledBack) lastTarget = undefined
      void updateStatus($)
      void watch($)
    }
    // `position` alone can be out of date: it outlives this module, which Claude
    // Code may replace at any time, and then nothing clears it
    if (!isScrolledBack || position === null) return next(e)
    // It would wrap otherwise. What is below matters more than the numbers
    const shown = position.length + 2 > maxColumns ? position.replace(/^.*?, /, '') : position
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" bottom={-2} right={2}>
          <Text dimColor>{` ${shown} `.replaceAll(' ', NBSP)}</Text>
        </Box>
      </Box>
    )
  })

  // Not commands bound in keybindings.json: running a command scrolls to the
  // bottom. Claude Code only passes on some letters after ctrl+x, and not "o", nor
  // those that keybindings.json binds for a pane.
  for (const { keys, direction, kinds } of JUMPS) {
    on('ui.key', { component: 'Prompt', key: keys }, async ($, e, next) => {
      if (await jump($, direction, kinds)) return {}
      if (direction === 'next') return next({ ...e, action: 'scroll:bottom' })
      $.ui.toast(kinds === MESSAGES ? 'No earlier message' : 'No earlier prompt')
      return {}
    })
  }

  for (const key of [BACK, FORWARD]) {
    on('ui.key', { component: 'Prompt', key }, async ($, e, next) => {
      const place = key === BACK ? jumps.back(currentPlace()) : jumps.forward()
      if (!place) {
        $.ui.toast(key === BACK ? 'No jump to go back to' : 'No jump to go forward to')
        return {}
      }
      if (place.to === null) {
        isJumping = false
        return next({ ...e, action: 'scroll:bottom' })
      }
      if (!(await scrollTo($, place.to))) $.ui.toast('That message is no longer shown')
      return {}
    })
  }
}
