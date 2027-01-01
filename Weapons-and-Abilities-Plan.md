# Weapons and special abilities

Keep the homing missile as the leader hunter. Give every other attack a different driving decision. A player should be able to spot what launched, read where it will go and act before impact. The implemented moves keep eight pickup slots and one signature move per driver. Names, ranges and durations are starting points for tuning.

## First playable set

Implemented in combat revision 2. Manual driving review is pending. The disc reduces speed by 24% and limits top speed for 1.15 seconds. Rail Return locks the catch lane at the bank and refunds six seconds on a catch. The room resolves missile saves against one four-second escort. See [model credits](public/models/combat/CREDITS.md).

## Combat revision 3

The remaining pickups and seven driver specials are implemented. Inventory slots and key bindings stay compatible with existing recordings. New launches have distinct move IDs. The room resolves missile interception and plate deflection. The launcher's client reports other contacts, with room checks for ownership, valid phases and duplicate hits. This is a mixed-authority model.

Use Space or F once per Nitro charge. After establishing Draft Sling, steer and tap E again after 0.45 seconds, or maintain alignment for automatic release at 1.1 seconds. Dax and Reno can use E or Shift as soon as their ability is ready. Rebound Plate deflects a diving missile or a returning blade. Each kart can trigger one effect across a pair of gates.

The current pass covers syntax only. Driving balance, asset appearance, network timing and replay seeking still need manual review. Existing cooldowns and pickup odds remain in place for this review.

## Track pickups

| Original pickup | Current move | How it plays | How rivals respond |
| --- | --- | --- | --- |
| Homing Rocket | Keep the missile | Keep the vertical launch, chase and dive. Mark the chosen leader at launch. Commit to the final impact lane during the dive. | A descending whistle and lane marker signal the last chance to dodge or intercept. |
| Oil Slick | Smoke Canister | Drop a rolling canister that vents a short smoke strip after a delay. It breaks new locks for anyone inside. | Drive around the visible canister. Existing missiles keep their target. Keep track edges and hazards visible through smoke. |
| Shock Nova | Interceptor Drone | Deploy one escort for four seconds. It destroys the first incoming guided missile during the dive and expires. | Wait out the visible orbit or use an unguided shot. A successful interception produces harmless sparks. |
| Nitro Cell | Keep and split the boost | Two short charges let the driver choose between a corner exit and a straight. The second tap spends the remaining charge. | Follow the exhaust cue and draft the boosted kart. A second pickup cannot refill a partial cell. |
| Cryo Spike | Skip Disc | Fire a low disc along the selected lane. It follows the road grade, skips over one ground trap and slows the first kart it hits. | Change lane when the blue trail appears. No homing or wall bounce. |
| Plasma Mine | Magnetic Snare | Drop an anchor that projects a narrow line across part of a lane. The first crossing adds brief drag. | Pass the open end or shoot the glowing anchor. Always leave a kart-width bypass. |
| Sonic Horn | Air Cannon | Launch a widening pressure wave that clears loose traps and nudges a nearby rival away from its center. | Move outside the cone or brace with armor. Cap lateral push at the wall. |
| Repair Kit | Pit Drone | Restore handling immediately, then remove one lingering slow. If clean, bank one slow cleanse for three seconds. | Direct impact still works. The green orbit distinguishes it from the missile interceptor. |

## Driver specials

| Driver and original move | Current move | Driving skill and counterplay |
| --- | --- | --- |
| Kira Vance · Twin Hood Vulcan | **Burst Lance** | Hold a rival in a narrow sight for a three-shot burst. The first hit marks, the next adds drag. Break sight on a corner to shed the mark. |
| Bram Frost · Dreadnought Wedge | **Rebound Plate** | Time a front shield to deflect one projectile into a harmless upward arc and gain a short boost. Side attacks and traps bypass it. |
| Niko Sol · Ricochet Ripper | **Rail Return** | Bank a wheel off one guardrail. It returns toward the launcher's current lane. Catch it for a partial cooldown refund. A rival can dodge the marked bank path. Each kart can be hit once. |
| Sora Kuro · Caltrop Phase | **Ghost Convoy** | Two decoys split into neighboring lanes and attract new locks for two seconds. Existing locks stay valid. Faint wheel trails reveal the real kart. |
| Tessa Volt · Winch Harpoon | **Draft Sling** | Follow a rival within 35 m to charge a visible tether. Release to accelerate into a chosen passing lane. The leader can break the tether by moving out of alignment. |
| Dax Ember · Scorch Flamethrower | **Afterburn Gates** | Activate to place two short-lived heat gates ahead. Driving between them grants a small boost to anyone. Clipping a hot post adds drag. Rivals can steal the boost. |
| Mila Reed · Shockwave Mortar | **Split Salvo** | Lob two shells into adjacent lanes at a marked distance. The third lane remains open. Show landing circles before descent and cancel shots where a tunnel hides the arc. |
| Reno Vale · Shatter Mortar Beam | **Frost Wake** | Fire a frost ribbon forward to reduce grip briefly. Rivals can straighten up or move off the ribbon. Never freeze steering completely. |

## Rollout checklist

1. **Define the rules.** Add versioned pickup and ability definitions in `catalog.ts`. Give replacements new IDs. Preserve historical IDs for replays. Define target acquisition, expiry, a single hit per target, cooldowns and which defenses apply. Keep the current driver cooldowns for the first tuning pass.
2. **Build the first three moves.** In `physics.ts` and `GameEngine.ts`, use course distance, lateral offset and height above the road for trajectories. Resolve a same-tick interception before impact and consume the drone once. Expire attacks at the finish. Respect hover height on both aerial courses.
3. **Make each move readable.** Source licensed 3D props for the kart mount, projectile and deployed device. Give each a distinct silhouette, launch sound, approach cue and impact. Use pooled effects and distance detail in `combatVisuals.ts` and `abilityEffects.ts`. Keep warnings visible with reduced motion and muted audio.
4. **Synchronize the race.** Carry attack ID, owner, target, launch tick, initial lane and any seed through `protocol.ts`, multiplayer and replay events. Resolve each hit once. Rebuild live projectiles and remaining charges on replay seeks. Version the rules so old recordings retain their original behavior.
5. **Roll out by role.** Add defense and recovery first, then traps, then remaining specials. Update bot decisions, pickup odds, garage descriptions, thumbnails, combat feed, voice cues and the 16 training drills alongside each replacement.

## Manual playtest goals for a later pass

- A warned driver can dodge a missile without holding an item. Interception never produces both a hit and a save.
- An attack on a narrow bend, bridge or tunnel leaves an escape line. No effect locks steering through successive hits.
- Check chase and replay cameras for readable paths, especially against snow, lava and the night skyline.
- Compare hit rate by starting position, time lost per hit and successful counters before changing pickup odds. Tune one variable per pass.
