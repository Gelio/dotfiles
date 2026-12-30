import { expect, test } from 'claude-code/testing'

import { boundCommands, groupByMod } from './list'

test('lists the commands that keybindings.json binds', () => {
  const keybindings = JSON.stringify({
    bindings: [
      { context: 'Chat', bindings: { 'ctrl+x q': 'command:quote', 'ctrl+s': null } },
      { context: 'Chat', bindings: { 'ctrl+e': 'chat:externalEditor', 'ctrl+x z': 'command:gone' } },
    ],
  })
  const commands = [{ name: 'quote', description: 'Quote it', plugin: 'quote-selection' }]

  expect(boundCommands(keybindings, commands)).toEqual([
    { keys: 'ctrl+x q', description: 'Quote it', mod: 'quote-selection' },
    { keys: 'ctrl+x z', description: '/gone (not available)', mod: 'commands' },
  ])
  expect(boundCommands('{}', commands)).toEqual([])
})

test('groups mappings by mod', () => {
  const mapping = (mod: string, keys: string) => ({ mod, keys, description: '' })
  const grouped = groupByMod([mapping('b', 'k'), mapping('a', 'x'), mapping('b', 'j')])

  expect(grouped.map(({ mod, entries }) => [mod, ...entries.map(({ keys }) => keys)])).toEqual([
    ['a', 'x'],
    ['b', 'j', 'k'],
  ])
})
