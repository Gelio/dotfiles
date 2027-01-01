// The Claude Code sessions and how much of the Claude plan is used, for bar.html
// and bar-macos.html. The data comes from `claude-sessions watch`
// (universal/agents), which prints a line of JSON whenever something changes.
import React, { useState, useEffect } from 'https://esm.sh/react@18.3.1';
import * as zebar from 'https://esm.sh/zebar@3.3.1';
import { runFocusCommand } from './commands.js';
import { IS_MACOS, Info, Tooltip } from './tooltip.js';

const h = React.createElement;

const RETRY_MS = 30 * 1000;

const LABELS = {
  'needs-you': 'Needs you',
  done: 'Done',
  working: 'Working',
  background: 'In background',
  idle: 'Idle',
  unattended: 'Unattended',
};

// More would push the sides of the bar away
const MAX_WAITING = 4;

const WINDOWS = {
  five_hour: { short: '5h', label: '5 hours' },
  seven_day: { short: '7d', label: '7 days' },
};

// The program and arguments that run claude-sessions. Each command must be
// allowed by `privileges.shellCommands` in zpack.json.
const claudeSessions = (...args) =>
  IS_MACOS
    ? ['sh', ['-c', `exec ~/.local/bin/claude-sessions ${args.join(' ')}`]]
    : ['wsl', ['--cd', '~', '-e', './.local/bin/claude-sessions', ...args]];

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

/** What `claude-sessions watch` last said, or null while it can't run. */
export function useClaude() {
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
        if (!IS_MACOS && !(await isWslRunning())) return tryLater();
        if (stopped) return;
        process = await zebar.shellSpawn(...claudeSessions('watch'));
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
  }, []);

  return data;
}

function age(since) {
  if (!since) return null;
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - since) / 60));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

const windowsIn = container =>
  container.type === 'window' ? [container] : (container.children ?? []).flatMap(windowsIn);

// With several windows of the app, the most recent one is unknown, so this takes
// the first unless one has the focus already.
async function focusApp(wm, processName) {
  const found = (wm?.allWorkspaces ?? []).flatMap(workspace =>
    windowsIn(workspace)
      .filter(window => processName.test(window.processName))
      .map(window => ({ workspace, window })),
  );
  const target = found.find(({ window }) => window.hasFocus) ?? found[0];
  if (!target) return;
  // Focusing a window doesn't show its workspace
  if (!target.workspace.isDisplayed) {
    await runFocusCommand(wm, `focus --workspace ${target.workspace.name}`);
  }
  await runFocusCommand(wm, `focus --container-id ${target.window.id}`);
}

async function showInTmux(wm, ...args) {
  try {
    const [, { code, stderr }] = await Promise.all([
      focusApp(wm, /^wezterm/i),
      zebar.shellExec(...claudeSessions(...args)),
    ]);
    if (code) console.error(stderr);
  } catch (err) {
    console.error('Showing the session failed', err);
  }
}

// The desktop app's jump list opens sessions with the same link. The docs don't
// mention it.
async function showInDesktopApp(wm, id) {
  try {
    await focusApp(wm, /^claude$/i);
    const link = `claude://code/continue?session=${id}`;
    // explorer opens a folder instead when a link has a ?
    await (IS_MACOS
      ? zebar.shellExec('open', [link])
      : zebar.shellExec('rundll32', ['url.dll,FileProtocolHandler', link]));
  } catch (err) {
    console.error('Opening the session failed', err);
  }
}

function openSession(wm, session) {
  if (session.pane) showInTmux(wm, 'go', session.pane);
  else showInDesktopApp(wm, session.desktop);
}

const canOpenSession = session => Boolean(session.pane || session.desktop);

const placeOf = session => session.location ?? (session.desktop ? 'desktop app' : 'not in tmux');

const projectOf = ({ project, worktree }) => (worktree ? `${project}/${worktree}` : project);

function SessionRow({ session, onOpen }) {
  const canOpen = canOpenSession(session);
  const details = [projectOf(session), placeOf(session), session.reason].filter(Boolean);
  return h(
    'li',
    null,
    h(
      canOpen ? 'button' : 'div',
      { className: 'session', onClick: canOpen ? () => onOpen(session) : undefined },
      h('span', { className: 'title' }, session.title),
      h('span', { className: 'age' }, age(session.since)),
      h('span', { className: 'details' }, details.join(' · ')),
    ),
  );
}

function SessionList({ sessions, onOpen }) {
  return Object.entries(LABELS)
    .map(([status, label]) => [status, label, sessions.filter(s => s.status === status)])
    .filter(([, , group]) => group.length)
    .map(([status, label, group]) =>
      h(
        'section',
        { key: status, className: status },
        h('h2', null, label, h('span', null, group.length)),
        h(
          'ul',
          null,
          group.map(session => h(SessionRow, { key: session.id, session, onOpen })),
        ),
      ),
    );
}

function clockTime(timestamp) {
  const date = new Date(timestamp * 1000);
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false });
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${date.toLocaleDateString('en', { weekday: 'short' })} ${time}`;
}

function keepAwakeRows({
  awake,
  off,
  leases,
  updates_paused_until: pausedUntil,
  updates_known: updatesKnown,
}) {
  const holders = off ? 0 : leases.length;
  let sleep = 'allowed';
  if (awake) {
    sleep = holders
      ? `blocked by ${holders} ${holders === 1 ? 'session' : 'sessions'}`
      : 'blocked for a few more minutes';
  } else if (holders) {
    sleep = 'allowed, although sessions are working';
  }
  let updates = updatesKnown ? 'not paused' : 'unknown';
  if (pausedUntil) updates = `paused until ${clockTime(pausedUntil)}`;
  return [
    ['Sleep', off ? `${sleep} (keep-awake is off)` : sleep],
    ['Updates', updates],
  ];
}

function Sessions({ wm, sessions, counts, keep_awake: keepAwake }) {
  const content = close => [
    h(SessionList, {
      key: 'list',
      sessions,
      onOpen: session => {
        close();
        openSession(wm, session);
      },
    }),
    keepAwake &&
      h(
        'section',
        { key: 'keep-awake' },
        h(Info, { title: 'Windows', rows: keepAwakeRows(keepAwake) }),
      ),
    h(Info, { key: 'hints', hints: [['Click', 'choose a session in tmux']] }),
  ];
  return h(
    Tooltip,
    { content, wide: true },
    h(
      'button',
      {
        className: `chip clickable claude-sessions${counts['needs-you'] ? ' needs-you' : ''}`,
        'aria-label': 'Claude Code sessions',
        onClick: () => showInTmux(wm, 'popup'),
      },
      h('i', { className: 'nf nf-md-robot_outline' }),
      ...Object.keys(LABELS)
        .filter(status => counts[status])
        .map(status => h('span', { key: status, className: `count ${status}` }, counts[status])),
      keepAwake?.awake && h('i', { className: 'nf nf-md-coffee awake' }),
    ),
  );
}

function WaitingSession({ wm, session }) {
  const canOpen = canOpenSession(session);
  return h(
    Tooltip,
    {
      content: h(Info, {
        title: session.title,
        rows: [
          ['Status', LABELS[session.status]],
          ['Waits for', session.reason],
          ['Project', projectOf(session)],
          ['Where', placeOf(session)],
        ],
        hints: canOpen ? [['Click', 'go to the session']] : [],
      }),
    },
    h(
      canOpen ? 'button' : 'div',
      {
        className: `chip waiting ${session.status}${canOpen ? ' clickable' : ''}`,
        onClick: canOpen ? () => openSession(wm, session) : undefined,
      },
      h('span', { className: 'dot' }),
      h('span', { className: 'title' }, session.title),
      h('span', { className: 'age' }, age(session.since)),
    ),
  );
}

/** A chip for each session that needs you or is done, in the order of the list. */
export function WaitingSessions({ wm, data }) {
  const waiting = (data?.sessions ?? []).filter(s => ['needs-you', 'done'].includes(s.status));
  const rest = waiting.slice(MAX_WAITING);
  return h(
    React.Fragment,
    null,
    waiting
      .slice(0, MAX_WAITING)
      .map(session => h(WaitingSession, { key: session.id, wm, session })),
    rest.length > 0 &&
      h(
        Tooltip,
        {
          wide: true,
          content: close =>
            h(SessionList, {
              sessions: rest,
              onOpen: session => {
                close();
                openSession(wm, session);
              },
            }),
        },
        h('div', { className: 'chip waiting more' }, `+${rest.length}`),
      ),
  );
}

/** The same data without anything that names what you work on. */
export function withoutNames(data) {
  if (!data) return data;
  const sessions = data.sessions.map((session, index) => ({
    ...session,
    title: `Session ${index + 1}`,
    project: '',
    worktree: '',
    reason: '',
    location: session.location && 'tmux',
  }));
  return { ...data, sessions };
}

// The same limits as in the status line
function level(percent) {
  if (percent >= 80) return 'high';
  return percent >= 50 ? 'medium' : 'low';
}

function resetText(resets) {
  if (!resets) return 'not started';
  const date = new Date(resets * 1000);
  const minutes = Math.max(0, Math.round((date - Date.now()) / 60000));
  const hours = Math.floor(minutes / 60);
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false });
  if (hours < 1) return `resets in ${minutes}m, at ${time}`;
  if (hours < 24) return `resets in ${hours}h ${minutes % 60}m, at ${time}`;
  const day = date.toLocaleDateString('en', { weekday: 'short' });
  return `resets in ${Math.floor(hours / 24)}d ${hours % 24}h, ${day} ${time}`;
}

function UsageDetails({ usage }) {
  return h(
    React.Fragment,
    null,
    h('h2', null, 'Claude plan usage'),
    h(
      'ul',
      null,
      usage.windows.map(({ window, percent, resets }) =>
        h(
          'li',
          { key: window, className: `usage-window ${level(percent)}` },
          h('span', null, WINDOWS[window].label),
          h('span', { className: 'percent' }, `${percent}%`),
          h('span', { className: 'bar' }, h('span', { style: { width: `${percent}%` } })),
          h('span', { className: 'details' }, resetText(resets)),
        ),
      ),
    ),
    h('p', { className: 'details' }, `As of ${age(usage.updated)} ago`),
  );
}

function Usage({ usage }) {
  return h(
    Tooltip,
    { content: h(UsageDetails, { usage }), stay: true },
    h(
      'div',
      { className: 'chip claude-usage' },
      h('i', { className: 'nf nf-md-gauge' }),
      usage.windows.map(({ window, percent }) =>
        h(
          'span',
          { key: window, className: level(percent) },
          h('span', { className: 'window' }, WINDOWS[window].short),
          ` ${percent}%`,
        ),
      ),
    ),
  );
}

/**
 * The sessions are hidden while there are none and Windows may sleep, and the usage without a Claude
 * plan. Both are hidden while WSL is off.
 */
export function Claude({ wm, data }) {
  if (!data) return null;
  return h(
    React.Fragment,
    null,
    (data.sessions.length > 0 || data.keep_awake?.awake) && h(Sessions, { wm, ...data }),
    data.usage && h(Usage, { usage: data.usage }),
  );
}
