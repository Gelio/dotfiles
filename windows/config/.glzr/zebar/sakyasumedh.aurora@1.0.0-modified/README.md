# Aurora

Floating three-island top bar for Zebar + GlazeWM.

- **Left island**: Windows logo (click = Start menu, right-click = Settings), workspaces
  (click to focus, right-click = move the focused window there, scroll to cycle), focused
  window (click = toggle floating, hover to move it to any workspace).
- **Center island**: date + time (click = calendar / notification center, right-click = date settings).
- **Right island**: Claude Code sessions (red: needs you, green: done, yellow: working,
  grey: idle; hover for their titles, click = choose one in tmux, click a title = go to its
  tmux pane or the desktop app), Claude plan usage (5 hours and 7 days; hover for when they reset), now-playing (click = play/pause, hover for prev/next), tiling direction,
  Bluetooth (click = settings, right-click = pair; badge = connected count), Wi-Fi (click = network flyout), RAM and CPU (click = Task Manager),
  battery (click = power settings), volume (click = mute, scroll = adjust, right-click = mixer),
  weather (click = forecast).

## macOS

`bar-macos.html` leaves out what the macOS menu bar already shows. Its center has a chip for each
Claude Code session that needs you or is done: its title and how long it has waited (click = go to
it). Shift+click on anything with a tooltip keeps that open for a minute, or until the next click in
the bar, to take a screenshot.

### Widgets of one machine

The bar loads `local.js` next to it if it exists. Git ignores the file. It can't be a link, because
Zebar doesn't serve files from outside this folder. Every export is optional:

```js
// local.js
import React, { useEffect, useState } from 'https://esm.sh/react@18.3.1';
import * as zebar from 'https://esm.sh/zebar@3.3.1';
import { Info, Tooltip } from './tooltip.js';

const h = React.createElement;

// At the start and the end of the center, and on the right. `wm` is GlazeWM's state, `claude` the
// output of `claude-sessions watch`, or null
export const CenterStart = ({ wm, claude, isPrivate }) => null;
export const CenterEnd = ({ wm, claude, isPrivate }) => null;
export function Right() {
  const [vpn, setVpn] = useState('');
  useEffect(() => {
    zebar
      .shellExec('sh', ['-c', 'exec ~/.local/bin/zebar-vpn status'])
      .then(({ stdout }) => setVpn(stdout.trim()));
  }, []);
  return h(Tooltip, { content: h(Info, { title: 'VPN' }) }, h('span', { className: 'chip' }, vpn));
}

// A hook. While it returns true, such as when you share the screen, the bar shows no titles of
// windows and sessions, and no projects
export const useIsPrivate = ({ wm, claude }) => false;
```

It can run any `~/.local/bin/zebar-*` script, with arguments of letters, digits and `_.:=%+,@/-`
(`privileges` in `zpack.json`). The components aren't compiled, so they can't use JSX.

Edit `styles.css` `:root` variables to retheme. Everything uses Nerd Fonts webfont icons.
