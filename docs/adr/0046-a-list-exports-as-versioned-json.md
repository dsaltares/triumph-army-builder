# 0046 — Export a list as its sheet in a versioned JSON envelope

- **Status:** Accepted
- **Date:** 2026-12-22
- **Related:** #48, ADR [0010](0010-share-codes-are-base64url-json.md), ADR
  [0039](0039-a-saved-list-belongs-to-a-game.md)

## Context

[Wargaming Simulator](https://github.com/dsaltares/wargaming-simulator) wants to import a list and
put its stands on the table. The text exports are written for people, and in their language. A
share code holds only the player's choices, which mean nothing without the reference data. The two
projects share no code, so the format has to stand on its own.

## Decision

The copy dialog offers JSON beside plain text, Markdown and BBCode, for every game:

```json
{
  "format": "triumph-army-builder",
  "version": 1,
  "game": "triumph",
  "list": {}
}
```

- `format` is always `triumph-army-builder`, so an importer can tell the file is ours.
- `version` goes up when a field is renamed, removed or changes meaning. A new field does not
  raise it, so an importer ignores fields it does not know.
- `game` is `triumph` or `fantasy`, and decides the shape of `list`.
- `list` is the sheet that game prints: `ArmySheet` in `lib/domain/army/sheet.ts`, `FantasySheet`
  in `lib/domain/fantasy/sheet-data.ts`. `lib/export/__golden__/list.en.json.txt` and
  `fantasy-list.en.json.txt` are complete examples.

An importer matches on codes and ids (`troopType`, `code`, `camp`, `armyId`). Names and
descriptions are for display and follow the player's language. The exception is a Triumph!
battle card's `attachedTo`, which repeats the `description` of the troop options it was bought for.

In a Triumph! list the stands are in `list.contingents[].options[].lines[]`, each with its
`troopType`, `stands` and `general`. A line marked `general` holds one general among its stands.
In a Fantasy Triumph list they are in `list.units[]`, with the same three fields, and heroes are
in `list.heroes[]`.

## Alternatives considered

- **Export the selection.** Smaller, but the importer would need our reference data to read it.
- **A separate export shape mapped from the sheet.** Lets the sheet change freely, at the price of
  a second description of every field. The golden files already show a change to the format.
- **An HTTP endpoint.** Nothing needs to fetch a list yet; pasting it is enough.

## Consequences

- A field added to a sheet reaches the JSON with no extra work.
- The sheet types are now a public format: a rename that used to be internal bumps the version.

## Revisit trigger

An importer needs something the sheet does not carry, or a sheet refactor would bump the version
for no reason an importer cares about.
