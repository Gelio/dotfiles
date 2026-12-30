import { expect, test } from 'claude-code/testing'

import type { OnScreen, Row } from './transcript'
import { addRows, formatPosition, inView, positionOf, promptsFrom } from './transcript'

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
  expect(promptsFrom(rows, at('n1'), 'previous')).toEqual(['p2', 'p1'])
  expect(promptsFrom(rows, at('p2', 'n1'), 'previous')).toEqual(['p1'])
  expect(promptsFrom(rows, at('p1'), 'next')).toEqual(['p2', 'p3'])
  expect(promptsFrom(rows, at('d1'), 'next')).toEqual([])
  expect(promptsFrom(rows, at(), 'previous')).toEqual([])
})

test('goes to the start of a long prompt from its middle', () => {
  expect(promptsFrom(load(), inside('p2'), 'previous')).toEqual(['p2', 'p1'])
})

test('moves on from a prompt that is never reported as on screen', () => {
  expect(promptsFrom(load(), at('d1'), 'previous', 'p3')).toEqual(['p2', 'p1'])
  expect(promptsFrom(load(), at('n1'), 'previous', 'p1')).toEqual(['p2', 'p1'])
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
  expect(positionOf(load(), heights, visible)).toEqual({ line: 10, total: 22, isEstimate: true })
  expect(positionOf(load(), heights, new Map())).toBe(undefined)
})

test('formats the position', () => {
  expect(formatPosition({ line: 412, total: 1830, isEstimate: true })).toBe('~412/1830 23%, 1418 lines below')
  expect(formatPosition({ line: 999, total: 1000, isEstimate: false })).toBe('999/1000 99%, 1 line below')
  expect(formatPosition({ line: 5, total: 5, isEstimate: false })).toBe('5/5 100%, 0 lines below')
})
