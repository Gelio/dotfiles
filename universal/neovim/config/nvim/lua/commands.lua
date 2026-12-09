local M = {}

---@param language string
---@return string
local function get_spellfile(language)
	local nvim_config_path = vim.opt.runtimepath:get()[1]
	local encoding = vim.o.encoding
	local spellfile_name = language .. "." .. encoding .. ".add"

	return vim.fs.joinpath(nvim_config_path, "spell", spellfile_name)
end

---Sets the 'spellfile' based on the spelllangs
---@param spelllangs string[]? For example {"en", "pl"}. Defaults to 'spelllang'
function M.set_spellfile(spelllangs)
	spelllangs = spelllangs or vim.opt.spelllang:get()
	vim.opt.spellfile = vim.tbl_map(get_spellfile, spelllangs)
end

local function register_yank_user_commands()
	vim.api.nvim_create_user_command("YankCode", function(opts)
		local filepath = vim.fn.expand("%:p")
		local ft = vim.bo.filetype
		local lang = ft ~= "" and ft or ""

		local line_start = opts.line1
		local line_end = opts.line2

		local lines = vim.api.nvim_buf_get_lines(0, line_start - 1, line_end, false)
		local code_block = table.concat(lines, "\n")

		local header
		if line_start == line_end then
			header = string.format("%s:%d", filepath, line_start)
		else
			header = string.format("%s:%d-%d", filepath, line_start, line_end)
		end

		local content = string.format("%s\n```%s\n%s\n```", header, lang, code_block)

		vim.fn.setreg("+", content)

		vim.notify(string.format("Yanked %d line(s) context", #lines), vim.log.levels.INFO)
	end, {
		range = true,
		desc = "Yank file path, line numbers, and selected code to clipboard",
	})

	vim.api.nvim_create_user_command("YankQuote", function(opts)
		local is_quote = function(line)
			return line:match("^%s*>") ~= nil
		end
		-- Strips one level of quoting, so a nested quote keeps its inner `>`
		local unquote = function(line)
			return (line:gsub("^%s*> ?", "", 1))
		end

		if opts.range > 0 then
			-- With a selection, unquote just the selected lines. Lines without
			-- a `>` are yanked as they are.
			local lines = vim.api.nvim_buf_get_lines(0, opts.line1 - 1, opts.line2, false)
			for i, line in ipairs(lines) do
				lines[i] = unquote(line)
			end
			vim.fn.setreg("+", table.concat(lines, "\n"))
			vim.notify(string.format("Yanked %d quote line(s)", #lines), vim.log.levels.INFO)
			return
		end

		local cursor_line = vim.api.nvim_win_get_cursor(0)[1]
		local all_lines = vim.api.nvim_buf_get_lines(0, 0, -1, false)
		if not is_quote(all_lines[cursor_line]) then
			vim.notify("Not in a blockquote", vim.log.levels.WARN)
			return
		end

		local first, last = cursor_line, cursor_line
		while first > 1 and is_quote(all_lines[first - 1]) do
			first = first - 1
		end
		while last < #all_lines and is_quote(all_lines[last + 1]) do
			last = last + 1
		end

		local lines = {}
		for i = first, last do
			lines[#lines + 1] = unquote(all_lines[i])
		end

		vim.fn.setreg("+", table.concat(lines, "\n"))
		vim.notify(string.format("Yanked %d quote line(s)", #lines), vim.log.levels.INFO)
	end, {
		range = true,
		desc = "Yank the blockquote under the cursor (or the selected lines) to clipboard, without its > prefixes",
	})

	-- The same keys as in the Obsidian vimrc
	vim.keymap.set({ "n", "v" }, "<Leader>yc", ":YankCode<CR>", { desc = "Yank code context for an agent" })
	vim.keymap.set("n", "<Leader>yq", "<cmd>YankQuote<CR>", { desc = "Yank blockquote without > prefixes" })
	vim.keymap.set("x", "<Leader>yq", ":YankQuote<CR>", { desc = "Yank selected lines without > prefixes" })
end

function M.setup()
	vim.api.nvim_create_user_command("SpellFile", function(params)
		if #params.fargs == 1 then
			M.set_spellfile({ params.fargs[1] })
		else
			M.set_spellfile()
		end
	end, {
		desc = "Set the spellfile based on the language",
		complete = function()
			return { "pl", "en" }
		end,
		nargs = "?",
	})

	register_yank_user_commands()
end

return M
