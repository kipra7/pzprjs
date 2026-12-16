// test/puzzle/solver_overlay_test.js

var assert = require("assert");

var pzpr = require("../../dist/js/pzpr.js");

function open(url) {
	var puzzle = new pzpr.Puzzle();
	puzzle.open(url);
	return puzzle;
}

// Render with the overlay included and return the SVG text.
function render(puzzle) {
	var Graphic = puzzle.klass.Graphic.prototype;
	Graphic.solverOverlayInImage = true;
	try {
		return puzzle.toBuffer("svg", 0, 30);
	} finally {
		delete Graphic.solverOverlayInImage;
	}
}

function countOverlay(svg) {
	return (svg.match(/rgba?\(32, 112, 255/g) || []).length;
}

// 6x6 nurikabe from cspuz_core's examples; items use Board JSON coordinates.
var NURIKABE = "nurikabe/6/6/m8n8i9u";

function description(data, extra) {
	var desc = {
		kind: "grid",
		height: 6,
		width: 6,
		defaultStyle: "grid",
		hasAnswer: true,
		data: data
	};
	for (var key in extra || {}) {
		desc[key] = extra[key];
	}
	return desc;
}

describe("Solver overlay", function() {
	it("keeps only green items with supported kinds", function() {
		var puzzle = open(NURIKABE);
		var answer = puzzle.board.setSolverAnswer(
			description([
				{ y: 1, x: 1, color: "green", item: "block" },
				{ y: 1, x: 3, color: "green", item: "dot" },
				{ y: 3, x: 3, color: "black", item: { kind: "text", data: "8" } },
				{ y: 2, x: 1, color: "green", item: "boldWall" },
				{ y: 1, x: 2, color: "green", item: "line" },
				{ y: 2, x: 2, color: "green", item: "dot" },
				{ y: 5, x: 5, color: "green", item: "firewalkCellUl" },
				{ y: 4, x: 4, color: "green", item: "block" }
			]),
			null
		);
		assert.deepEqual(
			answer.items.map(function(it) {
				return [it.bx, it.by, it.slot];
			}),
			[
				[1, 1, "fill"],
				[3, 1, "dot"],
				[1, 2, "wall"],
				[2, 1, "line"],
				[2, 2, "dot"]
			]
		);
		assert.deepEqual(answer.unsupported, ["firewalkCellUl", "block"]);
		assert.equal(answer.noAnswer, false);
		assert.equal(answer.isUnique, null);
	});

	it("shifts boards that include a ring of outside clues", function() {
		var puzzle = open(NURIKABE);
		var answer = puzzle.board.setSolverAnswer({
			height: 8,
			width: 8,
			hasAnswer: true,
			data: [{ y: 3, x: 5, color: "green", item: "block" }]
		});
		assert.deepEqual([answer.items[0].bx, answer.items[0].by], [3, 1]);
	});

	it("records no-answer and uniqueness flags", function() {
		var puzzle = open(NURIKABE);
		var answer = puzzle.board.setSolverAnswer(
			description([], { hasAnswer: false })
		);
		assert.equal(answer.noAnswer, true);
		answer = puzzle.board.setSolverAnswer(description([], { isUnique: true }));
		assert.equal(answer.isUnique, true);
	});

	it("expands candidate sets into one item per value", function() {
		var puzzle = open(NURIKABE);
		var answer = puzzle.board.setSolverAnswer(
			description([
				{
					y: 1,
					x: 1,
					color: "green",
					item: { kind: "sudokuCandidateSet", size: 4, values: [1, 3] }
				}
			])
		);
		assert.deepEqual(
			answer.items.map(function(it) {
				return it.item.value;
			}),
			[1, 3]
		);
	});

	it("draws on its own layers and does not touch the user's answer", function() {
		var puzzle = open(NURIKABE);
		var before = puzzle.getFileData();
		assert.equal(countOverlay(render(puzzle)), 0);

		puzzle.setSolverAnswer(
			description([
				{ y: 1, x: 1, color: "green", item: "block" },
				{ y: 1, x: 3, color: "green", item: "dot" },
				{ y: 2, x: 1, color: "green", item: "cross" },
				{ y: 1, x: 2, color: "green", item: "wall" },
				{ y: 3, x: 1, color: "green", item: { kind: "text", data: "4" } }
			])
		);
		var svg = render(puzzle);
		assert.equal(countOverlay(svg), 5);
		assert.equal(puzzle.getFileData(), before);
		assert.equal(puzzle.board.getc(1, 1).qans, 0);
		assert.equal(puzzle.check(true).complete, false);

		assert.equal(puzzle.clearSolverAnswer(), true);
		assert.equal(countOverlay(render(puzzle)), 0);
		assert.equal(puzzle.clearSolverAnswer(), false);
	});

	it("leaves clue and entered numbers to the variety", function() {
		var puzzle = open(NURIKABE);
		// (3,3) in Board JSON is the clue cell "8" of this puzzle.
		var clue = puzzle.board.getc(3, 3);
		assert.equal(clue.qnum, 8);
		puzzle.setSolverAnswer(
			description([
				{ y: 3, x: 3, color: "green", item: { kind: "text", data: "8" } },
				{ y: 1, x: 1, color: "green", item: { kind: "text", data: "2" } }
			])
		);
		assert.equal(countOverlay(render(puzzle)), 1);
	});

	it("is not drawn in exported images by default", function() {
		var puzzle = open(NURIKABE);
		puzzle.setSolverAnswer(
			description([{ y: 1, x: 1, color: "green", item: "block" }])
		);
		assert.equal(countOverlay(puzzle.toBuffer("svg", 0, 30)), 0);
		assert.equal(countOverlay(render(puzzle)), 1);
	});

	it("stops drawing after the board size changes", function() {
		var puzzle = open(NURIKABE);
		puzzle.setSolverAnswer(
			description([{ y: 1, x: 1, color: "green", item: "block" }])
		);
		assert.equal(puzzle.board.isSolverAnswerCurrent(), true);
		puzzle.board.operate("expandup");
		assert.equal(puzzle.board.isSolverAnswerCurrent(), false);
		assert.equal(countOverlay(render(puzzle)), 0);
	});

	it("starts empty when another puzzle is opened", function() {
		var puzzle = open(NURIKABE);
		puzzle.setSolverAnswer(
			description([{ y: 1, x: 1, color: "green", item: "block" }])
		);
		puzzle.open("slither/4/4/dgdh2c7b");
		assert.equal(puzzle.board.solverAnswer, null);
	});
});
