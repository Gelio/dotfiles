-- hs is Hammerspoon's global, which Selene's neovim std doesn't know.
--# selene: allow(undefined_variable)
-- Switches GlazeWM workspaces with a three-finger horizontal trackpad swipe.
--
-- Hammerspoon has no swipe trigger, so this reads the raw trackpad touches
-- and decides itself when three fingers have moved far enough sideways. One
-- swipe switches one workspace: lift the fingers to swipe again.
--
-- It only listens, so macOS still handles the same swipe. Set System Settings
-- → Trackpad → More Gestures → "Swipe between full-screen applications" to
-- four fingers (or off), or both will act on it.

local M = {}

M.config = {
	-- Exactly this many fingers must be on the trackpad.
	fingers = 3,
	-- How far the fingers must travel, as a fraction of the trackpad's width.
	min_distance = 0.08,
	-- The swipe must be mostly horizontal: vertical travel at most this
	-- fraction of the horizontal travel.
	max_slope = 0.5,
	-- Seconds without touch events after which a swipe in progress is dropped,
	-- in case the event for the fingers lifting never arrived.
	idle_reset = 0.5,
	-- `glazewm command` arguments per direction the fingers move in. Fingers
	-- moving right go to the next workspace (1 to 2), as without natural
	-- scrolling. Swap the two for the natural-scrolling direction.
	left = { "focus", "--prev-active-workspace-on-monitor" },
	right = { "focus", "--next-active-workspace-on-monitor" },
}

local glazewm_paths = {
	"/Applications/GlazeWM.app/Contents/MacOS/glazewm",
	"/opt/homebrew/bin/glazewm",
	"/usr/local/bin/glazewm",
}

-- Returns a function(touches, now) that is fed every touch event and returns
-- "left" or "right" once per swipe, else nil. `touches` is the table from
-- hs.eventtap.event:getTouches(), `now` a time in seconds. It doesn't use
-- Hammerspoon, so it runs under plain Lua.
function M.new_detector(config)
	-- start: where each finger was when exactly `fingers` of them were down.
	-- blocked: ignore everything until all fingers lift, after a swipe fired
	-- or more fingers than wanted touched (a four-finger swipe passes through
	-- three fingers on the way down and up).
	local state = { start = nil, blocked = false, last = 0 }

	return function(touches, now)
		if now - state.last > config.idle_reset then
			state.start, state.blocked = nil, false
		end
		state.last = now

		local positions, count = {}, 0
		for _, touch in ipairs(touches) do
			if touch.touching and touch.normalizedPosition then
				positions[touch.identity] = touch.normalizedPosition
				count = count + 1
			end
		end

		if count == 0 then
			state.start, state.blocked = nil, false
			return nil
		end
		if count ~= config.fingers then
			state.start = nil
			if count > config.fingers then
				state.blocked = true
			end
			return nil
		end
		if state.blocked then
			return nil
		end

		local same_fingers = state.start ~= nil
		if same_fingers then
			for identity in pairs(positions) do
				same_fingers = same_fingers and state.start[identity] ~= nil
			end
		end
		if not same_fingers then
			state.start = {}
			for identity, position in pairs(positions) do
				state.start[identity] = { x = position.x, y = position.y }
			end
			return nil
		end

		local sum_dx, sum_dy = 0, 0
		local all_left, all_right = true, true
		for identity, position in pairs(positions) do
			local dx = position.x - state.start[identity].x
			sum_dx = sum_dx + dx
			sum_dy = sum_dy + (position.y - state.start[identity].y)
			-- Every finger has to take part, so a resting thumb or two fingers
			-- scrolling next to a still one don't count.
			all_left = all_left and dx <= -config.min_distance / 2
			all_right = all_right and dx >= config.min_distance / 2
		end
		local dx, dy = sum_dx / count, sum_dy / count

		if
			(all_left or all_right)
			and math.abs(dx) >= config.min_distance
			and math.abs(dy) <= math.abs(dx) * config.max_slope
		then
			state.blocked = true
			return all_left and "left" or "right"
		end
		return nil
	end
end

local function glazewm_path()
	for _, path in ipairs(glazewm_paths) do
		if hs.fs.attributes(path) then
			return path
		end
	end
end

function M.start()
	local log = hs.logger.new("glazewm_swipe", "info")
	local gesture = hs.eventtap.event.types.gesture
	local detect = M.new_detector(M.config)

	local function run(args)
		local path = glazewm_path()
		if not path then
			log.e("glazewm not found")
			return
		end
		local task_args = { "command" }
		for _, arg in ipairs(args) do
			table.insert(task_args, arg)
		end
		-- GlazeWM moves the cursor to the window it focuses, before it answers.
		-- A swipe isn't a reason to, so this puts the cursor back. A swipe during
		-- that would take the jumped position for the cursor's own.
		if M.task and M.task:isRunning() then
			return
		end
		local cursor = hs.mouse.absolutePosition()
		-- Kept in M until it exits, so it isn't garbage collected while running.
		M.task = hs.task.new(path, function(code, _, stderr)
			hs.mouse.absolutePosition(cursor)
			if code ~= 0 then
				log.ef("glazewm %s failed (exit %d): %s", table.concat(args, " "), code, stderr)
			end
		end, task_args)
		M.task:start()
	end

	M.tap = hs.eventtap.new({ gesture }, function(event)
		-- An error here must not stop the event from reaching other apps.
		local ok, err = pcall(function()
			-- Pinches, rotations and so on arrive here too, under their own type.
			if event:getType(true) ~= gesture then
				return
			end
			local touches = event:getTouches()
			if not touches then
				return
			end
			local direction = detect(touches, hs.timer.secondsSinceEpoch())
			if direction then
				run(M.config[direction])
			end
		end)
		if not ok then
			log.e(err)
		end
		return false
	end)
	M.tap:start()

	-- macOS turns an event tap off when its callback is slow or after some
	-- wakes, and nothing turns it back on.
	M.watchdog = hs.timer.doEvery(5, function()
		if not M.tap:isEnabled() then
			log.w("event tap was disabled, starting it again")
			M.tap:start()
		end
	end)
end

function M.stop()
	if M.watchdog then
		M.watchdog:stop()
		M.watchdog = nil
	end
	if M.tap then
		M.tap:stop()
		M.tap = nil
	end
end

return M
