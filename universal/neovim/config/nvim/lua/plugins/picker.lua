return {
	{
		"ibhagwan/fzf-lua",
		dependencies = {
			"nvim-tree/nvim-web-devicons",
			{ "elanmed/fzf-lua-frecency.nvim", config = true, submodules = false },
		},
		opts = function()
			local actions = require("fzf-lua").actions
			return {
				keymap = {
					fzf = {
						-- NOTE: inherit the default keymaps
						true,
						-- NOTE: ctrl-b (the default keymap for half-page-down) is
						-- inconvenient to use because it's also the tmux prefix.
						-- Thus, let's use ctrl-B (ctrl-shift-b) for half-page-up.
						["ctrl-B"] = "half-page-up",
						-- NOTE: use ctrl=F to match ctrl-B
						["ctrl-F"] = "half-page-down",

						-- NOTE: open all in quickfix list
						-- https://github.com/ibhagwan/fzf-lua/blob/743647f639a83e41e283d2d7daa03a85e1fbf951/lua/fzf-lua/profiles/telescope.lua#L81C7-L81C40
						["ctrl-q"] = "select-all+accept",
					},
				},
				actions = {
					files = {
						true,
						["ctrl-x"] = actions.file_split,

						-- NOTE: I use the built-in alt-h for switching between windows in yabai.
						-- Thus, I need a new keymap for toggling hidden files.
						-- ctrl-alt-h does not work for me for some reason.
						["ctrl-alt-j"] = actions.toggle_hidden,
					},
				},
				files = {
					-- NOTE: skip cwd in the prompt. It adds little value and makes the
					-- prompt too long for long directory names.
					cwd_prompt = false,
				},
				grep = {
					-- NOTE: allow passing arbitrary flags to rg after "--".
					-- This is different from the default behavior of fzf-lua, which
					-- passes the part after -- as globs (using `--iglob`).
					-- This allows passing any flags like `--hidden` or `--no-ignore`.
					rg_glob_fn = function(query)
						local regex, flags = query:match("^(.-)%s%-%-(.*)$")
						if not regex then
							return query, ""
						end
						return regex, flags
					end,
				},
			}
		end,
		cmd = { "FzfLua" },
		keys = {
			{ "<Leader>ff", "<cmd>FzfLua files<CR>", desc = "Files (FzfLua)" },
			{ "<Leader>fF", "<cmd>FzfLua frecency cwd_only=true<CR>", desc = "Files (frecency) (FzfLua)" },
			{ "<Leader>fb", "<cmd>FzfLua buffers<CR>", desc = "Buffers (FzfLua)" },
			{ "<Leader>fo", "<cmd>FzfLua oldfiles<CR>", desc = "Old files (FzfLua)" },
			{ "<Leader>fh", "<cmd>FzfLua helptags<CR>", desc = "Help tags (FzfLua)" },
			{ "<Leader>fq", "<cmd>FzfLua quickfix<CR>", desc = "Quickfix list (FzfLua)" },

			{ "<Leader>fg", "<cmd>FzfLua live_grep<CR>", desc = "Live grep (FzfLua)" },
			{ "<Leader>fg", "<cmd>FzfLua grep_visual<CR>", desc = "Grep selection (FzfLua)", mode = "x" },
			{
				"<Leader>ft",
				function()
					-- The keywords that nvim-treesitter's comment highlights know,
					-- plus SAFETY from queries/comment/highlights.scm
					require("fzf-lua").grep({
						search = [[\b(TODO|WIP|NOTE|XXX|INFO|DOCS|PERF|TEST|HACK|WARNING|WARN|FIX|FIXME|BUG|ERROR|SAFETY)(\([^)]*\))?:]],
						no_esc = true,
					})
				end,
				desc = "TODO comments (FzfLua)",
			},

			{ "<Leader>fGs", "<cmd>FzfLua git_status<CR>", desc = "Git status (FzfLua)" },
			{ "<Leader>fGf", "<cmd>FzfLua git_files<CR>", desc = "Git files (FzfLua)" },
			{ "<Leader>fGb", "<cmd>FzfLua git_branches<CR>", desc = "Git files (FzfLua)" },

			{ "<Leader>fr", "<cmd>FzfLua lsp_references<CR>", desc = "LSP references (FzfLua)" },
			{ "<Leader>fsd", "<cmd>FzfLua lsp_document_symbols<CR>", desc = "LSP document symbols (FzfLua)" },
			{ "<Leader>fsw", "<cmd>FzfLua lsp_workspace_symbols<CR>", desc = "LSP workspace symbols (FzfLua)" },

			{ "<Leader>fd", "<cmd>FzfLua diagnostics_document<CR>", desc = "Document diagnostics (FzfLua)" },
			{ "<Leader>fD", "<cmd>FzfLua diagnostics_workspace<CR>", desc = "Workspace diagnostics (FzfLua)" },

			{ "<Leader>fpp", "<cmd>FzfLua complete_path<CR>", desc = "File and directory paths (FzfLua)" },
			{ "<Leader>fpf", "<cmd>FzfLua complete_file<CR>", desc = "File paths (FzfLua)" },
			{ "<C-F>", "<cmd>FzfLua complete_file<CR>", desc = "File paths (FzfLua)", mode = "i" },
		},
		init = function()
			require("which-key").add({
				{ "<Leader>f", group = "Find (FzfLua)" },
			})

			-- NOTE: preset the RPC server on a short path. fzf-lua's default name
			-- `fzf-lua.<os.time()>` expands under the long macOS $TMPDIR rundir past
			-- the 104-byte unix-socket limit -> serverstart "invalid argument".
			vim.g.fzf_lua_server = vim.fn.serverstart("/tmp/fzf-lua-" .. vim.uv.os_getpid())

			-- NOTE: hand-written ui.select function instead of require("fzf-lua").register_ui_select()
			-- This one keeps fzf-lua lazy-loadable.
			vim.ui.select = function(...)
				return require("fzf-lua.providers.ui_select").ui_select(...)
			end
		end,
	},
}
