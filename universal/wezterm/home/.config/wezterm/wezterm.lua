local wezterm = require("wezterm")
local act = wezterm.action

local config = wezterm.config_builder()
local is_windows = wezterm.target_triple:find("windows") ~= nil
local is_macos = wezterm.target_triple:find("darwin") ~= nil

if is_macos then
	-- The system font lookup does not find the fonts Homebrew installs here
	config.font_dirs = { wezterm.home_dir .. "/Library/Fonts" }
end
config.font = wezterm.font("JetBrainsMono Nerd Font Mono")
-- Windows draws the same point size larger than macOS does
config.font_size = is_windows and 12.0 or 13.0
-- Make the underline thicker to better see contexts in Neovim
config.underline_thickness = "125%"
-- The command palette and CharSelect default to the window frame font (Roboto otherwise)
config.window_frame = { font = config.font }
-- Both default to 14, larger than the terminal text
config.command_palette_font_size = config.font_size
config.char_select_font_size = config.font_size

config.color_scheme = "Catppuccin Mocha"
local scheme = wezterm.color.get_builtin_schemes()[config.color_scheme]
config.command_palette_bg_color = scheme.background
config.command_palette_fg_color = scheme.foreground
-- Catppuccin turns colors 16 and 17 into peach and rosewater, but programs that
-- use 256 colors expect the standard black and navy there. Claude Code's link
-- tooltip, black on white, became peach on white
config.colors = { indexed = { [16] = "#000000", [17] = "#00005f" } }

config.audible_bell = "Disabled"
-- No title bar, but keep the borders so the window can still be resized
config.window_decorations = "RESIZE"
if is_macos then
	-- With no padding, rounded corners cover the characters in the window's corners
	config.window_decorations = "RESIZE|MACOS_FORCE_SQUARE_CORNERS"
end
config.window_padding = { left = 0, right = 0, top = 0, bottom = 0 }
-- Do not ask for confirmation when closing a window.
-- It often prevents restart/shutting down the system when the terminal is open
config.window_close_confirmation = "NeverPrompt"

-- tmux handles splits and windows
config.enable_tab_bar = false

-- Do not grab keys that are used in tmux and Neovim (e.g. <C-S-W>, <C-S-F>, <C-S-B>)
config.disable_default_key_bindings = true
config.keys = {
	{ key = "c", mods = "CTRL|SHIFT", action = act.CopyTo("Clipboard") },
	{ key = "v", mods = "CTRL|SHIFT", action = act.PasteFrom("Clipboard") },
	{ key = "phys:Equal", mods = "CTRL|SHIFT", action = act.IncreaseFontSize },
	{ key = "phys:Minus", mods = "CTRL|SHIFT", action = act.DecreaseFontSize },
	{ key = "Backspace", mods = "CTRL|SHIFT", action = act.ResetFontSize },
	{ key = "r", mods = "CTRL|SHIFT", action = act.ReloadConfiguration },
	{ key = "l", mods = "CTRL|SHIFT", action = act.ShowDebugOverlay },
	-- Like kitty's ctrl+shift+p hints prefix, see config.key_tables.hints
	{ key = "p", mods = "CTRL|SHIFT", action = act.ActivateKeyTable({ name = "hints", one_shot = true }) },
	-- Searchable emoji and Unicode picker
	{ key = "u", mods = "CTRL|SHIFT", action = act.CharSelect },
	-- Like kitty's default URL hints (ctrl+shift+e): pick a URL and open it in the browser
	{
		key = "e",
		mods = "CTRL|SHIFT",
		action = act.QuickSelectArgs({
			label = "open url",
			patterns = { "https?://\\S+" },
			skip_action_on_paste = true,
			action = wezterm.action_callback(function(window, pane)
				wezterm.open_with(window:get_selection_text_for_pane(pane))
			end),
		}),
	},
}

-- Quick Select labels matches on screen. Type a label to copy it (uppercase label also pastes)
config.key_tables = {
	hints = {
		-- Paths, URLs, hashes and the other default patterns
		{ key = "f", action = act.QuickSelect },
		-- Words, using kitty's default word characters and minimum length
		{
			key = "w",
			action = act.QuickSelectArgs({
				label = "copy word",
				patterns = { "[\\w@./~?&=%+#-]{3,}" },
			}),
		},
		-- WORDs like Vim's W: anything between whitespace, such as src/app.ts:42:7.
		-- An uppercase key implies Shift, so this doesn't clash with w
		{
			key = "W",
			action = act.QuickSelectArgs({
				label = "copy WORD",
				patterns = { "\\S{3,}" },
			}),
		},
		-- ctrl+shift+p was the command palette before it became the hints prefix
		{ key = "p", action = act.ActivateCommandPalette },
	},
}

-- Opens a web link without taking focus from WezTerm. Returns false for links it
-- can't open that way.
local function open_in_background(uri)
	if not uri:find("^https?://") then
		return false
	end
	if is_macos then
		wezterm.background_child_process({ "open", "-g", uri })
		return true
	end
	if is_windows then
		-- Windows has no general way to do this: browsers bring themselves to the
		-- front. Firefox has an option for it
		local firefox = "C:\\Program Files\\Mozilla Firefox\\firefox.exe"
		if #wezterm.glob(firefox) > 0 then
			wezterm.background_child_process({ firefox, "--url-background", uri })
			return true
		end
	end
	return false
end

-- open-uri doesn't say which binding opened the link, so ctrl+shift+click leaves
-- a note for it. The note is a time, because a click next to a link never gets
-- to open-uri, and must not affect a later shift+click.
wezterm.on("open-uri", function(_, _, uri)
	local clicked_at = wezterm.GLOBAL.background_click_at or 0
	wezterm.GLOBAL.background_click_at = 0
	if os.time() - clicked_at <= 1 and open_in_background(uri) then
		-- Skips the default action, which opens the link in the foreground
		return false
	end
end)

-- ctrl+shift+click opens a link and stays in WezTerm. When a program such as tmux
-- has mouse reporting on, shift makes WezTerm handle the click itself, and is then
-- left out when matching bindings, so that case needs one with only ctrl.
config.mouse_bindings = {}
for _, mods in ipairs({ "CTRL|SHIFT", "CTRL" }) do
	table.insert(config.mouse_bindings, {
		event = { Down = { streak = 1, button = "Left" } },
		mods = mods,
		action = act.Nop,
	})
	table.insert(config.mouse_bindings, {
		event = { Up = { streak = 1, button = "Left" } },
		mods = mods,
		action = wezterm.action_callback(function(window, pane)
			wezterm.GLOBAL.background_click_at = os.time()
			window:perform_action(act.OpenLinkAtMouseCursor, pane)
		end),
	})
end

-- By default, shift+press extends the selection to the pointer, and the release
-- then copies that selection instead of opening the link under it. Starting a new
-- selection makes shift+click open links outside tmux too, as it does inside it.
table.insert(config.mouse_bindings, {
	event = { Down = { streak = 1, button = "Left" } },
	mods = "SHIFT",
	action = act.SelectTextAtMouseCursor("Cell"),
})
-- There is no default for this one, so dragging with shift would select nothing
table.insert(config.mouse_bindings, {
	event = { Drag = { streak = 1, button = "Left" } },
	mods = "SHIFT",
	action = act.ExtendSelectionToMouseCursor("Cell"),
})

if is_macos then
	-- disable_default_key_bindings also removes the usual macOS shortcuts.
	-- No Cmd+H or Cmd+M, because Karabiner disables them system-wide
	local macos_keys = {
		{ key = "c", mods = "SUPER", action = act.CopyTo("Clipboard") },
		{ key = "v", mods = "SUPER", action = act.PasteFrom("Clipboard") },
		{ key = "n", mods = "SUPER", action = act.SpawnWindow },
		{ key = "q", mods = "SUPER", action = act.QuitApplication },
		-- Closing would not ask first (see window_close_confirmation), and unbound it would type a "w"
		{ key = "w", mods = "SUPER", action = act.Nop },
	}
	for _, key in ipairs(macos_keys) do
		table.insert(config.keys, key)
	end

	-- With no title bar, Cmd+drag moves the window. The default binding stops working
	-- once tmux turns on mouse reporting, because the mouse events then go to tmux.
	-- mouse_reporting = true makes these apply while it is on. tmux never sees Cmd,
	-- so this takes nothing from it. Down is a Nop so tmux doesn't get a lone press.
	table.insert(config.mouse_bindings, {
		event = { Down = { streak = 1, button = "Left" } },
		mods = "SUPER",
		mouse_reporting = true,
		action = act.Nop,
	})
	table.insert(config.mouse_bindings, {
		event = { Drag = { streak = 1, button = "Left" } },
		mods = "SUPER",
		mouse_reporting = true,
		action = act.StartWindowDrag,
	})
end

if is_windows then
	-- Open the default WSL distro in its home directory
	config.default_prog = { "wsl.exe", "--cd", "~" }
end

-- Machine-local changes, outside the repo. The file returns a function that
-- changes config, for example:
--   return function(config, wezterm)
--     table.insert(config.key_tables.hints, { key = "u", action = ... })
--   end
local local_dir = (os.getenv("XDG_CONFIG_HOME") or (wezterm.home_dir .. "/.config")) .. "/dotfiles/local"
local local_config = local_dir .. "/.config/wezterm/wezterm.lua"
-- Edits reload the config. WezTerm can't watch a file that doesn't exist yet,
-- so after creating it, reload once with ctrl+shift+r
wezterm.add_to_config_reload_watch_list(local_config)
local file = io.open(local_config, "r")
if file then
	file:close()
	-- An error there would make WezTerm drop the whole config for its defaults,
	-- so the shared config stays, and the error shows in a notification
	local ok, err = pcall(function()
		dofile(local_config)(config, wezterm)
	end)
	if not ok then
		wezterm.log_error("local config: " .. tostring(err))
		wezterm.on("window-config-reloaded", function(window)
			window:toast_notification("WezTerm local config", tostring(err), nil, 10000)
		end)
	end
end

return config
