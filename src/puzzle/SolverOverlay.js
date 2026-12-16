// SolverOverlay.js
//
// Realtime solver overlay for the kipra7/pzprjs "realtime" branch.
//
// A solver result is the Board JSON produced by cspuz_core's
// cspuz_solver_backend ({kind, height, width, hasAnswer, data: [{y, x, color,
// item}]}).  It is stored on the board separately from the user's answer and
// drawn on its own layers after the variety's paint().  Nothing here changes
// qans/qsub/line/anum, the answer checker, history or file output, and no
// variety file needs to know about the overlay.
//
// Coordinates of the Board JSON and of pzpr (bx, by) are the same: cells have
// odd/odd coordinates, borders have one odd coordinate and crosses have
// even/even ones.  Boards with a ring of outside clues (height and width two
// larger than the pzpr board) are shifted automatically.

(function() {
	var CELL_KINDS = {
		block: "fill",
		fill: "fill",
		dot: "dot",
		smallFilledCircle: "dot",
		circle: "circle",
		filledCircle: "filledCircle",
		cross: "cross",
		slash: "slash",
		backslash: "backslash",
		aboloUpperLeft: "triangle",
		aboloUpperRight: "triangle",
		aboloLowerLeft: "triangle",
		aboloLowerRight: "triangle",
		text: "text",
		sudokuCandidateSet: "candidate"
	};
	var BORDER_KINDS = {
		line: "line",
		wall: "wall",
		boldWall: "wall",
		cross: "cross"
	};
	var CROSS_KINDS = {
		dot: "dot",
		smallFilledCircle: "dot",
		filledCircle: "filledCircle",
		circle: "circle"
	};
	var TRIANGLES = {
		aboloLowerLeft: 2,
		aboloLowerRight: 3,
		aboloUpperRight: 4,
		aboloUpperLeft: 5
	};

	function kindOf(item) {
		if (typeof item === "string") {
			return item;
		}
		return item && typeof item.kind === "string" ? item.kind : "";
	}

	function slotOf(kind, bx, by) {
		var table =
			bx & 1 && by & 1
				? CELL_KINDS
				: bx & 1 || by & 1
				? BORDER_KINDS
				: CROSS_KINDS;
		return Object.prototype.hasOwnProperty.call(table, kind)
			? table[kind]
			: null;
	}

	function detectOffset(board, description) {
		if (
			description.height === board.rows + 2 &&
			description.width === board.cols + 2
		) {
			return { x: -2, y: -2 };
		}
		return { x: 0, y: 0 };
	}

	//---------------------------------------------------------------------------
	// Board: stores the overlay
	//---------------------------------------------------------------------------
	pzpr.classmgr.makeCommon({
		Board: {
			// null, or the normalized result of setSolverAnswer().
			solverAnswer: null,

			//---------------------------------------------------------------------------
			// bd.setSolverAnswer(description, option) cspuz_core の Board JSON を保持する
			//   option.colors  描画する item の color (既定 ["green"])
			//   option.offset  {x, y} 座標のずれ (既定は外周の有無から自動判定)
			// bd.clearSolverAnswer()  保持している結果を消す。消した場合は true
			// bd.isSolverAnswerCurrent()  保持している結果が現在の盤面サイズと一致するか
			//---------------------------------------------------------------------------
			setSolverAnswer: function(description, option) {
				option = option || {};
				var colors = option.colors || ["green"];
				var offset = option.offset || detectOffset(this, description);
				var answer = {
					rows: this.rows,
					cols: this.cols,
					noAnswer: description.hasAnswer === false,
					isUnique:
						typeof description.isUnique === "boolean"
							? description.isUnique
							: null,
					items: [],
					unsupported: []
				};
				var data = description.data || [];
				for (var i = 0; i < data.length; i++) {
					var src = data[i];
					if (colors.indexOf(src.color) < 0) {
						continue;
					}
					var bx = src.x + offset.x,
						by = src.y + offset.y,
						kind = kindOf(src.item),
						slot = slotOf(kind, bx, by);
					if (!slot) {
						if (answer.unsupported.indexOf(kind) < 0) {
							answer.unsupported.push(kind);
						}
						continue;
					}
					if (slot === "candidate") {
						// 候補は数字ごとに別の item として扱う
						var values = src.item.values || [];
						for (var v = 0; v < values.length; v++) {
							answer.items.push({
								bx: bx,
								by: by,
								kind: kind,
								slot: slot,
								item: { size: src.item.size, value: values[v] }
							});
						}
						continue;
					}
					answer.items.push({
						bx: bx,
						by: by,
						kind: kind,
						slot: slot,
						item: src.item
					});
				}
				this.solverAnswer = answer;
				return answer;
			},
			clearSolverAnswer: function() {
				var existed = this.solverAnswer !== null;
				this.solverAnswer = null;
				return existed;
			},
			isSolverAnswerCurrent: function() {
				var answer = this.solverAnswer;
				return (
					answer !== null &&
					answer.rows === this.rows &&
					answer.cols === this.cols
				);
			}
		},

		//---------------------------------------------------------------------------
		// Graphic: draws the overlay on top of the variety's layers
		//---------------------------------------------------------------------------
		Graphic: {
			solverColor: "rgb(32, 112, 255)",
			solverFillColor: "rgba(32, 112, 255, 0.35)",
			solverOverlayInImage: false, // 画像出力にも重ねるか

			drawSolverOverlay: function() {
				var visible = this.solverOverlayVisible || {};
				this.solverOverlayVisible = {};
				var answer = this.board.solverAnswer;
				var drawn = {};
				if (
					(!this.outputImage || this.solverOverlayInImage) &&
					this.board.isSolverAnswerCurrent()
				) {
					var items = answer.items,
						layers = ["fill", "mark", "text"];
					for (var l = 0; l < layers.length; l++) {
						var g = this.vinc("solver_overlay_" + layers[l], "auto");
						for (var i = 0; i < items.length; i++) {
							var it = items[i];
							if (this.solverOverlayLayer(it.slot) !== layers[l]) {
								continue;
							}
							if (!this.isInsideRange(it.bx, it.by)) {
								continue;
							}
							var vid = this.solverOverlayVid(it);
							g.vid = vid;
							if (this.drawSolverItem(it)) {
								drawn[vid] = [it.bx, it.by];
							} else {
								g.vhide();
							}
						}
					}
				}
				// Hide what was drawn before but is no longer part of the overlay.
				var g2 = this.context;
				for (var key in visible) {
					if (drawn[key]) {
						continue;
					}
					if (this.isInsideRange(visible[key][0], visible[key][1])) {
						g2.vid = key;
						g2.vhide();
					} else {
						this.solverOverlayVisible[key] = visible[key];
					}
				}
				for (var key2 in drawn) {
					this.solverOverlayVisible[key2] = drawn[key2];
				}
			},
			solverOverlayLayer: function(slot) {
				switch (slot) {
					case "fill":
					case "triangle":
						return "fill";
					case "text":
					case "candidate":
						return "text";
				}
				return "mark";
			},
			solverOverlayVid: function(it) {
				var suffix = "";
				if (it.slot === "text" && it.item.pos) {
					suffix = "_" + it.item.pos;
				} else if (it.slot === "candidate") {
					suffix = "_" + it.item.value;
				}
				return ["sv", it.slot + suffix, it.bx, it.by].join("_");
			},
			isInsideRange: function(bx, by) {
				var r = this.range;
				return bx >= r.x1 && bx <= r.x2 && by >= r.y1 && by <= r.y2;
			},

			//---------------------------------------------------------------------------
			// pc.drawSolverItem() 1つの item を描く。描かなかった場合は false
			//---------------------------------------------------------------------------
			drawSolverItem: function(it) {
				var g = this.context,
					px = it.bx * this.bw,
					py = it.by * this.bh;
				var isvert = !(it.bx & 1); // 縦の辺 (左右のマスの間)
				switch (it.slot) {
					case "fill":
						g.fillStyle = this.solverFillColor;
						g.fillRectCenter(px, py, this.bw - 0.5, this.bh - 0.5);
						return true;
					case "triangle":
						g.fillStyle = this.solverFillColor;
						this.drawTriangle1(px, py, TRIANGLES[it.kind]);
						return true;
					case "dot":
						g.fillStyle = this.solverColor;
						g.fillCircle(px, py, Math.max(this.cw * 0.1, 2));
						return true;
					case "circle":
						g.strokeStyle = this.solverColor;
						g.lineWidth = Math.max(this.cw * 0.05, 1);
						g.strokeCircle(px, py, this.bw * 0.6);
						return true;
					case "filledCircle":
						g.fillStyle = this.solverColor;
						g.fillCircle(px, py, this.bw * 0.6);
						return true;
					case "cross":
						var size = Math.max(this.cw * 0.15 + 1, 4) - 1;
						g.strokeStyle = this.solverColor;
						g.lineWidth = (1 + this.cw / 40) | 0;
						g.strokeCross(px, py, size);
						return true;
					case "slash":
					case "backslash":
						var dy = it.slot === "slash" ? -this.bh : this.bh;
						g.strokeStyle = this.solverColor;
						g.lineWidth = Math.max(this.cw / 8, 2);
						g.strokeLine(px - this.bw, py - dy, px + this.bw, py + dy);
						return true;
					case "line":
						// 隣り合うマスの中心どうしを結ぶ線
						var lm = this.lm;
						g.fillStyle = this.solverColor;
						if (isvert) {
							g.fillRectCenter(px, py, this.bw + lm, lm);
						} else {
							g.fillRectCenter(px, py, lm, this.bh + lm);
						}
						return true;
					case "wall":
						// 辺そのものに沿った線 (境界線、スリザーリンクの線)
						var wm = Math.max(this.lw / 2, this.lm);
						g.fillStyle = this.solverColor;
						if (isvert) {
							g.fillRectCenter(px, py, wm, this.bh + wm);
						} else {
							g.fillRectCenter(px, py, this.bw + wm, wm);
						}
						return true;
					case "text":
						return this.drawSolverText(it, px, py);
					case "candidate":
						return this.drawSolverCandidate(it, px, py);
				}
				return false;
			},
			drawSolverText: function(it, px, py) {
				var pos = it.item.pos;
				if (!pos) {
					var cell = this.board.getc(it.bx, it.by);
					if (!cell.isnull && (cell.qnum !== -1 || cell.anum !== -1)) {
						return false; // ヒントや手入力の数字を優先する
					}
				}
				var position = {
					upperLeft: this.TOPLEFT,
					upperRight: this.TOPRIGHT,
					lowerLeft: this.BOTTOMLEFT,
					lowerRight: this.BOTTOMRIGHT
				}[pos];
				this.context.fillStyle = this.solverColor;
				this.disptext(
					String(it.item.data),
					px,
					py,
					position ? { position: position, ratio: 0.4 } : {}
				);
				return true;
			},
			drawSolverCandidate: function(it, px, py) {
				// size 個の候補を sqrt(size) 列の格子に並べる
				var n = Math.max(1, Math.round(Math.sqrt(it.item.size || 9))),
					k = it.item.value - 1;
				if (k < 0) {
					return false;
				}
				var cx = px + ((((k % n) + 0.5) / n) * 2 - 1) * this.bw,
					cy = py + (((((k / n) | 0) + 0.5) / n) * 2 - 1) * this.bh;
				this.context.fillStyle = this.solverColor;
				this.disptext(String(it.item.value), cx, cy, { ratio: 0.9 / n });
				return true;
			}
		}
	});

	// Run the overlay after the variety's own paint() and paintPost().
	var paintMain = pzpr.common.Graphic.prototype.paintMain;
	pzpr.classmgr.makeCommon({
		Graphic: {
			paintMain: function() {
				paintMain.call(this);
				this.drawSolverOverlay();
			}
		}
	});

	//---------------------------------------------------------------------------
	// Puzzle: convenience wrappers that also repaint
	//---------------------------------------------------------------------------
	pzpr.Puzzle.prototype.setSolverAnswer = function(description, option) {
		var answer = this.board.setSolverAnswer(description, option);
		this.painter.paintAll();
		return answer;
	};
	pzpr.Puzzle.prototype.clearSolverAnswer = function() {
		var existed = this.board.clearSolverAnswer();
		if (existed) {
			this.painter.paintAll();
		}
		return existed;
	};
})();
