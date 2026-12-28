// The workspaces and the focused window, for bar.html and bar-macos.html.
import React from 'https://esm.sh/react@18.3.1';
import { Info, Tooltip } from './tooltip.js';

const h = React.createElement;

const cls = (...xs) => xs.filter(Boolean).join(' ');

const focusedWindowOf = wm => (wm.focusedContainer?.type === 'window' ? wm.focusedContainer : null);

export function Workspaces({ wm }) {
  return h(
    Tooltip,
    {
      content: h(Info, {
        title: 'Workspaces',
        hints: [
          ['Click', 'focus'],
          ['Scroll', 'next or previous'],
        ],
      }),
    },
    h(
      'div',
      {
        className: 'workspaces',
        onWheel: e =>
          wm.runCommand(
            e.deltaY > 0 ? 'focus --next-active-workspace' : 'focus --prev-active-workspace',
          ),
      },
      wm.currentWorkspaces.map(ws =>
        h(
          'button',
          {
            key: ws.name,
            className: cls('workspace', ws.hasFocus && 'focused', ws.isDisplayed && 'displayed'),
            onClick: () => wm.runCommand(`focus --workspace ${ws.name}`),
          },
          ws.displayName ?? ws.name,
        ),
      ),
    ),
  );
}

/** Hidden while an empty workspace has the focus. */
export function FocusedWindow({ wm }) {
  const window = focusedWindowOf(wm);
  if (!window) return null;
  return h(
    React.Fragment,
    null,
    h('span', { className: 'sep' }),
    h(
      Tooltip,
      {
        content: h(Info, {
          title: window.title || window.processName,
          hints: [['Click', 'toggle floating']],
        }),
      },
      h(
        'button',
        {
          className: 'chip clickable window-title',
          onClick: () => wm.runCommand('toggle-floating --centered'),
        },
        h('i', { className: 'nf nf-md-application_outline' }),
        h('span', { className: 'process' }, window.processName),
      ),
    ),
  );
}
