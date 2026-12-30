// The transcript as a list of rows, top to bottom, read from the session's
// transcript file. Claude Code only draws the rows near the viewport, so the
// file is the one place that knows about all of them and their order.

/** Which of a drawn row's lines are on screen, as Claude Code reports it. */
export type OnScreen = { first: number; last: number; of: number }

export type Row = {
  /** The ids Claude Code may draw this row under. */
  ids: string[]
  /** How many lines it takes, until it is drawn and the real number is known. */
  estimate: number
  /** Whether the person wrote it, unlike task notifications or skill texts. */
  isPrompt: boolean
}

type Block = { type: string; text?: string; id?: string; tool_use_id?: string }

type Entry = {
  type: string
  subtype?: string
  content?: string
  uuid?: string
  isMeta?: boolean
  isSidechain?: boolean
  isCompactSummary?: boolean
  origin?: { kind?: string }
  message?: { content?: string | Block[] }
  attachment?: { type?: string; prompt?: string | Block[]; origin?: { kind?: string } }
}

const textOf = (content: string | Block[] | undefined) =>
  typeof content === 'string' ? content : (content ?? []).map(block => block.text ?? '').join('\n')

/** A tool call's result is a row of its own, which Claude Code draws under the call's id. */
export const resultId = (toolUseId: string) => `${toolUseId}:result`

/** The lines a message takes: its wrapped text and the blank line above it. */
const estimateLines = (text: string, columns: number) =>
  text
    .trim()
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / (columns - 2))), 1)

const parseEntry = (line: string): Entry | undefined => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

/** Appends the rows of the transcript file's `lines` to `rows`. */
export const addRows = (rows: Row[], lines: string[], columns: number) => {
  for (const line of lines) {
    const entry = line.includes('"uuid"') ? parseEntry(line) : undefined
    if (!entry?.uuid || entry.isSidechain) continue

    const { uuid, message, attachment } = entry
    const blocks = Array.isArray(message?.content) ? message.content : []

    const toolIds = blocks
      .filter(block => block.type === 'tool_use' || block.type === 'tool_result')
      .flatMap(block => block.id ?? (block.tool_use_id ? resultId(block.tool_use_id) : []))
    if (toolIds.length > 0) {
      // Consecutive tool calls are usually drawn as one line, such as "Ran 3
      // shell commands", under the first call's id
      const last = rows.findLast(row => row.estimate > 0)
      const ids = [...toolIds, uuid]
      if (last?.ids[0]?.startsWith('toolu_')) last.ids.push(...ids)
      else rows.push({ ids, estimate: 2, isPrompt: false })
      continue
    }

    const queued = attachment?.type === 'queued_command' ? attachment : undefined
    const text = queued ? textOf(queued.prompt) : textOf(message?.content)
    const isPrompt = !entry.isMeta && (queued ?? entry).origin?.kind === 'human'

    let estimate = 0
    // Slash commands are stored as XML, and drawn as `❯ /name`
    if (text.startsWith('<command-')) estimate = 2
    else if (isPrompt || (entry.type === 'assistant' && text)) estimate = estimateLines(text, columns)
    else if (entry.subtype === 'informational') estimate = estimateLines(entry.content ?? '', columns)
    else if (entry.subtype === 'turn_duration' || (queued ?? entry).origin?.kind) estimate = 2

    // Rows that are probably not drawn stay in the list, so that their place is
    // known if they are
    rows.push({ ids: [uuid], estimate, isPrompt })
  }
}

/** The id among a `Row`'s for what Claude Code draws under `requestId`. */
export const rowId = (component: string, requestId: string) =>
  component === 'ToolResult' ? resultId(requestId) : requestId.replace(/^collapsed-/, '')

/** The most lines that may pass for a row on screen that is never reported. */
const MAX_UNREPORTED = 5

/**
 * The rows of `reported` that are on screen now, given in the order of their
 * latest report.
 *
 * Claude Code says when a row leaves the screen, but not when a long scroll
 * removes it altogether. So this takes the rows around the latest one, up to a gap.
 */
export const inView = (
  rows: readonly Row[],
  heights: ReadonlyMap<string, number>,
  reported: ReadonlyMap<string, OnScreen>,
): ReadonlyMap<string, OnScreen> => {
  // A new row can be on screen before the transcript file has it
  const known = new Set(rows.flatMap(row => row.ids))
  const latest = [...reported.keys()].findLast(id => known.has(id))
  const start = rows.findIndex(({ ids }) => latest !== undefined && ids.includes(latest))
  const ids = new Set<string>()

  const collect = (row: Row | undefined, gap: number) => {
    const found = row?.ids.filter(id => reported.has(id)) ?? []
    for (const id of found) ids.add(id)
    if (found.length > 0 || !row) return 0
    const drawn = row.ids.filter(id => heights.has(id))
    const lines = drawn.reduce((sum, id) => sum + (heights.get(id) ?? 0), 0)
    return gap + (drawn.length > 0 ? lines : row.estimate)
  }
  if (start !== -1) {
    for (let i = start, gap = 0; i >= 0 && gap <= MAX_UNREPORTED; i--) gap = collect(rows[i], gap)
    for (let i = start, gap = 0; i < rows.length && gap <= MAX_UNREPORTED; i++) gap = collect(rows[i], gap)
  }
  return new Map([...reported].filter(([id]) => ids.has(id)))
}

export type Position = {
  /** The last line on screen, counted from the transcript's top. */
  line: number
  total: number
  /** Whether some rows have not been drawn yet, so their lines are estimates. */
  isEstimate: boolean
}

/** `heights` has the lines of every row drawn so far, `visible` those on screen. */
export const positionOf = (
  rows: readonly Row[],
  heights: ReadonlyMap<string, number>,
  visible: ReadonlyMap<string, OnScreen>,
): Position | undefined => {
  let total = 0
  let line: number | undefined
  let isEstimate = false

  for (const { ids, estimate } of rows) {
    const drawn = ids.filter(id => heights.has(id))
    if (drawn.length === 0) {
      total += estimate
      isEstimate ||= estimate > 0
    }
    for (const id of drawn) {
      const onScreen = visible.get(id)
      if (onScreen) line = total + onScreen.last + 1
      total += heights.get(id) ?? 0
    }
  }

  return line === undefined ? undefined : { line, total, isEstimate }
}

/** Like less and Neovim's ctrl+g: `~412/1830 22%, 1418 lines below`. */
export const formatPosition = ({ line, total, isEstimate }: Position) => {
  const below = total - line
  // Only the very end is 100%
  const percent = below === 0 ? 100 : Math.min(99, Math.round((line / total) * 100))
  return `${isEstimate ? '~' : ''}${line}/${total} ${percent}%, ${below} ${below === 1 ? 'line' : 'lines'} below`
}

/**
 * The prompts to try for a jump from the viewport's top row, nearest first.
 *
 * `lastTarget` is where the last jump went. Claude Code never reports some
 * prompts as on screen, such as slash commands that run a skill, so that is how
 * to tell that the view is still at one.
 */
export const promptsFrom = (
  rows: readonly Row[],
  visible: ReadonlyMap<string, OnScreen>,
  direction: 'previous' | 'next',
  lastTarget?: string,
): string[] => {
  let topIndex = rows.findIndex(({ ids }) => ids.some(id => visible.has(id)))
  if (topIndex === -1) return []

  const above = rows.findLastIndex((row, index) => index < topIndex && row.estimate > 0)
  if (lastTarget && rows[above]?.ids.includes(lastTarget)) topIndex = above

  // From the middle of a long prompt, "previous" goes to its start. Its line 0 is
  // the blank line above it.
  const top = rows[topIndex]
  const isInside = top?.isPrompt && top.ids.some(id => (visible.get(id)?.first ?? 0) > 1)

  const candidates =
    direction === 'previous'
      ? rows.slice(0, isInside ? topIndex + 1 : topIndex).reverse()
      : rows.slice(topIndex + 1)
  return candidates.filter(row => row.isPrompt).flatMap(row => row.ids)
}
