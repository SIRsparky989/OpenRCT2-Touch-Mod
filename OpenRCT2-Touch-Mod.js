/*
 * OpenRCT2 Touch Mod v1.0.27
 * Extended by SIRsparky989 and OpenRCT2 Touch Mod contributors.
 * Based on Place rides (colocar-atracciones.js) by Ezequiel Crosa (ezeac).
 * Upstream: https://github.com/ezeac/openrct2-touch-plugins
 * Modified version; not an official release of the upstream project.
 *
 * MIT License
 *
 * Copyright (c) 2026 Ezequiel Crosa
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
(function () {
"use strict";
var TEXTS = {
    en: {
        title: "Place rides",
        internalError: "Place rides: internal error",
        cantBuild: "Cannot build here",
        idle: "Choose a ride in the game's menu.",
        pick: "Tap where the ride goes.",
        marked: "Tap elsewhere to move it, or Place.",
        entranceMarked: "Entrance marked: tap elsewhere or Place.",
        entrancePick: "Tap next to the ride: entrance.",
        exitMarked: "Exit marked: tap elsewhere or Place.",
        exitPick: "Tap next to the ride: exit.",
        cost: "Cost: {BLACK}{0}",
        costNone: "Cost: {BLACK}-",
        skip: "Skip",
        cancel: "Cancel",
        prepareFailed: "The ride could not be prepared",
        placeFailed: "The ride could not be placed",
        placedOpen: "Done, placed and opened for {0}.",
        mustTouch: "It must be next to the ride.",
        exitFailed: "The exit could not be placed",
        entranceFailed: "The entrance could not be placed",
        doneEntrances: "Done, with entrance and exit.",
        height: "Height",
        rotate: "Rotate",
        place: "Place",
        confirm: "Ask for confirmation when placing"
    },
    es: {
        title: "Colocar atracciones",
        internalError: "Colocar atracciones: error interno",
        cantBuild: "No se puede construir acá",
        idle: "Elegí una atracción en el menú del juego.",
        pick: "Tocá dónde va la atracción.",
        marked: "Tocá otro lugar para moverla o Colocar.",
        entranceMarked: "Entrada marcada: otro lugar o Colocar.",
        entrancePick: "Tocá al lado de la atracción: entrada.",
        exitMarked: "Salida marcada: otro lugar o Colocar.",
        exitPick: "Tocá al lado de la atracción: salida.",
        cost: "Costo: {BLACK}{0}",
        costNone: "Costo: {BLACK}-",
        skip: "Omitir",
        cancel: "Cancelar",
        prepareFailed: "No se pudo preparar la atracción",
        placeFailed: "No se pudo colocar la atracción",
        placedOpen: "Listo, se colocó y se abrió por {0}.",
        mustTouch: "Tiene que ir pegada a la atracción.",
        exitFailed: "No se pudo colocar la salida",
        entranceFailed: "No se pudo colocar la entrada",
        doneEntrances: "Listo, con entrada y salida.",
        height: "Altura",
        rotate: "Rotar",
        place: "Colocar",
        confirm: "Pedir confirmación al colocar"
    }
};
var translations = null;

// Texts in the game's language, or English when the plugin has no translation for it.
function t(key) {
    if (!translations) {
        var language = String(context.configuration.get("general.language", "en-GB") || "en-GB").split("-")[0];
        translations = TEXTS[language] || TEXTS.en;
    }
    var text = translations[key] !== undefined ? translations[key] : TEXTS.en[key];
    for (var i = 1; i < arguments.length; i++) {
        text = text.replace("{" + (i - 1) + "}", arguments[i]);
    }
    return text;
}
var GHOST_FLAG = 64;
var FLAT_RIDE_TRACK_GROUP = 59;
var MOD_VERSION = "1.0.27";
// Shared, opt-in developer diagnostics.
var DEBUG_MODE = false;
var DEBUG_KEY = "openrct2-touch.debug-enabled";
var SETTINGS_WINDOW = "openrct2-touch-settings";
var settingsDebugLayout = null;
var parkEpoch = 0;
var flatLog = "Waiting for a new ride.";
var HEIGHT_STEP = 16;
var DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];

function isFlatRidePiece(trackType) {
    var segment = context.getTrackSegment(trackType);
    return !!segment && segment.trackGroup === FLAT_RIDE_TRACK_GROUP;
}

function rotate(x, y, direction) {
    switch (direction & 3) {
        case 0: return { x: x, y: y };
        case 1: return { x: y, y: -x };
        case 2: return { x: -x, y: -y };
        default: return { x: -y, y: x };
    }
}

// Tiles covered by the piece, in tile coordinates.
function footprint(mark) {
    var elements = context.getTrackSegment(mark.trackType).elements;
    return elements.map(function (e) {
        var r = rotate(e.x, e.y, mark.direction);
        return { x: mark.x + r.x / 32, y: mark.y + r.y / 32 };
    });
}

function surfaceOf(x, y) {
    if(x<0 || y<0 || x>=map.size.x || y>=map.size.y) return null;
    var elements = map.getTile(x, y).elements;
    for (var i = 0; i < elements.length; i++) {
        if (elements[i].type === "surface") return elements[i];
    }
    return null;
}

function highestGround(tiles) {
    var z = 0;
    tiles.forEach(function (t) {
        var s = surfaceOf(t.x, t.y);
        if (s) z = Math.max(z, s.baseZ + (s.slope ? HEIGHT_STEP : 0), s.waterHeight || 0);
    });
    return z;
}

function trackArgs(mark, z, flags) {
    return {
        x: mark.x * 32,
        y: mark.y * 32,
        z: z,
        direction: mark.direction,
        ride: mark.ride,
        trackType: mark.trackType,
        rideType: mark.rideType,
        brakeSpeed: mark.manualStation ? mark.brakeSpeed || 0 : 0,
        colour: mark.colour,
        seatRotation: mark.seatRotation,
        trackPlaceFlags: mark.manualStation ? mark.trackPlaceFlags || 0 : 0,
        isFromTrackDesign: false,
        flags: flags
    };
}

// Queries also reach the placement hook, which must let our own ones through.
var ownQuery = false;

function queryPlace(mark, z) {
    var result = null;
    ownQuery = true;
    try {
        context.queryAction("trackplace", trackArgs(mark, z, 0), function (r) {
            result = r;
        });
    } finally {
        ownQuery = false;
    }
    return result;
}

function errorText(result) {
    if (!result) return "No action result";
    return result.errorMessage || result.errorTitle || t("cantBuild");
}

// The lowest height the game accepts at this spot, like the game's own placement does.
function baseHeight(mark) {
    var start = highestGround(footprint(mark));
    for (var z = Math.max(0, start - HEIGHT_STEP); z <= start + 4 * HEIGHT_STEP; z += 8) {
        var result = queryPlace(mark, z);
        if (result && !result.error) return z;
    }
    return start;
}

function removeTrackGhost(ghost, done) {
    if (!ghost) {
        if (done) done();
        return;
    }
    context.executeAction("trackremove", {
        x: ghost.x * 32, y: ghost.y * 32, z: ghost.z, direction: ghost.direction,
        trackType: ghost.trackType, sequence: 0, flags: GHOST_FLAG
    }, function () {
        if (done) done();
    });
}

function placeTrack(mark, z, flags, done) {
    context.executeAction("trackplace", trackArgs(mark, z, flags), done);
}

// Screen-up direction on the map for each camera rotation: a tap aimed at something raised lands that way on the ground.
var VIEW_UP = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

// The free spot next to the ride closest to the tap, after undoing the shift caused by the ride's height.
function entranceSpot(mapCoords, rideTiles, rideZ, rotation) {
    var tx = Math.floor(mapCoords.x / 32), ty = Math.floor(mapCoords.y / 32);
    var surface = surfaceOf(tx, ty);
    var lift = Math.max(0, rideZ - (surface ? surface.baseZ : 0));
    var up = VIEW_UP[rotation & 3];
    var aimX = (mapCoords.x - up[0] * lift) / 32, aimY = (mapCoords.y - up[1] * lift) / 32;
    var taken = {};
    rideTiles.forEach(function (t) {
        taken[t.x + "," + t.y] = true;
    });
    var best = null, bestDistance = 2.5;
    rideTiles.forEach(function (t) {
        for (var d = 0; d < 4; d++) {
            var x = t.x - DIRS[d][0], y = t.y - DIRS[d][1];
            if (taken[x + "," + y]) continue;
            var distance = Math.sqrt(Math.pow(x + 0.5 - aimX, 2) + Math.pow(y + 0.5 - aimY, 2));
            if (distance < bestDistance) {
                bestDistance = distance;
                best = { x: x, y: y, direction: d };
            }
        }
    });
    return best;
}

function entranceArgs(spot, ride, isExit, flags) {
    return { x: spot.x * 32, y: spot.y * 32, direction: spot.direction, ride: ride, station: 0, isExit: isExit, flags: flags };
}

function removeEntranceGhost(ghost, done) {
    if (!ghost) {
        if (done) done();
        return;
    }
    context.executeAction("rideentranceexitremove", {
        x: ghost.x * 32, y: ghost.y * 32, ride: ghost.ride, station: 0, isExit: ghost.isExit, flags: GHOST_FLAG
    }, function () {
        if (done) done();
    });
}

function needsEntrances(rideId) {
    var ride = map.getRide(rideId);
    return ride !== null && ride.classification === "ride";
}

function createRide(template, done) {
    context.executeAction("ridecreate", {
        rideType: template.rideType, rideObject: template.rideObject, entranceObject: typeof template.stationStyle === "number" ? template.stationStyle : 0,
        colour1: 0, colour2: 0, inspectionInterval: 0
    }, done);
}

// The ride is recreated by the plugin, so it gets the colours the game had picked for it.
function copyColours(rideId, template) {
    var changes = [];
    if (template.track) {
        changes.push([0, template.track.main], [1, template.track.additional], [2, template.track.supports]);
    }
    if (template.vehicle) {
        changes.push([3, template.vehicle.body], [4, template.vehicle.trim], [5, template.vehicle.tertiary]);
    }
    changes.forEach(function (c) {
        if(typeof c[1]!=="number") return;
        context.executeAction("ridesetappearance", { ride: rideId, type: c[0], value: c[1], index: 0 });
    });
}

function demolishRide(rideId, done) {
    context.executeAction("ridedemolish", { ride: rideId, modifyType: 0 }, function () {
        if (done) done();
    });
}

function removeTrack(piece, done) {
    context.executeAction("trackremove", {
        x: piece.x, y: piece.y, z: piece.z, direction: piece.direction, trackType: piece.trackType, sequence: 0
    }, function () {
        done();
    });
}

// The game can give two new rides the same default name, so the next free number is set explicitly.
function uniqueRideName(rideId, done) {
    var ride = map.getRide(rideId);
    if(!ride) {if(done) done();return;}
    var base = ride.name.replace(/\s+\d+$/, "");
    var used = {};
    map.rides.forEach(function (r) {
        if (r.id !== rideId) used[r.name] = true;
    });
    if (!used[ride.name]) {
        if (done) done();
        return;
    }
    var n = 1;
    while (used[base + " " + n]) n++;
    context.executeAction("ridesetname", { ride: rideId, name: base + " " + n }, function () {
        if (done) done();
    });
}

// The piece the game itself placed for a ride, if any.
function placedTrackOf(rideId) {
    var ride = map.getRide(rideId);
    var start = ride && ride.stations.length > 0 ? ride.stations[0].start : null;
    if (!start) return null;
    var elements = map.getTile(start.x / 32, start.y / 32).elements;
    for (var i = 0; i < elements.length; i++) {
        var e = elements[i];
        if (e.type === "track" && e.ride === rideId && !e.isGhost) {
            return { x: start.x, y: start.y, z: e.baseZ, direction: e.direction, trackType: e.trackType };
        }
    }
    return null;
}
var WINDOW_CLASS = "colocar-atracciones";
var TOOL_ID = "colocar-atracciones-lugar";
var ENABLED_KEY = "colocar-atracciones.confirmar";
var RIDE_CONSTRUCTION_CLASS = 13;
var WIDTH = 220;

var flatPositionLocked = false;
var flatLockedGhost = null;
var flatLockedEntrance = null;
var flatPositionLog = { accepted: "-", ignored: "-", built: "-" };
var positionCheck = { flat:null, track:null };
var positionMarker = null;
function positionTiles(calls) {
    var result = {}, size=map.size;
    function add(x,y) {
        if(x>=0 && y>=0 && x<size.x && y<size.y) result[x+","+y]={x:x,y:y};
    }
    calls.forEach(function(a){
        var seg=context.getTrackSegment(a.trackType);
        var elems=seg && seg.elements && seg.elements.length ? seg.elements : [{x:0,y:0}];
        elems.forEach(function(e){
            var p=rotate(e.x,e.y,a.direction);
            var x=Math.floor((a.x+p.x)/32),y=Math.floor((a.y+p.y)/32);
            for(var dx=-1;dx<=1;dx++) for(var dy=-1;dy<=1;dy++) add(x+dx,y+dy);
        });
    });
    return Object.keys(result).map(function(k){return result[k];});
}
function positionRead(tiles,id,ghost) {
    var found=[];
    tiles.forEach(function(p){
        if(map.getTile(p.x,p.y).elements.some(function(e){return e.type==="track" && e.ride===id && !!e.isGhost===ghost;})) found.push(p);
    });
    return found;
}
function positionCapture(kind,calls,id) {
    if (!DEBUG_MODE) return null;
    try {
        var scan=positionTiles(calls);
        var ghost=positionRead(scan,id,true);
        var data={scan:scan,ghost:ghost,actual:null};
        positionCheck[kind]=data;
        positionShow(ghost);
        return data;
    } catch(e) {console.log("Touch position capture: "+e); return null;}
}
function positionShow(tiles) {
    if (!DEBUG_MODE) return;
    if(!tiles || !tiles.length) return;
    try {
        var coords=tiles.map(function(p){return {x:p.x*32,y:p.y*32};});
        ui.tileSelection.tiles=coords;
        positionMarker=coords;
    } catch(e) {console.log("Touch position marker: "+e);}
}
function positionClearMarker() {
    if(!positionMarker) return;
    try {
        var now=ui.tileSelection.tiles;
        // Do not wipe a selection now owned by another tool.
        if(now.length===positionMarker.length && now.every(function(p,i){return p.x===positionMarker[i].x && p.y===positionMarker[i].y;})) ui.tileSelection.tiles=[];
    } catch(e) {}
    positionMarker=null;
}
function positionVerify(data,id) {
    if (!DEBUG_MODE) return;
    if(!data) return;
    try {data.actual=positionRead(data.scan,id,false);} catch(e) {console.log("Touch position verify: "+e);}
}
function positionReport(data) {
    if(!data || !data.ghost.length || !data.actual) return "No comparison yet";
    var old=data.ghost.map(function(p){return p.x+","+p.y;}).sort();
    var now=data.actual.map(function(p){return p.x+","+p.y;}).sort();
    if(old.join(";")===now.join(";")) return "Same tiles ("+old.length+")";
    var lost=old.filter(function(k){return now.indexOf(k)<0;});
    var added=now.filter(function(k){return old.indexOf(k)<0;});
    return "Ghost "+old.length+", built "+now.length+"; missing "+(lost[0]||"-")+", new "+(added[0]||"-");
}
function positionDiagnostics(){
    ui.showError("Touch - Position check", "Flat: "+positionReport(positionCheck.flat)+" | Track: "+positionReport(positionCheck.track)+" | Track locked: "+trackPositionLog.accepted+" | Last live: "+trackPositionLog.live+" | Built: "+trackPositionLog.built);
}
var state = {
    phase: "idle",
    busy: false,
    mark: null,
    base: 0,
    offset: 0,
    ghost: null,
    cost: null,
    error: null,
    entrance: null,
    entranceGhost: null,
    message: ""
};

// Rides the game created and the plugin already took over, and rides the plugin created itself.
var handledRides = {};
var ownRides = {};
var expectedPlace = null;
var pendingCapture = null;

function enabled() {
    return context.sharedStorage.get(ENABLED_KEY, true);
}

// Plugin errors only reach the console, which is not visible on a phone.
function safely(fn) {
    return function () {
        try {
            return fn.apply(this, arguments);
        } catch (e) {
            state.busy = false;
            ui.showError(t("internalError"), String(e && e.message || e));
            if (DEBUG_MODE) console.log("colocar-atracciones: " + (e && e.stack || e));
        }
    };
}

function inPark(fn) { var epoch=parkEpoch; return safely(function(){if(epoch===parkEpoch) return fn.apply(this,arguments);}); }

function money(value) {
    return context.formatString("{CURRENCY2DP}", value);
}

function getWindow() {
    return ui.getWindow(WINDOW_CLASS);
}

function setWidget(name, props) {
    var w = getWindow();
    if (!w) return;
    var widget = w.findWidget(name);
    for (var key in props) widget[key] = props[key];
}

function currentZ() {
    return state.base + state.offset * HEIGHT_STEP;
}

function refresh() {
    if (!getWindow()) return;
    var marked = state.phase === "marked";
    var placingEntrance = state.phase === "entrance" || state.phase === "exit";
    var texts = {
        idle: t("idle"),
        pick: t("pick"),
        marked: state.error || (flatPositionLocked ? "Locked: Place or Unlock." : "Choose position, then Lock."),
        entrance: state.entrance ? (flatPositionLocked ? "Locked: Place or Unlock." : "Choose entrance, then Lock.") : t("entrancePick"),
        exit: state.entrance ? (flatPositionLocked ? "Locked: Place or Unlock." : "Choose exit, then Lock.") : t("exitPick")
    };
    setWidget("status", { text: state.message || texts[state.phase] });
    setWidget("height", { text: marked ? "{BLACK}" + (state.offset >= 0 ? "+" : "") + state.offset : "{BLACK}-" });
    setWidget("cost", { text: marked && state.cost !== null ? t("cost", money(state.cost)) : t("costNone") });
    setWidget("lower", { isDisabled: !marked || state.busy || flatPositionLocked });
    setWidget("raise", { isDisabled: !marked || state.busy || flatPositionLocked });
    setWidget("rotate", { isDisabled: !marked || state.busy || flatPositionLocked });
    var canPlace = flatCanLock();
    setWidget("place", { isDisabled: !canPlace || state.busy || !flatPositionLocked });
    setWidget("cancel", { isDisabled: state.phase === "idle" || state.busy, text: placingEntrance ? t("skip") : t("cancel") });
    setWidget("move", { isDisabled: state.busy || (!flatPositionLocked && !canPlace), text: flatPositionLocked ? "Unlock" : "Lock" });
    setWidget("enabled", { isChecked: enabled() });
}

function cancelOwnTool() {
    if (ui.tool && ui.tool.id === TOOL_ID) ui.tool.cancel();
}

function clearGhosts(done) {
    var trackGhost = state.ghost, entranceGhost = state.entranceGhost, epoch=parkEpoch;
    state.ghost = null;
    state.entranceGhost = null;
    removeTrackGhost(trackGhost, function () {
        if(epoch!==parkEpoch) return;
        removeEntranceGhost(entranceGhost, done);
    });
}

function reset(message) {
    var oldMark = state.mark, oldPhase = state.phase, epoch=parkEpoch;
    state.phase = "idle";
    positionClearMarker();
    flatPositionLocked = false;
    flatLockedGhost = flatLockedEntrance = null;
    cancelOwnTool();
    state.mark = null;
    state.entrance = null;
    state.busy = true;
    state.message = message || "";
    refresh();
    // Finish ghost removal before demolishing the unbuilt ride; never queue
    // teardown against IDs in a different park or a completed attraction.
    function finish(){if(epoch===parkEpoch){state.busy=false;refresh();}}
    clearGhosts(function(){
        if(epoch!==parkEpoch) return;
        if(oldMark && (oldPhase==="pick" || oldPhase==="marked") && ownRides[oldMark.ride] && map.getRide(oldMark.ride)) {
            var args=trackArgs(oldMark,0,0);
            if(!stationHasRealTrack({id:oldMark.ride,args:args,nativeBuilt:false})) {demolishRide(oldMark.ride,finish);return;}
        }
        finish();
    });
}

function updateGhost() {
    state.busy = true;
    refresh();
    clearGhosts(inPark(function () {
        var z = currentZ(), mark = state.mark;
        var result = queryPlace(mark, z);
        state.error = result && result.error ? errorText(result) : null;
        state.cost = result && !result.error ? result.cost : null;
        if (state.error) {
            flatPositionLocked = false;
            state.busy = false;
            refresh();
            return;
        }
        placeTrack(mark, z, GHOST_FLAG, inPark(function (r) {
            if (r && !r.error && state.mark === mark) {
                state.ghost = { x: mark.x, y: mark.y, z: z, direction: mark.direction, trackType: mark.trackType };
                // A successful ghost is selectable, but never auto-locks.
                positionCapture("flat",[trackArgs(mark,z,GHOST_FLAG)],mark.ride);
            } else if (r && !r.error) {
                removeTrackGhost({ x: mark.x, y: mark.y, z: z, direction: mark.direction, trackType: mark.trackType });
            }
            if ((!r || r.error) && state.mark === mark) { flatPositionLocked = false; state.error = errorText(r); }
            state.busy = false;
            refresh();
        }));
    }));
}

function markAt(x, y) {
    if (flatPositionLocked) return;
    state.mark.x = x;
    state.mark.y = y;
    state.phase = "marked";
    state.message = "";
    state.base = baseHeight(state.mark);
    updateGhost();
}

function isRideConstructionOpen() {
    for (var i = 0; i < ui.windows; i++) {
        var w = ui.getWindow(i);
        if (w && w.classification === RIDE_CONSTRUCTION_CLASS) return true;
    }
    return false;
}

// Only a ride just chosen in the game's menu: other plugins (like Scenery Manager) also preview existing rides.
function isNewFlatRide(args, alreadyPlaced) {
    if (!args || !enabled() || network.mode !== "none" || args.isFromTrackDesign || ownRides[args.ride] || handledRides[args.ride] ||
        pendingCapture || stationPending || state.busy || isPicking() || trackJob || trackNativeWindow()) return false;
    if (!isFlatRidePiece(args.trackType) || !stationWindow(args.ride)) return false;
    var ride = map.getRide(args.ride);
    return !!(ride && ride.object && ride.stations && ride.stations.length && !stationHasRealTrack({id:args.ride,args:args,nativeBuilt:false}));
}
function onActionQuery(e) {
    if (e.action !== "trackplace" || ownQuery || !e.args || !(e.args.flags & GHOST_FLAG) || (e.result && e.result.error) || !isNewFlatRide(e.args, false)) return;
    capture(e.args, null);
}
function onActionExecute(e) {
    if (e.action !== "trackplace" || !e.args || !e.result || e.result.error) return;
    // Never undo a paid placement. If the native tap won the race, keep it.
    if (!(e.args.flags & GHOST_FLAG)) {
        if (pendingCapture && pendingCapture.nativeRide === e.args.ride) pendingCapture.nativeBuilt = true;
        else if (!ownRides[e.args.ride] && isFlatRidePiece(e.args.trackType) && stationWindow(e.args.ride)) if (DEBUG_MODE) flatLog= "Native placement completed before handover; kept original ride.";
        return;
    }
    if (!ownQuery && isNewFlatRide(e.args, false)) capture(e.args, null);
}
function capture(args, placed) {
    if (pendingCapture) return;
    var nativeRide = map.getRide(args.ride);
    if (!nativeRide || !nativeRide.object) return;
    var captured = {
        epoch: parkEpoch,
        template: {
            rideType: args.rideType,
            rideObject: nativeRide.object.index,
            stationStyle: nativeRide.stationStyle,
            track: nativeRide.colourSchemes[0] ? trackClone(nativeRide.colourSchemes[0]) : null,
            vehicle: nativeRide.vehicleColours[0] ? trackClone(nativeRide.vehicleColours[0]) : null
        },
        mark: { x: args.x / 32, y: args.y / 32, direction: args.direction, ride: -1, trackType: args.trackType,
            rideType: args.rideType, colour: args.colour, seatRotation: args.seatRotation },
        args: trackClone(args), nativeRide: args.ride, nativeBuilt: false
    };
    handledRides[args.ride] = true;
    pendingCapture = captured;
    context.setTimeout(safely(function(){ takeOver(captured); }), 0);
}
function flatAbort(c, reason) {
    if (pendingCapture !== c) return;
    pendingCapture = null;
    delete handledRides[c.nativeRide];
    if (c.takingOver) state.busy = false;
    if (DEBUG_MODE) flatLog= reason;
}
function takeOver(c) {
    if (pendingCapture !== c || c.epoch !== parkEpoch) return;
    var w = stationWindow(c.nativeRide);
    if (!w || !map.getRide(c.nativeRide) || !enabled() || state.busy || isPicking() || stationPending || trackJob || trackNativeWindow()) {
        flatAbort(c, "Native session changed; no takeover."); return;
    }
    if (c.nativeBuilt || stationHasRealTrack({id:c.nativeRide,args:c.args,nativeBuilt:c.nativeBuilt})) {
        flatAbort(c, "Native placement finished first; kept original ride."); return;
    }
    c.takingOver = true; state.busy = true;
    flatPositionLocked = false; flatLockedGhost = flatLockedEntrance = null;
    // Close only this empty native ride, outside its own game-action hook.
    try {w.close();} catch(err) {flatAbort(c,"Could not close native window.");return;}
    context.setTimeout(safely(function(){flatAfterClose(c,0);}),100);
}
function flatAfterClose(c, attempt) {
    if (pendingCapture !== c || c.epoch !== parkEpoch) return;
    if (!enabled() || isRideConstructionOpen() || trackNativeWindow() || network.mode !== "none") {flatAbort(c,"Handover interrupted.");return;}
    if (map.getRide(c.nativeRide)) {
        if (attempt < 10) context.setTimeout(safely(function(){flatAfterClose(c,attempt+1);}),100);
        else flatAbort(c,"Original ride still exists; no duplicate created.");
        return;
    }
    createRide(c.template, safely(function(r){
        if (pendingCapture !== c || c.epoch !== parkEpoch) return;
        pendingCapture = null; delete handledRides[c.nativeRide]; state.busy = false;
        if (!r || r.error || typeof r.ride !== "number" || !map.getRide(r.ride)) {
            if (DEBUG_MODE) flatLog = "Ride creation failed."; ui.showError(t("prepareFailed"),r ? errorText(r) : "Ride creation failed."); return;
        }
        ownRides[r.ride] = true;
        copyColours(r.ride,c.template); uniqueRideName(r.ride);
        state.mark = c.mark; state.mark.ride = r.ride;
        state.offset = 0; state.ghost = null; state.entrance = null; state.entranceGhost = null;
        state.phase = "pick"; state.message = ""; state.error = null; state.cost = null;
        openWindow(); refresh(); pickLocation();
        if (DEBUG_MODE) flatLog= "Placement tool active.";
    }));
}

function isPicking() {
    return ["pick", "marked", "entrance", "exit"].indexOf(state.phase) >= 0;
}

// Every tap moves the mark until Colocar is pressed; if another menu switches the tool off, it comes back.
function pickLocation() {
    if (flatPositionLocked || !isPicking()) return;
    if (isRideConstructionOpen() || trackNativeWindow()) return;
    if (ui.tool && ui.tool.id === TOOL_ID) ui.tool.cancel();
    var forRide = state.phase === "pick" || state.phase === "marked";
    ui.activateTool({
        id: TOOL_ID,
        cursor: forRide ? "cross_hair" : "entrance_down",
        filter: ["terrain", "footpath", "water"],
        onDown: safely(function (e) {
            if (!e.mapCoords || state.busy) return;
            if (flatPositionLocked || touchPointInWindow(e.screenCoords, getWindow())) {
                if (DEBUG_MODE) flatPositionLog.ignored= Math.floor(e.mapCoords.x / 32) + ", " + Math.floor(e.mapCoords.y / 32);
                return;
            }
            var x = Math.floor(e.mapCoords.x / 32), y = Math.floor(e.mapCoords.y / 32);
            if (forRide) {
                markAt(x, y);
            } else {
                markEntrance(e.mapCoords);
            }
        }),
        onFinish: function () {
            if (!isPicking() || flatPositionLocked) return;
            var epoch=parkEpoch;
            context.setTimeout(function () {
                if (epoch===parkEpoch && !flatPositionLocked && isPicking() && getWindow() && ui.tool === null && !isRideConstructionOpen() && !trackNativeWindow()) pickLocation();
            }, 200);
        }
    });
}

function touchPointInWindow(point, w) {
    return !!(point && w && point.x >= w.x && point.x < w.x + w.width && point.y >= w.y && point.y < w.y + w.height);
}
function flatCanLock() {
    if (state.phase === "marked") return !!state.ghost && !state.error;
    if (state.phase === "entrance" || state.phase === "exit") return !!state.entrance && !!state.entranceGhost;
    return false;
}
function flatMove() {
    if (state.busy || !isPicking()) return;
    if (flatPositionLocked) {
        flatPositionLocked = false;
        flatLockedGhost = flatLockedEntrance = null;
        state.message = "";
        positionClearMarker();
        refresh();
        pickLocation();
        return;
    }
    if (!flatCanLock()) return;
    // Commit only the last successful ghost. Cancel our own input tool so
    // later presses on the panel cannot become a fresh map selection.
    flatLockedGhost = state.ghost ? trackClone(state.ghost) : null;
    flatLockedEntrance = state.entrance ? trackClone(state.entrance) : null;
    flatPositionLocked = true;
    state.message = "";
    var g = flatLockedGhost || flatLockedEntrance;
    if (DEBUG_MODE) flatPositionLog.accepted= g.x + ", " + g.y + (flatLockedGhost ? " (z " + g.z + ")" : " (entrance/exit)");
    cancelOwnTool();
    if (flatLockedGhost) positionCapture("flat",[trackArgs(state.mark,flatLockedGhost.z,GHOST_FLAG)],state.mark.ride);
    refresh();
}

function changeHeight(delta) {
    if (state.phase !== "marked" || state.busy || flatPositionLocked) return;
    state.offset += delta;
    updateGhost();
}

function rotateMark() {
    if (state.phase !== "marked" || state.busy || flatPositionLocked) return;
    state.mark.direction = (state.mark.direction + 1) % 4;
    state.base = baseHeight(state.mark);
    updateGhost();
}

function placeRide() {
    var mark = Object.assign({}, state.mark), z = currentZ();
    // Use the successful ghost's exact anchor, height and rotation, never recalculate at confirmation.
    if (!flatPositionLocked || !flatLockedGhost) return;
    mark.x=flatLockedGhost.x; mark.y=flatLockedGhost.y; mark.direction=flatLockedGhost.direction; z=flatLockedGhost.z;
    var check=positionCheck.flat;
    positionClearMarker();
    flatPositionLocked = true;
    if (DEBUG_MODE) flatPositionLog.built= mark.x + ", " + mark.y + " (z " + z + ")";
    state.busy = true;
    refresh();
    clearGhosts(inPark(function () {
        expectedPlace = { x: mark.x * 32, y: mark.y * 32 };
        placeTrack(mark, z, 0, inPark(function (r) {
            expectedPlace = null;
            state.busy = false;
            if (!r || r.error) {
                ui.showError(t("placeFailed"), errorText(r));
                flatPositionLocked = false;
                flatLockedGhost = flatLockedEntrance = null;
                updateGhost();
                pickLocation();
                return;
            }
            positionVerify(check,mark.ride);
            state.placedZ = z;
            if (mark.manualStation) {
                // The ride is unfinished. Do not start entrance placement or open it.
                if (DEBUG_MODE) stationLog= "Station built at " + mark.x + ", " + mark.y + ". Reopen ride construction to continue.";
                state.phase = "done";
                reset();
                var stationPanel = getWindow(); if (stationPanel) stationPanel.close();
                return;
            }
            if (!needsEntrances(mark.ride)) {
                context.executeAction("ridesetstatus", { ride: mark.ride, status: 1 });
                state.phase = "done";
                reset(t("placedOpen", money(r.cost)));
                return;
            }
            startEntrance("entrance");
        }));
    }));
}

function startEntrance(phase) {
    flatPositionLocked = false;
    flatLockedGhost = flatLockedEntrance = null;
    state.phase = phase;
    state.entrance = null;
    state.message = "";
    refresh();
    pickLocation();
}

function markEntrance(mapCoords) {
    var spot = entranceSpot(mapCoords, footprint(state.mark), state.placedZ, ui.mainViewport.rotation);
    if (!spot) {
        state.message = t("mustTouch");
        refresh();
        return;
    }
    state.message = "";
    state.busy = true;
    var isExit = state.phase === "exit", ride = state.mark.ride;
    state.entrance = null;
    clearGhosts(inPark(function () {
        context.executeAction("rideentranceexitplace", entranceArgs(spot, ride, isExit, GHOST_FLAG), inPark(function (r) {
            state.busy = false;
            if (!r || r.error) {
                state.message = errorText(r);
                refresh();
                return;
            }
            state.entrance = spot;
            // Entrance and exit previews also require explicit Lock.
            state.entranceGhost = { x: spot.x, y: spot.y, ride: ride, isExit: isExit };
            refresh();
        }));
    }));
}

function placeEntrance() {
    if (!flatPositionLocked || !flatLockedEntrance) return;
    var spot = Object.assign({}, flatLockedEntrance), isExit = state.phase === "exit", ride = state.mark.ride;
    flatPositionLocked = true;
    if (DEBUG_MODE) flatPositionLog.built= spot.x + ", " + spot.y + " (entrance/exit)";
    state.busy = true;
    refresh();
    clearGhosts(inPark(function () {
        context.executeAction("rideentranceexitplace", entranceArgs(spot, ride, isExit, 0), inPark(function (r) {
            state.busy = false;
            if (!r || r.error) {
                ui.showError(isExit ? t("exitFailed") : t("entranceFailed"), errorText(r));
                startEntrance(state.phase);
                return;
            }
            if (isExit) {
                reset(t("doneEntrances"));
            } else {
                startEntrance("exit");
            }
        }));
    }));
}

function onPlace() {
    if (state.busy || !flatPositionLocked) return;
    if (state.phase === "marked") placeRide();
    else if (state.phase === "entrance" || state.phase === "exit") placeEntrance();
}

function onCancel() {
    if (state.busy) return;
    if (state.phase === "entrance") {
        state.busy=true; refresh();
        cancelOwnTool();
        clearGhosts(inPark(function(){state.busy=false;startEntrance("exit");}));
        return;
    }
    reset();
}

function openWindow() {
    var existing = getWindow();
    if (existing) {
        existing.bringToFront();
        refresh();
        return;
    }
    var y = 18, half = (WIDTH - 16) / 2;
    ui.openWindow({
        classification: WINDOW_CLASS,
        title: t("title") + " " + MOD_VERSION,
        x: ui.width - WIDTH - 10,
        y: 40,
        width: WIDTH,
        height: y + 176,
        widgets: [
            { type: "label", name: "status", x: 6, y: y, width: WIDTH - 12, height: 12, text: "" },
            { type: "groupbox", x: 4, y: y + 16, width: WIDTH - 8, height: 44, text: t("height") },
            { type: "button", name: "lower", x: 12, y: y + 30, width: 50, height: 24, text: "-", onClick: safely(function () { changeHeight(-1); }) },
            { type: "label", name: "height", x: 66, y: y + 36, width: WIDTH - 132, height: 12, text: "", textAlign: "centred" },
            { type: "button", name: "raise", x: WIDTH - 62, y: y + 30, width: 50, height: 24, text: "+", onClick: safely(function () { changeHeight(1); }) },
            { type: "button", name: "rotate", x: 6, y: y + 66, width: half, height: 24, text: t("rotate"), onClick: safely(rotateMark) },
            { type: "button", name: "move", x: WIDTH / 2 + 2, y: y + 66, width: half, height: 24, text: "Lock", onClick: safely(flatMove) },
            { type: "label", name: "cost", x: 8, y: y + 96, width: WIDTH - 16, height: 12, text: "" },
            { type: "button", name: "place", x: 6, y: y + 112, width: half, height: 24, text: t("place"), onClick: safely(onPlace) },
            { type: "button", name: "cancel", x: WIDTH / 2 + 2, y: y + 112, width: half, height: 24, text: t("cancel"), onClick: safely(onCancel) },
            {
                type: "checkbox", name: "enabled", x: 6, y: y + 142, width: WIDTH - 12, height: 14,
                text: t("confirm"), isChecked: enabled(),
                onChange: function (checked) { context.sharedStorage.set(ENABLED_KEY, checked); }
            }
        ],
        onClose: safely(function () {
            if (state.busy) {
                // A close during an action must not demolish the ride mid-build.
                var epoch=parkEpoch;
                context.setTimeout(function reopen(){if(epoch!==parkEpoch || !isPicking()) return; if(state.busy) context.setTimeout(reopen,100); else openWindow();},100);
                return;
            }
            reset();
        })
    });
    refresh();
}
// Touch Scroll module: enabled by default, independent of ride placement.
var TOUCH_SCROLL_ID = "openrct2-touch-scroll";
// Remember the player's preference independently of the currently active tool.
// Native construction tools temporarily replace our camera tool.
var touchScrollWanted = true;
var touchScrollIdlePolls = 0;
var touchScrollLast = null;
var touchScrollZoom = null;
var touchScrollBlocked = false;
var touchScrollRemainder = { x: 0, y: 0 };
// A native viewport click cannot be replayed via the public scripting API.
// A short tap on a real ride temporarily yields the camera tool for a second tap.
var touchTap = null;
var touchNativeUntil = 0;
var touchRideTapEnabled = true;
function touchRideHit(e) {
    if (!e) return null;
    if (typeof e.entityId === "number") {
        var entity = map.getEntity(e.entityId);
        if (entity && (entity.type === "guest" || entity.type === "staff")) return entity.type + ":" + e.entityId;
        if (entity && entity.type === "car" && typeof entity.ride === "number" && map.getRide(entity.ride)) return "ride:" + entity.ride;
    }
    if (e.mapCoords && typeof e.tileElementIndex === "number") {
        var x = Math.floor(e.mapCoords.x / 32), y = Math.floor(e.mapCoords.y / 32);
        if (x < 0 || y < 0 || x >= map.size.x || y >= map.size.y) return null;
        var el = map.getTile(x, y).elements[e.tileElementIndex];
        if (el && !el.isGhost && (el.type === "track" || el.type === "entrance") &&
            typeof el.ride === "number" && map.getRide(el.ride)) return "ride:" + el.ride;
    }
    return null;
}
function touchTapTravel(e) {
    if (!touchTap || !e.screenCoords) return;
    var dx = e.screenCoords.x - touchTap.x, dy = e.screenCoords.y - touchTap.y;
    if (dx * dx + dy * dy > 16) touchTap.moved = true;
}
function touchScrollUp(e) {
    touchTapTravel(e);
    var vp = ui.mainViewport;
    var tap = touchTap;
    var shouldYield = touchRideTapEnabled && tap && !tap.moved && !touchScrollBlocked && vp &&
        vp.zoom === touchScrollZoom && Date.now() - tap.at <= 450 &&
        (touchRideHit(e) === tap.ride || (/^(guest|staff):/.test(tap.ride) && touchRideHit(e) === null));
    touchScrollEnd();
    if (!shouldYield) return;
    // Defer cancellation until the native mouse-up handler has returned.
    context.setTimeout(function () {
        if (!touchRideTapEnabled || !touchScrollWanted || !ui.tool || ui.tool.id !== TOUCH_SCROLL_ID) return;
        touchNativeUntil = Date.now() + 1800;
        touchScrollIdlePolls = 0;
        ui.tool.cancel();
    }, 0);
}
function toggleTouchRideTap() {
    touchRideTapEnabled = !touchRideTapEnabled;
    touchNativeUntil = 0;
    touchTap = null;
}
function touchScrollEnd() {
    touchTap = null;
    touchScrollLast = null;
    touchScrollZoom = null;
    touchScrollBlocked = false;
    touchScrollRemainder = { x: 0, y: 0 };
}
function touchScrollDown(e) {
    touchScrollEnd();
    var viewport = ui.mainViewport;
    if (e.screenCoords && viewport) {
        touchScrollLast = { x: e.screenCoords.x, y: e.screenCoords.y };
        touchScrollZoom = viewport.zoom;
        if (touchRideTapEnabled) {
            var rideId = touchRideHit(e);
            if (rideId !== null) touchTap = { ride: rideId, x: e.screenCoords.x, y: e.screenCoords.y, at: Date.now(), moved: false };
        }
    }
}
function touchScrollMove(e) {
    if (!e.isDown || !e.screenCoords || !touchScrollLast || touchScrollBlocked) return;
    touchTapTravel(e);
    var viewport = ui.mainViewport;
    if (!viewport) return;
    // Native pinch-to-zoom has priority. Never pan again in a drag
    // whose zoom level changed; a new press starts a fresh drag.
    if (viewport.zoom !== touchScrollZoom) {
        touchScrollBlocked = true;
        touchScrollRemainder = { x: 0, y: 0 };
        return;
    }
    var deltaX = touchScrollLast.x - e.screenCoords.x;
    var deltaY = touchScrollLast.y - e.screenCoords.y;
    touchScrollLast = { x: e.screenCoords.x, y: e.screenCoords.y };
    // The engine exposes one cursor, not individual fingers. Discard
    // unusually large cursor jumps (e.g. when another finger takes over).
    // This is a heuristic, not true multitouch detection.
    var jumpLimit = Math.max(96, Math.min(ui.width, ui.height) * 0.25);
    if (deltaX * deltaX + deltaY * deltaY > jumpLimit * jumpLimit) {
        touchScrollRemainder = { x: 0, y: 0 };
        return;
    }
    var scale = Math.pow(2, viewport.zoom);
    var dx = deltaX * scale + touchScrollRemainder.x;
    var dy = deltaY * scale + touchScrollRemainder.y;
    var ix = Math.trunc(dx), iy = Math.trunc(dy);
    touchScrollRemainder = { x: dx - ix, y: dy - iy };
    if (ix) viewport.left = viewport.left + ix;
    if (iy) viewport.top = viewport.top + iy;
}
function touchScrollCanResume() {
    return Date.now() >= touchNativeUntil && !ui.tool && !!ui.mainViewport && !trackJob && !trackNativeWindow() &&
        !isRideConstructionOpen() && !pendingCapture && !stationPending && !state.busy && !isPicking();
}
function activateTouchScroll() {
    touchScrollIdlePolls = 0;
    if (!touchScrollWanted || !touchScrollCanResume()) return;
    touchScrollEnd();
    ui.activateTool({
        id: TOUCH_SCROLL_ID,
        cursor: "hand_open",
        filter: ["ride", "entity", "terrain", "water", "footpath", "scenery", "large_scenery", "wall"],
        onDown: safely(touchScrollDown),
        onMove: safely(touchScrollMove),
        onUp: safely(touchScrollUp),
        onFinish: touchScrollEnd
    });
}
function touchScrollPoll() {
    // Never steal another tool, including one that is still being set up.
    if (!touchScrollWanted || !touchScrollCanResume()) {
        touchScrollIdlePolls = 0;
        return;
    }
    // Wait for two consecutive idle polls to let native tools settle.
    if (++touchScrollIdlePolls >= 2) activateTouchScroll();
}
function toggleTouchScroll() {
    touchScrollWanted = !touchScrollWanted;
    touchNativeUntil = 0;
    touchScrollIdlePolls = 0;
    if (!touchScrollWanted) {
        if (ui.tool && ui.tool.id === TOUCH_SCROLL_ID) ui.tool.cancel();
        touchScrollEnd();
        return;
    }
    activateTouchScroll();
}

// Touch Track Designs: capture the engine's actual nested ghost actions,
// then build the selected snapshot with ordinary paid actions on Place.
var TRACK_CONFIRM_WINDOW = "openrct2-touch-track-confirm";
var TRACK_CONFIRM_KEY = "openrct2-touch.track-confirm";
var TRACK_DESIGN_CLASS = 34;
var trackCandidate = null, trackSelected = null, trackDraft = null, trackSnapshot = null, trackJob = null;
var trackPositionLocked = false;
var trackLockedSnapshot = null;
// Ignore native placement requests originating underneath our confirmation UI.
// A timer is not an input boundary: the user can hold a button indefinitely.
var trackPositionLog = { accepted: "-", ignored: "-", built: "-", live:"-", ignoredCount: 0 };
var trackUpdatePending = false, trackGeneration = 0;
var trackObserved = { creates: 0, pieces: 0, designs: 0 };
var trackSceneryActions = { smallsceneryplace: true, largesceneryplace: true, wallplace: true, footpathlayoutplace: true, footpathplace: true };
var trackSettingsActions = { ridesetvehicle: true, ridesetsetting: true, ridesetname: true };
function trackConfirmEnabled() { return context.sharedStorage.get(TRACK_CONFIRM_KEY, true); }
function trackNativeWindow() {
    for (var i = ui.windows - 1; i >= 0; i--) {
        var w = ui.getWindow(i);
        if (w && w.classification === TRACK_DESIGN_CLASS) return w;
    }
    return null;
}
function trackWindowKey(w) { return String(w.number) + ":" + String(w.title); }
function trackSignature(a, w) {
    if (!a || !w || ![a.x,a.y,a.z,a.direction].every(function(n){return typeof n === "number" && isFinite(n);})) return null;
    return [trackWindowKey(w), a.x, a.y, a.direction].join("|");
}
function trackClone(v) { return JSON.parse(JSON.stringify(v)); }
function trackClosePanel() { var w = ui.getWindow(TRACK_CONFIRM_WINDOW); if (w) w.close(); }
function trackReset() {
    positionClearMarker();
    trackPositionLocked = false;
    trackLockedSnapshot = null;
    trackGeneration++;
    trackCandidate = trackSelected = trackDraft = trackSnapshot = null;
    trackUpdatePending = false;
    trackClosePanel();
}
function trackError(s) { ui.showError("Touch - Track design", s); }
function trackRefreshPanel() {
    if (!trackCandidate) return;
    var w = ui.getWindow(TRACK_CONFIRM_WINDOW);
    if (!w) {
        var width = Math.min(290, ui.width - 12);
        var buttonWidth = Math.floor((width-24)/3);
        w = ui.openWindow({
            classification: TRACK_CONFIRM_WINDOW, title: "Touch - Track " + MOD_VERSION,
            x: Math.max(0, ui.width-width-6), y: Math.max(32,ui.height-125), width:width,height:94,
            widgets: [
                {type:"label",name:"status",x:6,y:18,width:width-12,height:12,text:""},
                {type:"label",name:"details",x:6,y:32,width:width-12,height:12,text:""},
                {type:"button",name:"confirm",x:6,y:50,width:buttonWidth,height:32,text:"Place",onClick:safely(trackBuild)},
                {type:"button",name:"move",x:buttonWidth+12,y:50,width:buttonWidth,height:32,text:"Lock",onClick:safely(trackMove)},
                {type:"button",name:"cancel",x:2*buttonWidth+18,y:50,width:width-2*buttonWidth-24,height:32,text:"Cancel",onClick:safely(function(){
                    var n=trackNativeWindow(); trackReset(); if(n) n.close();
                })}
            ],
            onClose:function(){trackPositionLocked=false;trackLockedSnapshot=null;trackCandidate=trackSelected=null;}
        });
    }
    if (!w) return;
    var s = trackSelected && trackSelected.snapshot;
    var selectable = !!(s && !s.unsupported && s.pieces && !trackJob);
    var ready = selectable && trackPositionLocked && !!trackLockedSnapshot;
    w.findWidget("status").text = ready ? "Locked: Place or Unlock." : s && s.unsupported ? "Design not supported yet." : selectable ? "Choose position, then Lock." : "Tap a valid position in the park.";
    w.findWidget("details").text = s ? "Tile " + (s.anchor.x/32) + ", " + (s.anchor.y/32) + " | " + s.pieces + " track pieces" : "Captured: " + trackObserved.pieces + " pieces";
    w.findWidget("confirm").isDisabled = !ready;
    w.findWidget("move").isDisabled = !selectable;
    w.findWidget("move").text = trackPositionLocked ? "Unlock" : "Lock";
}
function trackSchedulePanel() {
    if (trackUpdatePending) return;
    trackUpdatePending = true;
    var generation = trackGeneration;
    context.setTimeout(safely(function(){
        if (generation !== trackGeneration) return;
        trackUpdatePending=false;
        var w=trackNativeWindow();
        if(trackCandidate && w && trackCandidate.window===trackWindowKey(w)) trackRefreshPanel();
        else if (!trackJob) trackReset();
    }),0);
}
// The main viewport covers the game screen. Convert tile corners from map
// units to screen pixels using the current camera and terrain/water height.
function trackTileScreenBounds(a) {
    var v = ui.mainViewport;
    if (!v || ![v.left,v.top,v.zoom,v.rotation].every(function(n){return typeof n === "number" && isFinite(n);})) return null;
    var scale = Math.pow(2, v.zoom);
    var tx = Math.floor(a.x/32), ty = Math.floor(a.y/32);
    var surface = surfaceOf(tx,ty);
    if (!surface) return null;
    // Use the surface, not the design Z: high coasters may start above the
    // ground the user actually tapped. Include sloped tile and water bounds.
    var lo = surface.baseZ;
    var hi = Math.max(lo + (surface.slope ? 32 : 0), surface.waterHeight || 0);
    var bounds = {left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
    [0,32].forEach(function(dx){ [0,32].forEach(function(dy){
        var r = rotate(tx*32+dx,ty*32+dy,v.rotation);
        var sx = (r.y-r.x-v.left)/scale;
        [lo,hi].forEach(function(z){
            var sy = (Math.floor((r.x+r.y)/2)-z-v.top)/scale;
            bounds.left=Math.min(bounds.left,sx);bounds.right=Math.max(bounds.right,sx);
            bounds.top=Math.min(bounds.top,sy);bounds.bottom=Math.max(bounds.bottom,sy);
        });
    }); });
    return bounds;
}
function trackPositionLabel(a) {
    return a ? (a.x/32)+", "+(a.y/32)+" (z "+a.z+", dir "+a.direction+")" : "-";
}
function trackUnderPanel(a) {
    var panel=ui.getWindow(TRACK_CONFIRM_WINDOW);
    if (!panel) return false;
    var b=trackTileScreenBounds(a);
    if (!b) return true; // fail closed: do not replace a confirmed position blindly
    var margin=6;
    return b.right>=panel.x-margin && b.left<=panel.x+panel.width+margin &&
        b.bottom>=panel.y-margin && b.top<=panel.y+panel.height+margin;
}
function trackMove() {
    if (trackJob) return;
    if (trackPositionLocked) {
        positionClearMarker();
        trackPositionLocked=false;
        trackLockedSnapshot=null;
        trackSelected=null;
        // Await a fresh park tap / successful native ghost, not a stale lock.
        trackSnapshot=null;
        if(trackCandidate) trackCandidate={signature:null,window:trackCandidate.window,snapshot:null};
        trackRefreshPanel();
        return;
    }
    var w=trackNativeWindow(), candidate=trackSelected;
    if(!w || !candidate || candidate.window!==trackWindowKey(w) || !candidate.snapshot || candidate.snapshot.unsupported || !candidate.snapshot.pieces) return;
    // Only the explicit Lock button commits a deep copy. Ghost callbacks
    // must never replace it, regardless of distance, Z or rotation.
    trackLockedSnapshot=trackClone(candidate.snapshot);
    trackPositionLocked=true;
    if (DEBUG_MODE) trackPositionLog.accepted=trackPositionLabel(trackLockedSnapshot.anchor);
    if (DEBUG_MODE) {
        positionCheck.track=trackLockedSnapshot.positionCheck || null;
        if(positionCheck.track) positionShow(positionCheck.track.ghost);
    }
    trackRefreshPanel();
}
function trackSelect(candidate) {
    if (!candidate || trackCandidate!==candidate || trackJob || trackPositionLocked) return;
    if (candidate.snapshot && !candidate.snapshot.unsupported && candidate.snapshot.pieces) {
        trackSelected={signature:candidate.signature,window:candidate.window,snapshot:trackClone(candidate.snapshot)};
    } else {
        trackSelected=null;
    }
    trackSchedulePanel();
}
// Do not block native ghost queries. Native real construction stays blocked.
function trackQuery(e) {
    if(e.action!=="trackdesign" || !trackConfirmEnabled() || network.mode!=="none") return;
    var a=e.args||{};
    if(e.isClientOnly || (a.flags&GHOST_FLAG) || (a.flags&32)) return;
    var w=trackNativeWindow();
    if(!w || (e.result&&e.result.error)) return;
    var sig=trackSignature(a,w);
    e.result={error:2,errorTitle:"Touch - Preview",errorMessage:"Select a position, then press Place in Touch - Track design."};
    if(!sig || trackJob) return;
    // The engine must never turn a touch on Place into a new park selection.
    // Do this before changing either the candidate or the selected snapshot.
    if (trackPositionLocked || trackUnderPanel(a)) {
        if (DEBUG_MODE) trackPositionLog.ignored=trackPositionLabel(a);
        if (DEBUG_MODE) trackPositionLog.ignoredCount++;
        return;
    }
    // Height probes may differ. The successful ghost's exact Z is retained.
    var snap=trackSnapshot && trackSnapshot.signature===sig ? trackSnapshot : null;
    if(!snap && trackCandidate && trackCandidate.signature===sig) snap=trackCandidate.snapshot;
    // Repeated native height probes belong to the same selection.
    if (trackCandidate && trackCandidate.signature===sig && trackCandidate.snapshot===snap) return;
    trackCandidate={signature:sig,window:trackWindowKey(w),snapshot:snap};
    trackSelect(trackCandidate);
    trackSchedulePanel();
}
function trackExecuted(e) {
    if(!trackConfirmEnabled() || network.mode!=="none" || trackJob || !e.args || !e.result || e.result.error) return;
    var w=trackNativeWindow(); if(!w) return;
    var a=e.args, action=e.action, ghost=!!(a.flags&GHOST_FLAG), key=trackWindowKey(w);
    // A native TrackDesign query creates and then demolishes a temporary ride.
    // Its draft is discarded. Only the successful outer ghost execute commits.
    if(action==="ridecreate" && ghost && typeof e.result.ride==="number") {
        if (DEBUG_MODE) trackObserved.creates++;
        trackDraft={window:key,id:e.result.ride,create:trackClone(a),pieces:0,track:[],entrances:[],settings:[],scenery:[],unsupported:false};
        return;
    }
    if(action==="ridedemolish" && trackDraft && a.ride===trackDraft.id) {trackDraft=null;return;}
    if(action==="trackdesign") {
        if(!ghost) {if(!e.isClientOnly && !(a.flags&32)) trackReset(); return;}
        if (DEBUG_MODE) trackObserved.designs++;
        var d=trackDraft; trackDraft=null;
        var sig=trackSignature(a,w);
        if(!d || d.window!==key || !sig || !d.pieces) return;
        var r=map.getRide(d.id); if(!r) return;
        d.signature=sig; d.anchor=trackClone(a); d.cost=e.result.cost;
        // These are copied values, not handles to a ride the engine will remove.
        try {
            d.appearance={colourSchemes:trackClone(r.colourSchemes),vehicleColours:trackClone(r.vehicleColours),stationStyle:r.stationStyle};
            if(r.object && typeof r.object.index==="number") d.create.rideObject=r.object.index;
            if(typeof r.stationStyle==="number") d.create.entranceObject=r.stationStyle;
        } catch(err) { d.appearance=null; }
        if (DEBUG_MODE) try {
            var scan=positionTiles(d.track.map(function(c){return c.args;}));
            d.positionCheck={scan:scan,ghost:positionRead(scan,d.id,true),actual:null};
        } catch(err) { d.positionCheck=null; }
        if (DEBUG_MODE) trackPositionLog.live=trackPositionLabel(d.anchor);
        trackSnapshot=d;
        // Native preview can keep updating, but a locked build is immutable.
        if (trackPositionLocked) return;
        // Once the panel exists, follow the last successful native preview,
        // including final settling after a touch. Exclude positions under UI.
        if(trackCandidate && trackCandidate.window===key && !trackUnderPanel(d.anchor)) {
            trackCandidate={signature:sig,window:key,snapshot:d};
            trackSelect(trackCandidate);
        }
        return;
    }
    var draft=trackDraft;
    if(!draft || draft.window!==key) return;
    if(action==="trackplace" && ghost && a.ride===draft.id && a.isFromTrackDesign) {
        draft.track.push({action:action,args:trackClone(a)}); draft.pieces++; trackObserved.pieces++;
    } else if(action==="rideentranceexitplace" && ghost && a.ride===draft.id) {
        draft.entrances.push({action:action,args:trackClone(a)});
    } else if(trackSettingsActions[action] && a.ride===draft.id) {
        draft.settings.push({action:action,args:trackClone(a)});
    } else if(trackSceneryActions[action] && ghost) {
        draft.scenery.push({action:action,args:trackClone(a)});
    } else if(action==="mazeplacetrack" && ghost) {draft.unsupported=true;}
}
function trackPoll() {
    if(trackJob) return;
    var w=trackNativeWindow();
    if(!w || !trackConfirmEnabled() || network.mode!=="none") {
        if(trackCandidate||trackSelected||trackDraft||trackSnapshot) trackReset();
    } else if(trackCandidate && trackCandidate.window!==trackWindowKey(w)) trackReset();
    else if(trackSnapshot && trackSnapshot.window!==trackWindowKey(w)) trackSnapshot=null;
}
function trackRealArgs(call, snapshot, id) {
    var a=trackClone(call.args); a.flags=0;
    if(a.ride===snapshot.id) a.ride=id;
    return a;
}
function trackCall(job, action, args, done) {
    if(trackJob!==job) return;
    try {
        context.executeAction(action,args,function(r){
            if(trackJob!==job) return;
            if(!r) r={error:1,errorMessage:"No action result"};
            done(r);
        });
    } catch(err) {done({error:1,errorMessage:String(err&&err.message||err)});}
}
function trackFinish(job, message) {
    if(trackJob!==job) return;
    trackJob=null;
    if(message) trackError(message);
}
function trackRollback(job, reason) {
    if(trackJob!==job) return;
    if(job.id===null) {trackFinish(job,reason);return;}
    trackCall(job,"ridedemolish",{ride:job.id,modifyType:0,flags:0},function(r){
        trackFinish(job,reason+(r.error?". Rollback failed; check the new ride.":". Incomplete ride removed."));
    });
}
function trackRunList(job, list, index, mode, done) {
    if(trackJob!==job) return;
    if(index>=list.length) {done();return;}
    var c=list[index], a=trackRealArgs(c,job.snapshot,job.id);
    var newPath=mode==="scenery" && trackIsPathAction(c.action) && !trackHasPath(a);
    trackCall(job,c.action,a,function(r){
        if(r.error) {
            var reason=c.action+": "+(r.errorMessage||r.errorTitle||r.error);
            if(mode==="core") {trackRollback(job,reason);return;}
            job.warnings.push(reason);
            // Optional scenery may overlap existing objects. Skip only this
            // failed action and continue with every remaining decoration.
            if(mode==="scenery") job.scenerySkipped++;
        } else if(newPath && trackHasPath(a)) {
            job.newPaths.push(trackClone(a));
        }
        // Separate actions can be queued by OpenRCT2; wait for each callback.
        context.setTimeout(function(){trackRunList(job,list,index+1,mode,done);},0);
    });
}
// Post-build path pass: use the native ordinary path-update action so the
// engine reconnects edges and recalculates queue ride/station/banner metadata.
// Only successfully created design paths may be directly updated.
var trackPathLog = "No path check yet.";
function trackIsPathAction(action) {
    return action==="footpathlayoutplace" || action==="footpathplace";
}
function trackPathElements(x,y) {
    if(!isFinite(x)||!isFinite(y)||x<0||y<0||x>=map.size.x||y>=map.size.y) return [];
    return map.getTile(x,y).elements;
}
function trackPathAt(a) {
    var matches=trackPathElements(a.x/32,a.y/32).filter(function(e){
        return e.type==="footpath" && !e.isGhost && e.baseZ===a.z;
    });
    // Ambiguous stacked elements: leave them untouched.
    return matches.length===1 ? matches[0] : null;
}
function trackHasPath(a) {
    try {return trackPathElements(a.x/32,a.y/32).some(function(e){return e.type==="footpath" && !e.isGhost && e.baseZ===a.z;});}
    catch(err){return true;} // Fail closed on inspection errors.
}
function trackPathEdgeZ(p,d) {
    if(p.slopeDirection===null) return p.baseZ;
    if(p.slopeDirection===d) return p.baseZ+16;
    if(((p.slopeDirection+2)&3)===d) return p.baseZ;
    return null;
}
function trackPathConnections(a,p,id) {
    var count=0, entrance=false, linkedEntrance=false;
    for(var d=0;d<4;d++) {
        var z=trackPathEdgeZ(p,d);
        if(z===null) continue;
        var reverse=(d+2)&3, edge=!!(p.edges&(1<<d));
        var n=trackPathElements(a.x/32+DIRS[d][0],a.y/32+DIRS[d][1]);
        var door=n.some(function(e){return e.type==="entrance" && !e.isGhost && e.ride===id && e.direction===d && e.baseZ===z;});
        if(door) {entrance=true;if(edge) linkedEntrance=true;}
        if(edge && (door || n.some(function(e){return e.type==="footpath" && !e.isGhost && (e.edges&(1<<reverse)) && trackPathEdgeZ(e,reverse)===z;}))) count++;
    }
    return {count:count,entrance:entrance,linkedEntrance:linkedEntrance};
}
function trackPathUpdateArgs(a,p) {
    var legacy=p.object!==null && typeof p.object==="number";
    var object=legacy?p.object:p.surfaceObject;
    var rail=legacy?0:p.railingsObject;
    var slope=p.slopeDirection;
    if(typeof object!=="number"||typeof rail!=="number"||!(slope===null||[0,1,2,3].indexOf(slope)>=0)) return null;
    return {x:a.x,y:a.y,z:a.z,direction:255,object:object,railingsObject:rail,
        slopeType:slope===null?0:1,slopeDirection:slope===null?0:slope,
        constructFlags:(p.isQueue?1:0)|(legacy?2:0),flags:0};
}
function trackReconnectPaths(job,done) {
    var unique={}, paths=[], refreshed=0, preserved=0, failed=0;
    job.newPaths.forEach(function(a){var k=[a.x,a.y,a.z].join(":");if(!unique[k]) {unique[k]=true;paths.push(a);}});
    // Ordinary paths first, queues next, entrance-adjacent queue last so the
    // engine refreshes the chain after all other path connections are present.
    function order(a){try{var p=trackPathAt(a);return !p||!p.isQueue?0:trackPathConnections(a,p,job.id).entrance?2:1;}catch(err){return 0;}}
    paths.sort(function(a,b){return order(a)-order(b);});
    function step(i) {
        if(trackJob!==job) return;
        if(i>=paths.length) {
            if (DEBUG_MODE) {
                var queues=0, linked=0;
                paths.forEach(function(a){try{var p=trackPathAt(a);if(p&&p.isQueue){queues++;if(p.ride===job.id)linked++;}}catch(err){}});
                trackPathLog="Paths: "+paths.length+" | Refreshed: "+refreshed+" | Preserved: "+preserved+" | Failed: "+failed+" | Queues linked: "+linked+"/"+queues;
            }
            if(failed) job.warnings.push("Path reconnection failed for "+failed+" path(s).");
            done();return;
        }
        var a=paths[i], args;
        function next(){context.setTimeout(function(){step(i+1);},0);}
        function fail(){failed++;next();}
        try {
            var p=trackPathAt(a);
            if(!p) {fail();return;}
            var c=trackPathConnections(a,p,job.id);
            // Preserve a designed queue with two working links. At the new
            // ride's entrance refresh it if the ride association is missing.
            if(p.isQueue && c.count>=2 && (!c.entrance||(c.linkedEntrance&&p.ride===job.id))) {preserved++;next();return;}
            // Never update a queue already associated with another attraction.
            if(p.isQueue && p.ride!==null && p.ride!==undefined && p.ride!==job.id) {preserved++;next();return;}
            args=trackPathUpdateArgs(a,p);
            if(!args){fail();return;}
            // Updating the exact existing style should cost nothing. Never
            // create a replacement path or charge the player in this pass.
            context.queryAction("footpathplace",args,function(r){
                if(trackJob!==job)return;
                if(!r||r.error||r.cost!==0||!trackPathAt(a)){fail();return;}
                trackCall(job,"footpathplace",args,function(result){
                    if(result.error)failed++;else refreshed++;
                    next();
                });
            });
        } catch(err){fail();}
    }
    step(0);
}
function trackAppearanceCalls(snapshot) {
    var a=snapshot.appearance, calls=[];
    if(!a) return calls;
    function add(type,value,index){if(typeof value==="number") calls.push({action:"ridesetappearance",args:{ride:snapshot.id,type:type,value:value,index:index}});}
    (a.colourSchemes||[]).forEach(function(c,i){add(0,c.main,i);add(1,c.additional,i);add(2,c.supports,i);});
    // Native action supports per-train/car colours. Limit to meaningful colour
    // slots reported by the design; do not write arbitrary tile data.
    (a.vehicleColours||[]).forEach(function(c,i){if(i===0){add(3,c.body,i);add(4,c.trim,i);add(5,c.tertiary,i);}});
    return calls;
}
function trackBuild() {
    var w=trackNativeWindow(), candidate=trackSelected;
    if(trackJob || !trackPositionLocked || !candidate || !w || candidate.window!==trackWindowKey(w)) return;
    var s=trackLockedSnapshot;
    if(!s || s.unsupported || !s.pieces || network.mode!=="none" || !trackConfirmEnabled()) return;
    // No second tap; close the native tool so its ghost is removed before paid construction.
    var job={snapshot:trackClone(s),id:null,warnings:[],scenerySkipped:0,newPaths:[]}; trackJob=job;
    if (DEBUG_MODE) trackPositionLog.built=trackPositionLabel(job.snapshot.anchor);
    s=job.snapshot;
    trackReset();
    try {w.close();} catch(err){trackFinish(job,"Could not close the native preview.");return;}
    context.setTimeout(function(){
        if(trackJob!==job) return;
        if(trackNativeWindow()) {trackFinish(job,"Native preview still open; nothing built.");return;}
        var create=trackClone(s.create);create.flags=0;
        trackCall(job,"ridecreate",create,function(r){
            if(r.error || typeof r.ride!=="number") {trackFinish(job,"Could not create ride: "+(r.errorMessage||r.errorTitle||r.error||"missing ride ID"));return;}
            job.id=r.ride;
            trackRunList(job,s.track.concat(s.entrances),0,"core",function(){
                trackRunList(job,s.settings.concat(trackAppearanceCalls(s)),0,"settings",function(){
                    trackRunList(job,s.scenery,0,"scenery",function(){
                        trackReconnectPaths(job,function(){
                            positionVerify(positionCheck.track,job.id);
                            trackFinish(job,job.warnings.length?"Ride built. Scenery actions skipped: "+job.scenerySkipped+". First warning: "+job.warnings[0]:null);
                        });
                    });
                });
            });
        });
    },0);
}
function toggleTrackConfirm(quiet) {
    if(trackJob){trackError("Construction is in progress.");return;}
    var value=!trackConfirmEnabled();context.sharedStorage.set(TRACK_CONFIRM_KEY,value);trackReset();
    if (!quiet) trackError(value?"Enabled (single player).":"Disabled - original building restored.");
}
function trackDiagnostics(){
    trackError("Track selected: "+trackPositionLog.accepted+" | Ignored: "+trackPositionLog.ignored+" ("+trackPositionLog.ignoredCount+") | Build: "+trackPositionLog.built+" | Ghost designs: "+trackObserved.designs+" | Flat selected: "+flatPositionLog.accepted+" | Ignored: "+flatPositionLog.ignored+" | Build: "+flatPositionLog.built);
}


// Manual first-station experiment. Do not veto native TrackPlaceAction: the native
// construction code may expect an internal StringId on failure, not a JS string.
// A deferred takeover is only attempted while the original ride is still empty.
var STATION_KEY = "openrct2-touch.station-preview";
var stationPending = null;
var stationEarly = null;
// Standard end-station ride types (internal RideTypeDescriptor indices).
// Leave special starts (maze, towers, mini golf, etc.) and unknown types to
// the existing native-preview observer. No guessing from translated names.
var EARLY_STATION_TYPES = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 15, 16, 17, 18, 19, 22, 23, 24, 44, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 72, 73, 74, 76, 79, 86, 87, 88, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102];
var stationLog = "Waiting for a new manual station preview.";
function stationEnabled() { return context.sharedStorage.get(STATION_KEY, true); }
function stationWindow(id) {
    for (var i=ui.windows-1;i>=0;i--) {
        var w=ui.getWindow(i);
        if(w && w.classification===RIDE_CONSTRUCTION_CLASS && w.number===id) return w;
    }
    return null;
}
function stationIsPiece(a) {
    return !!a && !a.isFromTrackDesign && [1,2,3].indexOf(a.trackType)>=0;
}
function stationHasRealTrack(p) {
    if(p.nativeBuilt) return true;
    var r=map.getRide(p.id); if(!r) return false;
    if (!r.stations) return true;
    for (var i=0;i<r.stations.length;i++) {
        var st=r.stations[i].start;
        if (!st) continue;
        var x=Math.floor(st.x/32), y=Math.floor(st.y/32);
        if(x<0 || y<0 || x>=map.size.x || y>=map.size.y) return true;
        if(map.getTile(x,y).elements.some(function(el){return el.type==="track" && el.ride===p.id && !el.isGhost;})) return true;
    }
    return positionRead(positionTiles([p.args]),p.id,false).length>0;
}
// Arm as soon as the engine creates the ride, without waiting for a park tap.
function stationEarlyCreate(e) {
    if (!e || e.action!=="ridecreate" || !e.args || !e.result || e.result.error ||
        (e.args.flags&GHOST_FLAG) || (e.args.flags&32) || e.isClientOnly ||
        !stationEnabled() || !enabled() || network.mode!=="none" || stationPending || pendingCapture ||
        state.busy || isPicking() || trackJob || trackNativeWindow()) return;
    var id=e.result.ride, type=e.args.rideType;
    if (typeof id!=="number" || EARLY_STATION_TYPES.indexOf(type)<0) return;
    var r=map.getRide(id);
    if (!r || r.classification!=="ride" || !r.object || !r.stations || !r.stations.length ||
        r.stations.some(function(st){return !!st.start;})) return;
    var token={id:id,type:type,epoch:parkEpoch,object:r.object.index,attempt:0};
    stationEarly=token;
    if (DEBUG_MODE) stationLog="New tracked ride "+id+" (type "+type+"); waiting for construction window before first tap.";
    context.setTimeout(safely(function(){stationEarlyPoll(token);}),0);
}
function stationEarlyPoll(token) {
    if (stationEarly!==token || token.epoch!==parkEpoch) return;
    if (!stationEnabled() || !enabled() || network.mode!=="none" || stationPending || pendingCapture ||
        state.busy || isPicking() || trackJob || trackNativeWindow()) {stationEarly=null;return;}
    var r=map.getRide(token.id);
    if (!r || !r.object || r.object.index!==token.object || !r.stations || !r.stations.length ||
        r.stations.some(function(st){return !!st.start;})) {
        stationEarly=null; if (DEBUG_MODE) stationLog="Early handover skipped: ride gone or station already present.";return;
    }
    if (!stationWindow(token.id)) {
        if (++token.attempt<20) context.setTimeout(safely(function(){stationEarlyPoll(token);}),25);
        else {stationEarly=null;if (DEBUG_MODE) stationLog="No matching construction window; native route retained.";}
        return;
    }
    // End station, zero default rotation/speed/colour; the user selects actual
    // location, height and direction in our existing placement tool.
    var a={ride:token.id,rideType:token.type,trackType:1,x:0,y:0,z:0,direction:0,
        colour:0,seatRotation:0,brakeSpeed:0,trackPlaceFlags:0,flags:GHOST_FLAG};
    var p={id:token.id,args:a,nativeBuilt:false,epoch:parkEpoch,early:true,template:{rideType:token.type,
        rideObject:token.object,stationStyle:r.stationStyle,track:r.colourSchemes[0]?trackClone(r.colourSchemes[0]):null,
        vehicle:r.vehicleColours[0]?trackClone(r.vehicleColours[0]):null}};
    stationEarly=null;stationPending=p;
    if (DEBUG_MODE) stationLog="Early station handover: ride "+p.id+", type "+token.type+"; no park tap needed.";
    stationTakeover(p);
}
function stationObserve(e, source) {
    if(e.action!=="trackplace" || !stationEnabled() || !enabled() || ownQuery || network.mode!=="none") return;
    var a=e.args;
    if(!stationIsPiece(a) || !(a.flags&GHOST_FLAG)) return;
    if (e.result && e.result.error) return;
    if (stationPending || pendingCapture || state.busy || isPicking() || trackJob || trackNativeWindow()) return;
    if (ownRides[a.ride] || handledRides[a.ride]) return;
    if (!stationWindow(a.ride)) {if (DEBUG_MODE) stationLog="Station "+a.ride+": no matching construction window ("+source+").";return;}
    var r=map.getRide(a.ride);
    if(!r || r.classification!=="ride" || !r.object || !r.stations || !r.stations.length ||
       ![a.x,a.y,a.z,a.direction].every(function(n){return typeof n==="number"&&isFinite(n);})) {if (DEBUG_MODE) stationLog="Station metadata incomplete ("+source+").";return;}
    var p={id:a.ride,args:trackClone(a),nativeBuilt:false,epoch:parkEpoch,template:{rideType:a.rideType,rideObject:r.object.index,
        stationStyle:r.stationStyle,track:r.colourSchemes[0] ? trackClone(r.colourSchemes[0]):null,
        vehicle:r.vehicleColours[0] ? trackClone(r.vehicleColours[0]):null}};
    if (stationHasRealTrack(p)) {if (DEBUG_MODE) stationLog="Ride already has real track; no takeover.";return;}
    stationPending=p;
    if (DEBUG_MODE) stationLog="Station "+a.trackType+" captured via "+source+"; ride type "+a.rideType+".";
    context.setTimeout(safely(function(){stationTakeover(p);}),0);
}
function stationObserveExecute(e) {
    if(e.action!=="trackplace" || !e.args || !e.result || e.result.error) return;
    if (stationEarly && e.args.ride===stationEarly.id && !(e.args.flags&GHOST_FLAG)) {
        stationEarly=null;if (DEBUG_MODE) stationLog="Native track built before early handover; kept intact.";
    }
    if(stationPending && e.args.ride===stationPending.id && !(e.args.flags&GHOST_FLAG)) stationPending.nativeBuilt=true;
    else if (e.args.flags&GHOST_FLAG) {
        if (stationPending && !stationPending.takingOver && e.args.ride===stationPending.id && stationIsPiece(e.args)) stationPending.args=trackClone(e.args);
        else stationObserve(e,"execute");
    } else if (stationEnabled() && stationIsPiece(e.args) && !ownRides[e.args.ride] && stationWindow(e.args.ride)) {
        if (DEBUG_MODE) stationLog="Native station built before preview handover (type "+e.args.rideType+").";
    }
}
function stationAbort(p,reason) {
    if(stationPending!==p) return;
    stationPending=null;
    if(p.takingOver) state.busy=false;
    if (DEBUG_MODE) stationLog=reason;
}
function stationTakeover(p) {
    if(stationPending!==p || p.epoch!==parkEpoch) return;
    var w=stationWindow(p.id);
    if(!stationEnabled() || !enabled() || !w || !map.getRide(p.id) || state.busy || isPicking() || pendingCapture || trackNativeWindow() || network.mode!=="none") {
        stationAbort(p,"Native session changed; no takeover."); return;
    }
    if(stationHasRealTrack(p)) {
        stationAbort(p,"Native click finished before takeover; left the existing station untouched."); return;
    }
    p.takingOver=true;
    state.busy=true;
    // Outside native GameAction hooks: closing an EMPTY native ride may demolish
    // it automatically. Never close an already constructed ride in this path.
    try {w.close();} catch(err) {stationAbort(p,"Native window could not be closed.");return;}
    context.setTimeout(safely(function(){stationAfterClose(p,0);}),100);
}
function stationAfterClose(p,attempt) {
    if(stationPending!==p) return;
    if(network.mode!=="none" || !stationEnabled() || !enabled() || isRideConstructionOpen() || trackNativeWindow()) {
        stationAbort(p,"Handover interrupted; no station created."); return;
    }
    // Wait until the native engine finishes removing its empty ride. Reuse an
    // original ride only if the engine has not demolished it: that case is not
    // assumed safe here, so fail without creating a duplicate.
    if(map.getRide(p.id)) {
        if(attempt<10) context.setTimeout(safely(function(){stationAfterClose(p,attempt+1);}),100);
        else stationAbort(p,"Native ride did not disappear; no duplicate created. Retry from the ride menu.");
        return;
    }
    var t=p.template;
    context.executeAction("ridecreate", {rideType:t.rideType,rideObject:t.rideObject,
        entranceObject:typeof t.stationStyle==="number" ? t.stationStyle:0,
        colour1:0,colour2:0,inspectionInterval:0},safely(function(r){
        if(stationPending!==p) return;
        stationPending=null; state.busy=false;
        if(!r || r.error || typeof r.ride!=="number" || !map.getRide(r.ride)) {
            if (DEBUG_MODE) stationLog="Station ride creation failed."; ui.showError("Touch - Station",r?errorText(r):"Station ride creation failed."); return;
        }
        var a=p.args;
        ownRides[r.ride]=true;
        copyColours(r.ride,t);
        uniqueRideName(r.ride);
        flatPositionLocked=false; flatLockedGhost=flatLockedEntrance=null;
        state.mark={x:a.x/32,y:a.y/32,ride:r.ride,direction:a.direction,trackType:a.trackType,rideType:a.rideType,
            colour:a.colour,seatRotation:a.seatRotation,manualStation:true,brakeSpeed:a.brakeSpeed,trackPlaceFlags:a.trackPlaceFlags};
        state.offset=0; state.ghost=null; state.entrance=null; state.entranceGhost=null;
        state.phase="pick"; state.message=""; state.error=null;
        openWindow();
        // Retain the successful native preview coordinates as the initial mark.
        // The normal placement tool can freely reposition it until Lock.
        if (!p.early) {
            state.phase="marked"; state.base=a.z;
            updateGhost();
        } else {
            state.base=0; state.cost=null; refresh();
        }
        pickLocation();
        if (DEBUG_MODE) stationLog=p.early?"Early station tool active BEFORE first park tap: choose position, Lock, Place.":"Station tool active: choose position, Lock, Place.";
    }));
}
function stationToggle(quiet) {
    if(stationPending && stationPending.takingOver) {ui.showError("Touch - Station","Please finish the current handover.");return;}
    var v=!stationEnabled(); context.sharedStorage.set(STATION_KEY,v);
    if(!v) stationEarly=null;
    if(!v && stationPending) stationAbort(stationPending,"Station preview disabled.");
    if (!quiet) ui.showError("Touch - Station",v?"Station preview enabled (experimental).":"Native station placement restored.");
}
function stationDiagnostics(){ui.showError("Touch Station Check",stationLog);}

// Prebuilt design-list touch preview (integrated from v0.4.3).
// Private input state and helpers; only the lifecycle/settings interface is exposed.
var prebuiltPreview = (function () {
    // Input experiment only. Does not issue game actions or replace the design list.
    var PREFIX = "touch-prebuilt-input-v04-";
    var NATIVE = 33, LIST_INDEX = 6, ROW_HEIGHT = 12, SCROLLBAR_WIDTH = 11;
    var KEY = "openrct2-touch.prebuilt-test-v03-enabled";
    var enabled = true, nativeKey = "", layoutKey = "", armed = -1;
    var layers = [], generation = 0, pending = false, deliberate = false;
    var taps = 0, failures = 0, opens = 0, last = "Waiting for design list", geometry = "";

    function closeLayers() {
        deliberate = true;
        try {
            for (var i = 0; i < 2; i++) {
                var w = ui.getWindow(PREFIX + i);
                if (w) w.close();
            }
        } finally { deliberate = false; layers = []; }
    }
    function reset() {
        generation++; pending = false; armed = -1; layoutKey = ""; nativeKey = "";
        closeLayers();
    }
    function findNative() {
        if (context.mode !== "normal") return null;
        for (var i = ui.windows - 1; i >= 0; i--) {
            var w = ui.getWindow(i);
            if (w && w.classification === NATIVE) return { window: w, index: i };
        }
        return null;
    }
    function titleDiff(w) {
        var frame = w.widgets[0];
        return frame && frame.type === "frame" ? Math.max(0, -frame.y) : 0;
    }
    // Match the native list's primary theme colour; keep the translucent
    // flag because the original text must remain visible through the layer.
    function inputColour(w) {
        var c = w.colours;
        return c && typeof c[0] === "number" ? (c[0] | 128) : 129;
    }
    function bounds(w) {
        var p = w.widgets[LIST_INDEX];
        if (!p || p.width < 120 || p.height < 50 || p.isVisible === false) return null;
        var rawTop = w.y + p.y + titleDiff(w) + 1;
        var rawX = w.x + p.x + 1;
        var rawRight = w.x + p.x + p.width - SCROLLBAR_WIDTH;
        var rawBottom = rawTop + p.height - 2;
        var x = Math.max(0, rawX), top = Math.max(0, rawTop);
        var right = Math.min(ui.width, rawRight), bottom = Math.min(ui.height, rawBottom);
        if (DEBUG_MODE) geometry= "Screen "+ui.width+"x"+ui.height+"; list "+rawX+","+rawTop+" to "+rawRight+","+rawBottom;
        if (right-x < 60 || bottom-top < 24) return null;
        return { x:x, y:top, width:right-x, height:bottom-top, rowOrigin:rawTop-top, colour:inputColour(w) };
    }
    function sameBounds(a, b) { return a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height && a.rowOrigin === b.rowOrigin && a.colour === b.colour; }
    function rectanglesOverlap(w,b) {
        return w.x < b.x+b.width && w.x+w.width > b.x && w.y < b.y+b.height && w.y+w.height+titleDiff(w)>b.y;
    }
    function isLayer(w) {
        return layers.some(function (l) { return w.classification === l.classification && w.number === l.number; });
    }
    function coveredByOther(native,b) {
        for (var i = native.index+1; i < ui.windows; i++) {
            var w = ui.getWindow(i);
            if (w && !w.isSticky && !isLayer(w) && rectanglesOverlap(w,b)) { if (DEBUG_MODE) last="Overlapping window class "+w.classification; return true; }
        }
        return false;
    }
    function layersAbove(native) {
        var seen = 0;
        for (var i = native.index+1; i < ui.windows; i++) {
            var w = ui.getWindow(i);
            if (w && isLayer(w)) seen++;
        }
        return seen === layers.length;
    }
    function capture(row, b, key) {
        if (!enabled || pending || layoutKey !== key) return;
        if (DEBUG_MODE) taps++; pending = true;
        var token = ++generation;
        context.setTimeout(function () {
            if (!enabled || token !== generation) return;
            pending = false;
            try {
                var n = findNative();
                if (!n || String(n.window.number) !== nativeKey || !sameBounds(bounds(n.window),b)) { reset(); return; }
                armed = row;
                closeLayers();
                // Leave only this visible row uncovered, so the real game's hover and
                // mouse-down can handle it. All other rows remain first-tap capture zones.
                buildLayers(b,key);
                if (DEBUG_MODE) last= "Visible row " + (row+1) + " released; tap same row again";
            } catch (e) { fail(e); }
        }, 0);
    }
    function openLayer(index, b, start, end, key) {
        if (end <= start) return;
        var h = end-start, widgets = [];
        for (var y = start; y < end;) {
            var row = Math.floor((y-b.rowOrigin)/ROW_HEIGHT);
            var rowEnd = Math.min(end,b.rowOrigin+(row+1)*ROW_HEIGHT);
            (function (row, localY, height) {
                widgets.push({ type: "button", name: "r"+row, x: 0, y: localY, width: b.width,
                    height: height, image: "empty", border: false, onClick: function () { capture(row,b,key); } });
            })(row, y-start, rowEnd-y);
            y = rowEnd;
        }
        var w = ui.openWindow({ classification: PREFIX+index, title: "", x:b.x, y:b.y+start,
            width:b.width, height:h, minWidth:b.width, maxWidth:b.width, minHeight:h, maxHeight:h, colours:[b.colour,b.colour,b.colour], widgets:widgets,
            onClose:function () { if (!deliberate) { layoutKey=""; armed=-1; generation++; pending=false; } }
        });
        if (!w) throw Error("Input window could not open");
        var all = w.widgets, diff = titleDiff(w);
        if (!all || all.length < 4+widgets.length) throw Error("Unexpected input window widgets");
        // All four default widgets, including the FRAME which caused the grey panel.
        for (var i=0;i<4;i++) all[i].isVisible=false;
        // The script coordinates exclude extra title bar height; align the hidden
        // input buttons and physical window with the actual native list instead.
        // Fixed-size custom windows include the enlarged title bar in their physical
        // height. Set exact dimensions by adjusting the fixed height limits, and
        // translate widget coordinates back to physical row positions.
        if (diff) {
            var logical = h-diff;
            if (logical < 1) { w.close(); throw Error("Input strip too short for enlarged UI"); }
            w.minHeight=logical; w.maxHeight=logical; w.height=logical;
            for(var j=0;j<widgets.length;j++) all[4+j].y=widgets[j].y-diff;
        }
        if(w.x!==b.x) w.x=b.x;
        if(w.y!==b.y+start) w.y=b.y+start;
        if(w.width!==b.width || w.height+diff!==h || w.x!==b.x || w.y!==b.y+start) {
            w.close(); throw Error("Input window geometry mismatch");
        }
        layers.push({classification:w.classification,number:w.number,index:index}); if (DEBUG_MODE) opens++;
    }
    function buildLayers(b,key) {
        if (armed < 0) openLayer(0,b,0,b.height,key);
        else {
            var top=Math.max(0,b.rowOrigin+armed*ROW_HEIGHT), bottom=Math.min(b.height,b.rowOrigin+(armed+1)*ROW_HEIGHT);
            openLayer(0,b,0,top,key);
            openLayer(1,b,bottom,b.height,key);
        }
    }
    function fail(e) {
        if (DEBUG_MODE) failures++; enabled=false;
        var message=String(e && e.message || e);
        if (DEBUG_MODE) last=message;
        try { reset(); } catch(ignore) {}
        ui.showError("Touch Prebuilt Preview", "Disabled: "+message);
    }
    function poll() {
        if (!enabled || pending) return;
        try {
            var n=findNative();
            if (!n) { if (nativeKey || layers.length) reset(); return; }
            var b=bounds(n.window);
            if (!b) { if (nativeKey || layers.length) reset(); if (DEBUG_MODE) last="List not visible or too small"; return; }
            var k=String(n.window.number), key=[k,b.x,b.y,b.width,b.height,b.rowOrigin,b.colour].join(":");
            if (coveredByOther(n,b)) { if (layers.length || nativeKey) reset(); return; }
            var missing=layers.some(function(l){ return !ui.getWindow(PREFIX+l.index); });
            // Native scrollbar / search / rotate / title interaction brings the native
            // window forward. Drop the old visible-row permission before re-arming.
            if (nativeKey!==k || layoutKey!==key || missing || !layers.length || !layersAbove(n)) {
                reset(); nativeKey=k; layoutKey=key; buildLayers(b,key); if (DEBUG_MODE) last="Tap a design to preview";
            }
        } catch(e) { fail(e); }
    }
    function toggle() {
        enabled=!enabled; reset(); context.sharedStorage.set(KEY,enabled); if(enabled) poll();
    }
    function diagnostics() {
        ui.showError("Touch Prebuilt Preview", "v"+MOD_VERSION+" | Enabled: "+enabled+"; layers: "+layers.length+"; opened: "+opens+"; taps: "+taps+"; errors: "+failures+"; "+last+"; "+geometry);
    }
    return {
        init: function(){ enabled=context.sharedStorage.get(KEY,true); },
        isEnabled: function(){ return enabled; },
        setEnabled: function(value){ if(value!==enabled) toggle(); },
        poll: poll,
        reset: reset,
        diagnostics: diagnostics,
        resetDiagnostics: function(){ taps=failures=opens=0; last="Waiting for design list"; geometry=""; }
    };
})();

function syncDebugMode() {
    var value = context.sharedStorage.get(DEBUG_KEY, false) === true;
    if (value !== DEBUG_MODE) {
        positionClearMarker();
        positionCheck = {flat:null, track:null};
        flatPositionLog = {accepted:"-",ignored:"-",built:"-"};
        trackPositionLog = {accepted:"-",ignored:"-",built:"-",live:"-",ignoredCount:0};
        trackObserved.creates = 0; trackObserved.designs = 0;
        flatLog = "Waiting for a new ride.";
        stationLog = "Waiting for a new manual station preview.";
        trackPathLog = "No path check yet.";
        // Clear only diagnostic metadata, not the locked placement itself.
        [trackDraft,trackSnapshot,trackLockedSnapshot,trackCandidate && trackCandidate.snapshot,trackSelected && trackSelected.snapshot,trackJob && trackJob.snapshot].forEach(function(s){if(s) delete s.positionCheck;});
        prebuiltPreview.resetDiagnostics();
        DEBUG_MODE = value;
    }
    refreshSettingsWindow();
}
function debugOnly(fn) {
    return safely(function(){syncDebugMode(); if(DEBUG_MODE) fn();});
}
function touchInfo() {
    ui.showError("OpenRCT2 Touch Mod", "Version " + MOD_VERSION + (DEBUG_MODE ? " | Shops: " + flatLog + " | Station: " + stationLog : ""));
}
function refreshSettingsWindow() {
    var w = ui.getWindow(SETTINGS_WINDOW);
    if (!w) return;
    if (settingsDebugLayout !== DEBUG_MODE) {
        // Recreate only this settings window; never touch construction windows.
        var pos = {x:w.x,y:w.y};
        w.close();
        createSettingsWindow(pos);
        return;
    }
    function check(name,value) {
        var widget = w.findWidget(name);
        if (widget.isChecked !== value) widget.isChecked = value;
    }
    check("scroll",touchScrollWanted);
    check("rideTap",touchRideTapEnabled);
    check("stationPreview",stationEnabled());
    check("trackConfirm",trackConfirmEnabled());
    check("rideConfirm",enabled());
    check("prebuiltPreview",prebuiltPreview.isEnabled());
    check("debugEnabled",DEBUG_MODE);
}
function createSettingsWindow(pos) {
    var width=280, height=DEBUG_MODE?272:174;
    settingsDebugLayout=DEBUG_MODE;
    function checkbox(name,y,label,value,fn) {
        return {type:"checkbox",name:name,x:8,y:y,width:width-16,height:15,text:label,isChecked:value,onChange:safely(function(checked){fn(checked);refreshSettingsWindow();})};
    }
    function button(name,y,label,fn) {
        return {type:"button",name:name,x:8,y:y,width:width-16,height:24,text:label,onClick:fn};
    }
    var widgets=[
        checkbox("scroll",18,"Touch Scroll",touchScrollWanted,function(c){if(c!==touchScrollWanted)toggleTouchScroll();}),
        checkbox("rideTap",34,"Touch Ride Tap",touchRideTapEnabled,function(c){if(c!==touchRideTapEnabled)toggleTouchRideTap();}),
        checkbox("stationPreview",50,"Touch Station Preview",stationEnabled(),function(c){if(c!==stationEnabled())stationToggle(true);}),
        checkbox("trackConfirm",66,"Touch Track Confirm",trackConfirmEnabled(),function(c){if(c!==trackConfirmEnabled())toggleTrackConfirm(true);}),
        checkbox("rideConfirm",82,"Ride placement confirmation",enabled(),function(c){context.sharedStorage.set(ENABLED_KEY,c===true);refresh();}),
        checkbox("prebuiltPreview",98,"Prebuilt Preview",prebuiltPreview.isEnabled(),function(c){prebuiltPreview.setEnabled(c);}),
        {type:"button",name:"placeRides",x:8,y:118,width:128,height:24,text:"Place rides",onClick:safely(function(){var w=ui.getWindow(SETTINGS_WINDOW);if(w)w.close();openWindow();})},
        {type:"button",name:"info",x:144,y:118,width:128,height:24,text:"Version info",onClick:safely(touchInfo)},
        checkbox("debugEnabled",150,"Enable debug mode",DEBUG_MODE,function(c){context.sharedStorage.set(DEBUG_KEY,c===true);syncDebugMode();})
    ];
    if(DEBUG_MODE) widgets=widgets.concat([
        {type:"button",name:"track",x:8,y:176,width:128,height:24,text:"Track Diagnostics",onClick:debugOnly(trackDiagnostics)},
        {type:"button",name:"position",x:144,y:176,width:128,height:24,text:"Position Check",onClick:debugOnly(positionDiagnostics)},
        {type:"button",name:"path",x:8,y:204,width:128,height:24,text:"Path Check",onClick:debugOnly(function(){trackError(trackPathLog);})},
        {type:"button",name:"station",x:144,y:204,width:128,height:24,text:"Station Check",onClick:debugOnly(stationDiagnostics)},
        button("prebuiltDiagnostics",232,"Prebuilt Diagnostics",debugOnly(prebuiltPreview.diagnostics))
    ]);
    var x=pos?pos.x:Math.floor((ui.width-width)/2),y=pos?pos.y:Math.floor((ui.height-height)/2);
    ui.openWindow({classification:SETTINGS_WINDOW,title:"Touch Mod v"+MOD_VERSION,width:width,height:height,
        x:Math.max(0,Math.min(x,ui.width-width)),y:Math.max(0,Math.min(y,ui.height-height)),widgets:widgets});
}
function openSettingsWindow() {
    syncDebugMode();
    var w=ui.getWindow(SETTINGS_WINDOW);
    if(w){w.bringToFront();return;}
    createSettingsWindow(null);
}

registerPlugin({
    name: "OpenRCT2 Touch Mod",
    version: MOD_VERSION,
    authors: ["Ezequiel", "OpenRCT2 Touch Mod contributors"],
    type: "local",
    licence: "MIT",
    targetApiVersion: 124,
    main: function () {
        if (typeof ui === "undefined") return;
        prebuiltPreview.init();
        syncDebugMode();
        ui.registerMenuItem("Touch Mod", safely(openSettingsWindow));
        context.subscribe("action.query", trackQuery);
        context.subscribe("action.execute", trackExecuted);
        context.setInterval(safely(function () { syncDebugMode(); trackPoll(); touchScrollPoll(); }), 150);
        context.setInterval(safely(prebuiltPreview.poll), 50);
        context.subscribe("action.query", safely(function(e){stationObserve(e,"query");}));
        context.subscribe("action.execute", safely(stationObserveExecute));
        context.subscribe("action.execute", safely(function(e){
            if(!e.args || !e.result || e.result.error || (e.args.flags&GHOST_FLAG)) return;
            if(e.action==="ridecreate" && typeof e.result.ride==="number") {
                delete ownRides[e.result.ride]; delete handledRides[e.result.ride];
                stationEarlyCreate(e);
            } else if(e.action==="ridedemolish" && typeof e.args.ride==="number") {
                delete ownRides[e.args.ride]; delete handledRides[e.args.ride];
                if(stationEarly && stationEarly.id===e.args.ride) stationEarly=null;
            }
        }));
        context.subscribe("action.query", safely(onActionQuery));
        context.subscribe("action.execute", safely(onActionExecute));
        context.subscribe("map.changed", function () {
            prebuiltPreview.reset();
            parkEpoch++; pendingCapture=null; ownRides={}; handledRides={}; expectedPlace=null;
            state.phase="idle"; state.mark=null; state.busy=false; state.entrance=null; state.message="";
            if (DEBUG_MODE) flatLog="Park changed.";
            if (stationPending && stationPending.takingOver) state.busy=false;
            stationPending=null; stationEarly=null; if (DEBUG_MODE) stationLog="Park changed.";
            trackJob = null;
            if (DEBUG_MODE) trackPathLog="No path check yet.";
            positionMarker=null; positionCheck={flat:null,track:null};
            // Preserve the player's choice across park changes.
            touchNativeUntil = 0;
            touchScrollIdlePolls = 0;
            trackReset();
            touchScrollEnd();
            if (ui.tool && ui.tool.id === TOUCH_SCROLL_ID) ui.tool.cancel();
            flatPositionLocked = false;
            flatLockedGhost = flatLockedEntrance = null;
            state.ghost = state.entranceGhost = null;
            ui.closeWindows(WINDOW_CLASS);
        });
    }
});
})();
