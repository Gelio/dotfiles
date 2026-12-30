import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { OnScreen, Row } from './transcript'
import { addRows, formatPosition, positionOf, promptsFrom, rowId } from './transcript'

/** The most that one `$.fs.read` returns. */
const MAX_READ = 4 * 1024 * 1024

const PREVIOUS = 'ctrl+x k'
const NEXT = 'ctrl+x j'
const MAPPINGS = [
  { keys: PREVIOUS, description: 'Scroll to your previous prompt' },
  { keys: NEXT, description: 'Scroll to your next prompt, or to the bottom' },
]

const status = atom({ plugin: 'transcript-nav', key: 'position' } as const, null)

let file = { path: '', offset: 0, rest: '' }
let rows: Row[] = []
let columns = 80
let heights = new Map<string, number>()
let visible = new Map<string, OnScreen>()
let isScrolledBack = false
let isUpdateQueued = false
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
  // One scroll reports several rows
  await $.clock.sleep(50)
  isUpdateQueued = false
  if (isScrolledBack) await readRows($)
  const position = isScrolledBack ? positionOf(rows, heights, visible) : undefined
  await update($, status, () => (position ? formatPosition(position) : null))
}

const jump = async ($: EngineInterface, direction: 'previous' | 'next') => {
  await readRows($)
  const from =
    isJumping && lastTarget ? new Map([[lastTarget, { first: 0, last: 0, of: 1 }]]) : visible
  for (const requestId of promptsFrom(rows, from, direction, lastTarget)) {
    // Refused for a prompt that is no longer shown, such as a rewound one
    const { deny } = await $.ui.scroll({ to: { requestId }, block: 'start' })
    if (deny === undefined) {
      lastTarget = requestId
      isJumping = true
      return true
    }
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

    if (e.component === 'AbovePrompt') {
      const { view } = e.props
      const was = isScrolledBack
      // An agent's transcript is in another file
      isScrolledBack = view.isScrolledBack === true && view.agentId === undefined
      if (was !== isScrolledBack) void updateStatus($)
      return next(e)
    }

    const onScreen = 'onScreen' in e.props ? e.props.onScreen : undefined
    if (onScreen === undefined) return next(e)

    if (e.viewport && e.viewport.columns !== columns) {
      columns = e.viewport.columns
      // Everything wraps differently now
      heights = new Map()
    }
    const id = rowId(e.component, e.requestId)
    if (onScreen === null) {
      visible.delete(id)
    } else {
      visible.set(id, onScreen)
      heights.set(id, onScreen.of)
    }
    isJumping = false
    if (isScrolledBack) void updateStatus($)
    return next(e)
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const position = await read($, status)
    if (position === null) return next(e)
    // First, because a long line is cut at its end
    const text = [position, e.props.text].filter(Boolean).join(' \u001b[2m│\u001b[0m ')
    return next({ ...e, props: { ...e.props, text } })
  })

  // Not commands bound in keybindings.json: running a command scrolls to the
  // bottom. Claude Code only passes on some letters after ctrl+x, and not "o".
  on('ui.key', { component: 'Prompt', key: PREVIOUS }, async $ => {
    if (!(await jump($, 'previous'))) $.ui.toast('No earlier prompt')
    return {}
  })

  on('ui.key', { component: 'Prompt', key: NEXT }, async ($, e, next) => {
    if (await jump($, 'next')) return {}
    return next({ ...e, action: 'scroll:bottom' })
  })
}
