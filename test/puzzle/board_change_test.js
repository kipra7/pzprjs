// test/puzzle/board_change_test.js

var assert = require("assert");

var pzpr = require("../../dist/js/pzpr.js");

function setup(url, mode) {
	var puzzle = new pzpr.Puzzle();
	puzzle.open(url);
	puzzle.setMode(mode || "play");
	puzzle.cursor.isActive = true;
	var log = [];
	puzzle.on("boardchange", function() {
		log.push(puzzle.getURL() + " " + puzzle.getFileData().length);
	});
	return { puzzle: puzzle, log: log };
}

describe("boardchange event", function() {
	it("fires once, after the value is written, for key input", function() {
		var t = setup("nurikabe/6/6/m8n8i9u", "edit");
		t.puzzle.cursor.init(1, 1);
		t.puzzle.key.inputKeys("1");
		assert.equal(t.log.length, 1);
		assert.ok(t.log[0].indexOf("nurikabe/6/6/1l8n8i9u") >= 0, t.log[0]);
	});

	it("fires for mouse input and undo/redo", function() {
		var t = setup("nurikabe/6/6/m8n8i9u");
		t.puzzle.mouse.inputPath(1, 1);
		assert.equal(t.puzzle.board.getc(1, 1).qans, 1);
		assert.equal(t.log.length, 1);
		t.puzzle.undo();
		assert.equal(t.log.length, 2);
		assert.equal(t.puzzle.board.getc(1, 1).qans, 0);
		t.puzzle.redo();
		assert.equal(t.log.length, 3);
	});

	it("fires during a line drag", function() {
		var t = setup("slither/4/4/dgdh2c71");
		t.puzzle.mouse.inputPath(0, 0, 4, 0, 4, 4);
		assert.equal(t.log.length >= 1, true);
		var count = t.log.length;
		t.puzzle.undo();
		assert.equal(t.log.length, count + 1);
	});

	it("does not fire without a change", function() {
		var t = setup("nurikabe/6/6/m8n8i9u");
		// (3,3) holds the clue 8 and cannot be shaded.
		t.puzzle.mouse.inputPath(3, 3);
		assert.equal(t.log.length, 0);
		t.puzzle.undo();
		assert.equal(t.log.length, 0);
	});

	it("fires for clear operations and board adjustment", function() {
		var t = setup("nurikabe/6/6/m8n8i9u");
		t.puzzle.mouse.inputPath(1, 1);
		t.puzzle.ansclear();
		assert.equal(t.log.length, 2);
		t.puzzle.board.operate("expandup");
		assert.equal(t.log.length, 3);
	});

	it("batches other changes into one microtask", function() {
		var t = setup("nurikabe/6/6/m8n8i9u");
		t.puzzle.board.getc(1, 1).setQans(1);
		t.puzzle.board.getc(3, 1).setQans(1);
		assert.equal(t.log.length, 0);
		return Promise.resolve().then(function() {
			assert.equal(t.log.length, 1);
		});
	});

	it("does not fire while opening a puzzle", function() {
		var t = setup("nurikabe/6/6/m8n8i9u");
		t.puzzle.open("slither/4/4/dgdh2c71");
		return Promise.resolve().then(function() {
			assert.equal(t.log.length, 0);
		});
	});
});
