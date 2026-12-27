// Counts of the Claude Code sessions, for bar.html and bar-macos.html. The data
// comes from `claude-sessions watch` (universal/agents), which prints a line of
// JSON whenever something changes.
import React, { useState, useEffect, useLayoutEffect, useRef } from 'https://esm.sh/react@18.3.1';
import { createPortal } from 'https://esm.sh/react-dom@18.3.1';
import * as zebar from 'https://esm.sh/zebar@3.3.1';

const h = React.createElement;

const RETRY_MS = 30 * 1000;
// Passing over the counts shouldn't open the tooltip
const OPEN_MS = 150;
// Time to move the pointer from the counts to the tooltip
const CLOSE_MS = 150;
const GAP = 6;

const LABELS = {
  'needs-you': 'Needs you',
  done: 'Done',
  working: 'Working',
  idle: 'Idle',
};

// Both commands must be allowed by `privileges.shellCommands` in zpack.json.
const COMMANDS = {
  windows: ['wsl', ['--cd', '~', '-e', './.local/bin/claude-sessions', 'watch']],
  macos: ['sh', ['-c', 'exec ~/.local/bin/claude-sessions watch']],
};

// Any wsl.exe command that runs something starts WSL, so look first. Docker
// Desktop's own distro doesn't count.
async function isWslRunning() {
  const { stdout } = await zebar.shellExec('wsl', ['--list', '--running', '--quiet']);
  // wsl.exe prints UTF-16
  return stdout
    .replaceAll('\0', '')
    .split(/\r?\n/)
    .some(name => name.trim() && !name.startsWith('docker-desktop'));
}

function useClaudeSessions(os) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let process = null;
    let retry = null;
    let stopped = false;

    const tryLater = () => {
      process = null;
      setData(null);
      if (!stopped) retry = setTimeout(start, RETRY_MS);
    };

    async function start() {
      try {
        if (os === 'windows' && !(await isWslRunning())) return tryLater();
        if (stopped) return;
        process = await zebar.shellSpawn(...COMMANDS[os]);
        if (stopped) return process.kill();
        process.onStdout(line => {
          try {
            setData(JSON.parse(line));
          } catch {
            // Not a whole line of JSON. The next one comes within 30 seconds
          }
        });
        process.onExit(tryLater);
      } catch (err) {
        console.error('claude-sessions failed', err);
        tryLater();
      }
    }

    start();
    return () => {
      stopped = true;
      clearTimeout(retry);
      process?.kill();
    };
  }, [os]);

  return data;
}

function age(since) {
  if (!since) return null;
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - since) / 60));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

// The bar's window is only as high as the bar, so it has to grow to show the
// tooltip. It also has to be above other windows, which may cover that area.
// The changes run one after another, so a quick leave can't overtake an enter.
let windowChange = Promise.resolve();
let isGrown = false;
// Measured once, on the first hover, when the window can't have grown yet
let barHeight = null;

function getBarHeight() {
  if (barHeight === null) {
    barHeight = window.innerHeight;
    document.getElementById('root').style.height = `${barHeight}px`;
  }
  return barHeight;
}

function changeWindow(change) {
  windowChange = windowChange
    .then(change)
    .catch(err => console.error('Changing the size of the bar failed', err));
  return windowChange;
}

async function setWindowHeight(height) {
  const { tauriWindow } = zebar.currentWidget();
  const size = await tauriWindow.innerSize();
  // Avoids having to know the scale of the monitor
  const scale = size.width / window.innerWidth;
  await tauriWindow.setSize({
    type: 'Physical',
    width: size.width,
    height: Math.round(height * scale),
  });
}

function growWindow(height) {
  return changeWindow(async () => {
    if (!isGrown) {
      isGrown = true;
      await zebar.currentWidget().setZOrder('top_most');
    }
    await setWindowHeight(height);
  });
}

function shrinkWindow(os) {
  return changeWindow(async () => {
    if (!isGrown) return;
    isGrown = false;
    await setWindowHeight(barHeight);
    // The same as `zOrder` in zpack.json
    await zebar.currentWidget().setZOrder(os === 'macos' ? 'bottom_most' : 'normal');
  });
}

function SessionRow({ session }) {
  const details = [session.project, session.location, session.reason].filter(Boolean);
  return h(
    'li',
    null,
    h('span', { className: 'title' }, session.title),
    h('span', { className: 'age' }, age(session.since)),
    h('span', { className: 'details' }, details.join(' · ')),
  );
}

function Tooltip({ data, anchor, os, onEnter, onLeave }) {
  const ref = useRef(null);
  const [left, setLeft] = useState(null);

  // Sessions can come and go while it's open, so this runs on every change
  useLayoutEffect(() => {
    const { width } = ref.current.getBoundingClientRect();
    const { left: start, width: anchorWidth } = anchor.getBoundingClientRect();
    const centered = start + anchorWidth / 2 - width / 2;
    setLeft(Math.max(GAP, Math.min(centered, window.innerWidth - width - GAP)));
    const top = getBarHeight();
    ref.current.style.top = `${top + GAP}px`;
    growWindow(top + ref.current.offsetHeight + 2 * GAP);
  }, [data, anchor]);

  useEffect(() => () => void shrinkWindow(os), [os]);

  const groups = Object.entries(LABELS)
    .map(([status, label]) => ({
      status,
      label,
      sessions: data.sessions.filter(s => s.status === status),
    }))
    .filter(group => group.sessions.length);

  return createPortal(
    h(
      'div',
      {
        ref,
        className: 'claude-tooltip',
        style: { left: left ?? 0, maxHeight: Math.round(window.screen.availHeight * 0.6) },
        onMouseEnter: onEnter,
        onMouseLeave: onLeave,
      },
      groups.map(({ status, label, sessions }) =>
        h(
          'section',
          { key: status, className: status },
          h('h2', null, label, h('span', null, sessions.length)),
          h(
            'ul',
            null,
            sessions.map(session => h(SessionRow, { key: session.id, session })),
          ),
        ),
      ),
    ),
    document.body,
  );
}

/** Hidden while there are no sessions, or while WSL is off. */
export function ClaudeSessions({ os }) {
  const data = useClaudeSessions(os);
  const [anchor, setAnchor] = useState(null);
  // Opening or closing, whichever is due
  const timer = useRef(null);

  const changeAnchor = (element, delay) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAnchor(element), delay);
  };
  const keepOpen = () => clearTimeout(timer.current);
  const closeSoon = () => changeAnchor(null, CLOSE_MS);

  const visible = Boolean(data?.sessions.length);
  // Its element goes away without a mouseleave
  useEffect(() => {
    if (!visible) setAnchor(null);
  }, [visible]);
  if (!visible) return null;

  const { counts } = data;
  return h(
    React.Fragment,
    null,
    h(
      'div',
      {
        className: `chip claude-sessions${counts['needs-you'] ? ' needs-you' : ''}`,
        onMouseEnter: e => changeAnchor(e.currentTarget, OPEN_MS),
        onMouseLeave: closeSoon,
      },
      h('i', { className: 'nf nf-md-robot_outline' }),
      ...Object.keys(LABELS)
        .filter(status => counts[status])
        .map(status => h('span', { key: status, className: `count ${status}` }, counts[status])),
    ),
    anchor && h(Tooltip, { data, anchor, os, onEnter: keepOpen, onLeave: closeSoon }),
  );
}
