import { expect, test } from 'claude-code/testing'

import { createJumpList } from './jumps'

test('goes back through the places jumped from, and forward again', () => {
  const jumps = createJumpList()
  expect(jumps.back(null)).toBe(undefined)
  expect(jumps.forward()).toBe(undefined)
  jumps.record(null)
  jumps.record('a')
  expect(jumps.back('b')).toEqual({ to: 'a' })
  expect(jumps.back('a')).toEqual({ to: null })
  expect(jumps.back(null)).toBe(undefined)
  expect(jumps.forward()).toEqual({ to: 'a' })
  expect(jumps.forward()).toEqual({ to: 'b' })
  expect(jumps.forward()).toBe(undefined)
})

test('a new jump drops the places ahead', () => {
  const jumps = createJumpList()
  jumps.record(null)
  jumps.record('a')
  jumps.back('b')
  jumps.record('a')
  expect(jumps.forward()).toBe(undefined)
  expect(jumps.back('c')).toEqual({ to: 'a' })
  expect(jumps.back('a')).toEqual({ to: null })
})
