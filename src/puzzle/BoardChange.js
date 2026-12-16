// BoardChange.js
//
// "boardchange" event for the kipra7/pzprjs "realtime" branch.
//
// pzpr's own events ("history", "cellop", "mouse", "key") are emitted before a
// value is written, and "history" fires once per changed property.  A realtime
// solver needs one notification after an edit has been applied.
// puzzle.on("boardchange", fn) is called:
//   - synchronously when a mouse event, key event, undo/redo, board
//     adjustment or clear operation that changed the board returns, and
//   - in a microtask for changes made in any other way (for example a variety
//     that overrides one of those entry points, or a direct setter call).
// A burst of changes inside one entry point produces a single event.

(function() {
	function markChanged(puzzle) {
		if (!puzzle || !puzzle.ready) {
			return;
		}
		puzzle.boardChanged = true;
		if (!puzzle.boardChangeDepth) {
			scheduleFlush(puzzle);
		}
	}

	function flush(puzzle) {
		if (puzzle.boardChanged && !puzzle.boardChangeDepth) {
			puzzle.boardChanged = false;
			puzzle.emit("boardchange");
		}
	}

	function scheduleFlush(puzzle) {
		if (puzzle.boardChangeScheduled) {
			return;
		}
		puzzle.boardChangeScheduled = true;
		Promise.resolve().then(function() {
			puzzle.boardChangeScheduled = false;
			flush(puzzle);
		});
	}

	// Wrap a method on every common class that defines it.  Classes created by
	// makeCommon copy their base prototype, so Cell, Cross, Border and EXCell
	// each own a copy of BoardPiece's setdata.
	function wrapAll(name, wrap) {
		for (var classname in pzpr.common) {
			var proto = pzpr.common[classname].prototype;
			if (
				Object.prototype.hasOwnProperty.call(proto, name) &&
				typeof proto[name] === "function" &&
				!proto[name].boardChangeWrapped
			) {
				var wrapped = wrap(proto[name]);
				wrapped.boardChangeWrapped = true;
				proto[name] = wrapped;
			}
		}
	}

	// Values written to pieces (input, undo/redo, clear)
	function wrapSetter(original) {
		return function(prop) {
			var before = this[prop];
			var before2 = Array.isArray(before) ? before.slice() : before;
			var result = original.apply(this, arguments);
			var after = this[prop];
			var same =
				Array.isArray(after) && Array.isArray(before2)
					? this.puzzle.pzpr.util.sameArray(after, before2)
					: after === before2;
			if (!same) {
				markChanged(this.puzzle);
			}
			return result;
		};
	}
	wrapAll("setdata", wrapSetter);
	wrapAll("setdata2", function(original) {
		return function() {
			markChanged(this.puzzle);
			return original.apply(this, arguments);
		};
	});
	wrapAll("propclear", function(original) {
		return function() {
			if (this.length > 0) {
				markChanged(this[0].puzzle);
			}
			return original.apply(this, arguments);
		};
	});

	// Entry points: emit once, synchronously, when the outermost one returns.
	function wrapEntry(original, changes) {
		return function() {
			var puzzle = this.puzzle || this;
			puzzle.boardChangeDepth = (puzzle.boardChangeDepth || 0) + 1;
			try {
				var result = original.apply(this, arguments);
				if (changes) {
					markChanged(puzzle);
				}
				return result;
			} finally {
				puzzle.boardChangeDepth--;
				flush(puzzle);
			}
		};
	}
	wrapAll("mouseevent", function(f) {
		return wrapEntry(f, false);
	});
	wrapAll("keyevent", function(f) {
		return wrapEntry(f, false);
	});
	wrapAll("execadjust", function(f) {
		return wrapEntry(f, true); // size changes and flips may bypass setdata
	});
	["undo", "redo"].forEach(function(name) {
		var proto = pzpr.common.OperationManager.prototype;
		proto[name] = wrapEntry(proto[name], false);
	});
	["ansclear", "subclear", "clear", "undoall", "redoall"].forEach(function(
		name
	) {
		var proto = pzpr.Puzzle.prototype;
		if (typeof proto[name] === "function") {
			proto[name] = wrapEntry(proto[name], false);
		}
	});
})();
