vim.o.relativenumber = true
vim.o.number = true
vim.o.ignorecase = true
vim.o.smartcase = true
vim.o.wrap = false
vim.o.mouse = "a"
vim.o.scrolloff = 5
vim.o.sidescrolloff = 8
vim.o.cmdheight = 2
vim.o.hidden = true
vim.o.writebackup = false
vim.o.swapfile = false
vim.o.undofile = true
-- Runs trusted .nvim.lua files from the current and parent directories, after
-- this file
vim.o.exrc = true
vim.o.signcolumn = "yes:2"

vim.o.splitbelow = true
vim.o.splitright = true

vim.o.cursorline = true
vim.o.colorcolumn = "+1,120"
vim.o.updatetime = 100

vim.o.tabstop = 2
vim.o.shiftwidth = 2
vim.o.expandtab = true

vim.opt.spell = true
vim.opt.spelloptions:append("camel")

vim.opt.path:remove("/usr/include")

vim.o.list = true
-- Source: https://github.com/tjdevries/cyclist.vim
vim.opt.listchars = {
	["tab"] = "» ",
	["trail"] = "·",
	["extends"] = "<",
	["precedes"] = ">",
	["conceal"] = "┊",
	["nbsp"] = "␣",
}

vim.o.termguicolors = true
vim.opt.diffopt:append({
	"algorithm:patience",
	"iwhite",
	"indent-heuristic",
	"vertical",
	"linematch:60",
})

vim.o.winborder = "single"

-- Mutate jumplist on longer jumps
vim.keymap.set("n", "k", [[(v:count > 5 ? "m'" . v:count : "") . 'k']], { expr = true })
vim.keymap.set("n", "j", [[(v:count > 5 ? "m'" . v:count : "") . 'j']], { expr = true })

-- Line indentation
vim.keymap.set("x", "<", "<gv", { desc = "Deindent lines" })
vim.keymap.set("x", ">", ">gv", { desc = "Indent lines" })

-- Better search and replace word under cursor
vim.keymap.set("n", "cn", "*``cgn", { desc = "Change word under cursor (repeatable forward)" })
vim.keymap.set("n", "cN", "*``cgN", { desc = "Change word under cursor (repeatable backward)" })

-- Easy yanking to clipboard. All clipboard yanks start with <Leader>y, see
-- also <Leader>yc and <Leader>yq in commands.lua. Visual mode uses
-- <Leader>yy, so <Leader>y doesn't wait to tell itself apart from those.
vim.keymap.set("n", "<Leader>y", '"+y', { desc = "Yank to clipboard" })
vim.keymap.set("x", "<Leader>yy", '"+y', { desc = "Yank selection to clipboard" })

if vim.fn.has("mac") then
	-- Bring back Alt-Left/Right in cmdline mode on Mac
	-- https://stackoverflow.com/a/58055423
	vim.keymap.set("c", "<M-Left>", "<S-Left>", { desc = "Move left by word" })
	vim.keymap.set("c", "<M-Right>", "<S-Right>", { desc = "Move right by word" })
end

-- Selects the [count]th enclosing treesitter node, like `v_an` in visual mode
vim.keymap.set({ "x", "o" }, "<Leader>sn", function()
	vim.treesitter.select("parent", vim.v.count1)
end, { desc = "Select enclosing treesitter node" })

-- Treesitter folds, all open at first
vim.o.foldmethod = "expr"
vim.o.foldexpr = "v:lua.vim.treesitter.foldexpr()"
vim.o.foldtext = ""
vim.o.foldlevelstart = 99

vim.keymap.set("n", "yc", "yygccp", { desc = "Duplicate line and comment out the first one", remap = true })

-- Use ripgrep instead of regular grep (even though it's the default in Neovim
-- now, because I want to use --smart-case)
if vim.fn.executable("rg") then
	vim.o.grepprg = "rg --vimgrep --no-heading --smart-case"
	vim.o.grepformat = "%f:%l:%c:%m,%f:%l:%m"
else
	vim.fn.echoerr("rg (ripgrep) is not installed. Thus, it will not be used for :grep")
end

vim.api.nvim_create_autocmd({ "TextYankPost", "TextPutPost" }, {
	group = vim.api.nvim_create_augroup("HighlightYank", { clear = true }),
	desc = "Highlight yanked or put text",
	callback = function()
		vim.hl.hl_op({ higroup = "IncSearch", timeout = 300 })
	end,
})

-- Bootstrap lazy.nvim
-- https://github.com/folke/lazy.nvim#-installation
local lazypath = vim.fn.stdpath("data") .. "/lazy/lazy.nvim"
if not vim.uv.fs_stat(lazypath) then
	vim.fn.system({
		"git",
		"clone",
		"--filter=blob:none",
		"https://github.com/folke/lazy.nvim.git",
		"--branch=stable", -- latest stable release
		lazypath,
	})
end
vim.opt.rtp:prepend(lazypath)

if require("skip-installs") then
	-- Every kind of plugin build goes through this task: `build` in a spec,
	-- a build.lua file and rockspecs
	require("lazy.manage.task.plugin").build.skip = function()
		return true
	end
end

-- Machine-local changes, outside the repo, in a folder laid out like this one
-- at ~/.config/dotfiles/local/.config/nvim: init.lua runs last, plugin/,
-- ftplugin/ and after/ load like here, and lua/plugins-local/ holds lazy.nvim
-- specs, which merge with the shared ones (opts for a plugin set up here too)
local local_config =
	vim.fs.joinpath(vim.env.XDG_CONFIG_HOME or vim.fs.joinpath(vim.env.HOME, ".config"), "dotfiles/local/.config/nvim")
local local_rtp = {}
for _, dir in ipairs({ local_config, local_config .. "/after" }) do
	if vim.uv.fs_stat(dir) then
		table.insert(local_rtp, dir)
	end
end

local shared_spec = { import = "plugins" }
local spec = { shared_spec }
local lockfile = vim.fs.joinpath(vim.fn.stdpath("config"), "lazy-lock.json")
local local_lockfile = vim.fs.joinpath(local_config, "lazy-lock.json")
local has_local_specs = vim.uv.fs_stat(local_config .. "/lua/plugins-local") ~= nil
if has_local_specs then
	-- lazy.nvim finds the specs through the runtimepath, before it resets it
	vim.opt.rtp:append(local_config)
	table.insert(spec, { import = "plugins-local" })
end

require("commands").setup()
require("lazy").setup({
	spec = spec,
	-- With local specs, plugins only they add are pinned in local_lockfile,
	-- not in the repo's lazy-lock.json
	lockfile = has_local_specs and require("local-lockfile").merged(lockfile, local_lockfile) or lockfile,
	change_detection = {
		enabled = false,
	},
	-- Kept when lazy.nvim resets the runtimepath
	performance = { rtp = { paths = local_rtp } },
})
if has_local_specs then
	require("local-lockfile").split_on_update(lockfile, local_lockfile, shared_spec)
end

if vim.uv.fs_stat(local_config .. "/init.lua") then
	dofile(local_config .. "/init.lua")
end
