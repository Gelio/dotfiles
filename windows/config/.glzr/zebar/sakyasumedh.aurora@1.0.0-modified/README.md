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

Edit `styles.css` `:root` variables to retheme. Everything uses Nerd Fonts webfont icons.
