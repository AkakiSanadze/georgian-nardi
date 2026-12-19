// src/engine/rules.ts
var isHomeBoard = (player, pointIndex) => {
  if (pointIndex < 0 || pointIndex > 23) return false;
  return player === "WHITE" ? pointIndex <= 5 : pointIndex >= 18;
};
var getOpponent = (player) => player === "WHITE" ? "BLACK" : "WHITE";
var cloneBoard = (board) => ({
  points: board.points.map((p) => ({ ...p })),
  bar: { ...board.bar },
  borneOff: { ...board.borneOff },
  lockedHomeHitPoints: [...board.lockedHomeHitPoints]
});
var canBearOff = (board, player) => {
  if (board.bar[player] > 0) return false;
  if (player === "WHITE") {
    for (let i = 6; i <= 23; i++) {
      if (board.points[i].owner === "WHITE" && board.points[i].count > 0) {
        return false;
      }
    }
  } else {
    for (let i = 0; i <= 17; i++) {
      if (board.points[i].owner === "BLACK" && board.points[i].count > 0) {
        return false;
      }
    }
  }
  return true;
};
var hasCheckersFurtherBackInHome = (board, player, pointIndex) => {
  if (player === "WHITE") {
    for (let i = pointIndex + 1; i <= 5; i++) {
      if (board.points[i].owner === "WHITE" && board.points[i].count > 0) {
        return true;
      }
    }
  } else {
    for (let i = pointIndex - 1; i >= 18; i--) {
      if (board.points[i].owner === "BLACK" && board.points[i].count > 0) {
        return true;
      }
    }
  }
  return false;
};
var getLegalSingleMovesForDie = (board, player, die) => {
  const moves = [];
  const opponent = getOpponent(player);
  if (board.bar[player] > 0) {
    const target = player === "WHITE" ? 24 - die : die - 1;
    if (!board.lockedHomeHitPoints.includes(target)) {
      const targetPoint = board.points[target];
      const isBlocked = targetPoint.owner === opponent && targetPoint.count >= 2;
      if (!isBlocked) {
        const isHit = targetPoint.owner === opponent && targetPoint.count === 1;
        const isHomeHit = isHit && isHomeBoard(player, target);
        moves.push({
          from: "BAR",
          to: target,
          dieUsed: die,
          isHit,
          isHomeBoardHit: isHomeHit
        });
      }
    }
    return moves;
  }
  const bearingOffAllowed = canBearOff(board, player);
  for (let from = 0; from < 24; from++) {
    const point = board.points[from];
    if (point.owner !== player || point.count === 0) continue;
    if (board.lockedHomeHitPoints.includes(from)) {
      continue;
    }
    if (player === "WHITE") {
      const target = from - die;
      if (target >= 0) {
        if (!board.lockedHomeHitPoints.includes(target)) {
          const targetPoint = board.points[target];
          const isBlocked = targetPoint.owner === opponent && targetPoint.count >= 2;
          if (!isBlocked) {
            const isHit = targetPoint.owner === opponent && targetPoint.count === 1;
            const isHomeHit = isHit && isHomeBoard(player, target);
            moves.push({
              from,
              to: target,
              dieUsed: die,
              isHit,
              isHomeBoardHit: isHomeHit
            });
          }
        }
      } else if (bearingOffAllowed) {
        if (from === die - 1) {
          moves.push({
            from,
            to: "OFF",
            dieUsed: die,
            isHit: false,
            isHomeBoardHit: false
          });
        } else if (from < die - 1) {
          if (!hasCheckersFurtherBackInHome(board, player, from)) {
            moves.push({
              from,
              to: "OFF",
              dieUsed: die,
              isHit: false,
              isHomeBoardHit: false
            });
          }
        }
      }
    } else {
      const target = from + die;
      if (target <= 23) {
        if (!board.lockedHomeHitPoints.includes(target)) {
          const targetPoint = board.points[target];
          const isBlocked = targetPoint.owner === opponent && targetPoint.count >= 2;
          if (!isBlocked) {
            const isHit = targetPoint.owner === opponent && targetPoint.count === 1;
            const isHomeHit = isHit && isHomeBoard(player, target);
            moves.push({
              from,
              to: target,
              dieUsed: die,
              isHit,
              isHomeBoardHit: isHomeHit
            });
          }
        }
      } else if (bearingOffAllowed) {
        if (from === 24 - die) {
          moves.push({
            from,
            to: "OFF",
            dieUsed: die,
            isHit: false,
            isHomeBoardHit: false
          });
        } else if (from > 24 - die) {
          if (!hasCheckersFurtherBackInHome(board, player, from)) {
            moves.push({
              from,
              to: "OFF",
              dieUsed: die,
              isHit: false,
              isHomeBoardHit: false
            });
          }
        }
      }
    }
  }
  return moves;
};
var applySingleMove = (board, player, move, forbidHitAndHideInHome = false) => {
  const next = cloneBoard(board);
  const opponent = getOpponent(player);
  if (move.from === "BAR") {
    next.bar[player]--;
  } else {
    next.points[move.from].count--;
    if (next.points[move.from].count === 0) {
      next.points[move.from].owner = null;
    }
  }
  if (move.to === "OFF") {
    next.borneOff[player]++;
  } else {
    if (move.isHit) {
      next.bar[opponent]++;
      next.points[move.to].count = 0;
      next.points[move.to].owner = null;
    }
    next.points[move.to].owner = player;
    next.points[move.to].count++;
    if (move.isHomeBoardHit && forbidHitAndHideInHome) {
      if (!next.lockedHomeHitPoints.includes(move.to)) {
        next.lockedHomeHitPoints.push(move.to);
      }
    }
  }
  return next;
};
var generateLegalTurnSequences = (board, player, availableDice, forbidHitAndHideInHome = false) => {
  if (availableDice.length === 0) return [];
  const validSequences = [];
  const dfs = (currentBoard, currentMoves, remainingDice, diceIndicesUsed) => {
    if (isRoundWon(currentBoard, player)) {
      validSequences.push({
        moves: currentMoves,
        diceUsed: diceIndicesUsed
      });
      return;
    }
    let hasValidBranch = false;
    const triedValues = /* @__PURE__ */ new Set();
    for (let i = 0; i < remainingDice.length; i++) {
      const die = remainingDice[i];
      if (triedValues.has(die)) continue;
      triedValues.add(die);
      const legalMoves = getLegalSingleMovesForDie(currentBoard, player, die);
      for (const move of legalMoves) {
        hasValidBranch = true;
        const nextBoard = applySingleMove(currentBoard, player, move, forbidHitAndHideInHome);
        const nextRemaining = [...remainingDice];
        nextRemaining.splice(i, 1);
        dfs(
          nextBoard,
          [...currentMoves, move],
          nextRemaining,
          [...diceIndicesUsed, die]
        );
      }
    }
    if (!hasValidBranch && currentMoves.length > 0) {
      validSequences.push({
        moves: currentMoves,
        diceUsed: diceIndicesUsed
      });
    }
  };
  dfs(board, [], availableDice, []);
  if (validSequences.length === 0) {
    return [];
  }
  const maxLen = Math.max(...validSequences.map((s) => s.moves.length));
  let filtered = validSequences.filter(
    (s) => s.moves.length === maxLen || forbidHitAndHideInHome && s.moves.some((m) => m.isHomeBoardHit) || isSequenceWinning(board, player, s)
  );
  const nonHitMaxLen = Math.max(
    0,
    ...filtered.filter((s) => !s.moves.some((m) => m.isHomeBoardHit)).map((s) => s.moves.length)
  );
  if (nonHitMaxLen === 1 && availableDice.length >= 2 && availableDice[0] !== availableDice[1]) {
    const higherDie = Math.max(...availableDice);
    const hasHigherDieMove = filtered.some(
      (s) => !s.moves.some((m) => m.isHomeBoardHit) && s.moves[0].dieUsed === higherDie
    );
    if (hasHigherDieMove) {
      filtered = filtered.filter(
        (s) => s.moves.some((m) => m.isHomeBoardHit) || s.moves[0].dieUsed === higherDie
      );
    }
  }
  const uniqueSequences = [];
  const visitedPaths = /* @__PURE__ */ new Set();
  for (const seq of filtered) {
    const pathKey = seq.moves.map((m) => `${m.from}>${m.to}:${m.dieUsed}`).join("|");
    if (!visitedPaths.has(pathKey)) {
      visitedPaths.add(pathKey);
      uniqueSequences.push(seq);
    }
  }
  return uniqueSequences;
};
var isSequenceWinning = (board, player, seq) => {
  let b = board;
  for (const m of seq.moves) {
    b = applySingleMove(b, player, m);
  }
  return isRoundWon(b, player);
};
var serializeBoardState = (b) => {
  const pts = b.points.map((p) => `${p.owner || "-"}${p.count}`).join(",");
  return `${pts}|W${b.bar.WHITE}B${b.bar.BLACK}|W${b.borneOff.WHITE}B${b.borneOff.BLACK}|L${[
    ...b.lockedHomeHitPoints
  ].sort().join(".")}`;
};
var isRoundWon = (board, player) => {
  return board.borneOff[player] >= 15;
};
var isKoksiLoss = (board, loser) => {
  if (board.borneOff[loser] > 0) return false;
  if (board.bar[loser] > 0) return true;
  const winner = getOpponent(loser);
  for (let i = 0; i < 24; i++) {
    if (isHomeBoard(winner, i) && board.points[i].owner === loser && board.points[i].count > 0) {
      return true;
    }
  }
  return false;
};
var calculatePipCount = (board, player) => {
  let pip = 0;
  if (player === "WHITE") {
    pip += board.bar.WHITE * 25;
    for (let i = 0; i < 24; i++) {
      if (board.points[i].owner === "WHITE") {
        pip += board.points[i].count * (i + 1);
      }
    }
  } else {
    pip += board.bar.BLACK * 25;
    for (let i = 0; i < 24; i++) {
      if (board.points[i].owner === "BLACK") {
        pip += board.points[i].count * (24 - i);
      }
    }
  }
  return pip;
};

// src/engine/turnUtils.ts
var applySequence = (board, player, moves, forbidHitAndHideInHome = false) => {
  const next = cloneBoard(board);
  const opponent = getOpponent(player);
  for (const move of moves) {
    if (move.from === "BAR") {
      next.bar[player]--;
    } else {
      const src = next.points[move.from];
      src.count--;
      if (src.count === 0) src.owner = null;
    }
    if (move.to === "OFF") {
      next.borneOff[player]++;
    } else {
      if (move.isHit) {
        next.bar[opponent]++;
        next.points[move.to].count = 0;
        next.points[move.to].owner = null;
      }
      next.points[move.to].owner = player;
      next.points[move.to].count++;
      if (forbidHitAndHideInHome && move.isHomeBoardHit && !next.lockedHomeHitPoints.includes(move.to)) {
        next.lockedHomeHitPoints.push(move.to);
      }
    }
  }
  return next;
};

// src/engine/nn.ts
var NN_INPUTS = 150;
var isRacePosition = (board) => {
  if (board.bar.WHITE > 0 || board.bar.BLACK > 0) return false;
  let maxWhite = -1;
  let minBlack = 24;
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.count === 0) continue;
    if (pt.owner === "WHITE" && i > maxWhite) maxWhite = i;
    if (pt.owner === "BLACK" && i < minBlack) minBlack = i;
  }
  return maxWhite === -1 || minBlack === 24 || maxWhite < minBlack;
};
var encodeFeatures = (board, player, out = new Float32Array(NN_INPUTS)) => {
  out.fill(0);
  const opp = getOpponent(player);
  let myPip = 0;
  let oppPip = 0;
  for (let point = 0; point < 24; point++) {
    const pt = board.points[point];
    const rel = player === "WHITE" ? point : 23 - point;
    const base = rel * 6;
    if (pt.owner === player) {
      if (pt.count >= 1) out[base] = 1;
      if (pt.count >= 2) out[base + 1] = 1;
      if (pt.count >= 3) out[base + 2] = 1;
      myPip += pt.count * (rel + 1);
    } else if (pt.owner === opp) {
      if (pt.count >= 1) out[base + 3] = 1;
      if (pt.count >= 2) out[base + 4] = 1;
      if (pt.count >= 3) out[base + 5] = 1;
      oppPip += pt.count * (24 - rel);
    }
  }
  out[144] = Math.min(2, board.bar[player]) / 2;
  out[145] = Math.min(2, board.bar[opp]) / 2;
  out[146] = board.borneOff[player] / 15;
  out[147] = board.borneOff[opp] / 15;
  out[148] = (oppPip + board.bar[opp] * 25 - (myPip + board.bar[player] * 25)) / 150;
  out[149] = isRacePosition(board) ? 1 : 0;
  return out;
};
var forwardWithHidden = (w, x, hidden) => {
  const h = w.b1.length;
  for (let j = 0; j < h; j++) {
    let sum = w.b1[j];
    const off = j * NN_INPUTS;
    for (let i = 0; i < NN_INPUTS; i++) sum += w.w1[off + i] * x[i];
    hidden[j] = sum > 0 ? sum : 0;
  }
  let out = w.b2[0];
  for (let j = 0; j < h; j++) out += w.w2[j] * hidden[j];
  return out;
};
var forward = (w, x, hiddenScratch) => {
  const hidden = hiddenScratch && hiddenScratch.length >= w.b1.length ? hiddenScratch : new Float32Array(w.b1.length);
  return forwardWithHidden(w, x, hidden);
};
var decodeWeightsB64 = (b64) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const total = all.length;
  const hidden = (total - 1) / (NN_INPUTS + 2);
  if (!Number.isInteger(hidden) || hidden <= 0) throw new Error("Invalid NN weights payload");
  const w1Len = hidden * NN_INPUTS;
  return {
    w1: all.subarray(0, w1Len),
    b1: all.subarray(w1Len, w1Len + hidden),
    w2: all.subarray(w1Len + hidden, w1Len + 2 * hidden),
    b2: all.subarray(total - 1, total)
  };
};

// src/engine/search.ts
var DICE_OUTCOMES = [];
for (let d1 = 1; d1 <= 6; d1++) {
  for (let d2 = d1; d2 <= 6; d2++) {
    DICE_OUTCOMES.push({ d1, d2, count: d1 === d2 ? 1 : 2 });
  }
}
var turnOutcomes = (board, player, dice, forbidHitAndHideInHome = false) => {
  const sequences = generateLegalTurnSequences(board, player, dice, forbidHitAndHideInHome);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const seq of sequences) {
    let end = applySequence(board, player, seq.moves, forbidHitAndHideInHome);
    end = { ...end, lockedHomeHitPoints: [] };
    const key = serializeBoardState(end);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ seq, end, key });
  }
  return out;
};
var terminalScore = (board, winner) => {
  const loser = getOpponent(winner);
  if (board.borneOff[loser] > 0) return 1;
  return isKoksiLoss(board, loser) ? 3 : 2;
};
var TimeoutError = class extends Error {
};
var searchBestSequence = (board, player, legalSequences, opts) => {
  if (legalSequences.length === 0) return null;
  const forbid = opts.forbidHitAndHideInHome ?? false;
  const deadline = opts.timeBudgetMs && opts.timeBudgetMs > 0 ? performance.now() + opts.timeBudgetMs : Infinity;
  const t0 = performance.now();
  const valueMemo = /* @__PURE__ */ new Map();
  const outcomeMemo = /* @__PURE__ */ new Map();
  const evalMemo = /* @__PURE__ */ new Map();
  let nodes = 0;
  const evalStatic = (b, p) => {
    const key = `${p}|${serializeBoardState(b)}`;
    let v = evalMemo.get(key);
    if (v === void 0) {
      const opp = getOpponent(p);
      if (b.borneOff[p] === 15) v = terminalScore(b, p);
      else if (b.borneOff[opp] === 15) v = -terminalScore(b, opp);
      else v = opts.evaluator(b, p);
      evalMemo.set(key, v);
    }
    return v;
  };
  const outcomesFor = (b, p, dice) => {
    const key = `${p}|${[...dice].sort().join("")}|${serializeBoardState(b)}`;
    let out = outcomeMemo.get(key);
    if (!out) {
      out = turnOutcomes(b, p, dice, forbid);
      outcomeMemo.set(key, out);
    }
    return out;
  };
  const valueForTurn = (b, turn, depth) => {
    const opp = getOpponent(turn);
    if (b.borneOff[turn] === 15) return terminalScore(b, turn);
    if (b.borneOff[opp] === 15) return -terminalScore(b, opp);
    if (depth <= 0) return evalStatic(b, turn);
    const key = `${turn}|${depth}|${serializeBoardState(b)}`;
    const cached = valueMemo.get(key);
    if (cached !== void 0) return cached;
    let total = 0;
    for (const { d1, d2, count } of DICE_OUTCOMES) {
      nodes++;
      if ((nodes & 255) === 0 && performance.now() > deadline) throw new TimeoutError();
      const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
      let outcomes = outcomesFor(b, turn, dice);
      if (outcomes.length === 0) {
        total += count * -valueForTurn(b, opp, depth - 1);
        continue;
      }
      if (depth >= 2 && opts.replyBeam && outcomes.length > opts.replyBeam) {
        outcomes = outcomes.map((o) => ({
          o,
          s: o.end.borneOff[turn] === 15 ? terminalScore(o.end, turn) : -evalStatic(o.end, opp)
        })).sort((a, b2) => b2.s - a.s).slice(0, opts.replyBeam).map((e) => e.o);
      }
      let bestForTurn = -Infinity;
      for (const o of outcomes) {
        const v = o.end.borneOff[turn] === 15 ? terminalScore(o.end, turn) : -valueForTurn(o.end, opp, depth - 1);
        if (v > bestForTurn) bestForTurn = v;
      }
      total += count * bestForTurn;
    }
    const result = total / 36;
    if (valueMemo.size > 3e5) valueMemo.clear();
    valueMemo.set(key, result);
    return result;
  };
  const candidates = [];
  const seen = /* @__PURE__ */ new Set();
  for (const seq of legalSequences) {
    let end = applySequence(board, player, seq.moves, forbid);
    end = { ...end, lockedHomeHitPoints: [] };
    const key = serializeBoardState(end);
    if (seen.has(key)) continue;
    seen.add(key);
    const staticScore = end.borneOff[player] === 15 ? terminalScore(end, player) : -opts.evaluator(end, getOpponent(player));
    candidates.push({ seq, end, key, staticScore });
  }
  candidates.sort((a, b) => b.staticScore - a.staticScore);
  const beamPool = opts.rootBeam && opts.rootBeam > 0 ? candidates.slice(0, opts.rootBeam) : candidates;
  let best = beamPool[0];
  let bestScore = best.staticScore;
  let depthCompleted = 0;
  for (let d = 1; d <= opts.depth; d++) {
    let iterBest = null;
    let iterScore = -Infinity;
    try {
      for (const c of beamPool) {
        const v = c.end.borneOff[player] === 15 ? terminalScore(c.end, player) : -valueForTurn(c.end, getOpponent(player), d);
        if (v > iterScore) {
          iterScore = v;
          iterBest = c;
        }
      }
    } catch (e) {
      if (e instanceof TimeoutError) break;
      throw e;
    }
    if (iterBest) {
      best = iterBest;
      bestScore = iterScore;
      depthCompleted = d;
    }
  }
  return {
    seq: best.seq,
    score: bestScore,
    nodes,
    ms: performance.now() - t0,
    depthCompleted
  };
};

// src/engine/race.ts
var DICE_OUTCOMES2 = [];
for (let d1 = 1; d1 <= 6; d1++) {
  for (let d2 = d1; d2 <= 6; d2++) {
    DICE_OUTCOMES2.push({ d1, d2, count: d1 === d2 ? 1 : 2 });
  }
}
var relDistance = (player, point) => player === "WHITE" ? point + 1 : 24 - point;
var raceStateOf = (board, player) => {
  const s = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.owner !== player || pt.count === 0) continue;
    const d = relDistance(player, i);
    if (d >= 1 && d <= 6) s[d - 1] += pt.count;
  }
  return s;
};
var raceMoves = (s, die) => {
  const out = [];
  for (let dist = 1; dist <= 6; dist++) {
    if (s[dist - 1] === 0) continue;
    if (dist === die) {
      const ns = [...s];
      ns[dist - 1]--;
      out.push(ns);
    } else if (dist > die) {
      const ns = [...s];
      ns[dist - 1]--;
      ns[dist - die - 1]++;
      out.push(ns);
    } else {
      let further = false;
      for (let k = dist; k < 6; k++) if (s[k] > 0) further = true;
      if (!further) {
        const ns = [...s];
        ns[dist - 1]--;
        out.push(ns);
      }
    }
  }
  return out;
};
var raceMemo = /* @__PURE__ */ new Map();
var expectedRolls = (state) => {
  if (state.every((c) => c === 0)) return 0;
  const key = state.join(",");
  const memo = raceMemo.get(key);
  if (memo !== void 0) return memo;
  let total = 0;
  for (const { d1, d2, count } of DICE_OUTCOMES2) {
    const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
    let bestMaxDice = -1;
    let bestSum = 0;
    let bestWays = 0;
    const finishBranch = (e, usedMoves) => {
      if (usedMoves > bestMaxDice) {
        bestMaxDice = usedMoves;
        bestSum = e;
        bestWays = 1;
      } else if (usedMoves === bestMaxDice) {
        bestSum += e;
        bestWays++;
      }
    };
    const explore = (s, rem, usedMoves) => {
      if (rem.length === 0) {
        finishBranch(expectedRolls(s), usedMoves);
        return;
      }
      let any = false;
      const tried = /* @__PURE__ */ new Set();
      for (let i = 0; i < rem.length; i++) {
        if (tried.has(rem[i])) continue;
        tried.add(rem[i]);
        const nexts = raceMoves(s, rem[i]);
        for (const ns of nexts) {
          any = true;
          explore(ns, [...rem.slice(0, i), ...rem.slice(i + 1)], usedMoves + 1);
        }
      }
      if (!any) finishBranch(expectedRolls(s), usedMoves);
    };
    explore(state, dice, 0);
    const avg = bestWays > 0 ? bestSum / bestWays : expectedRolls(state);
    total += count / 36 * avg;
  }
  const result = 1 + total;
  if (raceMemo.size > 1e5) raceMemo.clear();
  raceMemo.set(key, result);
  return result;
};
var raceEquity = (board, player) => {
  if (board.borneOff[player] === 15) return 3;
  const opp = getOpponent(player);
  if (board.borneOff[opp] === 15) return -3;
  if (board.bar.WHITE > 0 || board.bar.BLACK > 0) return 0;
  let myE = 0;
  let oppE = 0;
  let mineHome = true;
  let oppHome = true;
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.count === 0) continue;
    if (pt.owner === "WHITE") {
      const d = i + 1;
      if (d > 6) mineHome = false;
      myE += pt.count * d * (1 / 8.5);
    } else {
      const d = 24 - i;
      if (d > 6) oppHome = false;
      oppE += pt.count * d * (1 / 8.5);
    }
  }
  const me = player === "WHITE" ? myE : oppE;
  const them = player === "WHITE" ? oppE : myE;
  const myHome = player === "WHITE" ? mineHome : oppHome;
  const theirHome = player === "WHITE" ? oppHome : mineHome;
  const eMe = myHome ? expectedRolls(raceStateOf(board, player)) : 1 + me;
  const eThem = theirHome ? expectedRolls(raceStateOf(board, opp)) : 1 + them;
  let value = (eThem - eMe) * 0.45;
  if (board.borneOff[opp] === 0 && eThem - eMe > 1.5) value += 0.35;
  if (board.borneOff[player] === 0 && eMe - eThem > 1.5) value -= 0.35;
  return value;
};

// src/engine/evaluate.ts
var makeEngineEvaluator = (weights) => {
  const x = new Float32Array(150);
  const hidden = new Float32Array(weights.b1.length);
  return (board, player) => {
    if (isRacePosition(board)) return raceEquity(board, player);
    encodeFeatures(board, player, x);
    return forward(weights, x, hidden);
  };
};

// src/engine/nnWeights.ts
var NN_WEIGHTS_B64 = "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";
var NN_WEIGHTS = decodeWeightsB64(NN_WEIGHTS_B64);

// src/engine/ai.ts
var DICE_ROLL_PROBABILITIES = [];
for (let d1 = 1; d1 <= 6; d1++) {
  for (let d2 = d1; d2 <= 6; d2++) {
    DICE_ROLL_PROBABILITIES.push({
      dice: [d1, d2],
      prob: d1 === d2 ? 1 / 36 : 2 / 36
    });
  }
}
var DIST_SHOT_ROLLS = {
  1: 11,
  // direct 1
  2: 12,
  // direct 2 + 1-1
  3: 14,
  // direct 3 + 2-1, 1-2, 1-1
  4: 15,
  // direct 4 + 3-1, 1-3, 2-2, 1-1
  5: 15,
  // direct 5 + 4-1, 1-4, 3-2, 2-3
  6: 17,
  // direct 6 + combinations
  7: 6,
  // indirect combinations
  8: 6,
  9: 5,
  10: 3,
  11: 2,
  12: 3
};
var isPureRace = (board) => {
  if (board.bar.WHITE > 0 || board.bar.BLACK > 0) return false;
  if (board.borneOff.WHITE === 15 || board.borneOff.BLACK === 15) return true;
  let maxWhite = -1;
  let minBlack = 24;
  for (let i = 0; i < 24; i++) {
    if (board.points[i].owner === "WHITE" && board.points[i].count > 0) {
      if (i > maxWhite) maxWhite = i;
    }
    if (board.points[i].owner === "BLACK" && board.points[i].count > 0) {
      if (i < minBlack) minBlack = i;
    }
  }
  if (maxWhite === -1 || minBlack === 24) return true;
  return maxWhite < minBlack;
};
var countHomePoints = (board, player) => {
  const start = player === "WHITE" ? 0 : 18;
  const end = player === "WHITE" ? 5 : 23;
  let count = 0;
  for (let i = start; i <= end; i++) {
    if (board.points[i].owner === player && board.points[i].count >= 2) {
      count++;
    }
  }
  return count;
};
var calculateBlotRisk = (board, player, pointIndex) => {
  const opponent = getOpponent(player);
  let totalHitRolls = 0;
  if (board.bar[opponent] > 0) {
    if (player === "BLACK" && pointIndex >= 18 && pointIndex <= 23) {
      const dieNeeded = 24 - pointIndex;
      if (dieNeeded >= 1 && dieNeeded <= 6) {
        totalHitRolls += 11;
      }
    } else if (player === "WHITE" && pointIndex >= 0 && pointIndex <= 5) {
      const dieNeeded = pointIndex + 1;
      if (dieNeeded >= 1 && dieNeeded <= 6) {
        totalHitRolls += 11;
      }
    }
  }
  for (let q = 0; q < 24; q++) {
    if (board.points[q].owner === opponent && board.points[q].count > 0) {
      const dist = player === "BLACK" ? q - pointIndex : pointIndex - q;
      if (dist >= 1 && dist <= 12) {
        const rolls = DIST_SHOT_ROLLS[dist] || 0;
        totalHitRolls = Math.min(35, totalHitRolls + rolls * 0.7);
      }
    }
  }
  return Math.min(1, totalHitRolls / 36);
};
var evaluateBoard = (board, player, difficulty = "SKILLED", personality) => {
  const opponent = getOpponent(player);
  const pureRace = isPureRace(board);
  const effectivePersonality = personality || (difficulty === "GRANDMASTER" ? "MASTER" : void 0);
  const myPip = calculatePipCount(board, player);
  const oppPip = calculatePipCount(board, opponent);
  if (pureRace) {
    const borneOffDiff = board.borneOff[player] * 45 - board.borneOff[opponent] * 45;
    const pipDiff = (oppPip - myPip) * 3;
    let distributionPenalty = 0;
    const deepPoint = player === "WHITE" ? 0 : 23;
    if (board.points[deepPoint].owner === player && board.points[deepPoint].count > 3) {
      distributionPenalty = (board.points[deepPoint].count - 3) * 5;
    }
    return borneOffDiff + pipDiff - distributionPenalty;
  }
  let pipWeight = 1.8;
  let barWeight = 26;
  let homePointWeight = 16;
  let blotSafetyWeight = 1;
  let primeWeight = 18;
  let anchorWeight = 16;
  if (difficulty === "BEGINNER") {
    pipWeight = 1.2;
    barWeight = 16;
    homePointWeight = 10;
    blotSafetyWeight = 0.6;
    primeWeight = 10;
    anchorWeight = 8;
  } else if (difficulty === "AMATEUR") {
    pipWeight = 1.5;
    barWeight = 22;
    homePointWeight = 14;
    blotSafetyWeight = 0.85;
    primeWeight = 14;
    anchorWeight = 12;
  } else if (difficulty === "GRANDMASTER") {
    pipWeight = 2.2;
    barWeight = 32;
    homePointWeight = 22;
    blotSafetyWeight = 1.35;
    primeWeight = 24;
    anchorWeight = 20;
  }
  if (effectivePersonality === "AGGRESSIVE") {
    barWeight *= 1.35;
    blotSafetyWeight *= 0.8;
  } else if (effectivePersonality === "CAUTIOUS") {
    blotSafetyWeight *= 1.45;
    anchorWeight *= 1.3;
    homePointWeight *= 1.2;
  } else if (effectivePersonality === "MASTER") {
    barWeight *= 1.2;
    primeWeight *= 1.25;
    homePointWeight *= 1.25;
    anchorWeight *= 1.2;
  }
  const pipScore = (oppPip - myPip) * pipWeight;
  const borneOffScore = (board.borneOff[player] - board.borneOff[opponent]) * 35;
  const barScore = (board.bar[opponent] - board.bar[player]) * barWeight;
  const oppHomePoints = countHomePoints(board, opponent);
  const myHomePoints = countHomePoints(board, player);
  const oppBoardDangerMultiplier = 0.8 + oppHomePoints * 0.35;
  let blotScore = 0;
  for (let i = 0; i < 24; i++) {
    const point = board.points[i];
    if (point.owner === player && point.count === 1) {
      const hitProb = calculateBlotRisk(board, player, i);
      if (hitProb > 0.01) {
        const pipsLost = player === "WHITE" ? 24 - i : i + 1;
        const blotPenalty = (14 + pipsLost * 0.9) * hitProb * oppBoardDangerMultiplier * blotSafetyWeight;
        blotScore -= blotPenalty;
      }
    }
    if (point.owner === opponent && point.count === 1) {
      const oppHitProb = calculateBlotRisk(board, opponent, i);
      if (oppHitProb > 0.01) {
        const oppPipsLost = opponent === "WHITE" ? 24 - i : i + 1;
        blotScore += (10 + oppPipsLost * 0.6) * oppHitProb;
      }
    }
  }
  const homeBoardValues = [0, 12, 26, 44, 68, 100, 150];
  const homeBoardScore = (homeBoardValues[Math.min(6, myHomePoints)] - homeBoardValues[Math.min(6, oppHomePoints)]) * (homePointWeight / 16);
  let strategicPointsScore = 0;
  const myGoldenPoint = player === "WHITE" ? 4 : 19;
  const oppGoldenPoint = player === "WHITE" ? 19 : 4;
  const myBarPoint = player === "WHITE" ? 6 : 17;
  const oppBarPoint = player === "WHITE" ? 17 : 6;
  if (board.points[myGoldenPoint].owner === player && board.points[myGoldenPoint].count >= 2) {
    strategicPointsScore += 24;
  }
  if (board.points[myBarPoint].owner === player && board.points[myBarPoint].count >= 2) {
    strategicPointsScore += 16;
  }
  if (board.points[oppGoldenPoint].owner === player && board.points[oppGoldenPoint].count >= 2) {
    strategicPointsScore += 26;
  }
  if (board.points[oppGoldenPoint].owner === opponent && board.points[oppGoldenPoint].count >= 2) {
    strategicPointsScore -= 24;
  }
  if (board.points[oppBarPoint].owner === opponent && board.points[oppBarPoint].count >= 2) {
    strategicPointsScore -= 16;
  }
  if (board.points[myGoldenPoint].owner === opponent && board.points[myGoldenPoint].count >= 2) {
    strategicPointsScore -= 26;
  }
  const calcMaxPrime = (p) => {
    let max = 0;
    let curr = 0;
    for (let i = 0; i < 24; i++) {
      if (board.points[i].owner === p && board.points[i].count >= 2) {
        curr++;
        if (curr > max) max = curr;
      } else {
        curr = 0;
      }
    }
    return max;
  };
  const getPrimeBonus = (primeLen) => {
    if (primeLen === 3) return 14;
    if (primeLen === 4) return 32;
    if (primeLen === 5) return 60;
    if (primeLen >= 6) return 110;
    return 0;
  };
  const primeScore = (getPrimeBonus(calcMaxPrime(player)) - getPrimeBonus(calcMaxPrime(opponent))) * (primeWeight / 18);
  const calcAnchors = (p) => {
    const homeStart = p === "WHITE" ? 18 : 0;
    const homeEnd = p === "WHITE" ? 23 : 5;
    const oppGold = p === "WHITE" ? 19 : 4;
    let total = 0;
    for (let i = homeStart; i <= homeEnd; i++) {
      if (i !== oppGold && board.points[i].owner === p && board.points[i].count >= 2) {
        total++;
      }
    }
    return total;
  };
  const anchorScore = (calcAnchors(player) - calcAnchors(opponent)) * anchorWeight;
  const myStartPoint = player === "WHITE" ? 23 : 0;
  const oppStartPoint = player === "WHITE" ? 0 : 23;
  const myBackCount = board.points[myStartPoint].owner === player ? board.points[myStartPoint].count : 0;
  const oppBackCount = board.points[oppStartPoint].owner === opponent ? board.points[oppStartPoint].count : 0;
  const backCheckersScore = (oppBackCount - myBackCount) * 8;
  let marsBonus = 0;
  if (board.borneOff[opponent] === 0 && board.borneOff[player] >= 6) {
    marsBonus += (board.borneOff[player] - 5) * 8;
    if (board.bar[opponent] > 0 || oppBackCount >= 2) {
      marsBonus += 25;
    }
  }
  if (board.borneOff[player] === 0 && board.borneOff[opponent] >= 6) {
    marsBonus -= (board.borneOff[opponent] - 5) * 8;
    if (board.bar[player] > 0 || myBackCount >= 2) {
      marsBonus -= 25;
    }
  }
  return pipScore + borneOffScore + barScore + blotScore + homeBoardScore + strategicPointsScore + primeScore + anchorScore + backCheckersScore + marsBonus;
};
var cachedNNEvaluator = null;
var getNNEvaluator = () => {
  if (!cachedNNEvaluator) cachedNNEvaluator = makeEngineEvaluator(NN_WEIGHTS);
  return cachedNNEvaluator;
};
var chooseBestMoveSequence = (board, player, legalSequences, difficulty, personality, options = {}) => {
  if (legalSequences.length === 0) return null;
  if (legalSequences.length === 1) return legalSequences[0];
  if (difficulty === "SKILLED" || difficulty === "GRANDMASTER") {
    const isGM = difficulty === "GRANDMASTER";
    const result = searchBestSequence(board, player, legalSequences, {
      evaluator: getNNEvaluator(),
      depth: options.depth ?? 1,
      rootBeam: options.rootBeam ?? (isGM ? 16 : 6),
      replyBeam: options.replyBeam,
      timeBudgetMs: options.timeBudgetMs ?? (isGM ? 1500 : 500),
      forbidHitAndHideInHome: options.forbidHitAndHideInHome ?? false
    });
    return result ? result.seq : null;
  }
  const uniqueSequences = [];
  const seenStates = /* @__PURE__ */ new Set();
  for (const seq of legalSequences) {
    let b = board;
    for (const m of seq.moves) {
      b = applySingleMove(b, player, m);
    }
    const key = serializeBoardState(b);
    if (!seenStates.has(key)) {
      seenStates.add(key);
      uniqueSequences.push(seq);
    }
  }
  const candidates = uniqueSequences.length > 0 ? uniqueSequences : legalSequences;
  if (candidates.length === 1) return candidates[0];
  const effectivePersonality = personality;
  const evaluateSequenceResult = (seq) => {
    let b = board;
    for (const m of seq.moves) {
      b = applySingleMove(b, player, m);
    }
    const finalBoard = { ...b, lockedHomeHitPoints: [] };
    return evaluateBoard(finalBoard, player, difficulty, effectivePersonality);
  };
  if (difficulty === "BEGINNER") {
    if (Math.random() < 0.25) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    const scored = candidates.map((seq) => ({
      seq,
      score: evaluateSequenceResult(seq) + (Math.random() * 50 - 25)
    }));
    scored.sort((a, b) => b.score - a.score);
    const topChoices = scored.slice(0, Math.min(3, scored.length));
    const pick = topChoices[Math.floor(Math.random() * topChoices.length)];
    return pick.seq;
  }
  if (difficulty === "AMATEUR") {
    const scored = candidates.map((seq) => ({
      seq,
      score: evaluateSequenceResult(seq) + (Math.random() * 16 - 8)
    }));
    scored.sort((a, b) => b.score - a.score);
    if (scored.length > 1 && Math.random() < 0.1) {
      return scored[1].seq;
    }
    return scored[0].seq;
  }
  if (difficulty === "SKILLED") {
    let bestSeq = candidates[0];
    let bestScore = -Infinity;
    for (const seq of candidates) {
      const score = evaluateSequenceResult(seq);
      if (score > bestScore) {
        bestScore = score;
        bestSeq = seq;
      }
    }
    return bestSeq;
  }
  const scoredCandidates = candidates.map((seq) => ({
    seq,
    score1Ply: evaluateSequenceResult(seq)
  }));
  scoredCandidates.sort((a, b) => b.score1Ply - a.score1Ply);
  if (scoredCandidates.length === 1 || scoredCandidates[0].score1Ply - scoredCandidates[1].score1Ply > 25) {
    return scoredCandidates[0].seq;
  }
  const topCandidates = scoredCandidates.slice(0, Math.min(3, scoredCandidates.length));
  let bestGMSeq = topCandidates[0].seq;
  let bestGMScore = -Infinity;
  const opponent = getOpponent(player);
  for (const { seq } of topCandidates) {
    let b = board;
    for (const m of seq.moves) {
      b = applySingleMove(b, player, m);
    }
    const endTurnBoard = { ...b, lockedHomeHitPoints: [] };
    let expectedOpponentScore = 0;
    for (const roll of DICE_ROLL_PROBABILITIES) {
      const oppDice = roll.dice[0] === roll.dice[1] ? [roll.dice[0], roll.dice[0], roll.dice[0], roll.dice[0]] : [roll.dice[0], roll.dice[1]];
      const oppSequences = generateLegalTurnSequences(endTurnBoard, opponent, oppDice);
      if (oppSequences.length === 0) {
        expectedOpponentScore += roll.prob * evaluateBoard(endTurnBoard, player, "GRANDMASTER", "MASTER");
      } else {
        let minPlayerScore = Infinity;
        for (const oppSeq of oppSequences) {
          let oppBoard = endTurnBoard;
          for (const om of oppSeq.moves) {
            oppBoard = applySingleMove(oppBoard, opponent, om);
          }
          const pScore = evaluateBoard(oppBoard, player, "GRANDMASTER", "MASTER");
          if (pScore < minPlayerScore) {
            minPlayerScore = pScore;
          }
        }
        expectedOpponentScore += roll.prob * minPlayerScore;
      }
    }
    if (expectedOpponentScore > bestGMScore) {
      bestGMScore = expectedOpponentScore;
      bestGMSeq = seq;
    }
  }
  return bestGMSeq;
};
export {
  chooseBestMoveSequence,
  generateLegalTurnSequences
};
