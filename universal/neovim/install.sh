#!/usr/bin/env bash
set -euo pipefail

# Allows running the script from any directory
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &>/dev/null && pwd)"
pushd "$script_dir" >/dev/null

pinned_commit="$(<neovim-commit)"

clean_before_build=false
skip_pull=false

while :; do
  case "${1:-""}" in
  -c | --clean)
    clean_before_build=true
    shift
    ;;

  --skip-pull)
    skip_pull=true
    shift
    ;;

  *)
    break
    ;;
  esac

done

function main {
  # Before touching the clone, so that a machine without Zig keeps its build
  ensure_zig

  mkdir -p ~/.local
  pushd ~/.local >/dev/null
  if [[ -d neovim ]]; then
    cd neovim
    echo "* neovim repository found at $PWD"

    if [[ "$skip_pull" == false ]]; then
      echo "  Checking out the pinned commit $pinned_commit"
      git cat-file -e "$pinned_commit^{commit}" 2>/dev/null || git fetch origin "$pinned_commit"
      git checkout --detach "$pinned_commit"
    else
      echo "  Skipped checking out the pinned commit"
    fi

    # Sometimes there are ninja build permissions errors because some files
    # are owned by root instead of the current user.
    # [3/3] cd /home/voreny/.local/neovim/.deps && /usr/bin/cmake -E touch .third-party
    # ninja  -C build
    # ninja: Entering directory `build'
    # ninja: error: opening build log: Permission denied
    # make: *** [Makefile:92: nvim] Error 1
    sudo chown -R "${USER:-$(id -un)}" .
  else
    echo "* neovim repository not found in $HOME/.local/neovim, cloning..."
    git clone https://github.com/neovim/neovim.git
    cd neovim
    git cat-file -e "$pinned_commit^{commit}" 2>/dev/null || git fetch origin "$pinned_commit"
    git checkout --detach "$pinned_commit"

    echo "* Installing build prerequisites"
    install_build_prerequisites

    echo "* Installing runtime prerequisites"
    install_runtime_prerequisites
  fi

  echo "* Building neovim"
  build_neovim
  nvim -v
  popd >/dev/null

  echo "* Stowing config files"
  ./stow.sh
  echo "* Done"
}

# Neovim builds its terminal library (libghostty-vt) with Zig. Outside
# install_build_prerequisites, because that only runs on the first clone.
function ensure_zig {
  if [[ "$(zig version 2>/dev/null)" == 0.17.* ]]; then
    return
  fi

  # `mise exec` installs a missing tool first. Asking for the path this way also
  # works in a shell that started before the install.
  local zig_path=""
  if command -v mise >/dev/null; then
    echo "* Getting Zig 0.17 from mise"
    zig_path="$(mise exec zig@0.17 -- which zig)" || zig_path=""
  fi
  if [[ -z "$zig_path" ]]; then
    echo "Building Neovim needs Zig 0.17.x on PATH, and mise couldn't provide it." >&2
    exit 1
  fi
  PATH="$(dirname -- "$zig_path"):$PATH"
  export PATH
}

function install_runtime_prerequisites {
  # Install python3 provider for neovim
  # See https://neovim.io/doc/user/provider.html
  python3 -m pip install --user --upgrade pynvim

  if [[ "$(uname)" != "Darwin" ]]; then
    # xsel for clipboard support
    # g++ for compiling Treesitter parsers
    sudo apt install xsel g++
  fi
}

function install_build_prerequisites {
  if [[ "$(uname)" == "Darwin" ]]; then
    # https://github.com/neovim/neovim/wiki/Building-Neovim#macos--homebrew
    brew install ninja cmake gettext curl
  else
    # https://github.com/neovim/neovim/wiki/Building-Neovim#ubuntu--debian
    sudo apt-get install ninja-build gettext libtool libtool-bin autoconf automake cmake g++ pkg-config unzip curl doxygen
  fi
}

function build_neovim {
  # https://github.com/neovim/neovim/wiki/Building-Neovim#building
  if [[ "$clean_before_build" == true ]]; then
    make distclean
  fi
  echo "* Running build"
  make CMAKE_BUILD_TYPE=RelWithDebInfo
  echo "* Installing"
  # Pass the PATH to sudo so it can find cmake/ninja if needed during install
  sudo env "PATH=$PATH" make install
}

main
