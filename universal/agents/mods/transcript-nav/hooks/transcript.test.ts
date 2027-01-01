import { expect, test } from 'claude-code/testing'

import type { OnScreen, Row } from './transcript'
import { addRows, formatPosition, inView, placeOf, positionOf, targetsFrom } from './transcript'

const human = { kind: 'human' }
const entries = [
  { type: 'user', uuid: 'p1', origin: human, message: { content: 'first' } },
  { type: 'user', uuid: 'skill', isMeta: true, message: { content: 'a skill text' } },
  { type: 'assistant', uuid: 'a1', message: { content: [{ type: 'tool_use', id: 'toolu_1' }] } },
  { type: 'user', uuid: 'r1', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_1' }] } },
  { type: 'assistant', uuid: 'a2', message: { content: [{ type: 'tool_use', id: 'toolu_2' }] } },
  { type: 'assistant', uuid: 'a3', message: { content: [{ type: 'text', text: 'x'.repeat(100) }] } },
  { type: 'attachment', uuid: 'p2', attachment: { type: 'queued_command', prompt: 'queued', origin: human } },
  { type: 'user', uuid: 'n1', origin: { kind: 'task-notification' }, message: { content: 'done' } },
  { type: 'user', uuid: 'p3', origin: human, message: { content: '<command-name>/steward</command-name>' } },
  { type: 'system', subtype: 'turn_duration', uuid: 'd1' },
]

const load = () => {
  const rows: Row[] = []
  addRows(rows, [...entries.map(entry => JSON.stringify(entry)), '{"uuid": cut off'], 52)
  return rows
}
const prompts = ['prompt'] as const
const messages = ['prompt', 'reply'] as const
const none = { prompt: 0, reply: 0, tools: 0, other: 0 }
const at = (...ids: string[]) => new Map(ids.map(id => [id, { first: 0, last: 1, of: 2 }]))
const inside = (id: string) => new Map<string, OnScreen>([[id, { first: 5, last: 8, of: 9 }]])

test('estimates rows and merges tool calls', () => {
  const drawn = load().filter(({ estimate }) => estimate > 0)
  expect(drawn.map(({ ids, estimate }) => [ids[0], estimate])).toEqual([
    ['p1', 2],
    ['toolu_1', 2],
    ['a3', 3],
    ['p2', 2],
    ['n1', 2],
    ['p3', 2],
    ['d1', 2],
  ])
})

test('jumps between the prompts the person wrote', () => {
  const rows = load()
  expect(targetsFrom(rows, at('n1'), 'previous', prompts)).toEqual(['p2', 'p1'])
  expect(targetsFrom(rows, at('p2', 'n1'), 'previous', prompts)).toEqual(['p1'])
  expect(targetsFrom(rows, at('p1'), 'next', prompts)).toEqual(['p2', 'p3'])
  expect(targetsFrom(rows, at('d1'), 'next', prompts)).toEqual([])
  expect(targetsFrom(rows, at(), 'previous', prompts)).toEqual([])
})

test('jumps between all messages, past tool calls and notifications', () => {
  expect(targetsFrom(load(), at('d1'), 'previous', messages)).toEqual(['p3', 'p2', 'a3', 'p1'])
  expect(targetsFrom(load(), at('p1'), 'next', messages)).toEqual(['a3', 'p2', 'p3'])
  expect(targetsFrom(load(), inside('a3'), 'previous', messages)).toEqual(['a3', 'p1'])
})

test('returns to the row that starts nearest to the top', () => {
  expect(placeOf(load(), at('a3', 'p2'))).toBe('a3')
  const long = (first: number) => new Map([['a3', { first, last: 99, of: 100 }], ['p2', { first: 0, last: 1, of: 2 }]])
  expect(placeOf(load(), long(20))).toBe('a3')
  expect(placeOf(load(), long(90))).toBe('p2')
  expect(placeOf(load(), inside('a3'))).toBe('a3')
  expect(placeOf(load(), at())).toBe(undefined)
})

test('goes to the start of a long prompt from its middle', () => {
  expect(targetsFrom(load(), inside('p2'), 'previous', prompts)).toEqual(['p2', 'p1'])
})

test('moves on from a prompt that is never reported as on screen', () => {
  expect(targetsFrom(load(), at('d1'), 'previous', prompts, 'p3')).toEqual(['p2', 'p1'])
  expect(targetsFrom(load(), at('n1'), 'previous', prompts, 'p1')).toEqual(['p2', 'p1'])
})

test('ignores rows left over from before a long scroll', () => {
  const heights = new Map([['toolu_1', 2], ['a3', 40], ['p2', 2], ['n1', 2], ['p3', 2], ['d1', 2]])
  const ids = (...reported: string[]) => [...inView(load(), heights, at(...reported)).keys()]
  // The last one reported is on screen for sure
  expect(ids('p1', 'toolu_1', 'd1', 'n1')).toEqual(['d1', 'n1'])
  expect(ids('d1', 'n1', 'p1', 'toolu_1')).toEqual(['p1', 'toolu_1'])
  expect(ids('p1', 'd1', 'n1', 'not in the file yet')).toEqual(['d1', 'n1'])
  // p3 is on screen, but never reported
  expect(ids('p2', 'n1', 'd1')).toEqual(['p2', 'n1', 'd1'])
  expect(ids()).toEqual([])
})

test('measures the position with real heights once rows are drawn', () => {
  const heights = new Map([['a3', 10]])
  const visible = new Map([['a3', { first: 0, last: 5, of: 10 }]])
  expect(positionOf(load(), heights, visible)).toEqual({ line: 10, total: 22, isEstimate: true, arrived: none })
  expect(positionOf(load(), heights, new Map())).toBe(undefined)
})

test('counts the lines that arrived below', () => {
  const heights = new Map([['a3', 10]])
  const visible = new Map([['a3', { first: 0, last: 5, of: 10 }]])
  const arrivedFrom = (id: string) =>
    positionOf(load(), heights, visible, load().findIndex(({ ids }) => ids.includes(id)))?.arrived
  // Only the part of a3 that is below the screen
  expect(arrivedFrom('p1')).toEqual({ prompt: 4, reply: 4, tools: 0, other: 4 })
  expect(arrivedFrom('n1')).toEqual({ prompt: 2, reply: 0, tools: 0, other: 4 })
})

test('formats the position', () => {
  expect(formatPosition({ line: 412, total: 1830, isEstimate: true, arrived: none })).toBe('~412/1830 23%, 1418 lines below')
  expect(formatPosition({ line: 999, total: 1000, isEstimate: false, arrived: none })).toBe('999/1000 99%, 1 line below')
  expect(formatPosition({ line: 5, total: 5, isEstimate: false, arrived: none })).toBe('5/5 100%, 0 lines below')
  const arrived = { ...none, reply: 8, tools: 4 }
  expect(formatPosition({ line: 5, total: 20, isEstimate: false, arrived })).toBe(
    '5/20 25%, 12 new below: 8 reply, 4 tools',
  )
})
