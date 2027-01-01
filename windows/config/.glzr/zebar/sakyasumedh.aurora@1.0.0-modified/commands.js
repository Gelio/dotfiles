// GlazeWM commands that a click or a scroll in the bar runs.
import * as zebar from 'https://esm.sh/zebar@3.3.1';
import { IS_MACOS } from './tooltip.js';

let isRunning = false;

/**
 * Runs a command that can change the focus, and leaves the cursor in the bar.
 *
 * On macOS, `cursor_jump` is on for every change of the focus, so this goes
 * through a helper (macos/glazewm) that puts the cursor back. It runs one at a
 * time: a second one would take the place the cursor jumped to for the one to go
 * back to. So while one runs, others are dropped, such as the many events of one
 * scroll.
 */
export async function runFocusCommand(wm, command, containerId) {
  if (!IS_MACOS) return wm.runCommand(command, containerId);
  if (isRunning) return;
  isRunning = true;
  try {
    const script = `exec ~/.local/bin/glazewm-keep-cursor ${command}`;
    const { code, stderr } = await zebar.shellExec('sh', ['-c', script]);
    if (code) console.error(stderr);
    // The helper isn't linked yet, or can't run
    if (code === 126 || code === 127) await wm.runCommand(command, containerId);
  } catch (err) {
    console.error(`Running "${command}" failed`, err);
  } finally {
    isRunning = false;
  }
}
