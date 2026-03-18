#!/bin/bash
export PATH="$HOME/.cargo/bin:$PATH"
cd "$HOME/projects/neur"
pnpm tauri dev
