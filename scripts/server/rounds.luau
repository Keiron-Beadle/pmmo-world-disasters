-- Siren Isles. Everyone waits on the Lookout, is taken to one of three isles, hears
-- the siren name a disaster, and tries to last until the clock runs out.
-- Step moves the round, the disasters and the falling pieces. Anything done to a
-- player happens in beat(), ten times a second, inside that player's own callbacks.
-- The isles come from tools/build.mjs through data/isles.json.
local SECONDS = {lobby = 12, scout = 6, warn = 8, live = 75, results = 7}
local PAIRS_FROM = 4  -- from this round on, half the rounds bring two disasters
local SEA = -1.2      -- as in tools/build.mjs
local PEAK = 7.6      -- the highest the tide gets. Each isle has room above 9 m
local LAG = 0.15      -- strikes land this much after the marker says, for slow connections
local FEET = 0.9      -- player.y is the middle of the body
local MOST_STRIKES = 10 -- waiting at once. The client draws each marker as a local model, of 16
local MOST_FIRES = 80   -- fire entities at once, ash included. With 21 pieces that stays under 128

local isles = world.data.isles.isles
local sizes = world.data.isles.sizes
local letters = {"a", "b", "c"}

local now = 0
local phase, phaseEnds, round = "lobby", 0, 0
local isle, isleIndex = isles[1], 1
local started = 0      -- players taken to the isle this round
local active = {}      -- the disasters of this round: {d = disaster, next = seconds, ...}
local elapsed = 0      -- seconds since the disasters began
local water = SEA
local souls = {}       -- player id -> everything remembered about them
local living = {}      -- this step's snapshots of the players still in the round
local results = ""     -- names of the survivors
local bag = {}         -- disasters not yet seen since the last shuffle

-- ---- Strikes ---------------------------------------------------------------
-- A strike is a marked spot that turns deadly when its fuse runs out. Every client
-- draws the marker from the same message. `column` reaches every floor at that spot;
-- otherwise it hurts only people near the marker's own level.
local METEOR, BOLT, RUBBLE, FISSURE, DRIP = 1, 2, 3, 4, 5
local kinds = {
    {radius = 4.5, damage = 75, column = true},
    {radius = 4, damage = 60},
    {radius = 3.2, damage = 45},
    {radius = 3, damage = 40},
    {radius = 2.4, damage = 25},
}
local strikes, fresh = {}, {}

local function strike(kind, x, z, fuse, below)
    local waiting = 0
    for _, s in ipairs(strikes) do
        if s.lands > now then waiting = waiting + 1 end
    end
    if waiting >= MOST_STRIKES then return nil end
    local s = {kind = kind, x = x, y = landscape.height(x, z, below or 100), z = z, fuse = fuse, lands = now + math.floor((fuse + LAG) * HZ)}
    table.insert(strikes, s)
    table.insert(fresh, s)
    return s
end

local function send(players)
    if #fresh == 0 then return end
    net.start("strikes")
    net.writeUInt(#fresh, 4)
    for _, s in ipairs(fresh) do
        net.writeUInt(s.kind, 3)
        net.writeFloat(s.x)
        net.writeFloat(s.y)
        net.writeFloat(s.z)
        net.writeFloat(s.fuse)
    end
    net.send(players)
    fresh = {}
end

-- ---- Pieces that break away ----------------------------------------------------
-- Only the isle in play has them, so all three isles share the entity limit.
local pieces = {}

local function setPieces()
    for i, spec in ipairs(isle.pieces) do
        local size = sizes[spec[1]]
        local entity = ecs.find("piece" .. i) or ecs.spawn("piece" .. i)
        entity:set("Position", {x = spec[2], y = spec[3], z = spec[4]})
        entity:set("Bounds", {width = size[1], height = size[2], depth = size[3]})
        entity:set("Model", {id = spec[1]})
        entity:set("Solid", {})
        entity:set("Piece", {number = i})
        pieces[i] = {x = spec[2], y = spec[3], z = spec[4], state = "whole"}
    end
end

local function clearIsle()
    for _, name in ipairs({"Piece", "Fire"}) do
        for _, entity in ipairs(ecs.query({name})) do entity:despawn() end
    end
    pieces, strikes, fresh = {}, {}, {}
end

-- Marks the ground under a piece, shakes it, then lets it drop.
local function loosen(piece)
    if piece.state ~= "whole" then return end
    local mark = strike(RUBBLE, piece.x, piece.z, 1.6, piece.y - 0.01)
    if mark then piece.state, piece.mark = "loose", mark end
end

local function movePieces()
    for i, piece in ipairs(pieces) do
        if piece.state == "loose" and now % 4 == 0 then
            local entity = ecs.find("piece" .. i)
            local wait = piece.mark.lands - now
            if not entity then
                piece.state = "gone"
            elseif wait > 24 then
                entity:set("Position", {x = piece.x + (math.random() - 0.5) * 0.16, y = piece.y, z = piece.z + (math.random() - 0.5) * 0.16})
            else
                -- The marker does the harm. The piece itself stops being solid, because
                -- nobody has yet seen what a solid entity does to a player it lands on.
                if entity:has("Solid") then entity:remove("Solid") end
                local share = math.max(0, math.min(1, 1 - wait / 24))
                entity:set("Position", {x = piece.x, y = piece.y + (piece.mark.y - piece.y) * share * share, z = piece.z})
                if wait <= 0 then
                    piece.state = "gone"
                    entity:despawn()
                end
            end
        end
    end
end

local function shock(x, z, radius)
    for _, piece in ipairs(pieces) do
        local dx, dz = piece.x - x, piece.z - z
        if dx * dx + dz * dz < radius * radius then loosen(piece) end
    end
end

-- ---- Helpers for the disasters ---------------------------------------------------
local function roofed(p) return landscape.height(p.x, p.z, 100) > p.y + 0.6 end
local function between(a, b) return a + (b - a) * math.random() end
local function anywhere(reach)
    local angle, r = math.random() * 2 * math.pi, reach * math.sqrt(math.random())
    return {x = isle.x + r * math.cos(angle), z = isle.z + r * math.sin(angle)}
end
local function someone() return living[math.random(1, #living)] end
local function due(run, gap)
    if elapsed < run.next then return false end
    run.next = elapsed + gap
    return true
end
-- A strike near a player, on the floor they are standing on.
local function aim(kind, p, spread, fuse)
    return strike(kind, p.x + between(-spread, spread), p.z + between(-spread, spread), fuse, p.y)
end
local function hurt(me, amount, cause)
    if active[2] then amount = amount * 0.7 end -- two at once are hard enough
    me.owed, me.cause = me.owed + amount, cause
end

-- ---- Fire ---------------------------------------------------------------------------
-- Cells are {x, y, z, neighbour, neighbour, ...}, one for each floor of a 5 m square.
-- A cell smoulders, burns once, and is then ash for good.
local function column(x, z) return math.floor((x - isle.x) / 5 + 0.5) * 100 + math.floor((z - isle.z) / 5 + 0.5) end

local function light(run, n)
    if run.cells[n] or run.shown >= MOST_FIRES then return end
    local cell = isle.cells[n]
    local entity = ecs.find("fire" .. n) or ecs.spawn("fire" .. n)
    entity:set("Position", {x = cell[1], y = cell[2] + 0.02, z = cell[3], yaw = n % 4 * math.pi / 2})
    entity:set("Model", {id = "ember"})
    entity:set("Fire", {burning = false})
    run.cells[n] = {state = "ember", turns = elapsed + 2.5}
    run.shown, run.lit = run.shown + 1, run.lit + 1
    table.insert(run.order, n)
end

local function farCell(run)
    local best, far
    for _ = 1, 12 do
        local n = math.random(1, #isle.cells)
        local cell, near = isle.cells[n], 1000
        for _, p in ipairs(living) do near = math.min(near, math.abs(p.x - cell[1]) + math.abs(p.z - cell[3])) end
        if not run.cells[n] and (not best or near > far) then best, far = n, near end
    end
    return best
end

local function burn(run)
    if not run.cells then
        run.cells, run.order, run.shown, run.lit, run.columns = {}, {}, 0, 0, {}
        for n, cell in ipairs(isle.cells) do
            local key = column(cell[1], cell[3])
            run.columns[key] = run.columns[key] or {}
            table.insert(run.columns[key], n)
        end
    end
    if not due(run, 0.25) then return end
    if run.lit < 3 then
        local n = farCell(run)
        if n then light(run, n) end
    end
    -- When the pool runs low, the oldest ash is taken away. The cell stays burnt.
    if run.shown > MOST_FIRES - 12 then
        for i, n in ipairs(run.order) do
            if run.cells[n].state == "ash" then
                local entity = ecs.find("fire" .. n)
                if entity then entity:despawn() end
                table.remove(run.order, i)
                run.shown = run.shown - 1
                break
            end
        end
    end
    for _, n in ipairs(table.clone(run.order)) do
        local cell = run.cells[n]
        if cell.state == "flame" and math.random() < 0.22 then
            local links = isle.cells[n]
            light(run, links[math.random(4, math.max(4, #links))] or n)
        end
        if cell.state ~= "ash" and elapsed >= cell.turns then
            local entity = ecs.find("fire" .. n)
            if cell.state == "ember" then
                cell.state, cell.turns = "flame", elapsed + between(8, 12)
            else
                cell.state, run.lit = "ash", run.lit - 1
            end
            if entity then
                entity:set("Model", {id = cell.state})
                entity:set("Fire", {burning = cell.state == "flame"})
            end
        end
    end
end

-- ---- The disasters --------------------------------------------------------------------
-- One entry each. `step(run)` runs every tick while it is live, `touch(player, me, share,
-- run)` ten times a second for each living player, where share is the seconds since the
-- last time. `clash` lists what it is never paired with. Add an entry to add a disaster.
local disasters = {
    {
        id = "tide", name = "KING TIDE", tip = "The sea is rising. Climb as high as you can.",
        clash = {storm = true, tremor = true, fire = true, rain = true, twister = true},
        step = function() water = SEA + (PEAK - SEA) * math.min(1, elapsed / 52) end,
        -- The harm is in beat(): deep water hurts whether it is the tide or the sea.
    },
    {
        id = "starfall", name = "STARFALL", tip = "Red rings mark every impact. Do not be inside one.",
        clash = {},
        step = function(run)
            if not due(run, 1.6 - 0.6 * math.min(1, elapsed / 60)) then return end
            for _ = 1, math.min(4, 1 + math.ceil(#living / 5)) do
                local spot = anywhere(28)
                strike(METEOR, spot.x, spot.z, 2.6)
            end
            for _ = 1, math.min(3, math.ceil(#living / 5)) do aim(METEOR, someone(), 4, 2.4) end
        end,
    },
    {
        id = "storm", name = "SKY FORGE", tip = "Lightning hunts the highest. Stay low, off roofs and steps.",
        clash = {tide = true},
        step = function(run)
            if not due(run, 1.3) then return end
            for _, p in ipairs(living) do
                if p.y - FEET > 2.5 and math.random() < 0.7 then aim(BOLT, p, 0.8, 1) end
            end
            -- These land on whatever is highest there, so a roof takes the hit for you.
            for _ = 1, math.min(3, math.ceil(#living / 5)) do
                local p = someone()
                strike(BOLT, p.x + between(-6, 6), p.z + between(-6, 6), 2.3)
            end
        end,
    },
    {
        id = "fire", name = "WILDFIRE", tip = "Every patch burns once. Smoke comes first, and ash is safe.",
        clash = {tide = true},
        step = burn,
        touch = function(player, me, share, run)
            local low = player.y - FEET
            for _, n in ipairs(run.columns and run.columns[column(player.x, player.z)] or {}) do
                local cell = run.cells[n]
                local floor = isle.cells[n][2]
                if cell and cell.state == "flame" and low > floor - 1.6 and low < floor + 2.4 then hurt(me, 17 * share, "WILDFIRE") end
            end
        end,
    },
    {
        id = "tremor", name = "TREMOR", tip = "Buildings are coming down. Get out into the open.",
        clash = {tide = true, rain = true},
        step = function(run)
            if elapsed >= (run.fall or 1) then
                run.fall = elapsed + 2.6
                local piece = pieces[math.random(1, math.max(1, #pieces))]
                if piece then loosen(piece) end
            end
            if not due(run, 1.7) then return end
            for _, p in ipairs(living) do
                if p.y - FEET > 1.5 or roofed(p) then
                    aim(RUBBLE, p, 1, 1.2)
                elseif math.random() < 0.4 then
                    aim(FISSURE, p, 4, 2.3)
                end
            end
        end,
    },
    {
        id = "twister", name = "THE REAPING WIND", tip = "Keep well away from the funnel. Under a roof it pulls less.",
        clash = {},
        step = function(run)
            if not run.x then
                local start = math.random() * 2 * math.pi
                run.x, run.z = isle.x + 34 * math.cos(start), isle.z + 34 * math.sin(start)
            end
            if due(run, 5) then
                run.goal = math.random() < 0.55 and someone() or anywhere(24)
            end
            local dx, dz = run.goal.x - run.x, run.goal.z - run.z
            local far = math.sqrt(dx * dx + dz * dz)
            local pace = (2.8 + 1.2 * math.min(1, elapsed / 60)) * (active[2] and 0.65 or 1) / HZ
            if far > pace then run.x, run.z = run.x + dx / far * pace, run.z + dz / far * pace end
            if now % 30 == 0 then shock(run.x, run.z, 6) end
        end,
        -- The harm does not depend on push() working: the core hurts either way.
        touch = function(player, me, share, run)
            if not run.x then return end
            local dx, dz = run.x - player.x, run.z - player.z
            local far = math.sqrt(dx * dx + dz * dz)
            if far > 13 or far < 0.01 then return end
            dx, dz = dx / far, dz / far
            if far < 4.5 then
                if now >= (me.flung or 0) then
                    me.flung = now + 1.5 * HZ
                    hurt(me, 34, "THE REAPING WIND")
                    player:push(-dx * 14 - dz * 10, 19, -dz * 14 + dx * 10)
                end
                return
            end
            if now < (me.flung or 0) then return end -- let them land first
            local entity = player:entity()
            local v = entity and entity:get("Velocity") or {}
            -- Never drag faster than 4 m/s: walking is 6, so there is always a way out.
            if (v.x or 0) * dx + (v.z or 0) * dz > 4 then return end
            local pull = (1 - far / 13) * (roofed(player) and 14 or 34) * share
            player:push(math.max(-60, math.min(60, (v.x or 0) + dx * pull - dz * pull * 0.5)), math.max(-60, math.min(60, v.y or 0)), math.max(-60, math.min(60, (v.z or 0) + dz * pull + dx * pull * 0.5)))
        end,
    },
    {
        id = "rain", name = "GREEN RAIN", tip = "It burns. Find a roof, and watch for the ones that leak.",
        clash = {tide = true, tremor = true},
        step = function(run)
            run.falling = elapsed % 17 < 12 and elapsed > 2 -- showers, with a few seconds to change roof
            if not due(run, 2.4) then return end
            for _, p in ipairs(living) do
                if math.random() < 0.6 and roofed(p) then aim(DRIP, p, 1.2, 2) end
            end
        end,
        touch = function(player, me, share, run)
            if run.falling and not roofed(player) then hurt(me, 9 * share, "GREEN RAIN") end
        end,
    },
}

-- ---- Rounds ------------------------------------------------------------------------------
local function draw()
    active = {}
    for _ = 1, round >= PAIRS_FROM and math.random() < 0.5 and 2 or 1 do
        if #bag == 0 then
            for _, d in ipairs(disasters) do table.insert(bag, math.random(1, #bag + 1), d) end
        end
        for i, d in ipairs(bag) do
            if #active == 0 or d.id ~= active[1].d.id and not active[1].d.clash[d.id] and not d.clash[active[1].d.id] then
                table.insert(active, {d = d, next = 0})
                table.remove(bag, i)
                break
            end
        end
    end
end

local function enter(name)
    phase, phaseEnds = name, now + SECONDS[name] * HZ
end

local function begin(players)
    round = round + 1
    isleIndex = (isleIndex + math.random(0, 1)) % #isles + 1 -- never the same isle twice running
    isle = isles[isleIndex]
    clearIsle()
    setPieces()
    draw()
    started = 0
    for _, p in ipairs(players) do
        local me = souls[p.id]
        if me and p.hp > 0 then
            me.alive, me.played, me.owed, me.cause, me.outcome, me.flung = true, true, 0, "", nil, nil
            started = started + 1
        end
    end
    enter("scout")
end

local function finish()
    results = ""
    for _, p in ipairs(living) do
        local me = souls[p.id]
        me.outcome = "survived"
        me.survived, me.streak = me.survived + 1, me.streak + 1
        me.best = math.max(me.best, me.streak)
        local longer = results == "" and me.name or results .. ", " .. me.name
        if #longer <= 110 then results = longer end
    end
    water, elapsed, active, strikes, fresh = SEA, 0, {}, {}, {}
    enter("results")
end

local function advance(players)
    if #players == 0 then
        if phase ~= "lobby" then clearIsle() end
        active, water, round = {}, SEA, 0
        enter("lobby")
    elseif phase == "lobby" then
        if now >= phaseEnds then begin(players) end
    elseif phase == "results" then
        if now >= phaseEnds then
            clearIsle()
            for _, me in pairs(souls) do me.alive, me.played = false, false end
            enter("lobby")
        end
    elseif #living == 0 then
        finish()
    elseif phase == "scout" and now >= phaseEnds then
        enter("warn")
    elseif phase == "warn" and now >= phaseEnds then
        elapsed = 0
        enter("live")
    elseif phase == "live" and now >= phaseEnds then
        finish()
    end
end

-- ---- One player ------------------------------------------------------------------------------
-- Progress loads and saves only inside player callbacks, where those methods exist.
local KEYS = {"survived", "streak", "best"}
local function load(player)
    local me = {name = #player.name <= 24 and player.name or "Player " .. player.id, alive = false, played = false, owed = 0, cause = "", beat = now, moved = 0, saved = {}}
    for _, key in ipairs(KEYS) do
        me[key] = player:read(key) or 0
        me.saved[key] = me[key]
    end
    souls[player.id] = me
    return me
end

-- Leaving in the middle of a round keeps the streak: by then there is no player to save to.
local function save(player, me)
    for _, key in ipairs(KEYS) do
        if me[key] ~= me.saved[key] then
            player:save(key, me[key])
            me.saved[key] = me[key]
        end
    end
end

local function beat(player)
    local me = souls[player.id] or load(player)
    local since = me.beat
    me.beat = now
    save(player, me)
    if phase == "live" and me.alive and player.hp > 0 then
        local share = math.min(0.3, (now - since) / HZ)
        local low = player.y - FEET
        if water - low > 1 then hurt(me, 18 * share, water > SEA and "KING TIDE" or "THE SEA") end
        for _, s in ipairs(strikes) do
            if s.lands <= now and s.lands > since then
                local kind = kinds[s.kind]
                local dx, dz = player.x - s.x, player.z - s.z
                local far = math.sqrt(dx * dx + dz * dz) / kind.radius
                if far < 1 and (kind.column or low > s.y - 1.5 and low < s.y + 3) then
                    hurt(me, kind.damage * (far < 0.6 and 1 or 0.6), active[1] and active[1].d.name or "")
                end
            end
        end
        for _, run in ipairs(active) do
            if run.d.touch then run.d.touch(player, me, share, run) end
        end
        local whole = math.floor(me.owed)
        if whole >= 1 then
            me.owed = me.owed - whole
            player:damage(math.min(255, whole))
        end
    end
    player:timer("beat", 0.1)
end
hook.Add("Tick", "Isles.beat", beat) -- once a second, in case the timer below is ever lost
hook.Add("Timer", "Isles.beat", function(player, id)
    if id == "beat" then beat(player) elseif id == "return" then player:respawn() end
end)
hook.Add("Join", "Isles.join", function(player) load(player) end)
-- A signed-in profile arrives after joining. Take its numbers, but leave the round alone.
hook.Add("ProfileReady", "Isles.profile", function(player)
    local me = souls[player.id] or load(player)
    for _, key in ipairs(KEYS) do
        me[key] = player:read(key) or 0
        me.saved[key] = me[key]
    end
end)
hook.Add("Leave", "Isles.leave", function(id) souls[id] = nil end)

local function fall(me)
    if not me.alive then return end
    me.alive = false
    if phase == "results" then return end -- the round was already won
    me.outcome, me.streak = "lost", 0
end
hook.Add("Death", "Isles.death", function(player)
    local me = souls[player.id] or load(player)
    fall(me)
    save(player, me)
    if not player:timer("return", 2) then player:respawn() end
end)

-- ---- What each player sees ------------------------------------------------------------------------
-- Text is built here, whole numbers included, because clients once printed 6 as 6.0.
local function viewOf(me, p)
    local left = math.max(0, math.ceil((phaseEnds - now) / HZ))
    local v = {
        phase = phase, round = round, clock = "" .. left, share = math.max(0, math.min(1, (phaseEnds - now) / HZ / SECONDS[phase])),
        inside = me.alive, played = me.played, isle = isle.name, cx = isle.x, cz = isle.z, water = water,
        count = #living .. " of " .. started .. " standing", streak = "" .. me.streak, best = "" .. me.best, survived = "" .. me.survived,
    }
    if phase == "warn" or phase == "live" then
        v.title, v.tip = active[1].d.name, active[1].d.tip
        if active[2] then v.title2, v.tip2 = active[2].d.name, active[2].d.tip end
    end
    if phase == "results" then
        v.names = results
        if me.outcome == "survived" then v.title = "YOU MADE IT" end
    end
    if me.outcome == "lost" and me.played then v.lost = me.cause == "" and "You did not make it" or "Lost to " .. me.cause end
    if phase == "live" then
        for _, run in ipairs(active) do
            v[run.d.id] = true
            if run.x then v.tx, v.tz = run.x, run.z end
            if run.d.id == "rain" then
                v.falling = run.falling == true
                v.roofed = roofed(p)
            end
        end
    end
    return v
end

-- Scenery only looks solid. It is placed while the script loads, once.
for _, home in ipairs(isles) do
    for _, p in ipairs(home.props) do
        landscape.place(p[1], p[2], p[3] - landscape.height(p[2], p[4]), p[4], p[5], p[6])
    end
end
landscape.place("siren", 0, 0, -5)
for side = 0, 3 do
    local a = (side + 0.5) * math.pi / 2
    landscape.place("bench", 8.5 * math.sin(a), 0, 8.5 * math.cos(a), a)
end
for i = 0, 25 do
    local a = i * math.pi / 13
    landscape.place("rail", 13 * math.sin(a), 0, 13 * math.cos(a), a)
end
for x = -165, 165, 30 do
    for z = -165, 165, 30 do landscape.place("sea", x, SEA - landscape.height(x, z), z) end
end

hook.Add("Start", "Isles.start", function()
    clearIsle() -- anything a previous session left in world storage
    isleIndex = math.random(1, #isles) -- otherwise the first round could never be here
    -- If this engine build cannot see the raised floors, nobody can shelter from the rain.
    if landscape.height(isles[2].x, isles[2].z, 100) < 5 then
        for i, d in ipairs(disasters) do
            if d.id == "rain" then table.remove(disasters, i) break end
        end
        world.log("Raised floors not found: Green Rain is off")
    end
    enter("lobby")
end)

hook.Add("Step", "Isles.round", function(tick, players)
    now = tick
    living = {}
    for _, p in ipairs(players) do
        local me = souls[p.id]
        if me and me.alive then
            if p.hp <= 0 then fall(me) else table.insert(living, p) end
        end
    end
    advance(players)
    if phase == "live" then
        elapsed = SECONDS.live - (phaseEnds - now) / HZ
        for _, run in ipairs(active) do run.d.step(run) end
        for i = #strikes, 1, -1 do
            local s = strikes[i]
            if s.lands == now and s.kind == METEOR then shock(s.x, s.z, 5) end
            if s.lands < now - HZ then table.remove(strikes, i) end
        end
        movePieces()
    end
    send(players)

    for n, p in ipairs(players) do
        local me = souls[p.id]
        if me then
            -- Everybody belongs either on the isle or on the Lookout. A reset also heals.
            local dx, dz = p.x - (me.alive and isle.x or 0), p.z - (me.alive and isle.z or 0)
            local astray = dx * dx + dz * dz > (me.alive and 45 * 45 or 28 * 28)
            if astray and p.hp > 0 and now - me.moved > 20 and (not me.alive or phase == "scout") then
                me.moved = now
                p.reset, p.yaw = (me.alive and letters[isleIndex] or "l") .. ((n - 1) % 16 + 1), 0
            end
            if me.alive and phase == "live" and water - (p.y - FEET) > 0.4 then p.speed_scale = 0.6 end
            p.suffix = me.streak > 1 and "   " .. me.streak .. " in a row" or ""
            p.view = viewOf(me, p)
        end
    end
    return phase ~= "lobby" -- a live update would cut the round off
end)
