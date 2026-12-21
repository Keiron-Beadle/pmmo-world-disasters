-- Everything a player sees and hears. The server decides it all: strikes arrive as
-- messages, the rest as view.data. Nothing here changes the round.
local clock = 0
local strikes = {}   -- {kind, x, y, z, fuse, at}: a marked spot, and when it lands
local level = -1.2   -- the tide as drawn, eased toward the server's
local windX = 0
local windZ = 0
local windOn = false
local lastPhase = ""
local lastClock = ""
local pulse = 0      -- time of the next effects that repeat
local drops = 0      -- time of the next rain
local quake = 0      -- time of the next shake
local smoke = 0      -- time of the next puffs of smoke
local breeze = 0     -- time of the next drifting motes
local roaring = false
local SEA = -1.2
local TILE = 30

-- By strike kind: meteor, lightning, rubble, fissure, drip.
local marks = {"ring_meteor", "ring_bolt", "ring_rubble", "ring_fissure", "ring_drip"}
local tints = {"ff5a2a", "fff6b0", "c9a06a", "ff6fb0", "a8ff3a"}
local clips = {"boom", "thunder", "crack", "crack", "splash"}
local reaches = {130, 160, 60, 60, 25}
local markIds = {"m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m10"}
local rockIds = {"r1", "r2", "r3", "r4"}

net.receive("strikes", function(bits)
    local count = net.readUInt(4)
    for i = 1, count do
        local kind = net.readUInt(3)
        local x = net.readFloat()
        local y = net.readFloat()
        local z = net.readFloat()
        local fuse = net.readFloat()
        table.insert(strikes, {kind = kind, x = x, y = y, z = z, fuse = fuse, at = clock + fuse})
    end
end)

-- The game shows 12 bursts at once, so count them and drop the rest.
local bursts = {}    -- when each one ends
local function puff(point, options)
    for i = #bursts, 1, -1 do
        if bursts[i] <= clock then table.remove(bursts, i) end
    end
    if #bursts >= 12 then return end
    table.insert(bursts, clock + options.lifetime)
    scene.particles(point, options)
end

local function land(kind, x, y, z)
    local tint = tints[kind]
    local spot = {x = x, y = y + 0.4, z = z}
    if kind == 2 then
        -- A crooked bolt: three beams, joined end to end.
        scene.beam({x = x + 5, y = y + 60, z = z - 3}, {x = x - 3, y = y + 34, z = z + 2}, {color = "ffffff", size = 0.5, lifetime = 0.25})
        scene.beam({x = x - 3, y = y + 34, z = z + 2}, {x = x + 2, y = y + 14, z = z - 1}, {color = "fff6b0", size = 0.5, lifetime = 0.25})
        scene.beam({x = x + 2, y = y + 14, z = z - 1}, {x = x, y = y, z = z}, {color = "ffffff", size = 0.6, lifetime = 0.3})
    end
    if kind <= 2 then scene.light({x = x, y = y + 3, z = z}, {color = tint, size = 22, lifetime = 0.35, energy = 6}) end
    puff(spot, {color = tint, size = kind == 1 and 0.35 or 0.2, lifetime = 0.9, amount = kind == 1 and 48 or 26, speed = kind == 1 and 11 or 6})
    if kind ~= 2 and kind ~= 5 then puff(spot, {color = "6b625a", size = 0.45, lifetime = 1.3, amount = 18, speed = 4}) end
    audio.playAt(clips[kind], spot, {volume = 0.9, reach = reaches[kind]})
    local me = view.player
    if me and kind ~= 5 then
        local far = math.abs(me.x - x) + math.abs(me.z - z)
        if far < 30 then camera.shake(0.35 * (1 - far / 30), 0.4) end
    end
end

hook.Add("Update", "Isles.follow", function(dt)
    clock = clock + dt
    local d = view.data
    if not d.phase then return end
    if d.phase ~= lastPhase then
        if d.phase == "warn" then audio.play("siren") end
        if d.phase == "results" and d.played then audio.play(d.lost and "lose" or "win") end
        if d.phase ~= "live" then table.clear(strikes) end
        lastPhase = d.phase
    end
    if d.clock ~= lastClock then
        lastClock = d.clock
        if d.phase == "warn" and (d.clock == "3" or d.clock == "2" or d.clock == "1") then audio.play("tick") end
    end
    -- One looping roar stands for wind, water, fire and rain, at a different pitch for each.
    local loud = d.phase == "live" and (d.tide or d.twister or d.fire or d.rain or d.tremor) == true
    if loud and not roaring then
        audio.playAt("roar", {x = d.cx, y = 4, z = d.cz}, {id = "roar", loop = true, volume = 0.45, reach = 150, pitch = d.tremor and 0.5 or d.twister and 0.9 or d.tide and 0.7 or 1.5})
    elseif roaring and not loud then
        audio.stop("roar", 1)
    end
    roaring = loud
    level = level + ((d.water or SEA) - level) * math.min(1, dt * 2)
end)

hook.Add("Render", "Isles.scene", function(dt)
    local d = view.data
    local me = view.player
    if not d.phase or not me then return end
    local rocks = 0
    local pulsing = clock >= pulse
    if pulsing then pulse = clock + 0.25 end

    -- At most 16 local models: 10 markers, then rocks, the tide and the twister.
    -- Markers, brightest thing on the ground, with a thin beam to show them through floors.
    for i = #strikes, 1, -1 do
        local s = strikes[i]
        local left = s.at - clock
        if left <= 0 then
            land(s.kind, s.x, s.y, s.z)
            table.remove(strikes, i)
        elseif i <= 10 then
            scene.model(markIds[i], marks[s.kind], s.x, s.y + 0.06, s.z, clock * (left < 0.8 and 5 or 1.2))
            if pulsing then scene.beam({x = s.x, y = s.y - 6, z = s.z}, {x = s.x, y = s.y + 14, z = s.z}, {color = tints[s.kind], size = left < 0.8 and 0.3 or 0.12, lifetime = 0.3}) end
            if s.kind == 1 and left < 1.1 and rocks < (level > SEA + 0.05 and 1 or 4) then
                rocks = rocks + 1
                scene.model(rockIds[rocks], "meteor", s.x + left * 16, s.y + left * 48, s.z - left * 9, clock * 4)
            end
            if s.kind == 1 and left < 1.1 then
                if pulsing then scene.light({x = s.x + left * 16, y = s.y + left * 48, z = s.z - left * 9}, {color = "ff7a2a", size = 20, lifetime = 0.3, energy = 4}) end
                scene.trail(markIds[i], {x = s.x + left * 16, y = s.y + left * 48, z = s.z - left * 9}, {color = "ff8a3a", size = 1.4, lifetime = 0.5})
            end
            if s.kind == 5 and pulsing and i <= 3 then puff({x = s.x, y = s.y + 3, z = s.z}, {color = "a8ff3a", size = 0.12, lifetime = 0.5, amount = 5, speed = 0.6, gravity = 9}) end
        end
    end

    -- The tide: four sheets of water that cover the isle and its shore.
    if level > SEA + 0.05 then
        scene.model("w1", "tide", d.cx - TILE, level, d.cz - TILE, 0)
        scene.model("w2", "tide", d.cx + TILE, level, d.cz - TILE, 0)
        scene.model("w3", "tide", d.cx - TILE, level, d.cz + TILE, 0)
        scene.model("w4", "tide", d.cx + TILE, level, d.cz + TILE, 0)
    end

    if d.tx then
        if not windOn then
            windX = d.tx
            windZ = d.tz
        end
        windX = windX + (d.tx - windX) * math.min(1, dt * 8)
        windZ = windZ + (d.tz - windZ) * math.min(1, dt * 8)
        scene.model("wind1", "funnel_low", windX, 0, windZ, clock * 5)
        -- The upper half gives way when a full set of markers and the tide are out.
        if #strikes < 10 or level <= SEA + 0.05 then scene.model("wind2", "funnel_high", windX, 0, windZ, clock * -3.5) end
        if pulsing then puff({x = windX, y = 0.6, z = windZ}, {color = "a8977c", size = 0.5, lifetime = 1, amount = 26, speed = 8, gravity = -3}) end
    end
    windOn = d.tx ~= nil

    if d.tremor and d.inside and clock >= quake then
        quake = clock + 0.5
        camera.shake(0.09, 0.6)
    end

    -- Rain falls round the player, or out past the eaves when they are under a roof.
    if d.falling and clock >= drops then
        drops = clock + 0.06
        local home = d.inside and me or {x = d.cx, z = d.cz}
        for i = 1, 5 do
            local a = math.random() * 6.283
            local r = (d.roofed and 11 or 1) + math.random() * 13
            local x = home.x + math.cos(a) * r
            local z = home.z + math.sin(a) * r
            scene.beam({x = x, y = 17, z = z}, {x = x, y = 0, z = z}, {color = "9be83a", size = 0.05, lifetime = 0.18})
        end
    end

    if d.fire and clock >= smoke then
        smoke = clock + 0.2
        local puffs = 0
        for _, e in ipairs(ecs.nearby(me, 40, {"Fire"})) do
            if puffs < 3 and e.Fire.burning and math.random() < 0.4 then
                puffs = puffs + 1
                local y = e.Position.y or 0
                -- Fire lights the walls round it. The game allows four short lights at once.
                scene.light({x = e.Position.x, y = y + 2, z = e.Position.z}, {color = "ff8a3a", size = 13, lifetime = 0.25, energy = 2 + math.random() * 2})
                puff({x = e.Position.x, y = y + 2.5, z = e.Position.z}, {color = math.random() < 0.5 and "57504a" or "ff9a3c", size = 0.35, lifetime = 1.1, amount = 7, speed = 1.8, gravity = -3})
            end
        end
    end

    -- Drifting petals or dust near the player whenever the isle is quiet.
    if clock >= breeze and not d.falling and not d.fire and not d.tx then
        breeze = clock + 1.6
        puff({x = me.x - 5 + math.random() * 10, y = me.y + 2.5, z = me.z - 5 + math.random() * 10}, {color = me.x < -44 and "f0c0d8" or "fff0d0", size = 0.05, lifetime = 1.5, amount = 7, speed = 0.8, gravity = 0.4})
    end
end)

-- The screen. Widgets are made once here and changed in Present.
local ink = "#10181fe0"
local white = "#f4f1e8"
local grey = "#a9b4ba"
local red = "#ff6a4a"
local green = "#8fe39a"
local root = ui.node(ui.hud(), {width = ui.percent(100), height = ui.percent(100)})

local top = ui.node(root, {positionType = "absolute", top = ui.px(16), left = ui.percent(50), translateX = ui.percent(-50), width = ui.px(356), flexDirection = "column", alignItems = "center", padding = ui.px(10), gap = ui.px(5), backgroundColor = ink, borderRadius = ui.px(6)})
local heading = ui.text(top, {fontSize = 17, color = white})
local timeText = ui.text(top, {fontSize = 34, color = white})
local bar = ui.meter(top, {width = ui.px(320), height = ui.px(6), value = 1, maximum = 1, color = red, backgroundColor = "#00000080"})
local countText = ui.text(top, {fontSize = 14, color = grey})

local big = ui.node(root, {positionType = "absolute", top = ui.percent(27), left = ui.percent(50), translateX = ui.percent(-50), flexDirection = "column", alignItems = "center", padding = ui.px(16), gap = ui.px(8), backgroundColor = ink, borderRadius = ui.px(6)})
local title = ui.text(big, {fontSize = 44, color = red})
local tip = ui.text(big, {fontSize = 17, color = white})
local title2 = ui.text(big, {fontSize = 34, color = red})
local tip2 = ui.text(big, {fontSize = 17, color = white})

local record = ui.node(root, {positionType = "absolute", top = ui.px(16), left = ui.px(16), flexDirection = "column", padding = ui.px(12), gap = ui.px(4), backgroundColor = ink, borderRadius = ui.px(6)})
local streak = ui.text(record, {fontSize = 17, color = "#ffd58a"})
local best = ui.text(record, {fontSize = 13, color = grey})
local survived = ui.text(record, {fontSize = 13, color = grey})

local body = ui.node(root, {positionType = "absolute", bottom = ui.px(24), left = ui.percent(50), translateX = ui.percent(-50), flexDirection = "column", alignItems = "center", gap = ui.px(6)})
local cover = ui.text(body, {fontSize = 17, color = green})
local health = ui.meter(body, {width = ui.px(260), height = ui.px(12), value = 100, maximum = 100, color = green, backgroundColor = "#00000090"})

hook.Add("Present", "Isles.screen", function()
    local d = view.data
    root.visible = d.phase ~= nil and not view.menu and not view.hudHidden
    if not root.visible then return end
    local live = d.phase == "live"
    local both = d.title or ""
    if d.title2 then both = both .. " + " .. d.title2 end

    top.top = ui.px(view.width < 760 and 84 or 16)
    heading.text = "The Lookout"
    if d.phase == "lobby" then heading.text = "Next isle in" end
    if d.phase == "scout" then heading.text = d.isle end
    if d.phase == "warn" then heading.text = "Siren!  " .. both end
    if live then heading.text = both end
    if d.phase == "results" then heading.text = "Round over" end
    timeText.text = d.clock
    bar.value = d.share
    bar.color = live and red or "#ffd58a"
    countText.text = d.count
    countText.visible = d.phase ~= "lobby"

    -- The middle of the screen: what is coming, or how it went.
    local head = ""
    local line = ""
    if d.phase == "scout" and d.inside then
        head = d.isle
        line = "Look around. Something is coming."
    elseif d.phase == "warn" and d.inside then
        head = d.title
        line = d.tip
    elseif d.phase == "results" then
        head = d.title or "Round over"
        line = d.names == "" and "Nobody made it this time." or "Still standing: " .. d.names
        if d.played and d.lost then head = d.lost end
    elseif live and d.lost then
        head = d.lost
        line = "Watch from the Lookout until the round ends."
    elseif d.phase ~= "lobby" and not d.inside then
        line = "A round is under way. You are in the next one."
    end
    big.visible = line ~= ""
    title.visible = head ~= ""
    title.text = head
    title.color = head == "YOU MADE IT" and green or red
    tip.text = line
    local two = d.phase == "warn" and d.inside and d.title2 ~= nil
    title2.visible = two
    tip2.visible = two
    title2.text = two and d.title2 or ""
    tip2.text = two and d.tip2 or ""

    streak.text = "STREAK  " .. d.streak
    best.text = "Best streak  " .. d.best
    survived.text = "Rounds survived  " .. d.survived

    -- With no engine interface left, health is ours to show. Hidden if the game does not say.
    local h = view.hud
    health.visible = h ~= nil and h.hp ~= nil and h.maxHp ~= nil and h.maxHp > 0
    if health.visible then
        health.value = h.hp
        health.maximum = h.maxHp
        health.color = h.hp <= h.maxHp * 0.35 and red or green
    end
    cover.visible = live and d.inside and d.rain == true
    if cover.visible then
        cover.text = d.roofed and "UNDER COVER" or d.falling and "EXPOSED" or "Dry spell: move now"
        cover.color = d.roofed and green or red
    end
end)
