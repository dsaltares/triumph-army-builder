# 0044 — Keep a camp as a collection entry that names the Triumph! armies it suits

- **Status:** Proposed
- **Date:** 2026-12-03
- **Related:** `docs/DOMAIN.md` §4, §12, ADR [0031](0031-track-a-collection-of-stands.md), ADR
  [0040](0040-a-fantasy-triumph-list-is-named-units-of-identical-stands.md)

## Context

Every army fields one camp (16.1), unless it takes the No Camp card: `NC` in Triumph!, `noCamp` in
Fantasy Triumph. A player paints and bases a camp like any stand, so a list they cannot field
without one is not covered by the collection, however many troops they own. Coverage (ADR 0031)
had no demand for it, and a list read as ready to field with no camp on the shelf.

A camp fields as no troop type, so it cannot be a stands entry. It is also not tied to one army:
one baggage train serves every list a player keeps for related armies, and any camp will do on the
table if the right one is missing. A Triumph! army has an id the player can pick, so the player can
say which armies a camp was made for. A Fantasy Triumph list has no army list (ADR 0040), so the
only thing a camp can be matched on there is what the list's own units and heroes are called.

## Decision

**A camp is a third kind of entry**, beside stands and a hero (ADR 0040): a count, tags, games, a
status and notes, no troop type, and `armies`, the Triumph! army list ids it suits. It may belong
to either game or both. `collection_entries.armies` is a JSON array, empty on every other kind, and
the kind triggers refuse a camp with a troop type and armies on anything but a camp.

**A list needs one camp**, as a demand of its own beside the troop demands, unless it took No Camp
or has no stands yet. It costs no points, so it adds a stand to buy or to paint and nothing to the
points covered. Camp entries only ever fill the camp demand, and stands and heroes never fill it.

**A match or a stand-in, as for stands.** In Triumph!, a camp kept for Triumph! is a *match* when
it names the army, or when one of its tags is a word of the army's name; any other is a *stand-in*.
In Fantasy Triumph, a camp kept for Fantasy Triumph is a match when one of its tags is a word of a
unit's or hero's name or tags, and a stand-in otherwise. Naming an army is to a camp what a pin is
to stands: the player's say-so, kept on the entry because a camp is made for an army, not for one
list.

**Which armies a collection can build ignores camps**, as it ignores heroes.

## Alternatives considered

- **Count a camp only for the armies it names.** Strict, but a player who has not named armies on
  their camps would see every list short a camp, and the table accepts any camp. Stands set the
  precedent: a fit is a preference, not a gate (ADR [0002](0002-warn-dont-block.md)).
- **Pin a camp to a saved list.** Pins live on the list (ADR 0031) and would have to be made once
  per list, for something the player knows when they paint the camp.
- **A camp per camp card** (fortified, pack train). The cards are bought per list and change how a
  camp plays, not what figures it needs; one demand keeps the model small until players ask.

## Consequences

- Every coverage total gains the camp: a list whose troops are all covered still shows one to buy
  until the player records a camp.
- Army ids are kept as given. An id a newer data version drops is shown nowhere and matches
  nothing, the way a pin to a vanished troop option is ignored.
- Buildable armies do not consider camps, so an army there can be complete but still need one.

## Revisit trigger

Players asking for a camp per camp card, for buildable armies to weigh camps, or saying the
stand-in fallback hides a missing camp they wanted flagged.
