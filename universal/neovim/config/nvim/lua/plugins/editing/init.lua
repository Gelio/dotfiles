return {
	{ "tpope/vim-repeat" },
	{ "tpope/vim-abolish" },
	{
		-- NOTE: targets.vim does not register the `v_an` and `v_in` mappings because
		-- Neovim already has built-in keymaps that expand/shrink the visual selection.
		-- See `:h v_an`
		"wellle/targets.vim",
		init = function()
			-- NOTE: I prefer keeping targets.vim "around" and "inside" "next" for
			-- operator-pending mode.
			vim.keymap.del({ "o" }, "an")
			vim.keymap.del({ "o" }, "in")
		end,
	},
	{
		"tpope/vim-unimpaired",
		init = function()
			-- NOTE: despite Neovim adding some vim-unimpaired-inspired mappings, I
			-- still need vim-unimpaired for:
			-- * [e, ]e (exchange lines)
			-- * [o, ]o (toggle options)
			-- * ]p, [p (paste linewise)

			vim.g.nremap = {
				-- Disable encoding and decoding maps
				["[u"] = "",
				["]u"] = "",
				["[y"] = "",
				["]y"] = "",
				["[x"] = "",
				["]x"] = "",
				["[C"] = "",
				["]C"] = "",
			}
			vim.g.xremap = vim.g.nremap
		end,
	},
	{
		"chrisgrieser/nvim-spider",
		keys = vim.tbl_map(function(key)
			return {
				string.format("<Leader>%s", key),
				string.format("<cmd>lua require('spider').motion('%s')<CR>", key),
				mode = { "n", "x", "o" },
			}
		end, { "w", "e", "b", "ge" }),
	},
	{
		"junegunn/vim-easy-align",
		keys = {
			{ "gA", "<Plug>(EasyAlign)", mode = { "n", "x" }, desc = "Align" },
		},
	},
	{
		"ggandor/lightspeed.nvim",
		keys = {
			{ "s", mode = { "n", "x" } },
			{ "S", mode = "n" },
			{ "z", mode = "o" },
			{ "Z", mode = "o" },
			{ "x", mode = "o" },
			{ "X", mode = "o" },

			-- NOTE: for some reason, lightspeed does not set these 2 automatically
			{ "gs", "<Plug>Lightspeed_gs", mode = "n" },
			{ "gS", "<Plug>Lightspeed_gS", mode = "n" },

			{ "f", mode = { "n", "x", "o" } },
			{ "F", mode = { "n", "x", "o" } },
			{ "t", mode = { "n", "x", "o" } },
			{ "T", mode = { "n", "x", "o" } },
		},
	},
	{
		"echasnovski/mini.splitjoin",
		config = function()
			require("mini.splitjoin").setup({
				mappings = {
					toggle = "<Leader>J",
				},
			})
		end,
		keys = {
			{ "<Leader>J", desc = "Split/join region" },
		},
	},
	{
		"mbbill/undotree",
		keys = {
			{ "<Leader>u", "<cmd>UndotreeToggle<CR>", desc = "Toggle undo tree" },
		},
	},
	{
		"numToStr/Comment.nvim",
		keys = { "gc", "gb" },
		opts = function()
			return {
				pre_hook = require("ts_context_commentstring.integrations.comment_nvim").create_pre_hook(),
			}
		end,
		dependencies = {
			"JoosepAlviste/nvim-ts-context-commentstring",
		},
	},
	{
		"ThePrimeagen/refactoring.nvim",
		dependencies = {
			"lewis6991/async.nvim",
		},
		keys = {
			{
				"<Leader>rt",
				function()
					require("refactoring").select_refactor()
				end,
				mode = { "x", "n" },
				desc = "Apply a refactor",
			},
			-- NOTE: the debug functions return operators, hence `expr`
			{
				"<leader>rp",
				function()
					return require("refactoring.debug").print_loc({ output_location = "above" })
				end,
				expr = true,
				desc = "Insert debug print",
			},
			{
				"<leader>rv",
				function()
					return require("refactoring.debug").print_var({ output_location = "below" }) .. "iw"
				end,
				expr = true,
				desc = "Insert variable debug print",
			},
			{
				"<leader>rv",
				function()
					return require("refactoring.debug").print_var({ output_location = "below" })
				end,
				mode = "x",
				expr = true,
				desc = "Insert variable debug print",
			},
			{
				"<leader>rc",
				function()
					-- The whole buffer
					return "gg" .. require("refactoring.debug").cleanup({ restore_view = true }) .. "G"
				end,
				expr = true,
				desc = "Clean debug prints",
			},
		},
		cmd = "Refactor",
		config = function()
			require("refactoring").setup({})
		end,
	},
	{
		"kylechui/nvim-surround",
		keys = {
			"ys",
			"yS",
			"ds",
			"cs",
			{ "S", mode = "x" },
			{ "gS", mode = "x" },
			{ "<C-g>s", mode = "i" },
			{ "<C-g>S", mode = "i" },
		},
		config = true,
	},

	{
		"kevinhwang91/nvim-ufo",
		dependencies = { "kevinhwang91/promise-async" },
		init = function()
			vim.o.foldlevel = 99
			vim.o.foldlevelstart = 99
			vim.o.foldenable = true
		end,
		event = { "BufReadPost", "BufNewFile" },
		config = function()
			local ufo = require("ufo")

			vim.keymap.set("n", "zR", ufo.openAllFolds)
			vim.keymap.set("n", "zr", ufo.openFoldsExceptKinds)
			vim.keymap.set("n", "zM", ufo.closeAllFolds)
			vim.keymap.set("n", "zm", ufo.closeFoldsWith)

			ufo.setup()
		end,
	},

	{
		"monaqa/dial.nvim",
		keys = {
			{ "<C-a>", "<Plug>(dial-increment)", mode = { "n", "v" }, desc = "Increment" },
			{ "<C-x>", "<Plug>(dial-decrement)", mode = { "n", "v" }, desc = "Decrement" },
			{ "g<C-a>", "g<Plug>(dial-increment)", mode = "v", desc = "Increment by count", remap = true },
			{ "g<C-x>", "g<Plug>(dial-decrement)", mode = "v", desc = "Decrement by count", remap = true },
		},
		config = function()
			local augend = require("dial.augend")
			local dial_config = require("dial.config")

			dial_config.augends:register_group({
				default = vim.list_extend({
					augend.constant.alias.bool,
					augend.constant.new({
						elements = { "&&", "||" },
						word = false,
						cyclic = true,
					}),
				}, dial_config.augends:get("default")),
			})
		end,
	},

	{
		"chentoast/marks.nvim",
		event = { "BufReadPost", "BufNewFile" },
		config = true,
	},

	{
		"johmsalas/text-case.nvim",
		cmd = { "Subs" },
		keys = {
			{ "ga", mode = { "n", "v" }, desc = "Change text case" },
		},
		config = function()
			require("textcase").setup()
		end,
	},

	{
		"chrisgrieser/nvim-various-textobjs",
		opts = {
			keymaps = { useDefaults = false },
		},
		keys = function()
			local mappings = {
				S = "subword",
				v = "value",
				k = "key",
			}

			local function get_mapping_rhs(textobj, innerOuter)
				return string.format("<cmd>lua require('various-textobjs').%s('%s')<CR>", textobj, innerOuter)
			end

			---@type LazyKeysSpec[]
			local keys = {}
			for key, textobj in pairs(mappings) do
				table.insert(keys, {
					string.format("a%s", key),
					get_mapping_rhs(textobj, "outer"),
					mode = { "o", "x" },
				})
				table.insert(keys, {
					string.format("i%s", key),
					get_mapping_rhs(textobj, "inner"),
					mode = { "o", "x" },
				})
			end

			return keys
		end,
	},

	{
		"otavioschwanck/arrow.nvim",
		opts = {
			show_icons = true,
			always_show_path = true,
			leader_key = "<Leader>ar",
			mappings = {
				toggle = "t",
				open_vertical = "v",
				open_horizontal = "x", -- Matches Telescope
			},
		},
	},

	{
		"windwp/nvim-ts-autotag",
		config = true,
	},
}
