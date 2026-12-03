# macOS

Run this before `universal/bootstrap.sh`. mise needs the Xcode Command Line
Tools to build the `cargo:` tools. They usually come from macOS's prompt when
`git` first runs, and Homebrew's installer installs them otherwise:

```bash
cd macos/core && ./install-all.sh  # Homebrew if missing, apps, core config and settings
```

Raycast's script directories aren't set by a script. In Raycast's settings,
under Extensions, add `macos/raycast/scripts` as a script directory.

`install-all.sh` also turns off the input source shortcuts (Ctrl+Space and
Ctrl+Option+Space), so Ctrl+Space reaches the terminal. Turn them back on in
System Settings → Keyboard → Keyboard Shortcuts → Input Sources.

It also lets Control+Command+drag move a window from anywhere inside it, not
only its title bar. Apps pick that up when they next start.

Bitwarden and Rambox are optional, for personal Macs:

```bash
cd macos/personal && ./install.sh
```

## Window managers

[GlazeWM](glazewm/README.md) is the default tiling window manager, with Zebar
and JankyBorders. It doesn't need SIP disabled.

yabai, skhd and SketchyBar are optional, because they depend on each other and
yabai's scripting addition needs SIP partially disabled:

```bash
cd macos/yabai && ./install.sh     # installs them and yabaictl, links their config
./setup-yabai.sh                   # loads the scripting addition, starts yabai
```

To use their Raycast scripts, add `macos/yabai/raycast/scripts` to Raycast's
script directories.

Macs set up before these moved out of `macos/core` have dangling links to them.
Delete those first, on Macs that skip yabai too:

```bash
find ~/.config/yabai ~/.config/skhd ~/.config/sketchybar -type l ! -exec test -e {} \; -print -delete
```

## SSH

macOS's own SSH config prefers classical ECDH P-256 key exchange over
OpenSSH's post-quantum hybrids. `install-all.sh` stows
`~/.ssh/config.d/dotfiles.conf`, which puts `mlkem768x25519-sha256` and
`sntrup761x25519-sha512` first. `ssh-config.sh` adds an `Include` for it as the
first line of `~/.ssh/config` and leaves the rest of that file alone. It skips
that before macOS 15.4, whose ssh would reject the unknown algorithm. On a Mac
set up earlier, run `./stow.sh && ./ssh-config.sh` in `macos/core`. Check with:

```bash
ssh -vT git@github.com 2>&1 | grep 'kex: algorithm'  # mlkem768x25519-sha256
```

The shell's ssh-agent loads whichever default keys exist (`~/.ssh/id_rsa`,
`id_ed25519`, ...), so no key type is named here. For a new key, use
`ssh-keygen -t rsa -b 4096` for now. Azure DevOps accepts only RSA, and no git
host accepts OpenSSH's post-quantum `ssh-mldsa44-ed25519` yet. Switch to that
once the hosts list it in `server-sig-algs`.
