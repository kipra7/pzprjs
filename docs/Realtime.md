# Realtime solver support (realtime branch)

This branch adds two things on top of robx/pzprjs so that an editor can show a
realtime solver's result. Both live in their own files. The only change to robx
files is two entries in `src/pzpr.js`. Branch rules are in [AGENTS.md](../AGENTS.md).

## `boardchange` event

```js
puzzle.on("boardchange", function(puzzle) { /* solve again */ });
```

pzpr's own events (`history`, `cellop`, `mouse`, `key`) fire before a value is
written, and `history` fires once per changed property. `boardchange` fires
once, after the change has been applied.

| Trigger | When `boardchange` fires |
| --- | --- |
| Mouse event (`MouseEvent.mouseevent`), key event (`KeyEvent.keyevent`) | Synchronously, when the event handler returns. It does not fire if nothing changed. A line drag fires once per mouse step that changed something. |
| `undo`, `redo`, `undoall`, `redoall` | Synchronously |
| `ansclear`, `subclear`, `clear` | Synchronously |
| Board adjustment (`BoardExec.execadjust`: expand, reduce, flip, turn) | Synchronously |
| Any other change, such as a direct `cell.setQans()` or a variety that overrides one of the entry points above (kinkonkan and skyscrapers `mouseevent`, tawa `execadjust`) | In a microtask. All changes in the same task are reported once. |

Opening a puzzle does not fire `boardchange`. Use `ready` for that.

## Solver overlay

```js
var answer = puzzle.setSolverAnswer(description, option); // stores and repaints
puzzle.clearSolverAnswer(); // true if something was removed
```

`description` is the Board JSON from cspuz_core's `cspuz_solver_backend`: the
`description` of `{"status":"ok","description":{...}}`. The board-level methods
`board.setSolverAnswer()`, `board.clearSolverAnswer()` and
`board.isSolverAnswerCurrent()` do the same thing without repainting.

The overlay is drawn on its own layers after the variety's `paint()` and
`paintPost()`. It does not change `qans`, `qsub`, `line` or `anum`, so the
answer checker, history, URL and file output are unaffected. Solver fills and
triangles are translucent, so the user's own input shows through them. For
example, a cell that both the user and the solver shaded looks dark blue. Other
items (dots, circles, lines, text) are drawn solid in `solverColor`.

### Options and the stored result

| Option | Default | Meaning |
| --- | --- | --- |
| `colors` | `["green"]` | Item colors to keep. The backend marks solver facts green and problem data black. |
| `offset` | Automatic | `{x, y}` added to item coordinates. If the description is two cells larger than the board in each direction (a ring of outside clues, as in Easy as ABC), the default is `{x: -2, y: -2}`. Otherwise it is `{x: 0, y: 0}`. |

`board.solverAnswer` is `null` or has these fields:

| Field | Meaning |
| --- | --- |
| `rows`, `cols` | Board size when the result was stored. If the board size changes, nothing is drawn until a new result is set. |
| `noAnswer` | `true` when `hasAnswer === false`. Nothing is drawn for it. How to show "no answer" is up to the editor. |
| `isUnique` | `true`, `false` or `null` (not reported) |
| `items` | `[{bx, by, kind, slot, item}]`, the items that will be drawn |
| `unsupported` | Kinds that were dropped. An editor should not claim full support for a puzzle that reports any. |

A new board (`puzzle.open`) starts without an overlay.

### Supported items

Coordinates are pzpr's (bx, by), which are also cspuz_core's (x, y): cells are
odd/odd, borders have one odd coordinate, and crosses are even/even.

| Position | Kind | Drawn as |
| --- | --- | --- |
| Cell | `block`, `fill` | Translucent fill |
| Cell | `dot`, `smallFilledCircle` | Dot |
| Cell | `circle` / `filledCircle` | Circle outline / filled circle |
| Cell | `cross` | × |
| Cell | `slash`, `backslash` | Diagonal line |
| Cell | `aboloUpperLeft`, `aboloUpperRight`, `aboloLowerLeft`, `aboloLowerRight` | Translucent triangle |
| Cell | `{kind: "text", data, pos?}` | Number or letter. Without `pos`, it is not drawn on a cell that already shows a clue or an entered number. With `pos`, it is drawn in the given corner. |
| Cell | `{kind: "sudokuCandidateSet", size, values}` | Small candidate digits |
| Border | `line` | Line between the centres of the two cells (Yajilin-type loops) |
| Border | `wall`, `boldWall` | Line along the border (rooms, Slitherlink-type loops) |
| Border | `cross` | × |
| Cross | `dot`, `smallFilledCircle`, `circle`, `filledCircle` | Dot or circle |

Other kinds (arrows, compass, firefly, firewalk, dotted lines and so on) are
reported in `unsupported`. Border items are drawn from their coordinates, so
they also appear on boards that have no border objects.

### Appearance

| Property of `Graphic` | Default |
| --- | --- |
| `solverColor` | `rgb(32, 112, 255)` |
| `solverFillColor` | `rgba(32, 112, 255, 0.35)` |
| `solverOverlayInImage` | `false`. Image export (`toDataURL`, `toBuffer`) leaves the overlay out. |

## Known limitations

- The overlay is always drawn on top, so a solver dot or cross can overlap
  variety marks in the same place.
- The overlay does not compare the solver result with the user's answer. Only
  the translucent drawing shows where the two agree.
