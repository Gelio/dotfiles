import type { EngineInterface, Register } from 'claude-code'

import type { Mappings } from '../types'
import type { Mapping } from './list'
import { boundCommands, groupByMod } from './list'

const PANE = 'mappings'

const registered = new Map<string, Mapping>()
let listed: Mapping[] = []

const readKeybindings = async ($: EngineInterface) => {
  const configDir = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${await $.env.get('HOME')}/.claude`
  const path = `${configDir}/keybindings.json`
  return (await $.fs.exists(path)) ? $.fs.read(path) : '{}'
}

export const register: Register = on => {
  on('engine.create', async ($, e, next) => {
    const beneath: Omit<EngineInterface, 'mappings'> = await next(e)
    // The hook below does the work, because only it is told who called
    const mappings: Mappings = { register: async () => {} }
    return { ...beneath, mappings }
  })

  on('mappings.register', ($, e, next) => {
    const mod = next.origin.plugin
    registered.set(`${mod} ${e.keys}`, { mod, keys: e.keys, description: e.description })
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'mappings',
      description: 'Show the keyboard mappings that mods add',
      immediate: true,
      isTerminalOnly: true,
    })
    return next(e)
  })

  on('command.run', { command: 'mappings' }, async $ => {
    if ((await $.ui.panes()).some(({ id }) => id === PANE)) {
      await $.ui.close({ id: PANE })
      return {}
    }

    const bound = boundCommands(await readKeybindings($), await $.command.list())
    listed = [...registered.values(), ...bound]
    await $.ui.open({ id: PANE, title: 'Mappings', focus: true })
    return {}
  })

  // Not `closeOnEscape`: it closes the pane on ctrl+x h too
  on('ui.key', { component: 'Pane', requestId: PANE, key: 'escape' }, async $ => {
    await $.ui.close({ id: PANE })
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { isFocused } = e.props
    const width = Math.max(...listed.map(({ keys }) => keys.length))

    return (
      <Box flexDirection="column">
        {isFocused ? (
          <Box marginBottom={1} justifyContent="space-between" backgroundColor="suggestion">
            <Text bold color="inverseText">
              {' Mappings'}
            </Text>
            <Text color="inverseText">{'Esc closes '}</Text>
          </Box>
        ) : (
          <Box marginBottom={1}>
            <Text dimColor>{' Mappings'}</Text>
          </Box>
        )}
        {groupByMod(listed).map(({ mod, entries }) => (
          <Box key={mod} flexDirection="column" marginBottom={1}>
            <Text bold>{mod}</Text>
            {entries.map(({ keys, description }) => (
              <Text key={`${keys} ${description}`}>
                {'  '}
                <Text color="suggestion">{keys.padEnd(width)}</Text>
                {'  '}
                {description}
              </Text>
            ))}
          </Box>
        ))}
      </Box>
    )
  })
}
