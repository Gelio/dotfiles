// The workspaces and the focused window, for bar.html and bar-macos.html.
import React from 'https://esm.sh/react@18.3.1';
import { runFocusCommand } from './commands.js';
import { Info, Tooltip } from './tooltip.js';

const h = React.createElement;

// `workspaces` in GlazeWM's config. Zebar only knows the active ones
const ALL_WORKSPACES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const cls = (...xs) => xs.filter(Boolean).join(' ');

const focusedWindowOf = wm => (wm.focusedContainer?.type === 'window' ? wm.focusedContainer : null);

// GlazeWM's own "next workspace" starts from the focused monitor, which can be
// another one than this bar's. Going there would also move the mouse, since
// `cursor_jump` is on for changes of the monitor.
function focusNeighbour(wm, step) {
  const workspaces = wm.currentWorkspaces;
  const index = workspaces.findIndex(ws => ws.isDisplayed);
  const target = workspaces[(index + step + workspaces.length) % workspaces.length];
  if (target) runFocusCommand(wm, `focus --workspace ${target.name}`);
}

// The focus stays on the workspace that the window leaves
function moveWindow(wm, window, workspaceName) {
  if (window) runFocusCommand(wm, `move --workspace ${workspaceName}`, window.id);
}

export function Workspaces({ wm }) {
  return h(
    Tooltip,
    {
      content: h(Info, {
        title: 'Workspaces',
        hints: [
          ['Click', 'focus'],
          ['Right-click', 'move the focused window there'],
          ['Scroll', 'next or previous'],
        ],
      }),
    },
    h(
      'div',
      {
        className: 'workspaces',
        onWheel: e => e.deltaY && focusNeighbour(wm, e.deltaY > 0 ? 1 : -1),
      },
      wm.currentWorkspaces.map(ws =>
        h(
          'button',
          {
            key: ws.name,
            className: cls('workspace', ws.hasFocus && 'focused', ws.isDisplayed && 'displayed'),
            onClick: () => runFocusCommand(wm, `focus --workspace ${ws.name}`),
            onContextMenu: () => moveWindow(wm, focusedWindowOf(wm), ws.name),
          },
          ws.displayName ?? ws.name,
        ),
      ),
    ),
  );
}

function MoveTo({ wm, window, onMove }) {
  return h(
    'div',
    { className: 'move-to' },
    h('span', { className: 'details' }, 'Move to'),
    ALL_WORKSPACES.map(name =>
      h(
        'button',
        {
          key: name,
          className: 'workspace',
          'aria-label': `Move the window to workspace ${name}`,
          disabled: name === wm.focusedWorkspace?.name,
          onClick: () => {
            onMove();
            moveWindow(wm, window, name);
          },
        },
        name,
      ),
    ),
  );
}

/** Hidden while an empty workspace has the focus. */
export function FocusedWindow({ wm, isPrivate }) {
  const window = focusedWindowOf(wm);
  if (!window) return null;
  return h(
    React.Fragment,
    null,
    h('span', { className: 'sep' }),
    h(
      Tooltip,
      {
        content: close => [
          h(Info, { key: 'title', title: (!isPrivate && window.title) || window.processName }),
          h(MoveTo, { key: 'move', wm, window, onMove: close }),
          h(Info, { key: 'hints', hints: [['Click', 'toggle floating']] }),
        ],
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
