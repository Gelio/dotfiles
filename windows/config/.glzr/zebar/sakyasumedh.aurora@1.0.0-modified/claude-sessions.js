// Counts of the Claude Code sessions, for bar.html and bar-macos.html. The data
// comes from `claude-sessions watch` (universal/agents), which prints a line of
// JSON whenever something changes.
import React, { useState, useEffect } from 'https://esm.sh/react@18.3.1';
import * as zebar from 'https://esm.sh/zebar@3.3.1';

const RETRY_MS = 30 * 1000;

const LABELS = {
  'needs-you': 'needs you',
  done: 'done',
  working: 'working',
  idle: 'idle',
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

function describe(session) {
  const details = [session.project, age(session.since), session.reason].filter(Boolean);
  return `  ${session.title} (${details.join(' · ')})`;
}

function tooltip({ sessions }) {
  const groups = Object.entries(LABELS).map(([status, label]) => {
    const matching = sessions.filter(s => s.status === status);
    if (!matching.length) return null;
    return [`${label[0].toUpperCase()}${label.slice(1)}:`, ...matching.map(describe)].join('\n');
  });
  return ['Claude Code sessions', ...groups.filter(Boolean)].join('\n');
}

/** Hidden while there are no sessions, or while WSL is off. */
export function ClaudeSessions({ os }) {
  const data = useClaudeSessions(os);
  if (!data?.sessions.length) return null;

  const { counts } = data;
  return React.createElement(
    'div',
    {
      className: `chip claude-sessions${counts['needs-you'] ? ' needs-you' : ''}`,
      title: tooltip(data),
    },
    React.createElement('i', { className: 'nf nf-md-robot_outline' }),
    ...Object.keys(LABELS)
      .filter(status => counts[status])
      .map(status =>
        React.createElement('span', { key: status, className: `count ${status}` }, counts[status]),
      ),
  );
}
