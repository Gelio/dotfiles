-- Keeps plugins that only machine-local specs add out of the shared
-- lazy-lock.json, while still pinning them, in a lazy-lock.json next to the
-- local specs.
--
-- lazy.nvim has a single lockfile and writes every installed plugin to it. So
-- it gets a generated one outside the repo, merged from the shared and the
-- local lockfiles at startup, and each time lazy.nvim writes it, its entries
-- go back to the shared or the local lockfile by whether a shared spec names
-- the plugin.

local M = {}

---@alias LockEntries table<string, {branch: string, commit: string}>

---@param path string
---@return LockEntries
local function read(path)
	local f = io.open(path, "r")
	if not f then
		return {}
	end
	local data = f:read("*a")
	f:close()
	local ok, entries = pcall(vim.json.decode, data)
	return ok and type(entries) == "table" and entries or {}
end

---Writes the entries the way lazy.nvim does, so the shared lockfile's diffs
---stay as they are. Leaves a file whose content is the same untouched.
---@param path string
---@param entries LockEntries
local function write(path, entries)
	local names = vim.tbl_keys(entries)
	table.sort(names)
	local lines = {}
	for _, name in ipairs(names) do
		local info = entries[name]
		table.insert(lines, ([[  %q: { "branch": %q, "commit": %q }]]):format(name, info.branch, info.commit))
	end
	local content = "{\n" .. table.concat(lines, ",\n") .. "\n}\n"

	local f = io.open(path, "r")
	if f then
		local old = f:read("*a")
		f:close()
		if old == content then
			return
		end
	end
	vim.fn.mkdir(vim.fs.dirname(path), "p")
	f = assert(io.open(path, "wb"))
	f:write(content)
	f:close()
end

---Builds the merged lockfile and returns its path, for lazy.nvim's `lockfile`.
---@param shared string the repo's lazy-lock.json
---@param local_lock string the lazy-lock.json next to the local specs
---@return string
function M.merged(shared, local_lock)
	local merged = vim.fs.joinpath(vim.fn.stdpath("state"), "dotfiles", "lazy-lock.json")
	-- The shared lockfile wins: a plugin a shared spec names is pinned there
	write(merged, vim.tbl_extend("force", read(local_lock), read(shared)))
	return merged
end

---After lazy.setup: splits the merged lockfile each time lazy.nvim writes it
---(after install, update, sync, clean and restore).
---@param shared string
---@param local_lock string
---@param shared_spec LazySpec the shared specs alone, such as { import = "plugins" }
function M.split_on_update(shared, local_lock, shared_spec)
	local Lock = require("lazy.manage.lock")
	local update = Lock.update
	Lock.update = function(...)
		update(...)
		local spec = require("lazy.core.plugin").Spec.new(shared_spec)
		local shared_entries, local_entries = {}, {}
		for name, info in pairs(Lock.lock) do
			-- lazy.nvim keeps the entries of disabled plugins too, and adds
			-- itself without a spec
			if spec.plugins[name] or spec.disabled[name] or name == "lazy.nvim" then
				shared_entries[name] = info
			else
				local_entries[name] = info
			end
		end
		write(shared, shared_entries)
		if next(local_entries) or vim.uv.fs_stat(local_lock) then
			write(local_lock, local_entries)
		end
	end
end

return M
