return {
	-- NOTE: manually specify nested plugins/ directories to import
	-- Otherwise, only the init.lua module is imported from them.
	{ import = "plugins/editing" },
	{ import = "plugins/extra" },
	{ import = "plugins/lang" },
	{ import = "plugins/lsp" },

	{ "kevinhwang91/nvim-bqf", ft = "qf" },
	{ "stevearc/quicker.nvim", ft = "qf", opts = {
		opts = {
			number = true,
			relativenumber = true,
		},
	} },

	{
		-- Only runs the tests of my plugins (`*_spec.lua`)
		"nvim-lua/plenary.nvim",
		lazy = true,
		init = function()
			vim.api.nvim_create_autocmd("BufEnter", {
				pattern = { "*/tests/*_spec.lua", "*/test/*_spec.lua" },
				group = vim.api.nvim_create_augroup("PlenaryTests", { clear = true }),
				callback = function()
					vim.keymap.set("n", "<Leader>te", function()
						require("plenary.test_harness").test_file(vim.api.nvim_buf_get_name(0))
					end, { buffer = 0, desc = "Run plenary tests in this file" })
				end,
			})
		end,
	},

	{
		"sindrets/winshift.nvim",
		cmd = "WinShift",
		keys = {
			{ "<C-W>m", "<cmd>WinShift<CR>", "Window shift mode" },
			{ "<C-W><C-M>", "<cmd>WinShift<CR>", "Window shift mode" },
		},
		config = true,
	},
}
