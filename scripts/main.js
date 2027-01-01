const originalFrags = new java.util.IdentityHashMap();

function safe(fn){
    try{ fn(); }catch(e){
        Log.err("[unit-editor] " + e + " line " + e.lineNumber);
        Vars.ui.showInfo("Unit Editor error (screenshot this):\n" + e + "\nline " + e.lineNumber);
    }
}

function current(){
    const u = Vars.player.unit();
    return (Vars.player.dead() || u == null) ? null : u;
}

function number(table, label, value, setter){
    table.add(label).left().padRight(10);
    table.field("" + value, text => {
        const n = parseFloat(text);
        if(!isNaN(n) && isFinite(n) && (n >= 0 || label.indexOf("env") == 0)) safe(() => setter(n));
    }).width(160);
    table.row();
}

function header(table, text){
    table.add("[accent]" + text).left().padTop(16).colspan(2);
    table.row();
}

function apply(){
    const u = current();
    if(u != null) u.setType(u.type);
}

// fields missing on this kind of unit are skipped
function fields(p, type, names){
    p.table(cons(t => {
        names.forEach(name => {
            const value = type[name];
            if(typeof value == "boolean"){
                t.check(name, value, on => safe(() => {
                    type[name] = on;
                    apply();
                    const u = current();
                    if(name == "flying" && u != null) u.elevation = on ? 1 : 0;
                })).left().colspan(2).row();
            }else if(typeof value == "number"){
                number(t, name, value, v => {
                    if(name == "legCount" || name == "legGroupSize") v = Math.max(1, Math.min(Math.floor(v), 24));
                    type[name] = v;
                    apply();
                    const u = current();
                    if(name == "health" && u != null){ u.health = v; }
                });
            }
        });
    })).left().row();
}

function toggles(p, title, content, set){
    header(p, title);
    p.table(cons(t => {
        content.each(cons(c => {
            if(c == StatusEffects.none) return;
            t.check(c.localizedName, set.contains(c), on => safe(() => {
                if(!on) set.remove(c);
                else if(!set.contains(c)) set.add(c);
            })).left().row();
        }));
    })).left().row();
}

function buildCore(p, type){
    fields(p, type, ["health", "armor", "range", "maxRange", "aimDst", "knockbackMultiplier",
        "targetAir", "targetGround", "targetable", "hittable"]);

    header(p, "Abilities");
    const add = (label, make) => p.button(label, run(() => safe(() => {
        type.abilities.add(make());
        apply();
        Vars.ui.showInfo("Added.");
    }))).size(260, 45).left().row();
    add("Add repair field", () => new RepairFieldAbility(10, 240, 60));
    add("Add force field", () => new ForceFieldAbility(60, 0.4, 400, 360));
    p.button("Remove all abilities", run(() => safe(() => { type.abilities.clear(); apply(); }))).size(260, 45).left().row();

    header(p, "Mounted weapons: " + type.weapons.size);
    let source = "";
    p.add("Unit to copy from (e.g. mace)").left().row();
    p.field("", text => source = text).width(220).left().row();
    p.button("Add its weapons", run(() => safe(() => {
        const other = Vars.content.units().find(x => x.name == source.trim().toLowerCase());
        if(other == null){ Vars.ui.showInfo("No unit with that name."); return; }
        type.weapons.addAll(other.weapons);
        apply();
        Vars.ui.showInfo("Weapons: " + type.weapons.size);
    }))).size(260, 45).left().row();
    p.button("Remove last weapon", run(() => safe(() => {
        if(type.weapons.size > 0) type.weapons.remove(type.weapons.size - 1);
        apply();
    }))).size(260, 45).left().row();

    toggles(p, "Immunities", Vars.content.statusEffects(), type.immunities);
}

function buildMovement(p, type){
    fields(p, type, ["speed", "accel", "drag", "rotateSpeed", "flying", "canBoost", "boostMultiplier",
        "riseSpeed", "descentSpeed", "hitSize", "physics", "canDrown", "omniMovement", "hovering",
        "envRequired", "envEnabled", "envDisabled"]);
}

function buildUtility(p, type){
    fields(p, type, ["buildSpeed", "buildRange", "rotateToBuilding", "mineTier", "mineSpeed", "mineRange",
        "mineFloor", "mineWalls", "itemCapacity", "payloadCapacity", "pickupUnits"]);
    toggles(p, "Mineable items", Vars.content.items(), type.mineItems);
}

function buildSpecial(p, type){
    header(p, "Legs (legged units)");
    fields(p, type, ["legCount", "legLength", "legSpeed", "legGroupSize", "legMoveSpace", "legExtension",
        "legBaseOffset", "legPairOffset", "legForwardScl", "legStraightness", "legMinLength", "legMaxLength",
        "legSplashDamage", "legSplashRange", "allowLegStep", "lockLegBase", "legContinuousMove", "flipBackLegs"]);
    header(p, "Mechs and tanks");
    fields(p, type, ["mechSideSway", "mechFrontSway", "mechStride", "mechStepParticles", "crushDamage"]);
    header(p, "Segments and missiles");
    fields(p, type, ["segmentMag", "segmentScl", "segmentPhase", "lifetime", "homingDelay"]);
}

function buildWeapons(p, type){
    let index = 0;
    type.weapons.each(cons(w => {
        const b = w.bullet;
        index++;
        header(p, "Weapon " + index + " (all units of this type)");
        p.table(cons(t => {
            t.check("Frag", b.fragBullet != null, on => safe(() => {
                if(on){
                    let frag = originalFrags.get(b);
                    if(frag == null){
                        frag = b.copy();
                        frag.fragBullet = null;
                        frag.lifetime = b.lifetime * 0.3;
                        frag.damage = b.damage * 0.5;
                    }
                    b.fragBullet = frag;
                    if(b.fragBullets <= 0) b.fragBullets = 4;
                }else if(b.fragBullet != null){
                    originalFrags.put(b, b.fragBullet);
                    b.fragBullet = null;
                }
            })).left().colspan(2).row();
            number(t, "Attack cooldown (60 = 1 sec)", w.reload, v => w.reload = Math.max(1, v));
            number(t, "Frag projectiles", b.fragBullets, v => b.fragBullets = Math.min(Math.floor(v), 50));
            number(t, "Frag cone (degrees)", b.fragRandomSpread, v => b.fragRandomSpread = v);

            t.check("Homing", b.homingPower > 0, on => safe(() => {
                b.homingPower = on ? 0.08 : 0;
                if(on && b.homingRange <= 0) b.homingRange = 80;
            })).left().colspan(2).row();
            number(t, "Homing turn strength", b.homingPower, v => b.homingPower = v);
            number(t, "Homing range", b.homingRange, v => b.homingRange = v);
            number(t, "Bullet speed", b.speed, v => b.speed = v);
        })).left().row();
    }));

}

function buildStatus(p){
    header(p, "Status effects");
    let seconds = 60;
    p.table(cons(t => number(t, "Duration (seconds)", seconds, v => seconds = v))).left().row();
    p.button("Clear all statuses", run(() => safe(() => { const u = current(); if(u != null) u.clearStatuses(); }))).size(240, 45).left().row();
    p.table(cons(t => {
        Vars.content.statusEffects().each(cons(s => {
            if(s == StatusEffects.none) return;
            t.image(s.uiIcon).size(28).padRight(6);
            t.add(s.localizedName).left().width(150);
            t.button("Add", run(() => safe(() => { const u = current(); if(u != null) u.apply(s, seconds * 60); }))).size(80, 40);
            t.button("Remove", run(() => safe(() => { const u = current(); if(u != null) u.unapply(s); }))).size(100, 40);
            t.row();
        }));
    })).left().row();

}

function page(title, builder){
    const dialog = new BaseDialog(title);
    dialog.cont.pane(cons(p => safe(() => builder(p)))).grow();
    dialog.addCloseButton();
    dialog.show();
}

function openEditor(){
    const unit = current();
    if(unit == null){ Vars.ui.showInfo("You are not controlling a unit."); return; }
    const type = unit.type;
    page("Unit Editor: " + type.localizedName, p => {
        const menu = (label, builder) => p.button(label, run(() => safe(() => page(label, builder)))).size(280, 55).pad(4).row();
        menu("Health and combat", q => buildCore(q, type));
        menu("Movement and environment", q => buildMovement(q, type));
        menu("Mining, building, payload", q => buildUtility(q, type));
        menu("Legs, mechs, missiles", q => buildSpecial(q, type));
        menu("Weapons and bullets", q => buildWeapons(q, type));
        menu("Status effects", buildStatus);
    });
}

Events.on(ClientLoadEvent, e => {
    safe(() => Vars.ui.hudGroup.fill(cons(t => {
        t.name = "unit-editor-button";
        t.left();
        t.visibility = () => Vars.ui.hudfrag.shown;
        t.button("Edit Unit", Icon.edit, run(() => safe(openEditor))).size(160, 55);
    })));
    Log.info("[unit-editor] button added");
});
