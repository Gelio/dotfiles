-- NOTE: <sfile> is not set in files that 'exrc' runs
local exrc_dir = vim.fs.dirname(debug.getinfo(1, "S").source:sub(2))

vim.lsp.config("lua_ls", {
	root_dir = vim.fs.joinpath(exrc_dir, "config", "nvim"),
})
