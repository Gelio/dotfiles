return {
	{
		"tpope/vim-fugitive",
		cmd = { "G", "GBrowse" },
		ft = "gitcommit",
		dependencies = {
			"tpope/vim-rhubarb",
			"shumphrey/fugitive-gitlab.vim",
			"farhanmustar/fugitive-delta.nvim",
		},
	},
	{ "junegunn/gv.vim", cmd = "GV", dependencies = { "tpope/vim-fugitive" } },
	{
		"akinsho/git-conflict.nvim",
		event = { "BufReadPre", "BufNewFile" },
		-- NOTE: use stable releases.
		-- This also fixes a bug which causes git-conflict.nvim only work when
		-- neovim is opened in the root of the repository.
		version = "*",
		opts = {
			highlights = {
				-- NOTE: the default `current` highlight color is too heavy
				current = "DiffChange",
			},
			default_mappings = {
				ours = "co",
				theirs = "ct",
				none = "c0",
				both = "cb",
				next = "]x",
				prev = "[x",
			},
		},
	},
	{
		"lewis6991/gitsigns.nvim",
		event = { "BufReadPre", "BufNewFile" },
		cmd = "Gitsigns",
		keys = {
			{ "<Leader>hD", "<cmd>Gitsigns diff<CR>", desc = "Diff the repository (gu toggles inline)" },
		},
		config = function()
			local gitsigns = require("gitsigns")
			gitsigns.setup({
				on_attach = function(bufnr)
					local function map(mode, l, r, desc)
						vim.keymap.set(mode, l, r, { buffer = bufnr, desc = desc })
					end

					if vim.fn.maparg("[c", "n") == "" then
						map("n", "[c", function()
							if vim.wo.diff then
								vim.cmd.normal({ "[c", bang = true })
							else
								gitsigns.nav_hunk("prev")
							end
						end, "Previous hunk")
						map("n", "]c", function()
							if vim.wo.diff then
								vim.cmd.normal({ "]c", bang = true })
							else
								gitsigns.nav_hunk("next")
							end
						end, "Next hunk")
					else
						vim.notify("Skipping gitsigns hunk navigation mapping: already mapped", vim.log.levels.DEBUG)
					end

					map({ "n", "v" }, "<Leader>hs", "<cmd>Gitsigns stage_hunk<CR>", "Stage hunk")
					map({ "n", "v" }, "<Leader>hr", "<cmd>Gitsigns reset_hunk<CR>", "Reset hunk")
					map("n", "<Leader>htb", gitsigns.toggle_current_line_blame, "Toggle current line blame")
					map("n", "<Leader>htd", function()
						gitsigns.toggle_numhl()
						gitsigns.toggle_linehl()
					end, "Toggle diff highlights")
					map("n", "<Leader>hb", function()
						gitsigns.blame_line({ full = true })
					end, "Blame current line")
					map("n", "<Leader>hR", gitsigns.reset_buffer, "Reset changes in buffer")
					map("n", "<Leader>hp", gitsigns.preview_hunk, "Preview hunk")
					map("n", "<Leader>hi", gitsigns.preview_hunk_inline, "Preview hunk inline")
					map("n", "<Leader>hd", gitsigns.diffthis, "Diff this file")
					map("n", "<Leader>hu", function()
						gitsigns.diffthis(nil, { unified = true })
					end, "Diff this file inline")
				end,
			})
		end,
	},
	{
		"esmuellert/codediff.nvim",
		dependencies = { "MunifTanjim/nui.nvim" },
		cmd = { "CodeDiff", "CodeDiffCommit" },
		config = function()
			require("codediff").setup({
				diff = {
					compute_moves = true,
					gutter_signs = {}, -- on, with the default signs
				},
				explorer = {
					-- Can stay open while an agent works, and fills in as files change
					open_on_empty = true,
				},
			})

			-- The panels pad their lines with spaces, which 'listchars' shows as dots
			vim.api.nvim_create_autocmd("BufWinEnter", {
				group = vim.api.nvim_create_augroup("CodeDiffPanels", { clear = true }),
				callback = function(event)
					if vim.startswith(vim.bo[event.buf].filetype, "codediff-") then
						vim.opt_local.list = false
					end
				end,
			})

			vim.api.nvim_create_user_command("CodeDiffToggleWhitespace", function()
				local config = require("codediff.config")
				config.options.diff.ignore_trim_whitespace = not config.options.diff.ignore_trim_whitespace

				local tabpage = vim.api.nvim_get_current_tabpage()
				if require("codediff").get_session(tabpage) then
					-- NOTE: the public `refresh()` skips rendering when the files
					-- haven't changed, so it wouldn't pick up the new option.
					require("codediff.ui.refresh").request(tabpage, { render = true })
				end

				vim.notify(
					"Ignore trim whitespace: " .. tostring(config.options.diff.ignore_trim_whitespace),
					vim.log.levels.INFO
				)
			end, { desc = "Toggle codediff ignore_trim_whitespace" })

			vim.api.nvim_create_user_command("CodeDiffCommit", function(opts)
				local ref = opts.args

				vim.cmd.CodeDiff({ args = { string.format("%s~...%s", ref, ref) } })
			end, { desc = "Show diff of the specified commit (like git show)", nargs = 1 })
		end,
	},
	{
		"CoreyKaylor/diffbandit.nvim",
		cmd = "DiffBandit",
		init = function()
			-- The headers, line numbers and connectors are windows of their own, without
			-- a name or filetype. This gives them one that lualine skips (see
			-- statusline.lua). Otherwise each shows a "[No Name]" status line
			vim.api.nvim_create_autocmd("User", {
				group = vim.api.nvim_create_augroup("DiffBanditHelpers", { clear = true }),
				pattern = { "DiffBanditSessionOpen", "DiffBanditFileChanged" },
				callback = function()
					for _, win in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
						local buf = vim.api.nvim_win_get_buf(win)
						if
							vim.w[win].diffbandit_window
							and vim.bo[buf].buftype == "nofile"
							and vim.bo[buf].filetype == ""
							and vim.api.nvim_buf_get_name(buf) == ""
						then
							vim.bo[buf].filetype = "diffbandit-helper"
						end
					end
				end,
			})
		end,
		opts = {
			ui = {
				-- WezTerm answers the plugin's check for Kitty graphics, but can't show
				-- the Unicode placeholders it draws them with, so "auto" breaks there
				connector_renderer = "cells",
				-- WezTerm draws these wedges itself, to fill the cell. The default ones
				-- aren't in JetBrains Mono, so each system would pick another font
				cell_wedges = true,
				status = { icons = "nerd" },
			},
		},
	},
	{
		"https://forge.barrettruth.com/barrettruth/diffs.nvim",
		init = function()
			vim.g.diffs = {
				integrations = {
					fugitive = true,
					gitsigns = true,
				},
			}
		end,
	},
}
