/* Faux Hollows solver core — adapted from JoshuaEN/ffxiv-faux-hollows
 * (https://github.com/JoshuaEN/ffxiv-faux-hollows, https://faux.joshuaen.com/),
 * upstream commit ff0918de32043dd623f8f4f919507235d92eac52,
 * community placement data from u/Ylandah's Community Data Spreadsheet.
 * Copyright (C) JoshuaEN and contributors. Licensed under GNU AGPL-3.0;
 * see LICENSE in https://github.com/p84183/ffxiv-fashion-report .
 * Modified 2026-12-21: bundled from the vendored upstream source in
 * vendor/faux-hollows/ (src/game/ + src/helpers.ts, community-data-
 * recursive-fast solver) with esbuild via scripts/build_faux_solver.sh;
 * interface in site/faux.js. This program is distributed WITHOUT ANY
 * WARRANTY; see the GNU Affero General Public License for details.
 */
var FauxSolver = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    Board: () => Board,
    SmartFillTileState: () => SmartFillTileState,
    SolveStep: () => SolveStep,
    SuggestTileState: () => SuggestTileState,
    TileState: () => TileState,
    communityDataByIdentifier: () => communityDataByIdentifier
  });

  // src/helpers.ts
  function lengthAtLeast(arr, len) {
    return arr.length >= len;
  }
  function assertLengthAtLeast(arr, len) {
    if (!lengthAtLeast(arr, len)) {
      throw new Error(
        `Length of array is not at least ${len} (was ${arr.length})`
      );
    }
  }
  function lengthEquals(arr, len) {
    return arr.length === len;
  }
  function assertNever(value) {
    throw new Error(`Value ${value} is not never`);
  }
  function assert(value, message) {
    if (value) {
      return;
    }
    throw new Error(
      `Assertion failed, given value is not true (received ${value})${message !== void 0 ? message : ""}`
    );
  }
  function assertDefined(value, message) {
    if (value !== null && value !== void 0) {
      return;
    }
    throw new Error(
      `Assertion failed, given value is not defined (received ${value === null ? "null" : "undefined"})${message ?? ""}`
    );
  }

  // src/game/constants.ts
  var BOARD_WIDTH = 6;
  var BOARD_HEIGHT = 6;
  var BOARD_CELLS = BOARD_WIDTH * BOARD_HEIGHT;
  var MAX_BLOCKED = 5;

  // src/game/types/board-issue.ts
  var BoardIssue = class {
    constructor(severity, message, issueTiles) {
      this.severity = severity;
      this.message = message;
      this.issueTiles = issueTiles;
    }
  };

  // src/game/types/tile-states.ts
  var TileState = /* @__PURE__ */ ((TileState2) => {
    TileState2["Unknown"] = "Unknown";
    TileState2["Empty"] = "Empty";
    TileState2["Blocked"] = "Blocked";
    TileState2["Present"] = "Present";
    TileState2["Sword"] = "Sword";
    TileState2["Fox"] = "Fox";
    return TileState2;
  })(TileState || {});
  var SmartFillTileState = /* @__PURE__ */ ((SmartFillTileState2) => {
    SmartFillTileState2["SmartFillBlocked"] = "SmartFillBlocked";
    SmartFillTileState2["SmartFillPresent"] = "SmartFillPresent";
    SmartFillTileState2["SmartFillSword"] = "SmartFillSword";
    return SmartFillTileState2;
  })(SmartFillTileState || {});
  var SuggestTileState = /* @__PURE__ */ ((SuggestTileState2) => {
    SuggestTileState2["SuggestPresent"] = "SuggestPresent";
    SuggestTileState2["SuggestSword"] = "SuggestSword";
    SuggestTileState2["SuggestFox"] = "SuggestFox";
    return SuggestTileState2;
  })(SuggestTileState || {});

  // src/game/types/solve-state.ts
  var SolveStep = /* @__PURE__ */ ((SolveStep2) => {
    SolveStep2["FillBlocked"] = "FillBlocked";
    SolveStep2["FillSword"] = "FillSword";
    SolveStep2["FillPresent"] = "FillPresent";
    SolveStep2["SuggestTiles"] = "SuggestTiles";
    SolveStep2["SuggestFoxes"] = "SuggestFoxes";
    SolveStep2["Done"] = "Done";
    return SolveStep2;
  })(SolveStep || {});
  var SolveState = class {
    constructor(solveState, suggestions, finalWeights, maxTileWeight, solveStep, foxOdds, candidatePatterns) {
      this.solveState = solveState;
      this.suggestions = suggestions;
      this.finalWeights = finalWeights;
      this.maxTileWeight = maxTileWeight;
      this.solveStep = solveStep;
      this.foxOdds = foxOdds;
      this.candidatePatterns = candidatePatterns;
    }
    get totalCandidatePatterns() {
      return this.candidatePatterns?.length ?? null;
    }
    getSmartFill(index) {
      return this.solveState.getSmartFill(index);
    }
    getSuggestion(index) {
      return this.suggestions.get(index) ?? null;
    }
    getFinalWeight(index) {
      return this.finalWeights.get(index) ?? null;
    }
    getFoxOdds(index) {
      const foxDetails = this.foxOdds.get(index);
      if (foxDetails === void 0) {
        return null;
      }
      const foxesOnIndex = foxDetails.confirmedFoxes;
      const oddsOfPatternHavingFox = foxesOnIndex / (this.totalCandidatePatterns ?? 0);
      const oddsOfTileHavingFoxInPatternsWithFoxes = foxesOnIndex / foxDetails.totalFoxesForPatterns;
      return {
        confirmedFoxes: foxDetails.confirmedFoxes,
        odds: oddsOfPatternHavingFox * oddsOfTileHavingFoxInPatternsWithFoxes
      };
    }
    getMaxTileWeight() {
      return this.maxTileWeight;
    }
    getPatternIdentifier() {
      return this.solveState.getPatternIdentifier();
    }
    getCandidatePatterns() {
      return this.candidatePatterns?.slice() ?? null;
    }
  };
  var IndeterminateSolveState = class _IndeterminateSolveState {
    /**
     * User states represent the tiles the user has manually entered.
     */
    #userStates;
    /**
     * User states index list is a reverse lookup of tile state to a list of indexes.
     */
    #userStatesIndexList;
    /**
     * Smart fills represent a tile which has a known state based on the tiles the user has entered.
     * For example, if a user enters the top-left and bottom-right of a Sword,
     * the remaining four tiles which make up the Sword could automatically be determined (smart filled).
     * Generally speaking, smart fill can work off of process of elimination. So, a user may have entered none of the tiles of a type being smart filled.
     */
    #smartFills = /* @__PURE__ */ new Map();
    /**
     * Smart fills reverse is a reverse lookup of smart fill state to a list of indexes.
     */
    #smartFillsReverse = {
      ["Sword" /* Sword */]: [],
      ["Present" /* Present */]: [],
      ["Blocked" /* Blocked */]: []
    };
    /**
     * Suggestions represent the possibility for a tile to be in a particular state.
     * Some solvers use the numeric value of the suggestion as part of the final weight,
     * but there is no intrinsic meaning or unit of measure assigned to the numeric value beyond
     * zero (or absent) meaning the state is not possible, and greater than zero meaning the state is possible.
     */
    #suggestions = /* @__PURE__ */ new Map();
    /**
     * Final weights represent the "score" assigned to each tile by the solver.
     * The tile(s) with the highest final weight will be shown as suggestions in the UI.
     */
    #finalWeights = /* @__PURE__ */ new Map();
    /**
     * Identifier of the pattern, e.g. A or C→
     */
    #patternIdentifier = null;
    /**
     * Fox odds represent the odds of a fox being on a given index.
     */
    #foxOdds = /* @__PURE__ */ new Map();
    /**
     * Fox count is a count of the total number of possible foxes across all patterns.
     * Note that really this is currently intended to only be a flag, where greater than zero indicates a fox may still be possible to find.
     */
    #foxCount = 0;
    /**
     * List of patterns which could be present.
     */
    #candidatePatterns = null;
    /**
     * Flags indicating if each of the represented shapes have been fully found.
     */
    #solved = {
      ["Sword" /* Sword */]: false,
      ["Present" /* Present */]: false
    };
    constructor(userSelectedStates, userStatesIndexList) {
      this.#userStates = userSelectedStates.slice();
      this.#userStatesIndexList = userStatesIndexList;
    }
    getUserState(index) {
      return this.#userStates[index];
    }
    get userStatesIndexList() {
      return this.#userStatesIndexList;
    }
    anyUserStateSet() {
      for (const state of this.#userStates) {
        if (state !== "Blocked" /* Blocked */ && state !== "Unknown" /* Unknown */) {
          return true;
        }
      }
      return false;
    }
    getSmartFill(index) {
      return this.#smartFills.get(index) ?? null;
    }
    getSmartFillReversed(state) {
      return this.#smartFillsReverse[state].slice();
    }
    getSmartFillReversedCount(state) {
      return this.#smartFillsReverse[state].length;
    }
    getSuggestion(index) {
      return this.#suggestions.get(index) ?? null;
    }
    getFoxOdds(index) {
      return this.#foxOdds.get(index) ?? null;
    }
    getFinalWeight(index) {
      return this.#finalWeights.get(index) ?? null;
    }
    getPatternIdentifier() {
      return this.#patternIdentifier;
    }
    getCandidatePatterns() {
      return this.#candidatePatterns === null ? null : [...this.#candidatePatterns];
    }
    getSolved() {
      return { ...this.#solved };
    }
    anyFoxes() {
      return this.#foxCount > 0;
    }
    setSmartFill(index, state) {
      const currentState = this.#smartFills.get(index);
      if (void 0) {
        if (currentState !== void 0 && currentState !== state) {
          console.error(
            `${index} was already set to state ${this.#smartFills.get(index) ?? "undefined"}`
          );
        }
      }
      const userState = this.#userStates[index];
      if (userState !== "Unknown" /* Unknown */) {
        if (userState !== state) {
          throw new Error(
            `Attempted to assign smart-fill value to a value in conflict with user's own choice`
          );
        } else {
          return false;
        }
      }
      if (currentState === state) {
        return false;
      }
      this.#smartFills.set(index, state);
      if (currentState !== void 0) {
        this.#smartFillsReverse[currentState] = this.#smartFillsReverse[currentState].filter((i) => i === index);
      }
      this.#smartFillsReverse[state].push(index);
      return true;
    }
    setSolved(state, solved) {
      this.#solved[state] = solved;
    }
    addSuggestion(index, state, value) {
      if (value < 1) {
        throw new Error(`${value} must be greater than or equal to 1`);
      }
      const suggestion = this.#suggestions.get(index) ?? _IndeterminateSolveState.#createTileSuggestion();
      suggestion[state] += value;
      this.#suggestions.set(index, suggestion);
    }
    setFinalWeight(index, value, meta = {}) {
      const weight = this.#finalWeights.get(index);
      if (weight !== void 0) {
        throw new Error(
          `Final weight is already set for ${index} (set to ${weight.value}, new value ${value})`
        );
      }
      this.#finalWeights.set(index, { value, meta });
    }
    addConfirmedFoxOdd(index, totalFoxesForPattern) {
      const prev = this.#foxOdds.get(index) ?? {
        confirmedFoxes: 0,
        totalFoxesForPatterns: 0
      };
      this.#foxOdds.set(index, {
        confirmedFoxes: prev.confirmedFoxes + 1,
        totalFoxesForPatterns: prev.totalFoxesForPatterns + totalFoxesForPattern
      });
      this.#foxCount += 1;
    }
    setCandidatePatterns(candidatePatterns) {
      this.#candidatePatterns = candidatePatterns;
    }
    deleteSuggestionsAt(index) {
      return this.#suggestions.delete(index);
    }
    resetSuggestionsFor(state) {
      for (const [, suggestion] of this.#suggestions) {
        suggestion[state] = 0;
      }
    }
    resetSmartFillFor(state) {
      for (const index of this.#smartFillsReverse[state]) {
        this.#smartFills.delete(index);
      }
      this.#smartFillsReverse[state] = [];
    }
    isEmptyAt(index) {
      const userSetState = this.getUserState(index);
      const smartFillState = this.getSmartFill(index);
      if (userSetState === "Unknown" /* Unknown */ && smartFillState === null) {
        return true;
      }
      return false;
    }
    getStateEligibility(state, index) {
      const userSetState = this.getUserState(index);
      const smartFillState = this.getSmartFill(index);
      if (userSetState === state || smartFillState === state) {
        return 2 /* Present */;
      }
      if (userSetState === "Unknown" /* Unknown */ && smartFillState === null) {
        return 1 /* Empty */;
      }
      return 0 /* Taken */;
    }
    setPatternIdentifier(patternIdentifier) {
      if (this.#patternIdentifier !== null) {
        throw new Error(
          `Pattern Identifier has already been set to ${patternIdentifier}`
        );
      }
      this.#patternIdentifier = patternIdentifier;
    }
    finalize(solveStep) {
      let maxWeight = 0;
      for (let index = 0; index < BOARD_CELLS; index++) {
        const finalWeight = this.getFinalWeight(index);
        if (finalWeight !== null && finalWeight.value > maxWeight) {
          maxWeight = finalWeight.value;
        }
      }
      return new SolveState(
        this,
        this.#suggestions,
        this.#finalWeights,
        maxWeight,
        solveStep,
        this.#foxOdds,
        this.#candidatePatterns ?? null
      );
    }
    static #createTileSuggestion() {
      return {
        ["Blocked" /* Blocked */]: 0,
        ["Present" /* Present */]: 0,
        ["Sword" /* Sword */]: 0,
        ["Fox" /* Fox */]: 0
      };
    }
  };

  // src/game/generated-community-data.ts
  var communityDataBlocksToIdentifier = {
    "0": ["A\u2193"],
    "2": ["C\u2193", "D\u2192"],
    "3": ["B", "B\u2193", "D\u2193"],
    "4": ["C"],
    "5": ["A\u2190"],
    "6": ["C\u2190"],
    "7": ["A\u2190", "C", "C\u2192", "D"],
    "8": ["A", "B\u2190", "D\u2190", "D\u2193"],
    "9": ["A\u2192", "A\u2193", "B\u2192"],
    "10": ["A", "C\u2192", "C\u2193", "D\u2192"],
    "12": ["B\u2190", "B\u2192", "D\u2192"],
    "13": ["A", "A\u2192", "B"],
    "14": ["B\u2193", "C\u2190"],
    "15": ["B\u2190", "C"],
    "16": ["A\u2192", "B", "D\u2190", "D"],
    "17": ["C\u2190", "D\u2193"],
    "18": ["C\u2192", "D"],
    "19": ["A\u2190", "B\u2193", "D\u2192", "D\u2193"],
    "20": ["B\u2192", "C\u2193"],
    "21": ["B", "C\u2192"],
    "22": ["A\u2190", "A\u2193", "B\u2193"],
    "23": ["B\u2190", "B\u2192", "D\u2190"],
    "25": ["A\u2193", "C\u2190", "C", "D\u2190"],
    "26": ["A\u2190", "A", "B\u2190"],
    "27": ["A\u2193", "B\u2192", "D", "D\u2192"],
    "28": ["A\u2192", "C\u2190", "C\u2193", "D\u2193"],
    "29": ["C\u2192"],
    "30": ["A\u2192"],
    "31": ["C\u2193"],
    "32": ["B", "B\u2193", "D"],
    "33": ["C", "D\u2190"],
    "35": ["A"],
    "5,7": ["A\u2190"],
    "0,9": ["A\u2193"],
    "4,7": ["C"],
    "3,8": ["D\u2193"],
    "5,19": ["A\u2190"],
    "5,22": ["A\u2190"],
    "5,26": ["A\u2190"],
    "7,19": ["A\u2190"],
    "7,22": ["A\u2190"],
    "7,26": ["A\u2190"],
    "8,10": ["A"],
    "8,13": ["A"],
    "8,26": ["A", "B\u2190"],
    "8,35": ["A"],
    "9,13": ["A\u2192"],
    "9,16": ["A\u2192"],
    "9,28": ["A\u2192"],
    "9,30": ["A\u2192"],
    "0,22": ["A\u2193"],
    "0,25": ["A\u2193"],
    "0,27": ["A\u2193"],
    "9,22": ["A\u2193"],
    "9,25": ["A\u2193"],
    "9,27": ["A\u2193", "B\u2192"],
    "8,12": ["B\u2190"],
    "8,15": ["B\u2190"],
    "8,23": ["B\u2190", "D\u2190"],
    "3,13": ["B"],
    "3,16": ["B"],
    "3,21": ["B"],
    "3,32": ["B", "B\u2193"],
    "9,12": ["B\u2192"],
    "9,20": ["B\u2192"],
    "9,23": ["B\u2192"],
    "3,14": ["B\u2193"],
    "3,19": ["B\u2193", "D\u2193"],
    "3,22": ["B\u2193"],
    "6,14": ["C\u2190"],
    "6,17": ["C\u2190"],
    "6,25": ["C\u2190"],
    "6,28": ["C\u2190"],
    "4,15": ["C"],
    "4,25": ["C"],
    "4,33": ["C"],
    "7,15": ["C"],
    "7,25": ["C"],
    "7,33": ["C"],
    "7,10": ["C\u2192"],
    "7,18": ["C\u2192", "D"],
    "7,21": ["C\u2192"],
    "7,29": ["C\u2192"],
    "2,10": ["C\u2193", "D\u2192"],
    "2,20": ["C\u2193"],
    "2,28": ["C\u2193"],
    "2,31": ["C\u2193"],
    "8,16": ["D\u2190"],
    "8,25": ["D\u2190"],
    "8,33": ["D\u2190"],
    "7,16": ["D"],
    "7,27": ["D"],
    "7,32": ["D"],
    "2,12": ["D\u2192"],
    "2,19": ["D\u2192"],
    "2,27": ["D\u2192"],
    "3,17": ["D\u2193"],
    "3,28": ["D\u2193"],
    "8,17": ["D\u2193"],
    "8,19": ["D\u2193"],
    "8,28": ["D\u2193"],
    "19,22": ["A\u2190", "B\u2193"],
    "19,26": ["A\u2190"],
    "22,26": ["A\u2190"],
    "10,13": ["A"],
    "10,26": ["A"],
    "10,35": ["A"],
    "13,26": ["A"],
    "13,35": ["A"],
    "26,35": ["A"],
    "13,16": ["A\u2192", "B"],
    "13,28": ["A\u2192"],
    "13,30": ["A\u2192"],
    "16,28": ["A\u2192"],
    "16,30": ["A\u2192"],
    "28,30": ["A\u2192"],
    "22,25": ["A\u2193"],
    "22,27": ["A\u2193"],
    "25,27": ["A\u2193"],
    "12,15": ["B\u2190"],
    "12,23": ["B\u2190", "B\u2192"],
    "12,26": ["B\u2190"],
    "15,23": ["B\u2190"],
    "15,26": ["B\u2190"],
    "23,26": ["B\u2190"],
    "13,21": ["B"],
    "13,32": ["B"],
    "16,21": ["B"],
    "16,32": ["B", "D"],
    "21,32": ["B"],
    "12,20": ["B\u2192"],
    "12,27": ["B\u2192", "D\u2192"],
    "20,23": ["B\u2192"],
    "20,27": ["B\u2192"],
    "23,27": ["B\u2192"],
    "14,19": ["B\u2193"],
    "14,22": ["B\u2193"],
    "14,32": ["B\u2193"],
    "19,32": ["B\u2193"],
    "22,32": ["B\u2193"],
    "14,17": ["C\u2190"],
    "14,25": ["C\u2190"],
    "14,28": ["C\u2190"],
    "17,25": ["C\u2190"],
    "17,28": ["C\u2190", "D\u2193"],
    "25,28": ["C\u2190"],
    "15,25": ["C"],
    "15,33": ["C"],
    "25,33": ["C", "D\u2190"],
    "10,18": ["C\u2192"],
    "10,21": ["C\u2192"],
    "10,29": ["C\u2192"],
    "18,21": ["C\u2192"],
    "18,29": ["C\u2192"],
    "21,29": ["C\u2192"],
    "10,20": ["C\u2193"],
    "10,28": ["C\u2193"],
    "10,31": ["C\u2193"],
    "20,28": ["C\u2193"],
    "20,31": ["C\u2193"],
    "28,31": ["C\u2193"],
    "16,23": ["D\u2190"],
    "16,25": ["D\u2190"],
    "16,33": ["D\u2190"],
    "23,25": ["D\u2190"],
    "23,33": ["D\u2190"],
    "16,18": ["D"],
    "16,27": ["D"],
    "18,27": ["D"],
    "18,32": ["D"],
    "27,32": ["D"],
    "10,12": ["D\u2192"],
    "10,19": ["D\u2192"],
    "10,27": ["D\u2192"],
    "12,19": ["D\u2192"],
    "19,27": ["D\u2192"],
    "17,19": ["D\u2193"],
    "19,28": ["D\u2193"],
    "5,7,19": ["A\u2190"],
    "5,7,22": ["A\u2190"],
    "5,7,26": ["A\u2190"],
    "0,9,22": ["A\u2193"],
    "0,9,25": ["A\u2193"],
    "0,9,27": ["A\u2193"],
    "4,7,15": ["C"],
    "4,7,25": ["C"],
    "4,7,33": ["C"],
    "3,8,17": ["D\u2193"],
    "3,8,19": ["D\u2193"],
    "3,8,28": ["D\u2193"],
    "5,19,22": ["A\u2190"],
    "5,19,26": ["A\u2190"],
    "5,22,26": ["A\u2190"],
    "7,19,22": ["A\u2190"],
    "7,19,26": ["A\u2190"],
    "7,22,26": ["A\u2190"],
    "8,10,13": ["A"],
    "8,10,26": ["A"],
    "8,10,35": ["A"],
    "8,13,26": ["A"],
    "8,13,35": ["A"],
    "8,26,35": ["A"],
    "9,13,16": ["A\u2192"],
    "9,13,28": ["A\u2192"],
    "9,13,30": ["A\u2192"],
    "9,16,28": ["A\u2192"],
    "9,16,30": ["A\u2192"],
    "9,28,30": ["A\u2192"],
    "0,22,25": ["A\u2193"],
    "0,22,27": ["A\u2193"],
    "0,25,27": ["A\u2193"],
    "9,22,25": ["A\u2193"],
    "9,22,27": ["A\u2193"],
    "9,25,27": ["A\u2193"],
    "8,12,15": ["B\u2190"],
    "8,12,23": ["B\u2190"],
    "8,12,26": ["B\u2190"],
    "8,15,23": ["B\u2190"],
    "8,15,26": ["B\u2190"],
    "8,23,26": ["B\u2190"],
    "3,13,16": ["B"],
    "3,13,21": ["B"],
    "3,13,32": ["B"],
    "3,16,21": ["B"],
    "3,16,32": ["B"],
    "3,21,32": ["B"],
    "9,12,20": ["B\u2192"],
    "9,12,23": ["B\u2192"],
    "9,12,27": ["B\u2192"],
    "9,20,23": ["B\u2192"],
    "9,20,27": ["B\u2192"],
    "9,23,27": ["B\u2192"],
    "3,14,19": ["B\u2193"],
    "3,14,22": ["B\u2193"],
    "3,14,32": ["B\u2193"],
    "3,19,22": ["B\u2193"],
    "3,19,32": ["B\u2193"],
    "3,22,32": ["B\u2193"],
    "6,14,17": ["C\u2190"],
    "6,14,25": ["C\u2190"],
    "6,14,28": ["C\u2190"],
    "6,17,25": ["C\u2190"],
    "6,17,28": ["C\u2190"],
    "6,25,28": ["C\u2190"],
    "4,15,25": ["C"],
    "4,15,33": ["C"],
    "4,25,33": ["C"],
    "7,15,25": ["C"],
    "7,15,33": ["C"],
    "7,25,33": ["C"],
    "7,10,18": ["C\u2192"],
    "7,10,21": ["C\u2192"],
    "7,10,29": ["C\u2192"],
    "7,18,21": ["C\u2192"],
    "7,18,29": ["C\u2192"],
    "7,21,29": ["C\u2192"],
    "2,10,20": ["C\u2193"],
    "2,10,28": ["C\u2193"],
    "2,10,31": ["C\u2193"],
    "2,20,28": ["C\u2193"],
    "2,20,31": ["C\u2193"],
    "2,28,31": ["C\u2193"],
    "8,16,23": ["D\u2190"],
    "8,16,25": ["D\u2190"],
    "8,16,33": ["D\u2190"],
    "8,23,25": ["D\u2190"],
    "8,23,33": ["D\u2190"],
    "8,25,33": ["D\u2190"],
    "7,16,18": ["D"],
    "7,16,27": ["D"],
    "7,16,32": ["D"],
    "7,18,27": ["D"],
    "7,18,32": ["D"],
    "7,27,32": ["D"],
    "2,10,12": ["D\u2192"],
    "2,10,19": ["D\u2192"],
    "2,10,27": ["D\u2192"],
    "2,12,19": ["D\u2192"],
    "2,12,27": ["D\u2192"],
    "2,19,27": ["D\u2192"],
    "3,17,19": ["D\u2193"],
    "3,17,28": ["D\u2193"],
    "3,19,28": ["D\u2193"],
    "8,17,19": ["D\u2193"],
    "8,17,28": ["D\u2193"],
    "8,19,28": ["D\u2193"],
    "19,22,26": ["A\u2190"],
    "10,13,26": ["A"],
    "10,13,35": ["A"],
    "10,26,35": ["A"],
    "13,26,35": ["A"],
    "13,16,28": ["A\u2192"],
    "13,16,30": ["A\u2192"],
    "13,28,30": ["A\u2192"],
    "16,28,30": ["A\u2192"],
    "22,25,27": ["A\u2193"],
    "12,15,23": ["B\u2190"],
    "12,15,26": ["B\u2190"],
    "12,23,26": ["B\u2190"],
    "15,23,26": ["B\u2190"],
    "13,16,21": ["B"],
    "13,16,32": ["B"],
    "13,21,32": ["B"],
    "16,21,32": ["B"],
    "12,20,23": ["B\u2192"],
    "12,20,27": ["B\u2192"],
    "12,23,27": ["B\u2192"],
    "20,23,27": ["B\u2192"],
    "14,19,22": ["B\u2193"],
    "14,19,32": ["B\u2193"],
    "14,22,32": ["B\u2193"],
    "19,22,32": ["B\u2193"],
    "14,17,25": ["C\u2190"],
    "14,17,28": ["C\u2190"],
    "14,25,28": ["C\u2190"],
    "17,25,28": ["C\u2190"],
    "15,25,33": ["C"],
    "10,18,21": ["C\u2192"],
    "10,18,29": ["C\u2192"],
    "10,21,29": ["C\u2192"],
    "18,21,29": ["C\u2192"],
    "10,20,28": ["C\u2193"],
    "10,20,31": ["C\u2193"],
    "10,28,31": ["C\u2193"],
    "20,28,31": ["C\u2193"],
    "16,23,25": ["D\u2190"],
    "16,23,33": ["D\u2190"],
    "16,25,33": ["D\u2190"],
    "23,25,33": ["D\u2190"],
    "16,18,27": ["D"],
    "16,18,32": ["D"],
    "16,27,32": ["D"],
    "18,27,32": ["D"],
    "10,12,19": ["D\u2192"],
    "10,12,27": ["D\u2192"],
    "10,19,27": ["D\u2192"],
    "12,19,27": ["D\u2192"],
    "17,19,28": ["D\u2193"],
    "5,7,19,22,26": ["A\u2190"],
    "0,9,22,25,27": ["A\u2193"],
    "4,7,15,25,33": ["C"],
    "3,8,17,19,28": ["D\u2193"],
    "8,10,13,26,35": ["A"],
    "9,13,16,28,30": ["A\u2192"],
    "8,12,15,23,26": ["B\u2190"],
    "3,13,16,21,32": ["B"],
    "9,12,20,23,27": ["B\u2192"],
    "3,14,19,22,32": ["B\u2193"],
    "6,14,17,25,28": ["C\u2190"],
    "7,10,18,21,29": ["C\u2192"],
    "2,10,20,28,31": ["C\u2193"],
    "8,16,23,25,33": ["D\u2190"],
    "7,16,18,27,32": ["D"],
    "2,10,12,19,27": ["D\u2192"]
  };
  var _communityDataByIdentifier = {
    "A\u2190": {
      Blocked: [5, 7, 19, 22, 26],
      Patterns: [
        {
          Present: 24,
          Sword: 2,
          Sword3x2: true,
          ConfirmedFoxes: [6, 12, 32, 35]
        },
        {
          Present: 14,
          Sword: 2,
          Sword3x2: true,
          ConfirmedFoxes: [6, 12, 32, 35]
        },
        {
          Present: 24,
          Sword: 8,
          Sword3x2: true,
          ConfirmedFoxes: [2, 11, 13, 17]
        },
        {
          Present: 27,
          Sword: 8,
          Sword3x2: true,
          ConfirmedFoxes: [2, 11, 13, 17]
        },
        { Present: 24, Sword: 9, Sword3x2: true, ConfirmedFoxes: [0, 8, 14, 21] },
        { Present: 27, Sword: 9, Sword3x2: true, ConfirmedFoxes: [0, 8, 14, 21] },
        {
          Present: 27,
          Sword: 2,
          Sword3x2: false,
          ConfirmedFoxes: [6, 12, 32, 35]
        },
        {
          Present: 10,
          Sword: 2,
          Sword3x2: false,
          ConfirmedFoxes: [6, 12, 32, 35]
        },
        {
          Present: 24,
          Sword: 3,
          Sword3x2: false,
          ConfirmedFoxes: [0, 8, 14, 21]
        },
        {
          Present: 28,
          Sword: 3,
          Sword3x2: false,
          ConfirmedFoxes: [0, 8, 14, 21]
        },
        {
          Present: 24,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [1, 4, 18, 23]
        },
        {
          Present: 28,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [1, 4, 18, 23]
        },
        {
          Present: 10,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [1, 4, 18, 23]
        },
        { Present: 2, Sword: 27, Sword3x2: true, ConfirmedFoxes: [1, 4, 18, 23] },
        {
          Present: 3,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [2, 11, 13, 17]
        },
        {
          Present: 14,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [2, 11, 13, 17]
        }
      ]
    },
    A: {
      Blocked: [8, 10, 13, 26, 35],
      Patterns: [
        {
          Present: 0,
          Sword: 16,
          Sword3x2: false,
          ConfirmedFoxes: [3, 4, 12, 30]
        },
        {
          Present: 14,
          Sword: 16,
          Sword3x2: false,
          ConfirmedFoxes: [3, 4, 12, 30]
        },
        {
          Present: 0,
          Sword: 15,
          Sword3x2: false,
          ConfirmedFoxes: [9, 17, 33, 34]
        },
        {
          Present: 18,
          Sword: 15,
          Sword3x2: false,
          ConfirmedFoxes: [9, 17, 33, 34]
        },
        {
          Present: 0,
          Sword: 21,
          Sword3x2: false,
          ConfirmedFoxes: [5, 15, 16, 20]
        },
        {
          Present: 18,
          Sword: 21,
          Sword3x2: false,
          ConfirmedFoxes: [5, 15, 16, 20]
        },
        {
          Present: 18,
          Sword: 15,
          Sword3x2: true,
          ConfirmedFoxes: [3, 4, 12, 30]
        },
        {
          Present: 27,
          Sword: 15,
          Sword3x2: true,
          ConfirmedFoxes: [3, 4, 12, 30]
        },
        {
          Present: 0,
          Sword: 21,
          Sword3x2: true,
          ConfirmedFoxes: [5, 15, 16, 20]
        },
        {
          Present: 24,
          Sword: 21,
          Sword3x2: true,
          ConfirmedFoxes: [5, 15, 16, 20]
        },
        {
          Present: 0,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [2, 11, 29, 32]
        },
        {
          Present: 24,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [2, 11, 29, 32]
        },
        {
          Present: 27,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [2, 11, 29, 32]
        },
        {
          Present: 16,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [2, 11, 29, 32]
        },
        {
          Present: 22,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [9, 17, 33, 34]
        },
        {
          Present: 14,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [9, 17, 33, 34]
        }
      ]
    },
    "A\u2192": {
      Blocked: [9, 13, 16, 28, 30],
      Patterns: [
        { Present: 4, Sword: 25, Sword3x2: true, ConfirmedFoxes: [0, 3, 23, 29] },
        {
          Present: 14,
          Sword: 25,
          Sword3x2: true,
          ConfirmedFoxes: [0, 3, 23, 29]
        },
        {
          Present: 4,
          Sword: 19,
          Sword3x2: true,
          ConfirmedFoxes: [18, 22, 24, 33]
        },
        {
          Present: 1,
          Sword: 19,
          Sword3x2: true,
          ConfirmedFoxes: [18, 22, 24, 33]
        },
        {
          Present: 4,
          Sword: 18,
          Sword3x2: true,
          ConfirmedFoxes: [14, 21, 27, 35]
        },
        {
          Present: 1,
          Sword: 18,
          Sword3x2: true,
          ConfirmedFoxes: [14, 21, 27, 35]
        },
        {
          Present: 1,
          Sword: 20,
          Sword3x2: false,
          ConfirmedFoxes: [0, 3, 23, 29]
        },
        {
          Present: 18,
          Sword: 20,
          Sword3x2: false,
          ConfirmedFoxes: [0, 3, 23, 29]
        },
        {
          Present: 4,
          Sword: 19,
          Sword3x2: false,
          ConfirmedFoxes: [14, 21, 27, 35]
        },
        {
          Present: 0,
          Sword: 19,
          Sword3x2: false,
          ConfirmedFoxes: [14, 21, 27, 35]
        },
        {
          Present: 4,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [12, 17, 31, 34]
        },
        {
          Present: 0,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [12, 17, 31, 34]
        },
        {
          Present: 18,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [12, 17, 31, 34]
        },
        {
          Present: 26,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [12, 17, 31, 34]
        },
        {
          Present: 25,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [18, 22, 24, 33]
        },
        {
          Present: 14,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [18, 22, 24, 33]
        }
      ]
    },
    "A\u2193": {
      Blocked: [0, 9, 22, 25, 27],
      Patterns: [
        {
          Present: 28,
          Sword: 6,
          Sword3x2: false,
          ConfirmedFoxes: [5, 23, 31, 32]
        },
        {
          Present: 14,
          Sword: 6,
          Sword3x2: false,
          ConfirmedFoxes: [5, 23, 31, 32]
        },
        {
          Present: 28,
          Sword: 7,
          Sword3x2: false,
          ConfirmedFoxes: [1, 2, 18, 26]
        },
        {
          Present: 10,
          Sword: 7,
          Sword3x2: false,
          ConfirmedFoxes: [1, 2, 18, 26]
        },
        {
          Present: 28,
          Sword: 1,
          Sword3x2: false,
          ConfirmedFoxes: [15, 19, 20, 30]
        },
        {
          Present: 10,
          Sword: 1,
          Sword3x2: false,
          ConfirmedFoxes: [15, 19, 20, 30]
        },
        {
          Present: 10,
          Sword: 12,
          Sword3x2: true,
          ConfirmedFoxes: [5, 23, 31, 32]
        },
        {
          Present: 1,
          Sword: 12,
          Sword3x2: true,
          ConfirmedFoxes: [5, 23, 31, 32]
        },
        {
          Present: 28,
          Sword: 6,
          Sword3x2: true,
          ConfirmedFoxes: [15, 19, 20, 30]
        },
        {
          Present: 4,
          Sword: 6,
          Sword3x2: true,
          ConfirmedFoxes: [15, 19, 20, 30]
        },
        {
          Present: 28,
          Sword: 13,
          Sword3x2: true,
          ConfirmedFoxes: [3, 6, 24, 33]
        },
        { Present: 4, Sword: 13, Sword3x2: true, ConfirmedFoxes: [3, 6, 24, 33] },
        { Present: 1, Sword: 4, Sword3x2: false, ConfirmedFoxes: [3, 6, 24, 33] },
        {
          Present: 12,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [3, 6, 24, 33]
        },
        { Present: 6, Sword: 4, Sword3x2: false, ConfirmedFoxes: [1, 2, 18, 26] },
        {
          Present: 14,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [1, 2, 18, 26]
        }
      ]
    },
    "B\u2190": {
      Blocked: [8, 12, 15, 23, 26],
      Patterns: [
        {
          Present: 0,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [14, 17, 22, 33]
        },
        {
          Present: 4,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [14, 17, 22, 33]
        },
        {
          Present: 28,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [7, 9, 20, 21]
        },
        {
          Present: 10,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [7, 9, 20, 21]
        },
        {
          Present: 28,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [14, 17, 22, 33]
        },
        {
          Present: 18,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [14, 17, 22, 33]
        },
        {
          Present: 21,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [2, 19, 24, 31]
        },
        { Present: 0, Sword: 3, Sword3x2: true, ConfirmedFoxes: [2, 19, 24, 31] },
        {
          Present: 0,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [2, 19, 24, 31]
        },
        {
          Present: 28,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [2, 19, 24, 31]
        },
        {
          Present: 24,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [7, 9, 20, 21]
        },
        { Present: 4, Sword: 27, Sword3x2: true, ConfirmedFoxes: [7, 9, 20, 21] },
        {
          Present: 13,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [0, 5, 18, 32]
        },
        { Present: 3, Sword: 27, Sword3x2: true, ConfirmedFoxes: [0, 5, 18, 32] },
        {
          Present: 24,
          Sword: 21,
          Sword3x2: false,
          ConfirmedFoxes: [0, 5, 18, 32]
        },
        {
          Present: 10,
          Sword: 21,
          Sword3x2: false,
          ConfirmedFoxes: [0, 5, 18, 32]
        }
      ]
    },
    B: {
      Blocked: [3, 13, 16, 21, 32],
      Patterns: [
        {
          Present: 4,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [15, 18, 26, 33]
        },
        {
          Present: 28,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [15, 18, 26, 33]
        },
        {
          Present: 24,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [10, 14, 20, 22]
        },
        {
          Present: 27,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [10, 14, 20, 22]
        },
        {
          Present: 24,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [15, 18, 26, 33]
        },
        {
          Present: 1,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [15, 18, 26, 33]
        },
        {
          Present: 19,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [1, 6, 8, 17]
        },
        { Present: 4, Sword: 22, Sword3x2: false, ConfirmedFoxes: [1, 6, 8, 17] },
        { Present: 4, Sword: 27, Sword3x2: true, ConfirmedFoxes: [1, 6, 8, 17] },
        { Present: 24, Sword: 27, Sword3x2: true, ConfirmedFoxes: [1, 6, 8, 17] },
        {
          Present: 0,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [10, 14, 20, 22]
        },
        {
          Present: 28,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [10, 14, 20, 22]
        },
        {
          Present: 8,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [2, 5, 12, 35]
        },
        {
          Present: 22,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [2, 5, 12, 35]
        },
        { Present: 0, Sword: 18, Sword3x2: true, ConfirmedFoxes: [2, 5, 12, 35] },
        {
          Present: 27,
          Sword: 18,
          Sword3x2: true,
          ConfirmedFoxes: [2, 5, 12, 35]
        }
      ]
    },
    "B\u2192": {
      Blocked: [9, 12, 20, 23, 27],
      Patterns: [
        {
          Present: 28,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [2, 13, 18, 21]
        },
        {
          Present: 24,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [2, 13, 18, 21]
        },
        {
          Present: 0,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [14, 15, 26, 28]
        },
        {
          Present: 18,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [14, 15, 26, 28]
        },
        {
          Present: 0,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [2, 13, 18, 21]
        },
        {
          Present: 10,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [2, 13, 18, 21]
        },
        {
          Present: 7,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [4, 11, 16, 33]
        },
        {
          Present: 28,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [4, 11, 16, 33]
        },
        {
          Present: 28,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [4, 11, 16, 33]
        },
        {
          Present: 0,
          Sword: 18,
          Sword3x2: false,
          ConfirmedFoxes: [4, 11, 16, 33]
        },
        {
          Present: 4,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [14, 15, 26, 28]
        },
        {
          Present: 24,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [14, 15, 26, 28]
        },
        {
          Present: 15,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [3, 17, 30, 35]
        },
        {
          Present: 25,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [3, 17, 30, 35]
        },
        {
          Present: 4,
          Sword: 1,
          Sword3x2: false,
          ConfirmedFoxes: [3, 17, 30, 35]
        },
        {
          Present: 18,
          Sword: 1,
          Sword3x2: false,
          ConfirmedFoxes: [3, 17, 30, 35]
        }
      ]
    },
    "B\u2193": {
      Blocked: [3, 14, 19, 22, 32],
      Patterns: [
        {
          Present: 24,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [2, 9, 17, 20]
        },
        { Present: 0, Sword: 27, Sword3x2: true, ConfirmedFoxes: [2, 9, 17, 20] },
        {
          Present: 4,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [13, 15, 21, 25]
        },
        {
          Present: 1,
          Sword: 27,
          Sword3x2: true,
          ConfirmedFoxes: [13, 15, 21, 25]
        },
        { Present: 4, Sword: 0, Sword3x2: false, ConfirmedFoxes: [2, 9, 17, 20] },
        {
          Present: 27,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [2, 9, 17, 20]
        },
        {
          Present: 9,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [18, 27, 29, 34]
        },
        {
          Present: 24,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [18, 27, 29, 34]
        },
        {
          Present: 24,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [18, 27, 29, 34]
        },
        {
          Present: 4,
          Sword: 0,
          Sword3x2: true,
          ConfirmedFoxes: [18, 27, 29, 34]
        },
        {
          Present: 28,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [13, 15, 21, 25]
        },
        {
          Present: 0,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [13, 15, 21, 25]
        },
        {
          Present: 20,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [0, 23, 30, 33]
        },
        {
          Present: 6,
          Sword: 4,
          Sword3x2: false,
          ConfirmedFoxes: [0, 23, 30, 33]
        },
        {
          Present: 28,
          Sword: 9,
          Sword3x2: true,
          ConfirmedFoxes: [0, 23, 30, 33]
        },
        { Present: 1, Sword: 9, Sword3x2: true, ConfirmedFoxes: [0, 23, 30, 33] }
      ]
    },
    "C\u2190": {
      Blocked: [6, 14, 17, 25, 28],
      Patterns: [
        {
          Present: 26,
          Sword: 1,
          Sword3x2: true,
          ConfirmedFoxes: [15, 16, 29, 30]
        },
        {
          Present: 4,
          Sword: 1,
          Sword3x2: true,
          ConfirmedFoxes: [15, 16, 29, 30]
        },
        {
          Present: 26,
          Sword: 2,
          Sword3x2: true,
          ConfirmedFoxes: [5, 11, 19, 34]
        },
        {
          Present: 15,
          Sword: 2,
          Sword3x2: true,
          ConfirmedFoxes: [5, 11, 19, 34]
        },
        { Present: 12, Sword: 3, Sword3x2: true, ConfirmedFoxes: [2, 7, 22, 31] },
        { Present: 20, Sword: 3, Sword3x2: true, ConfirmedFoxes: [2, 7, 22, 31] },
        {
          Present: 15,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [0, 20, 24, 35]
        },
        {
          Present: 26,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [0, 20, 24, 35]
        },
        {
          Present: 12,
          Sword: 3,
          Sword3x2: false,
          ConfirmedFoxes: [2, 7, 22, 31]
        },
        {
          Present: 26,
          Sword: 3,
          Sword3x2: false,
          ConfirmedFoxes: [2, 7, 22, 31]
        },
        {
          Present: 20,
          Sword: 3,
          Sword3x2: false,
          ConfirmedFoxes: [5, 11, 19, 34]
        },
        {
          Present: 1,
          Sword: 3,
          Sword3x2: false,
          ConfirmedFoxes: [5, 11, 19, 34]
        },
        {
          Present: 12,
          Sword: 9,
          Sword3x2: false,
          ConfirmedFoxes: [0, 20, 24, 35]
        },
        {
          Present: 1,
          Sword: 9,
          Sword3x2: false,
          ConfirmedFoxes: [0, 20, 24, 35]
        },
        {
          Present: 12,
          Sword: 20,
          Sword3x2: false,
          ConfirmedFoxes: [15, 16, 29, 30]
        }
      ]
    },
    C: {
      Blocked: [4, 7, 15, 25, 33],
      Patterns: [
        {
          Present: 12,
          Sword: 10,
          Sword3x2: false,
          ConfirmedFoxes: [0, 21, 27, 31]
        },
        {
          Present: 28,
          Sword: 10,
          Sword3x2: false,
          ConfirmedFoxes: [0, 21, 27, 31]
        },
        {
          Present: 12,
          Sword: 16,
          Sword3x2: false,
          ConfirmedFoxes: [8, 24, 34, 35]
        },
        {
          Present: 20,
          Sword: 16,
          Sword3x2: false,
          ConfirmedFoxes: [8, 24, 34, 35]
        },
        {
          Present: 2,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [6, 10, 17, 26]
        },
        {
          Present: 13,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [6, 10, 17, 26]
        },
        {
          Present: 20,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [1, 5, 14, 30]
        },
        {
          Present: 12,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [1, 5, 14, 30]
        },
        {
          Present: 2,
          Sword: 21,
          Sword3x2: true,
          ConfirmedFoxes: [6, 10, 17, 26]
        },
        {
          Present: 12,
          Sword: 21,
          Sword3x2: true,
          ConfirmedFoxes: [6, 10, 17, 26]
        },
        {
          Present: 13,
          Sword: 21,
          Sword3x2: true,
          ConfirmedFoxes: [8, 24, 34, 35]
        },
        {
          Present: 10,
          Sword: 21,
          Sword3x2: true,
          ConfirmedFoxes: [8, 24, 34, 35]
        },
        { Present: 2, Sword: 20, Sword3x2: true, ConfirmedFoxes: [1, 5, 14, 30] },
        {
          Present: 10,
          Sword: 20,
          Sword3x2: true,
          ConfirmedFoxes: [1, 5, 14, 30]
        },
        {
          Present: 2,
          Sword: 12,
          Sword3x2: true,
          ConfirmedFoxes: [0, 21, 27, 31]
        }
      ]
    },
    "C\u2192": {
      Blocked: [7, 10, 18, 21, 29],
      Patterns: [
        { Present: 2, Sword: 26, Sword3x2: true, ConfirmedFoxes: [5, 6, 19, 20] },
        {
          Present: 24,
          Sword: 26,
          Sword3x2: true,
          ConfirmedFoxes: [5, 6, 19, 20]
        },
        {
          Present: 2,
          Sword: 25,
          Sword3x2: true,
          ConfirmedFoxes: [1, 16, 24, 30]
        },
        {
          Present: 13,
          Sword: 25,
          Sword3x2: true,
          ConfirmedFoxes: [1, 16, 24, 30]
        },
        {
          Present: 16,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [4, 13, 28, 33]
        },
        {
          Present: 8,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [4, 13, 28, 33]
        },
        {
          Present: 13,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [0, 11, 15, 35]
        },
        {
          Present: 2,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [0, 11, 15, 35]
        },
        {
          Present: 16,
          Sword: 19,
          Sword3x2: false,
          ConfirmedFoxes: [4, 13, 28, 33]
        },
        {
          Present: 2,
          Sword: 19,
          Sword3x2: false,
          ConfirmedFoxes: [4, 13, 28, 33]
        },
        {
          Present: 8,
          Sword: 19,
          Sword3x2: false,
          ConfirmedFoxes: [1, 16, 24, 30]
        },
        {
          Present: 27,
          Sword: 19,
          Sword3x2: false,
          ConfirmedFoxes: [1, 16, 24, 30]
        },
        {
          Present: 16,
          Sword: 13,
          Sword3x2: false,
          ConfirmedFoxes: [0, 11, 15, 35]
        },
        {
          Present: 27,
          Sword: 13,
          Sword3x2: false,
          ConfirmedFoxes: [0, 11, 15, 35]
        },
        {
          Present: 16,
          Sword: 2,
          Sword3x2: false,
          ConfirmedFoxes: [5, 6, 19, 20]
        }
      ]
    },
    "C\u2193": {
      Blocked: [2, 10, 20, 28, 31],
      Patterns: [
        {
          Present: 16,
          Sword: 12,
          Sword3x2: false,
          ConfirmedFoxes: [4, 8, 14, 35]
        },
        {
          Present: 0,
          Sword: 12,
          Sword3x2: false,
          ConfirmedFoxes: [4, 8, 14, 35]
        },
        {
          Present: 16,
          Sword: 6,
          Sword3x2: false,
          ConfirmedFoxes: [0, 1, 11, 27]
        },
        { Present: 8, Sword: 6, Sword3x2: false, ConfirmedFoxes: [0, 1, 11, 27] },
        {
          Present: 26,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [9, 18, 25, 29]
        },
        {
          Present: 15,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [9, 18, 25, 29]
        },
        {
          Present: 8,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [5, 21, 30, 34]
        },
        {
          Present: 16,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [5, 21, 30, 34]
        },
        {
          Present: 26,
          Sword: 6,
          Sword3x2: true,
          ConfirmedFoxes: [9, 18, 25, 29]
        },
        {
          Present: 16,
          Sword: 6,
          Sword3x2: true,
          ConfirmedFoxes: [9, 18, 25, 29]
        },
        { Present: 15, Sword: 6, Sword3x2: true, ConfirmedFoxes: [0, 1, 11, 27] },
        { Present: 18, Sword: 6, Sword3x2: true, ConfirmedFoxes: [0, 1, 11, 27] },
        {
          Present: 26,
          Sword: 7,
          Sword3x2: true,
          ConfirmedFoxes: [5, 21, 30, 34]
        },
        {
          Present: 18,
          Sword: 7,
          Sword3x2: true,
          ConfirmedFoxes: [5, 21, 30, 34]
        },
        {
          Present: 26,
          Sword: 15,
          Sword3x2: true,
          ConfirmedFoxes: [4, 8, 14, 35]
        }
      ]
    },
    "D\u2190": {
      Blocked: [8, 16, 23, 25, 33],
      Patterns: [
        {
          Present: 14,
          Sword: 6,
          Sword3x2: false,
          ConfirmedFoxes: [1, 11, 29, 34]
        },
        {
          Present: 21,
          Sword: 6,
          Sword3x2: false,
          ConfirmedFoxes: [1, 11, 29, 34]
        },
        {
          Present: 3,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [5, 14, 15, 30]
        },
        {
          Present: 28,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [5, 14, 15, 30]
        },
        {
          Present: 0,
          Sword: 12,
          Sword3x2: true,
          ConfirmedFoxes: [2, 22, 24, 26]
        },
        {
          Present: 28,
          Sword: 12,
          Sword3x2: true,
          ConfirmedFoxes: [2, 22, 24, 26]
        },
        {
          Present: 4,
          Sword: 13,
          Sword3x2: true,
          ConfirmedFoxes: [3, 12, 17, 18]
        },
        {
          Present: 28,
          Sword: 13,
          Sword3x2: true,
          ConfirmedFoxes: [3, 12, 17, 18]
        },
        {
          Present: 12,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [2, 22, 24, 26]
        },
        { Present: 0, Sword: 3, Sword3x2: true, ConfirmedFoxes: [2, 22, 24, 26] },
        {
          Present: 12,
          Sword: 20,
          Sword3x2: true,
          ConfirmedFoxes: [5, 14, 15, 30]
        },
        {
          Present: 3,
          Sword: 20,
          Sword3x2: true,
          ConfirmedFoxes: [5, 14, 15, 30]
        },
        {
          Present: 12,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [1, 11, 29, 34]
        },
        {
          Present: 3,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [1, 11, 29, 34]
        },
        {
          Present: 0,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [3, 12, 17, 18]
        },
        {
          Present: 4,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [3, 12, 17, 18]
        }
      ]
    },
    D: {
      Blocked: [7, 16, 18, 27, 32],
      Patterns: [
        {
          Present: 14,
          Sword: 2,
          Sword3x2: true,
          ConfirmedFoxes: [11, 24, 31, 34]
        },
        {
          Present: 19,
          Sword: 2,
          Sword3x2: true,
          ConfirmedFoxes: [11, 24, 31, 34]
        },
        {
          Present: 22,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [0, 15, 21, 35]
        },
        {
          Present: 24,
          Sword: 3,
          Sword3x2: true,
          ConfirmedFoxes: [0, 15, 21, 35]
        },
        {
          Present: 4,
          Sword: 2,
          Sword3x2: false,
          ConfirmedFoxes: [1, 13, 17, 26]
        },
        {
          Present: 24,
          Sword: 2,
          Sword3x2: false,
          ConfirmedFoxes: [1, 13, 17, 26]
        },
        {
          Present: 28,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [2, 3, 23, 33]
        },
        {
          Present: 24,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [2, 3, 23, 33]
        },
        {
          Present: 2,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [1, 13, 17, 26]
        },
        {
          Present: 4,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [1, 13, 17, 26]
        },
        {
          Present: 2,
          Sword: 13,
          Sword3x2: false,
          ConfirmedFoxes: [0, 15, 21, 35]
        },
        {
          Present: 22,
          Sword: 13,
          Sword3x2: false,
          ConfirmedFoxes: [0, 15, 21, 35]
        },
        {
          Present: 2,
          Sword: 13,
          Sword3x2: true,
          ConfirmedFoxes: [11, 24, 31, 34]
        },
        {
          Present: 22,
          Sword: 13,
          Sword3x2: true,
          ConfirmedFoxes: [11, 24, 31, 34]
        },
        { Present: 4, Sword: 13, Sword3x2: true, ConfirmedFoxes: [2, 3, 23, 33] },
        {
          Present: 28,
          Sword: 13,
          Sword3x2: true,
          ConfirmedFoxes: [2, 3, 23, 33]
        }
      ]
    },
    "D\u2192": {
      Blocked: [2, 10, 12, 19, 27],
      Patterns: [
        {
          Present: 14,
          Sword: 16,
          Sword3x2: false,
          ConfirmedFoxes: [1, 6, 24, 34]
        },
        {
          Present: 7,
          Sword: 16,
          Sword3x2: false,
          ConfirmedFoxes: [1, 6, 24, 34]
        },
        {
          Present: 25,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [5, 20, 21, 30]
        },
        {
          Present: 0,
          Sword: 22,
          Sword3x2: false,
          ConfirmedFoxes: [5, 20, 21, 30]
        },
        {
          Present: 28,
          Sword: 15,
          Sword3x2: true,
          ConfirmedFoxes: [9, 11, 13, 33]
        },
        {
          Present: 0,
          Sword: 15,
          Sword3x2: true,
          ConfirmedFoxes: [9, 11, 13, 33]
        },
        {
          Present: 24,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [17, 18, 23, 32]
        },
        {
          Present: 0,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [17, 18, 23, 32]
        },
        {
          Present: 16,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [9, 11, 13, 33]
        },
        {
          Present: 28,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [9, 11, 13, 33]
        },
        {
          Present: 16,
          Sword: 7,
          Sword3x2: true,
          ConfirmedFoxes: [5, 20, 21, 30]
        },
        {
          Present: 25,
          Sword: 7,
          Sword3x2: true,
          ConfirmedFoxes: [5, 20, 21, 30]
        },
        {
          Present: 16,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [1, 6, 24, 34]
        },
        {
          Present: 25,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [1, 6, 24, 34]
        },
        {
          Present: 28,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [17, 18, 23, 32]
        },
        {
          Present: 24,
          Sword: 8,
          Sword3x2: false,
          ConfirmedFoxes: [17, 18, 23, 32]
        }
      ]
    },
    "D\u2193": {
      Blocked: [3, 8, 17, 19, 28],
      Patterns: [
        {
          Present: 14,
          Sword: 25,
          Sword3x2: true,
          ConfirmedFoxes: [1, 4, 11, 24]
        },
        { Present: 9, Sword: 25, Sword3x2: true, ConfirmedFoxes: [1, 4, 11, 24] },
        {
          Present: 6,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [0, 14, 20, 35]
        },
        {
          Present: 4,
          Sword: 24,
          Sword3x2: true,
          ConfirmedFoxes: [0, 14, 20, 35]
        },
        {
          Present: 24,
          Sword: 20,
          Sword3x2: false,
          ConfirmedFoxes: [9, 18, 22, 34]
        },
        {
          Present: 4,
          Sword: 20,
          Sword3x2: false,
          ConfirmedFoxes: [9, 18, 22, 34]
        },
        {
          Present: 0,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [2, 12, 32, 33]
        },
        {
          Present: 4,
          Sword: 14,
          Sword3x2: false,
          ConfirmedFoxes: [2, 12, 32, 33]
        },
        {
          Present: 26,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [9, 18, 22, 34]
        },
        {
          Present: 24,
          Sword: 0,
          Sword3x2: false,
          ConfirmedFoxes: [9, 18, 22, 34]
        },
        {
          Present: 26,
          Sword: 9,
          Sword3x2: false,
          ConfirmedFoxes: [0, 14, 20, 35]
        },
        {
          Present: 6,
          Sword: 9,
          Sword3x2: false,
          ConfirmedFoxes: [0, 14, 20, 35]
        },
        {
          Present: 26,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [1, 4, 11, 24]
        },
        { Present: 6, Sword: 14, Sword3x2: true, ConfirmedFoxes: [1, 4, 11, 24] },
        {
          Present: 24,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [2, 12, 32, 33]
        },
        {
          Present: 0,
          Sword: 14,
          Sword3x2: true,
          ConfirmedFoxes: [2, 12, 32, 33]
        }
      ]
    }
  };
  var communityDataByIdentifier = _communityDataByIdentifier;

  // src/game/helpers.ts
  function cordToIndex(x, y) {
    if (x < 0) {
      throw new Error(`x (${x}) is less than 0`);
    }
    if (y < 0) {
      throw new Error(`y (${y}) is less than 0`);
    }
    return x + BOARD_HEIGHT * y;
  }
  function indexToCord(index) {
    if (index < 0) {
      throw new Error(`index (${index}) is less than 0`);
    }
    if (index >= BOARD_CELLS) {
      throw new Error(
        `index (${index}) is greater than or equal to ${BOARD_CELLS}`
      );
    }
    const x = index % BOARD_HEIGHT;
    const y = Math.floor(index / BOARD_HEIGHT);
    return { x, y };
  }
  function hash(indexes) {
    return (Array.isArray(indexes) ? indexes.slice() : Array.from(indexes)).sort((a, b) => a - b).join(",");
  }

  // src/game/solver/identifier-candidates.ts
  function getIdentifierCandidates(blockedIndexes) {
    let patternIdentifierCandidates;
    switch (blockedIndexes.size) {
      case 5:
      case 3:
      case 2:
      case 1: {
        patternIdentifierCandidates = communityDataBlocksToIdentifier[hash(blockedIndexes)] ?? [];
        break;
      }
      case 0: {
        patternIdentifierCandidates = [
          "A\u2190",
          "A\u2193",
          "C",
          "D\u2193",
          "A",
          "A\u2192",
          "B\u2190",
          "B",
          "B\u2192",
          "B\u2193",
          "C\u2190",
          "C\u2192",
          "C\u2193",
          "D\u2190",
          "D",
          "D\u2192"
        ];
        break;
      }
      case 4: {
        patternIdentifierCandidates = communityDataBlocksToIdentifier[hash(Array.from(blockedIndexes).slice(0, -1))] ?? [];
        break;
      }
      default: {
        return {
          identifierCandidates: [],
          patternIdentifierCandidates: [],
          error: new BoardIssue(
            "Error" /* Error */,
            `Board has ${blockedIndexes.size} blocked tiles, but there should only be ${MAX_BLOCKED}. Please ensure the tiles entered onto the board are correct.`,
            blockedIndexes
          )
        };
      }
    }
    const identifierCandidates = patternIdentifierCandidates.map(
      (c) => communityDataByIdentifier[c]
    );
    if (identifierCandidates.length === 0) {
      return {
        identifierCandidates: [
          { Patterns: [], Blocked: Array.from(blockedIndexes) }
        ],
        patternIdentifierCandidates: ["??"],
        error: new BoardIssue(
          "Error" /* Error */,
          `The Blocked tiles entered do not match any patterns. Please ensure the tiles entered onto the board are correct.`,
          Array.from(blockedIndexes)
        )
      };
    }
    return { identifierCandidates, patternIdentifierCandidates };
  }

  // src/game/solver/bounding-box.ts
  var BoundingBox = class _BoundingBox {
    constructor(x, y, width, height) {
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      if (width < height) {
        this.shortSide = width;
        this.longSide = height;
      } else {
        this.shortSide = height;
        this.longSide = width;
      }
    }
    #indexes;
    contains(other) {
      if (other === null) {
        return false;
      }
      if (typeof other === "number") {
        other = {
          ...indexToCord(other),
          height: 1,
          width: 1
        };
      }
      return this.x <= other.x && this.x + this.width >= other.x + other.width && this.y <= other.y && this.y + this.height >= other.y + other.height;
    }
    indexes() {
      if (this.#indexes === void 0) {
        const cords = [];
        for (let y = this.y; y < this.y + this.height; y++) {
          for (let x = this.x; x < this.x + this.width; x++) {
            cords.push(cordToIndex(x, y));
          }
        }
        this.#indexes = cords;
      }
      return this.#indexes;
    }
    static fromPoints(minPoint, maxPoint) {
      return _BoundingBox.fromXYs(minPoint.x, minPoint.y, maxPoint.x, maxPoint.y);
    }
    static fromXYs(minPointX, minPointY, maxPointX, maxPointY) {
      return new _BoundingBox(
        minPointX,
        minPointY,
        maxPointX - minPointX + 1,
        maxPointY - minPointY + 1
      );
    }
  };
  function getBoundingBox(indexes) {
    if ((indexes instanceof Set ? indexes.size : Array.isArray(indexes) ? indexes.length : 0) < 1) {
      return null;
    }
    let minX = Number.MAX_SAFE_INTEGER, minY = Number.MAX_SAFE_INTEGER, maxX = 0, maxY = 0;
    for (const index of indexes) {
      const { x, y } = indexToCord(index);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    return BoundingBox.fromXYs(minX, minY, maxX, maxY);
  }
  function getCommunityDataPatternBoundingBox(pattern, state) {
    const { x, y } = indexToCord(pattern[state]);
    return new BoundingBox(
      x,
      y,
      state === "Sword" /* Sword */ && pattern.Sword3x2 ? 3 : 2,
      state === "Sword" /* Sword */ && !pattern.Sword3x2 ? 3 : 2
    );
  }

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/base-fox-omits.ts
  function createCommunityDataStateCandidatesFoxOmitsSolver(updateSolveState) {
    return function calculateStatesCandidates9(solveState, patterns) {
      const issues = [];
      const shapes = [
        {
          state: "Sword" /* Sword */,
          title: "Swords",
          longSide: 3,
          shortSide: 2,
          boundingBox: getBoundingBox(
            solveState.userStatesIndexList["Sword" /* Sword */]
          ),
          userSetIndexes: solveState.userStatesIndexList["Sword" /* Sword */]
        },
        {
          state: "Present" /* Present */,
          title: "Gift Box / Coffer",
          longSide: 2,
          shortSide: 2,
          boundingBox: getBoundingBox(
            solveState.userStatesIndexList["Present" /* Present */]
          ),
          userSetIndexes: solveState.userStatesIndexList["Present" /* Present */]
        }
      ];
      const solved = {
        ["Present" /* Present */]: -1,
        ["Sword" /* Sword */]: -1
      };
      for (const shape of shapes) {
        solveState.resetSuggestionsFor(shape.state);
      }
      for (const shape of shapes) {
        const { boundingBox } = shape;
        if (boundingBox === null) {
          continue;
        }
        const { isFatalError, issues: userSelectedIssues } = validateUserSelection(shape);
        issues.push(...userSelectedIssues);
        if (isFatalError) {
          solveState.setCandidatePatterns(patterns);
          return {
            solved,
            solveState: solveState.finalize(
              shape.state === "Sword" /* Sword */ ? "FillSword" /* FillSword */ : "FillPresent" /* FillPresent */
            ),
            issues,
            candidatePatterns: []
          };
        }
      }
      let filteredPatterns = [];
      skipPattern: for (const pattern of patterns) {
        const patternBoundingBox = {
          Present: getCommunityDataPatternBoundingBox(pattern, "Present" /* Present */),
          Sword: getCommunityDataPatternBoundingBox(pattern, "Sword" /* Sword */)
        };
        const userFoundFox = solveState.userStatesIndexList["Fox" /* Fox */].size > 0 ? Array.from(
          solveState.userStatesIndexList["Fox" /* Fox */].keys()
        )[0] ?? null : null;
        for (const shape of shapes) {
          for (const index of patternBoundingBox[shape.state].indexes()) {
            if (solveState.getStateEligibility(shape.state, index) === 0 /* Taken */) {
              continue skipPattern;
            }
          }
          if (shape.boundingBox !== null && !patternBoundingBox[shape.state].contains(shape.boundingBox)) {
            continue skipPattern;
          }
        }
        let anyConfirmedFoxTilesNotTaken = false;
        let userFoundFoxInPattern = false;
        for (const index of pattern.ConfirmedFoxes) {
          if (userFoundFoxInPattern === false) {
            userFoundFoxInPattern = userFoundFox === index;
          }
          if (anyConfirmedFoxTilesNotTaken === false && (solveState.getStateEligibility("Fox" /* Fox */, index) !== 0 /* Taken */ || solveState.getUserState(index) === "Empty" /* Empty */)) {
            anyConfirmedFoxTilesNotTaken = true;
          }
        }
        if (userFoundFox !== null && !userFoundFoxInPattern) {
          continue skipPattern;
        }
        if (!anyConfirmedFoxTilesNotTaken) {
          continue skipPattern;
        }
        filteredPatterns.push({ pattern, boundingBox: patternBoundingBox });
      }
      let onlySword = filteredPatterns[0] ?? null;
      let onlyPresent = filteredPatterns[0] ?? null;
      while (filteredPatterns.length > 1) {
        const loopStartState = {
          ["Sword" /* Sword */]: onlySword,
          ["Present" /* Present */]: onlyPresent
        };
        onlySword ??= filteredPatterns[0] ?? null;
        onlyPresent ??= filteredPatterns[0] ?? null;
        for (let i = 1; i < filteredPatterns.length; i++) {
          const pattern = filteredPatterns[i]?.pattern;
          if (onlySword?.pattern.Sword !== pattern?.Sword || onlySword?.pattern.Sword3x2 !== pattern?.Sword3x2) {
            onlySword = null;
          }
          if (onlyPresent?.pattern.Present !== pattern?.Present) {
            onlyPresent = null;
          }
        }
        if (loopStartState["Sword" /* Sword */] === onlySword && loopStartState["Present" /* Present */] === onlyPresent) {
          break;
        }
        filteredPatterns = filteredPatterns.filter(
          ({ pattern }) => (onlySword !== null ? onlySword.pattern.Sword === pattern.Sword && onlySword.pattern.Sword3x2 === pattern.Sword3x2 : true) && (onlyPresent !== null ? onlyPresent.pattern.Present === pattern.Present : true)
        );
      }
      if (filteredPatterns.length === 0) {
        issues.push(
          new BoardIssue(
            "Error" /* Error */,
            `The tiles entered do not match any patterns. Please ensure the tiles entered onto the board are correct.`,
            Array.from(solveState.userStatesIndexList["Sword" /* Sword */].values()).concat(
              ...solveState.userStatesIndexList["Present" /* Present */].values()
            ).concat(...solveState.userStatesIndexList["Empty" /* Empty */].values()).concat(...solveState.userStatesIndexList["Fox" /* Fox */].values())
          )
        );
        solveState.setCandidatePatterns([]);
        return {
          solved,
          solveState: solveState.finalize("FillSword" /* FillSword */),
          issues,
          candidatePatterns: []
        };
      }
      if (onlySword !== null) {
        solved["Sword" /* Sword */] = onlySword.pattern.Sword;
        solveState.setSolved("Sword" /* Sword */, true);
      }
      if (onlyPresent !== null) {
        solved["Present" /* Present */] = onlyPresent.pattern.Present;
        solveState.setSolved("Present" /* Present */, true);
      }
      updateSolveState(
        shapes,
        { onlySword, onlyPresent },
        filteredPatterns,
        solveState
      );
      const candidatePatterns = filteredPatterns.map(({ pattern }) => pattern);
      solveState.setCandidatePatterns(candidatePatterns);
      return {
        solved,
        solveState: onlySword === null && solveState.userStatesIndexList["Sword" /* Sword */].size > 0 ? solveState.finalize("FillSword" /* FillSword */) : onlyPresent === null && solveState.userStatesIndexList["Present" /* Present */].size > 0 ? solveState.finalize("FillPresent" /* FillPresent */) : null,
        issues,
        candidatePatterns
      };
    };
  }
  function validateUserSelection({
    title,
    boundingBox,
    shortSide,
    longSide,
    userSetIndexes
  }) {
    const issues = [];
    if (boundingBox === null) {
      return { isFatalError: false, issues };
    }
    if (void 0) {
      if (shortSide > longSide) {
        throw new Error(
          `${title} defined shortSide ${shortSide} is > longSide ${longSide}`
        );
      }
      if (boundingBox.shortSide > boundingBox.longSide) {
        throw new Error(
          `${title} BoundingBox shortSide ${shortSide} is > longSide ${longSide}`
        );
      }
    }
    if (boundingBox.shortSide > shortSide || boundingBox.longSide > longSide) {
      const topLeft = cordToIndex(boundingBox.x, boundingBox.y);
      const topRight = cordToIndex(
        boundingBox.x + boundingBox.width - 1,
        boundingBox.y
      );
      const bottomLeft = cordToIndex(
        boundingBox.x,
        boundingBox.y + boundingBox.height - 1
      );
      const bottomRight = cordToIndex(
        boundingBox.x + boundingBox.width - 1,
        boundingBox.y + boundingBox.height - 1
      );
      const issueIndexes = [];
      if (userSetIndexes.has(topLeft)) {
        issueIndexes.push(topLeft);
      }
      if (userSetIndexes.has(topRight)) {
        issueIndexes.push(topRight);
      }
      if (userSetIndexes.has(bottomLeft)) {
        issueIndexes.push(bottomLeft);
      }
      if (userSetIndexes.has(bottomRight)) {
        issueIndexes.push(bottomRight);
      }
      issues.push(
        new BoardIssue(
          "Error" /* Error */,
          `Based on the entered tiles, the ${title} covers a minimum of a ${boundingBox.width}x${boundingBox.height} area, but should only be ${shortSide}x${longSide}${shortSide !== longSide ? ` or ${longSide}x${shortSide}` : ""}. Please ensure the tiles entered onto the board are correct.`,
          issueIndexes
        )
      );
      return { isFatalError: true, issues };
    }
    return { isFatalError: false, issues };
  }

  // src/game/solver/helpers/incomplete-smart-fill.ts
  function findIncompleteSmartFills(solveState) {
    const suggestSmartFill = {
      ["Sword" /* Sword */]: false,
      ["Present" /* Present */]: false
    };
    const solved = solveState.getSolved();
    for (const state of ["Sword" /* Sword */, "Present" /* Present */]) {
      if (!solved[state] && solveState.getSmartFillReversedCount(state) > 0 && solveState.userStatesIndexList[state].size === 0) {
        suggestSmartFill[state] = true;
      }
    }
    return suggestSmartFill;
  }

  // src/game/solver/helpers/weight-applier.ts
  var SMART_FILL_WEIGHT_VALUE = 1e6;
  function setFinalWeightsFromSuggestions(solveState, calculateSuggestionWeight3) {
    const incompleteSmartFills = findIncompleteSmartFills(solveState);
    for (let index = 0; index < BOARD_CELLS; index++) {
      const smartFill = solveState.getSmartFill(index);
      if ((smartFill === "Sword" /* Sword */ || smartFill === "Present" /* Present */) && incompleteSmartFills[smartFill]) {
        solveState.addSuggestion(index, smartFill, 1);
        solveState.setFinalWeight(index, SMART_FILL_WEIGHT_VALUE);
      } else {
        const suggestion = solveState.getSuggestion(index);
        if (suggestion !== null) {
          solveState.setFinalWeight(index, calculateSuggestionWeight3(suggestion));
        }
      }
    }
    if (incompleteSmartFills.Sword) {
      solveState.resetSmartFillFor("Sword" /* Sword */);
    }
    if (incompleteSmartFills.Present) {
      solveState.resetSmartFillFor("Present" /* Present */);
    }
  }

  // src/game/solver/helpers/apply-fox-suggestions.ts
  function applyFoxSuggestions(candidatePatterns, solveState) {
    let anyFoxes = false;
    if (solveState.userStatesIndexList["Fox" /* Fox */].size === 0) {
      for (const pattern of candidatePatterns) {
        const confirmedFoxes = isProcessedPattern(pattern) ? pattern.pattern.ConfirmedFoxes : pattern.ConfirmedFoxes;
        for (const confirmedFox of confirmedFoxes) {
          if (solveState.isEmptyAt(confirmedFox)) {
            anyFoxes = true;
            solveState.addSuggestion(confirmedFox, "Fox" /* Fox */, 1);
            solveState.addConfirmedFoxOdd(confirmedFox, confirmedFoxes.length);
          }
        }
      }
    }
    return { anyFoxes };
  }
  function isProcessedPattern(pattern) {
    return "pattern" in pattern;
  }

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/weighted.ts
  var calculateStatesCandidates = createCommunityDataStateCandidatesFoxOmitsSolver(
    (shapes, _only, filteredPatterns, solveState) => {
      for (const { state } of shapes) {
        const startIndexTracker = /* @__PURE__ */ new Set();
        const commonIndexes = /* @__PURE__ */ new Map();
        for (const pattern of filteredPatterns) {
          const key = state === "Sword" /* Sword */ ? `${pattern.pattern.Sword}${pattern.pattern.Sword3x2}` : `${pattern.pattern.Present}`;
          if (startIndexTracker.has(key)) {
            continue;
          }
          startIndexTracker.add(key);
          const indexes = pattern.boundingBox[state].indexes();
          for (const index of indexes) {
            commonIndexes.set(index, (commonIndexes.get(index) ?? 0) + 1);
          }
        }
        for (const [index, count] of commonIndexes) {
          if (count === startIndexTracker.size) {
            solveState.setSmartFill(index, state);
          } else {
            solveState.addSuggestion(index, state, count);
          }
        }
      }
      applyFoxSuggestions(filteredPatterns, solveState);
      setFinalWeightsFromSuggestions(solveState, calculateSuggestionWeight);
    }
  );

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/fox-omits.ts
  var calculateStatesCandidates2 = createCommunityDataStateCandidatesFoxOmitsSolver(
    (shapes, _only, filteredPatterns, solveState) => {
      for (const { state } of shapes) {
        const commonIndexes = /* @__PURE__ */ new Map();
        for (const pattern of filteredPatterns) {
          const indexes = pattern.boundingBox[state].indexes();
          for (const index of indexes) {
            commonIndexes.set(index, (commonIndexes.get(index) ?? 0) + 1);
          }
        }
        for (const [index, count] of commonIndexes) {
          if (count === filteredPatterns.length) {
            solveState.setSmartFill(index, state);
          } else {
            solveState.addSuggestion(index, state, count);
          }
        }
      }
      applyFoxSuggestions(filteredPatterns, solveState);
      setFinalWeightsFromSuggestions(solveState, calculateSuggestionWeight);
    }
  );

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/buckets.ts
  var calculateStatesCandidates3 = createCommunityDataStateCandidatesFoxOmitsSolver(
    (shapes, { onlySword, onlyPresent }, filteredPatterns, solveState) => {
      const indexSets = /* @__PURE__ */ new Map();
      for (const { state } of shapes) {
        const commonIndexes = /* @__PURE__ */ new Map();
        for (const pattern of filteredPatterns) {
          const indexes = pattern.boundingBox[state].indexes();
          const mapKey = state === "Sword" /* Sword */ ? `${pattern.pattern.Sword}${pattern.pattern.Sword3x2}` : `${pattern.pattern.Present}`;
          for (const index of indexes) {
            commonIndexes.set(index, (commonIndexes.get(index) ?? 0) + 1);
            let set = indexSets.get(index);
            if (set === void 0) {
              set = /* @__PURE__ */ new Map();
              indexSets.set(index, set);
            }
            set.set(mapKey, (set.get(mapKey) ?? 0) + 1);
          }
        }
        for (const [index, count] of commonIndexes) {
          if (count === filteredPatterns.length && (state === "Sword" /* Sword */ ? onlySword : onlyPresent) !== null) {
            solveState.setSmartFill(index, state);
          } else {
            solveState.addSuggestion(index, state, count);
          }
        }
      }
      applyFoxSuggestions(filteredPatterns, solveState);
      const incompleteSmartFills = findIncompleteSmartFills(solveState);
      if (incompleteSmartFills.Sword) {
        solveState.resetSmartFillFor("Sword" /* Sword */);
      }
      if (incompleteSmartFills.Present) {
        solveState.resetSmartFillFor("Present" /* Present */);
      }
      for (const [index, sets] of indexSets) {
        let min = Number.MAX_SAFE_INTEGER;
        let max = -1;
        for (const [, count] of sets) {
          min = Math.min(min, count);
          max = Math.max(max, count);
        }
        if (solveState.isEmptyAt(index)) {
          const sdev = getStandardDeviation(Array.from(sets.values()));
          const foxOdds = solveState.getFoxOdds(index) ?? {
            confirmedFoxes: 0,
            totalFoxesForPatterns: 0
          };
          solveState.setFinalWeight(
            index,
            1e3 * (100 - Math.round(sdev * 1e3) / 1e3 + sets.size) + foxOdds.confirmedFoxes
          );
        }
      }
      if (filteredPatterns.length === 1) {
        assertLengthAtLeast(filteredPatterns, 1);
        for (const index of filteredPatterns[0].pattern.ConfirmedFoxes) {
          solveState.setFinalWeight(index, 1);
        }
      }
    }
  );
  function getStandardDeviation(array) {
    const n = array.length;
    const mean = array.reduce((a, b) => a + b) / n;
    return Math.sqrt(
      array.map((x) => Math.pow(x - mean, 2)).reduce((a, b) => a + b) / n
    );
  }

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/recursive.ts
  function calculateWeight(results) {
    let sumOfAvg = 0;
    let count = 0;
    for (const [, score] of results.entries()) {
      sumOfAvg += score.total / score.count;
      count += 1;
    }
    return sumOfAvg / count;
  }
  var calculateStatesCandidates4 = createCommunityDataStateCandidatesFoxOmitsSolver(
    (shapes, _only, filteredPatterns, solveState) => {
      const indexByShapes = getIndexByShapes(filteredPatterns);
      for (const [state, commonIndexes] of indexByShapes) {
        for (const [index, count2] of commonIndexes) {
          if (count2 === filteredPatterns.length) {
            solveState.setSmartFill(index, state);
          }
        }
      }
      const tiles = new Array(BOARD_CELLS).fill("Unknown" /* Unknown */);
      const userStateCounts = {
        ["Sword" /* Sword */]: 0,
        ["Present" /* Present */]: 0
      };
      for (let index = 0; index < BOARD_CELLS; index++) {
        const tileState = solveState.getUserState(index);
        assert(tileState !== void 0);
        if (tileState !== "Unknown" /* Unknown */) {
          if (tileState === "Sword" /* Sword */ || tileState === "Present" /* Present */) {
            userStateCounts[tileState] += 1;
          }
          tiles[index] = tileState;
          continue;
        }
        const smartFillState = solveState.getSmartFill(index);
        if (smartFillState !== null) {
          tiles[index] = smartFillState;
        }
      }
      let count = calculateTileStats(tiles);
      let incompleteSword = count["Sword" /* Sword */] > 0 && count["Sword" /* Sword */] < 6;
      let incompletePresent = count["Present" /* Present */] > 0 && count["Present" /* Present */] < 4;
      let recalc = false;
      if (incompleteSword && userStateCounts["Sword" /* Sword */] === 0) {
        incompleteSword = false;
        solveState.resetSmartFillFor("Sword" /* Sword */);
        for (let index = 0; index < BOARD_CELLS; index++) {
          if (tiles[index] === "Sword" /* Sword */) {
            tiles[index] = "Unknown" /* Unknown */;
          }
        }
        recalc = true;
      }
      if (incompletePresent && userStateCounts["Present" /* Present */] === 0) {
        incompletePresent = false;
        solveState.resetSmartFillFor("Present" /* Present */);
        for (let index = 0; index < BOARD_CELLS; index++) {
          if (tiles[index] === "Present" /* Present */) {
            tiles[index] = "Unknown" /* Unknown */;
          }
        }
        recalc = true;
      }
      if (recalc) {
        count = calculateTileStats(tiles);
      }
      const results = incompleteSword || incompletePresent ? /* @__PURE__ */ new Map() : recursiveSolver(count, tiles, filteredPatterns);
      const swordIndexCounts = /* @__PURE__ */ new Map();
      const swordsByCount = /* @__PURE__ */ new Map();
      const presentIndexCounts = /* @__PURE__ */ new Map();
      const presentsByCount = /* @__PURE__ */ new Map();
      for (const pattern of filteredPatterns) {
        for (const index of pattern.boundingBox.Sword.indexes()) {
          const newValue = (swordIndexCounts.get(index) ?? 0) + 1;
          swordIndexCounts.set(index, newValue);
          swordsByCount.set(newValue, (swordsByCount.get(newValue) ?? 0) + 1);
        }
        for (const index of pattern.boundingBox.Present.indexes()) {
          const newValue = (presentIndexCounts.get(index) ?? 0) + 1;
          presentIndexCounts.set(index, newValue);
          presentsByCount.set(
            newValue,
            (presentsByCount.get(newValue) ?? 0) + 1
          );
        }
      }
      for (let index = 0; index < BOARD_CELLS; index++) {
        const swordIndexCount = swordIndexCounts.get(index) ?? 0;
        const presentIndexCount = presentIndexCounts.get(index) ?? 0;
        const result = results.get(index);
        if (result !== void 0) {
          solveState.setFinalWeight(
            index,
            1e5 - Math.round(result.total / result.count * 1e4),
            result
          );
        }
        if (solveState.isEmptyAt(index)) {
          if (swordIndexCount > 0) {
            solveState.addSuggestion(index, "Sword" /* Sword */, swordIndexCount);
          }
          if (presentIndexCount > 0) {
            solveState.addSuggestion(
              index,
              "Present" /* Present */,
              presentIndexCount
            );
          }
          if (result === void 0) {
            if (swordIndexCount === filteredPatterns.length && (swordsByCount.get(filteredPatterns.length) === 6 || solveState.userStatesIndexList["Sword" /* Sword */].size > 0)) {
              solveState.setSmartFill(index, "Sword" /* Sword */);
            } else if (presentIndexCount === filteredPatterns.length && (presentsByCount.get(filteredPatterns.length) === 6 || solveState.userStatesIndexList["Present" /* Present */].size > 0)) {
              solveState.setSmartFill(index, "Present" /* Present */);
            }
          }
        }
      }
      applyFoxSuggestions(filteredPatterns, solveState);
    }
  );
  function getIndexByShapes(filteredPatterns) {
    const indexByShapes = /* @__PURE__ */ new Map();
    for (const state of ["Sword" /* Sword */, "Present" /* Present */]) {
      const commonIndexes = /* @__PURE__ */ new Map();
      for (const pattern of filteredPatterns) {
        const indexes = pattern.boundingBox[state].indexes();
        for (const index of indexes) {
          commonIndexes.set(index, (commonIndexes.get(index) ?? 0) + 1);
        }
      }
      indexByShapes.set(state, commonIndexes);
    }
    return indexByShapes;
  }
  function filterForEmpty(filteredPatterns, index) {
    const newPatterns = [];
    for (const pattern of filteredPatterns) {
      if (pattern.boundingBox["Present" /* Present */].indexes().includes(index) || pattern.boundingBox["Sword" /* Sword */].indexes().includes(index)) {
        continue;
      }
      if (pattern.pattern.ConfirmedFoxes.includes(index)) {
        continue;
      } else {
        newPatterns.push(pattern);
      }
    }
    return newPatterns;
  }
  function recursiveSolver(tilesByState, tiles, filteredPatterns) {
    validateTiles(tilesByState, tiles);
    const scoreByIndex = /* @__PURE__ */ new Map();
    const patternsByIndexes = /* @__PURE__ */ new Map();
    for (let index = 0; index < BOARD_CELLS; index++) {
      if (tiles[index] !== "Unknown" /* Unknown */) {
        continue;
      }
      const map = {
        ["Sword" /* Sword */]: [],
        ["Present" /* Present */]: [],
        ["Fox" /* Fox */]: [],
        ["Empty" /* Empty */]: []
      };
      for (const pattern of filteredPatterns) {
        let match = false;
        if (pattern.boundingBox.Sword.indexes().includes(index)) {
          if (tilesByState.foundSword !== true) {
            map["Sword" /* Sword */].push(pattern);
            match = true;
          }
        } else if (pattern.boundingBox.Present.indexes().includes(index)) {
          if (tilesByState.foundPresent !== true) {
            map["Present" /* Present */].push(pattern);
            match = true;
          }
        } else if (pattern.pattern.ConfirmedFoxes.includes(index)) {
          if (tilesByState.foundFox !== true) {
            map["Fox" /* Fox */].push(pattern);
            match = true;
          }
        }
        if (!match) {
          map["Empty" /* Empty */].push(pattern);
        }
      }
      if (map["Sword" /* Sword */].length > 0 || map["Present" /* Present */].length > 0 || map["Fox" /* Fox */].length > 0) {
        patternsByIndexes.set(index, map);
      }
    }
    for (const [index, map] of patternsByIndexes) {
      for (const state of [
        "Sword" /* Sword */,
        "Present" /* Present */,
        "Fox" /* Fox */,
        "Empty" /* Empty */
      ]) {
        const patterns = map[state];
        for (const pattern of patterns) {
          assert(tiles[index] === "Unknown" /* Unknown */);
          let val = 0;
          let moves = 1;
          if (state === "Fox" /* Fox */) {
            const newTilesFoxPresent = [...tiles];
            newTilesFoxPresent[index] = "Fox" /* Fox */;
            const newTilesByState = { ...tilesByState };
            newTilesByState["Fox" /* Fox */] += 1;
            newTilesByState.foundFox = true;
            newTilesByState.patternFox = index;
            const newTilesFoxMissing = [...tiles];
            const foxMissingFilteredPatterns = filterForEmpty(
              filteredPatterns,
              index
            );
            val = // We are branching into two different paths here
            // This is the fox tile
            fillFilterRecurse(
              newTilesByState,
              newTilesFoxPresent,
              filteredPatterns
            ) + 1 + // This is not the fox tile
            (foxMissingFilteredPatterns.length > 0 ? fillFilterRecurse(
              tilesByState,
              newTilesFoxMissing,
              foxMissingFilteredPatterns
            ) + 1 : 0);
            moves = foxMissingFilteredPatterns.length > 0 ? 2 : 1;
          } else if (state === "Empty" /* Empty */) {
            const newTiles = [...tiles];
            const newTilesByState = { ...tilesByState };
            const newFilteredPatterns = filterForEmpty(filteredPatterns, index);
            val = fillFilterRecurse(newTilesByState, newTiles, newFilteredPatterns) + 1;
            moves = 1;
          } else {
            const newTiles = [...tiles];
            const newTilesByState = { ...tilesByState };
            assert(state === "Sword" /* Sword */ || state === "Present" /* Present */);
            const indexesToFill = pattern.boundingBox[state].indexes();
            for (const index2 of indexesToFill) {
              newTiles[index2] = state;
              newTilesByState[state] += 1;
            }
            const newBoundingBox = getBoundingBox(indexesToFill);
            assert(newBoundingBox !== null);
            newTilesByState[`boundingBox${state}`] = newBoundingBox;
            newTilesByState[`found${state}`] = true;
            newTilesByState[`pattern${state}`] = pattern.pattern[state];
            if (state === "Sword" /* Sword */) {
              newTilesByState.patternSword3x2 = pattern.pattern.Sword3x2;
            }
            val = fillFilterRecurse(newTilesByState, newTiles, filteredPatterns) + 1;
            moves = 1;
          }
          const score = scoreByIndex.get(index) ?? {
            min: Number.MAX_SAFE_INTEGER,
            max: -1,
            total: 0,
            count: 0
          };
          score.min = Math.min(val, score.min);
          score.max = Math.max(val, score.max);
          score.total += val;
          score.count += moves;
          scoreByIndex.set(index, score);
        }
      }
    }
    return scoreByIndex;
  }
  var cacheForFillRecursive = {};
  function fillFilterRecurse(tileStats, tiles, filteredPatterns) {
    validateTiles(tileStats, tiles);
    if (done(tileStats)) {
      return 0;
    }
    const newFilteredPatterns = [];
    for (const otherPattern of filteredPatterns) {
      if (tileStats.foundSword) {
        if (otherPattern.pattern.Sword !== tileStats.patternSword || otherPattern.pattern.Sword3x2 !== tileStats.patternSword3x2) {
          continue;
        }
      } else if (tileStats.boundingBoxSword !== null && otherPattern.boundingBox.Sword.contains(tileStats.boundingBoxSword) !== true) {
        continue;
      }
      if (tileStats.foundPresent) {
        if (otherPattern.pattern.Present !== tileStats.patternPresent) {
          continue;
        }
      } else if (tileStats.boundingBoxPresent !== null && otherPattern.boundingBox.Present.contains(
        tileStats.boundingBoxPresent
      ) !== true) {
        continue;
      }
      if (tileStats.foundFox && otherPattern.pattern.ConfirmedFoxes.find(
        (i) => tiles[i] === "Fox" /* Fox */
      ) === void 0) {
        continue;
      }
      if (!tileStats.foundFox && otherPattern.pattern.ConfirmedFoxes.every(
        (i) => tiles[i] !== "Unknown" /* Unknown */ && tiles[i] !== "Empty" /* Empty */
      )) {
        continue;
      }
      newFilteredPatterns.push(otherPattern);
    }
    if (tileStats.foundSword && tileStats.foundPresent && newFilteredPatterns.every(
      (p) => p.pattern.ConfirmedFoxes.every(
        (f) => tiles[f] !== "Unknown" /* Unknown */ && tiles[f] !== "Empty" /* Empty */
      )
    )) {
      return 0;
    }
    if (void 0) {
      for (let i = 0; i < newFilteredPatterns.length; i++) {
        const iVal = newFilteredPatterns[i];
        for (let j = 0; j < newFilteredPatterns.length; j++) {
          if (i === j) {
            continue;
          }
          const jVal = newFilteredPatterns[j];
          if (iVal?.pattern.Present === jVal?.pattern.Present && iVal?.pattern.Sword === jVal?.pattern.Sword && iVal?.pattern.Sword3x2 === jVal?.pattern.Sword3x2) {
            throw new Error(`Duplicate pattern`);
          }
        }
      }
    }
    if (newFilteredPatterns.length === 0) {
      throw new Error(`Failed to find any matching patterns`);
    }
    if (newFilteredPatterns.length > filteredPatterns.length) {
      throw new Error(`Gained patterns`);
    }
    const postKey = `${tileStats.patternSword}${tileStats.patternSword3x2 ? "w" : "h"} ${tileStats.patternPresent} ${tileStats.patternFox}${getCacheKey(tiles, newFilteredPatterns)}`;
    const postCache = cacheForFillRecursive[postKey];
    if (postCache !== void 0) {
      return postCache;
    }
    const result = recursiveSolver(tileStats, tiles, newFilteredPatterns);
    const weight = calculateWeight(result);
    cacheForFillRecursive[postKey] = weight;
    return weight;
  }
  function getCacheKey(tiles, filteredPatterns) {
    let result = "";
    for (const p of filteredPatterns) {
      const pattern = p.pattern;
      result += `${pattern.Sword}${pattern.Sword3x2 ? "w" : "t"}${pattern.Present}z`;
    }
    return result;
  }
  function validateTiles(tileStats, tiles) {
    if (void 0) {
      assert(tiles.length === BOARD_CELLS);
      assert(tileStats["Blocked" /* Blocked */] === 5);
      assert(
        tileStats["Sword" /* Sword */] === 0 || tileStats["Sword" /* Sword */] === 6
      );
      assert(
        tileStats["Present" /* Present */] === 0 || tileStats["Present" /* Present */] === 4
      );
      assert(tileStats["Fox" /* Fox */] === 0 || tileStats["Fox" /* Fox */] === 1);
    }
  }
  function calculateTileStats(tiles) {
    const tilesByState = {
      ["Blocked" /* Blocked */]: 0,
      ["Empty" /* Empty */]: 0,
      ["Unknown" /* Unknown */]: 0,
      ["Sword" /* Sword */]: 0,
      ["Present" /* Present */]: 0,
      ["Fox" /* Fox */]: 0
    };
    let Sword = -1;
    let swordMax = -1;
    let Present = -1;
    let presentMax = -1;
    let Fox = -1;
    for (let i = 0; i < tiles.length; i++) {
      const tileState = tiles[i];
      assert(tileState !== void 0);
      tilesByState[tileState] += 1;
      if (tileState === "Sword" /* Sword */) {
        if (Sword === -1) {
          Sword = i;
        }
        swordMax = i;
      } else if (tileState === "Present" /* Present */) {
        if (Present === -1) {
          Present = i;
        }
        presentMax = i;
      } else if (tileState === "Fox" /* Fox */) {
        Fox = i;
      }
    }
    const SwordMin = Sword > -1 ? indexToCord(Sword) : null;
    const SwordMax = Sword > -1 ? indexToCord(swordMax) : null;
    const SwordBoundingBox = SwordMin !== null && SwordMax !== null ? BoundingBox.fromPoints(SwordMin, SwordMax) : null;
    const Sword3x2 = SwordMin !== null && SwordMax !== null && SwordMax.x - SwordMin.x === 2;
    const PresentBoundingBox = Present > -1 ? BoundingBox.fromPoints(indexToCord(Present), indexToCord(presentMax)) : null;
    return {
      ...tilesByState,
      foundSword: tilesByState["Sword" /* Sword */] === 6,
      foundPresent: tilesByState["Present" /* Present */] === 4,
      foundFox: tilesByState["Fox" /* Fox */] === 1,
      patternSword: Sword,
      patternSword3x2: Sword3x2,
      patternPresent: Present,
      patternFox: Fox,
      boundingBoxSword: SwordBoundingBox,
      boundingBoxPresent: PresentBoundingBox
    };
  }
  function done(tileStats) {
    return tileStats.foundSword === true && tileStats.foundPresent === true;
  }

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/recursive-fast.lookups.ts
  var RECURSIVE_FAST_LOOKUPS = {
    "A\u2190": [
      { F: 4 },
      { F: 4 },
      { F: 4, P: 1, S: 4 },
      { P: 2, S: 6 },
      { F: 4, P: 1, S: 4 },
      0,
      { F: 4 },
      0,
      { F: 4, P: 1, S: 8 },
      { P: 2, S: 12, w: 69395 },
      { P: 3, S: 8 },
      { F: 4, P: 2, S: 2 },
      { F: 4 },
      { F: 4 },
      { F: 4, P: 2, S: 6 },
      { P: 2, S: 10 },
      { P: 2, S: 6 },
      { F: 4, P: 2, S: 2 },
      { F: 4 },
      0,
      { P: 2, S: 2 },
      { F: 4, P: 2, S: 2 },
      0,
      { F: 4 },
      { P: 5 },
      { P: 5 },
      0,
      { P: 3, S: 4 },
      { P: 5, S: 4 },
      { P: 2, S: 4 },
      { P: 5 },
      { P: 5 },
      { F: 4 },
      { P: 3, S: 4 },
      { P: 5, S: 4 },
      { F: 4, P: 2, S: 4 }
    ],
    A: [
      { P: 5 },
      { P: 5 },
      { F: 4 },
      { F: 4 },
      { F: 4 },
      { F: 4 },
      { P: 5 },
      { P: 5 },
      0,
      { F: 4 },
      0,
      { F: 4 },
      { F: 4 },
      0,
      { P: 2, S: 2 },
      { F: 4, P: 2, S: 6 },
      { F: 4, P: 1, S: 8 },
      { F: 4, P: 1, S: 4 },
      { P: 3, S: 4 },
      { P: 3, S: 4 },
      { F: 4, P: 2, S: 2 },
      { P: 2, S: 10 },
      { P: 2, S: 12, w: 69395 },
      { P: 2, S: 6 },
      { P: 5, S: 4 },
      { P: 5, S: 4 },
      0,
      { P: 2, S: 6 },
      { P: 3, S: 8 },
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 2, S: 4 },
      { P: 2, S: 4 },
      { F: 4 },
      { F: 4, P: 2, S: 2 },
      { F: 4, P: 2, S: 2 },
      0
    ],
    "A\u2192": [
      { F: 4, P: 2, S: 4 },
      { P: 5, S: 4 },
      { P: 3, S: 4 },
      { F: 4 },
      { P: 5 },
      { P: 5 },
      { P: 2, S: 4 },
      { P: 5, S: 4 },
      { P: 3, S: 4 },
      0,
      { P: 5 },
      { P: 5 },
      { F: 4 },
      0,
      { F: 4, P: 2, S: 2 },
      { P: 2, S: 2 },
      0,
      { F: 4 },
      { F: 4, P: 2, S: 2 },
      { P: 2, S: 6 },
      { P: 2, S: 10 },
      { F: 4, P: 2, S: 6 },
      { F: 4 },
      { F: 4 },
      { F: 4, P: 2, S: 2 },
      { P: 3, S: 8 },
      { P: 2, S: 12, w: 69395 },
      { F: 4, P: 1, S: 8 },
      0,
      { F: 4 },
      0,
      { F: 4, P: 1, S: 4 },
      { P: 2, S: 6 },
      { F: 4, P: 1, S: 4 },
      { F: 4 },
      { F: 4 }
    ],
    "A\u2193": [
      0,
      { F: 4, P: 2, S: 2 },
      { F: 4, P: 2, S: 2 },
      { F: 4 },
      { P: 2, S: 4 },
      { F: 4, P: 2, S: 4 },
      { F: 4, P: 1, S: 4 },
      { P: 3, S: 8 },
      { P: 2, S: 6 },
      0,
      { P: 5, S: 4 },
      { P: 5, S: 4 },
      { P: 2, S: 6 },
      { P: 2, S: 12, w: 69395 },
      { P: 2, S: 10 },
      { F: 4, P: 2, S: 2 },
      { P: 3, S: 4 },
      { P: 3, S: 4 },
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 1, S: 8 },
      { F: 4, P: 2, S: 6 },
      { P: 2, S: 2 },
      0,
      { F: 4 },
      { F: 4 },
      0,
      { F: 4 },
      0,
      { P: 5 },
      { P: 5 },
      { F: 4 },
      { F: 4 },
      { F: 4 },
      { F: 4 },
      { P: 5 },
      { P: 5 }
    ],
    "B\u2190": [
      { F: 4, P: 3 },
      { P: 3 },
      { F: 4 },
      { P: 1, S: 4 },
      { P: 3, S: 6 },
      { F: 4, P: 2, S: 6 },
      { P: 3 },
      { F: 4, P: 3 },
      0,
      { F: 4, P: 1, S: 4 },
      { P: 5, S: 6, w: 64467 },
      { P: 4, S: 6 },
      0,
      { P: 1 },
      { F: 4, P: 1 },
      0,
      { P: 2, S: 2 },
      { F: 4, P: 2, S: 2 },
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 2, S: 4 },
      { F: 4, P: 1 },
      { F: 4, P: 1, S: 2 },
      { F: 4, P: 1, S: 2 },
      0,
      { F: 4, P: 3, S: 4 },
      { P: 3, S: 4 },
      0,
      { P: 1, S: 6 },
      { P: 4, S: 6 },
      { P: 3, S: 4 },
      { P: 2, S: 4 },
      { F: 4, P: 2, S: 4 },
      { F: 4 },
      { F: 4, S: 6 },
      { P: 3, S: 6 },
      { P: 3, S: 4 }
    ],
    B: [
      { P: 2, S: 4 },
      { F: 4, P: 3, S: 4 },
      { F: 4, P: 1, S: 4 },
      0,
      { P: 3 },
      { F: 4, P: 3 },
      { F: 4, P: 2, S: 4 },
      { P: 3, S: 4 },
      { F: 4, P: 2, S: 4 },
      { P: 1 },
      { F: 4, P: 3 },
      { P: 3 },
      { F: 4 },
      0,
      { F: 4, P: 1 },
      { F: 4, P: 1 },
      0,
      { F: 4 },
      { F: 4, S: 6 },
      { P: 1, S: 6 },
      { F: 4, P: 1, S: 2 },
      0,
      { F: 4, P: 1, S: 4 },
      { P: 1, S: 4 },
      { P: 3, S: 6 },
      { P: 4, S: 6 },
      { F: 4, P: 1, S: 2 },
      { P: 2, S: 2 },
      { P: 5, S: 6, w: 64467 },
      { P: 3, S: 6 },
      { P: 3, S: 4 },
      { P: 3, S: 4 },
      0,
      { F: 4, P: 2, S: 2 },
      { P: 4, S: 6 },
      { F: 4, P: 2, S: 6 }
    ],
    "B\u2192": [
      { P: 3, S: 4 },
      { P: 3, S: 6 },
      { F: 4, S: 6 },
      { F: 4 },
      { F: 4, P: 2, S: 4 },
      { P: 2, S: 4 },
      { P: 3, S: 4 },
      { P: 4, S: 6 },
      { P: 1, S: 6 },
      0,
      { P: 3, S: 4 },
      { F: 4, P: 3, S: 4 },
      0,
      { F: 4, P: 1, S: 2 },
      { F: 4, P: 1, S: 2 },
      { F: 4, P: 1 },
      { F: 4, P: 2, S: 4 },
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 2, S: 2 },
      { P: 2, S: 2 },
      0,
      { F: 4, P: 1 },
      { P: 1 },
      0,
      { P: 4, S: 6 },
      { P: 5, S: 6, w: 64467 },
      { F: 4, P: 1, S: 4 },
      0,
      { F: 4, P: 3 },
      { P: 3 },
      { F: 4, P: 2, S: 6 },
      { P: 3, S: 6 },
      { P: 1, S: 4 },
      { F: 4 },
      { P: 3 },
      { F: 4, P: 3 }
    ],
    "B\u2193": [
      { F: 4, P: 2, S: 6 },
      { P: 4, S: 6 },
      { F: 4, P: 2, S: 2 },
      0,
      { P: 3, S: 4 },
      { P: 3, S: 4 },
      { P: 3, S: 6 },
      { P: 5, S: 6, w: 64469 },
      { P: 2, S: 2 },
      { F: 4, P: 1, S: 2 },
      { P: 4, S: 6 },
      { P: 3, S: 6 },
      { P: 1, S: 4 },
      { F: 4, P: 1, S: 4 },
      0,
      { F: 4, P: 1, S: 2 },
      { P: 1, S: 6 },
      { F: 4, S: 6 },
      { F: 4 },
      0,
      { F: 4, P: 1 },
      { F: 4, P: 1 },
      0,
      { F: 4 },
      { P: 3 },
      { F: 4, P: 3 },
      { P: 1 },
      { F: 4, P: 2, S: 4 },
      { P: 3, S: 4 },
      { F: 4, P: 2, S: 4 },
      { F: 4, P: 3 },
      { P: 3 },
      0,
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 3, S: 4 },
      { P: 2, S: 4 }
    ],
    "C\u2190": [
      { F: 4 },
      { P: 2, S: 2 },
      { F: 4, P: 2, S: 4 },
      { S: 12 },
      { P: 1, S: 10 },
      { F: 4, P: 1, S: 4 },
      0,
      { F: 4, P: 2, S: 2 },
      { P: 2, S: 4 },
      { S: 14, w: 66409 },
      { P: 1, S: 12 },
      { F: 4, P: 1, S: 4 },
      { P: 4 },
      { P: 4 },
      0,
      { F: 3, P: 2, S: 6 },
      { F: 3, P: 2, S: 6 },
      0,
      { P: 4 },
      { F: 4, P: 4 },
      { F: 4, P: 2, S: 1 },
      { P: 4, S: 3 },
      { F: 4, P: 2, S: 2 },
      0,
      { F: 4 },
      0,
      { P: 6, S: 1 },
      { P: 6, S: 1 },
      0,
      { F: 3 },
      { F: 3 },
      { F: 4 },
      { P: 4, S: 1 },
      { P: 4, S: 1 },
      { F: 4 },
      { F: 4 }
    ],
    C: [
      { F: 3 },
      { F: 4 },
      { P: 4 },
      { P: 4 },
      0,
      { F: 4 },
      { F: 4 },
      0,
      { F: 4, P: 4 },
      { P: 4 },
      { F: 4, P: 2, S: 2 },
      { P: 2, S: 2 },
      { P: 4, S: 1 },
      { P: 6, S: 1 },
      { F: 4, P: 2, S: 1 },
      0,
      { P: 2, S: 4 },
      { F: 4, P: 2, S: 4 },
      { P: 4, S: 1 },
      { P: 6, S: 1 },
      { P: 4, S: 3 },
      { F: 3, P: 2, S: 6 },
      { S: 14, w: 66409 },
      { S: 12 },
      { F: 4 },
      0,
      { F: 4, P: 2, S: 2 },
      { F: 3, P: 2, S: 6 },
      { P: 1, S: 12 },
      { P: 1, S: 10 },
      { F: 4 },
      { F: 3 },
      0,
      0,
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 1, S: 4 }
    ],
    "C\u2192": [
      { F: 4 },
      { F: 4 },
      { P: 4, S: 1 },
      { P: 4, S: 1 },
      { F: 4 },
      { F: 3 },
      { F: 3 },
      0,
      { P: 6, S: 1 },
      { P: 6, S: 1 },
      0,
      { F: 4 },
      0,
      { F: 4, P: 2, S: 2 },
      { P: 4, S: 3 },
      { F: 4, P: 2, S: 1 },
      { F: 4, P: 4 },
      { P: 4 },
      0,
      { F: 3, P: 2, S: 6 },
      { F: 3, P: 2, S: 6 },
      0,
      { P: 4 },
      { P: 4 },
      { F: 4, P: 1, S: 4 },
      { P: 1, S: 12 },
      { S: 14, w: 66409 },
      { P: 2, S: 4 },
      { F: 4, P: 2, S: 2 },
      0,
      { F: 4, P: 1, S: 4 },
      { P: 1, S: 10 },
      { S: 12 },
      { F: 4, P: 2, S: 4 },
      { P: 2, S: 2 },
      { F: 4 }
    ],
    "C\u2193": [
      { F: 4, P: 1, S: 4 },
      { F: 4, P: 1, S: 4 },
      0,
      0,
      { F: 3 },
      { F: 4 },
      { P: 1, S: 10 },
      { P: 1, S: 12 },
      { F: 3, P: 2, S: 6 },
      { F: 4, P: 2, S: 2 },
      0,
      { F: 4 },
      { S: 12 },
      { S: 14, w: 66409 },
      { F: 3, P: 2, S: 6 },
      { P: 4, S: 3 },
      { P: 6, S: 1 },
      { P: 4, S: 1 },
      { F: 4, P: 2, S: 4 },
      { P: 2, S: 4 },
      0,
      { F: 4, P: 2, S: 1 },
      { P: 6, S: 1 },
      { P: 4, S: 1 },
      { P: 2, S: 2 },
      { F: 4, P: 2, S: 2 },
      { P: 4 },
      { F: 4, P: 4 },
      0,
      { F: 4 },
      { F: 4 },
      0,
      { P: 4 },
      { P: 4 },
      { F: 4 },
      { F: 3 }
    ],
    "D\u2190": [
      { P: 3, S: 2 },
      { F: 4, P: 3, S: 2 },
      { F: 4 },
      { F: 4, P: 3, S: 2 },
      { P: 5, S: 2 },
      { F: 4, P: 2, S: 2 },
      { P: 3, S: 4 },
      { P: 3, S: 4 },
      0,
      { P: 3, S: 2 },
      { P: 5, S: 2 },
      { F: 4, P: 2, S: 2 },
      { F: 4, P: 3, S: 6 },
      { P: 3, S: 8, w: 65011 },
      { F: 4, P: 1, S: 8 },
      { F: 4, P: 1, S: 6 },
      0,
      { F: 4 },
      { F: 4, P: 3, S: 4 },
      { P: 3, S: 6 },
      { P: 1, S: 10 },
      { P: 2, S: 8 },
      { F: 4, P: 1, S: 2 },
      0,
      { F: 4 },
      0,
      { F: 4, S: 6 },
      { P: 1, S: 6 },
      { P: 4, S: 2 },
      { F: 4, P: 3 },
      { F: 4 },
      0,
      0,
      0,
      { F: 4, P: 3 },
      { P: 3 }
    ],
    D: [
      { F: 4 },
      { F: 4 },
      { F: 4, P: 3, S: 4 },
      { F: 4, P: 3, S: 6 },
      { P: 3, S: 4 },
      { P: 3, S: 2 },
      0,
      0,
      { P: 3, S: 6 },
      { P: 3, S: 8, w: 65011 },
      { P: 3, S: 4 },
      { F: 4, P: 3, S: 2 },
      0,
      { F: 4, S: 6 },
      { P: 1, S: 10 },
      { F: 4, P: 1, S: 8 },
      0,
      { F: 4 },
      0,
      { P: 1, S: 6 },
      { P: 2, S: 8 },
      { F: 4, P: 1, S: 6 },
      { P: 3, S: 2 },
      { F: 4, P: 3, S: 2 },
      { F: 4, P: 3 },
      { P: 4, S: 2 },
      { F: 4, P: 1, S: 2 },
      0,
      { P: 5, S: 2 },
      { P: 5, S: 2 },
      { P: 3 },
      { F: 4, P: 3 },
      0,
      { F: 4 },
      { F: 4, P: 2, S: 2 },
      { F: 4, P: 2, S: 2 }
    ],
    "D\u2192": [
      { P: 3 },
      { F: 4, P: 3 },
      0,
      0,
      0,
      { F: 4 },
      { F: 4, P: 3 },
      { P: 4, S: 2 },
      { P: 1, S: 6 },
      { F: 4, S: 6 },
      0,
      { F: 4 },
      0,
      { F: 4, P: 1, S: 2 },
      { P: 2, S: 8 },
      { P: 1, S: 10 },
      { P: 3, S: 6 },
      { F: 4, P: 3, S: 4 },
      { F: 4 },
      0,
      { F: 4, P: 1, S: 6 },
      { F: 4, P: 1, S: 8 },
      { P: 3, S: 8, w: 65011 },
      { F: 4, P: 3, S: 6 },
      { F: 4, P: 2, S: 2 },
      { P: 5, S: 2 },
      { P: 3, S: 2 },
      0,
      { P: 3, S: 4 },
      { P: 3, S: 4 },
      { F: 4, P: 2, S: 2 },
      { P: 5, S: 2 },
      { F: 4, P: 3, S: 2 },
      { F: 4 },
      { F: 4, P: 3, S: 2 },
      { P: 3, S: 2 }
    ],
    "D\u2193": [
      { F: 4, P: 2, S: 2 },
      { F: 4, P: 2, S: 2 },
      { F: 4 },
      0,
      { F: 4, P: 3 },
      { P: 3 },
      { P: 5, S: 2 },
      { P: 5, S: 2 },
      0,
      { F: 4, P: 1, S: 2 },
      { P: 4, S: 2 },
      { F: 4, P: 3 },
      { F: 4, P: 3, S: 2 },
      { P: 3, S: 2 },
      { F: 4, P: 1, S: 6 },
      { P: 2, S: 8 },
      { P: 1, S: 6 },
      0,
      { F: 4 },
      0,
      { F: 4, P: 1, S: 8 },
      { P: 1, S: 10 },
      { F: 4, S: 6 },
      0,
      { F: 4, P: 3, S: 2 },
      { P: 3, S: 4 },
      { P: 3, S: 8, w: 65011 },
      { P: 3, S: 6 },
      0,
      0,
      { P: 3, S: 2 },
      { P: 3, S: 4 },
      { F: 4, P: 3, S: 6 },
      { F: 4, P: 3, S: 4 },
      { F: 4 },
      { F: 4 }
    ]
  };

  // src/game/solver/modules/calculate-state-candidates/community-data-state-candidates/recursive-fast.ts
  function calculateWeight2(results) {
    let sumOfAvg = 0;
    let count = 0;
    for (const [, score] of results.entries()) {
      sumOfAvg += score.total / score.count;
      count += 1;
    }
    return sumOfAvg / count;
  }
  function strIsIdentifier(str) {
    return str in communityDataByIdentifier;
  }
  var calculateStatesCandidates5 = createCommunityDataStateCandidatesFoxOmitsSolver(
    (shapes, _only, filteredPatterns, solveState) => {
      const patternIdentifier = solveState.getPatternIdentifier();
      if (patternIdentifier !== null && solveState.anyUserStateSet() !== true) {
        const result = strIsIdentifier(patternIdentifier) ? RECURSIVE_FAST_LOOKUPS[patternIdentifier] : void 0;
        if (result !== void 0) {
          for (let i = 0; i < BOARD_CELLS; i++) {
            const item = result[i];
            assertDefined(item);
            if (item === 0) {
              continue;
            }
            if (item.S !== void 0) {
              solveState.addSuggestion(i, "Sword" /* Sword */, item.S);
            }
            if (item.P !== void 0) {
              solveState.addSuggestion(i, "Present" /* Present */, item.P);
            }
            if (item.F !== void 0) {
              solveState.addSuggestion(i, "Fox" /* Fox */, item.F);
            }
            if (item.w !== void 0) {
              solveState.setFinalWeight(i, item.w);
            }
          }
          return;
        }
      }
      const indexByShapes = getIndexByShapes2(filteredPatterns);
      for (const [state, commonIndexes] of indexByShapes) {
        for (const [index, count2] of commonIndexes) {
          if (count2 === filteredPatterns.length) {
            solveState.setSmartFill(index, state);
          }
        }
      }
      const tiles = new Array(BOARD_CELLS).fill("Unknown" /* Unknown */);
      const userStateCounts = {
        ["Sword" /* Sword */]: 0,
        ["Present" /* Present */]: 0
      };
      for (let index = 0; index < BOARD_CELLS; index++) {
        const tileState = solveState.getUserState(index);
        assert(tileState !== void 0);
        if (tileState !== "Unknown" /* Unknown */) {
          if (tileState === "Sword" /* Sword */ || tileState === "Present" /* Present */) {
            userStateCounts[tileState] += 1;
          }
          tiles[index] = tileState;
          continue;
        }
        const smartFillState = solveState.getSmartFill(index);
        if (smartFillState !== null) {
          tiles[index] = smartFillState;
        }
      }
      let count = calculateTileStats2(tiles);
      let incompleteSword = count["Sword" /* Sword */] > 0 && count["Sword" /* Sword */] < 6;
      let incompletePresent = count["Present" /* Present */] > 0 && count["Present" /* Present */] < 4;
      let recalc = false;
      if (incompleteSword && userStateCounts["Sword" /* Sword */] === 0) {
        incompleteSword = false;
        solveState.resetSmartFillFor("Sword" /* Sword */);
        for (let index = 0; index < BOARD_CELLS; index++) {
          if (tiles[index] === "Sword" /* Sword */) {
            tiles[index] = "Unknown" /* Unknown */;
          }
        }
        recalc = true;
      }
      if (incompletePresent && userStateCounts["Present" /* Present */] === 0) {
        incompletePresent = false;
        solveState.resetSmartFillFor("Present" /* Present */);
        for (let index = 0; index < BOARD_CELLS; index++) {
          if (tiles[index] === "Present" /* Present */) {
            tiles[index] = "Unknown" /* Unknown */;
          }
        }
        recalc = true;
      }
      if (recalc) {
        count = calculateTileStats2(tiles);
      }
      const results = incompleteSword || incompletePresent ? /* @__PURE__ */ new Map() : recursiveSolver2(count, tiles, filteredPatterns);
      const swordIndexCounts = /* @__PURE__ */ new Map();
      const swordsByCount = /* @__PURE__ */ new Map();
      const presentIndexCounts = /* @__PURE__ */ new Map();
      const presentsByCount = /* @__PURE__ */ new Map();
      for (const pattern of filteredPatterns) {
        for (const index of pattern.boundingBox.Sword.indexes()) {
          const newValue = (swordIndexCounts.get(index) ?? 0) + 1;
          swordIndexCounts.set(index, newValue);
          swordsByCount.set(newValue, (swordsByCount.get(newValue) ?? 0) + 1);
        }
        for (const index of pattern.boundingBox.Present.indexes()) {
          const newValue = (presentIndexCounts.get(index) ?? 0) + 1;
          presentIndexCounts.set(index, newValue);
          presentsByCount.set(
            newValue,
            (presentsByCount.get(newValue) ?? 0) + 1
          );
        }
      }
      for (let index = 0; index < BOARD_CELLS; index++) {
        const swordIndexCount = swordIndexCounts.get(index) ?? 0;
        const presentIndexCount = presentIndexCounts.get(index) ?? 0;
        const result = results.get(index);
        if (result !== void 0) {
          solveState.setFinalWeight(
            index,
            1e5 - Math.round(result.total / result.count * 1e4),
            result
          );
        }
        if (solveState.isEmptyAt(index)) {
          if (swordIndexCount > 0) {
            solveState.addSuggestion(index, "Sword" /* Sword */, swordIndexCount);
          }
          if (presentIndexCount > 0) {
            solveState.addSuggestion(
              index,
              "Present" /* Present */,
              presentIndexCount
            );
          }
          if (result === void 0) {
            if (swordIndexCount === filteredPatterns.length && (swordsByCount.get(filteredPatterns.length) === 6 || solveState.userStatesIndexList["Sword" /* Sword */].size > 0)) {
              solveState.setSmartFill(index, "Sword" /* Sword */);
            } else if (presentIndexCount === filteredPatterns.length && (presentsByCount.get(filteredPatterns.length) === 6 || solveState.userStatesIndexList["Present" /* Present */].size > 0)) {
              solveState.setSmartFill(index, "Present" /* Present */);
            }
          }
        }
      }
      applyFoxSuggestions(filteredPatterns, solveState);
    }
  );
  function getIndexByShapes2(filteredPatterns) {
    const indexByShapes = /* @__PURE__ */ new Map();
    for (const state of ["Sword" /* Sword */, "Present" /* Present */]) {
      const commonIndexes = /* @__PURE__ */ new Map();
      for (const pattern of filteredPatterns) {
        const indexes = pattern.boundingBox[state].indexes();
        for (const index of indexes) {
          commonIndexes.set(index, (commonIndexes.get(index) ?? 0) + 1);
        }
      }
      indexByShapes.set(state, commonIndexes);
    }
    return indexByShapes;
  }
  function filterForEmpty2(filteredPatterns, index) {
    const newPatterns = [];
    for (const pattern of filteredPatterns) {
      if (pattern.boundingBox["Present" /* Present */].indexes().includes(index) || pattern.boundingBox["Sword" /* Sword */].indexes().includes(index)) {
        continue;
      }
      if (pattern.pattern.ConfirmedFoxes.includes(index)) {
        continue;
      } else {
        newPatterns.push(pattern);
      }
    }
    return newPatterns;
  }
  function recursiveSolver2(tilesByState, tiles, filteredPatterns) {
    validateTiles2(tilesByState, tiles);
    const scoreByIndex = /* @__PURE__ */ new Map();
    const patternsByIndexes = /* @__PURE__ */ new Map();
    for (let index = 0; index < BOARD_CELLS; index++) {
      if (tiles[index] !== "Unknown" /* Unknown */) {
        continue;
      }
      const map = {
        ["Sword" /* Sword */]: [],
        ["Present" /* Present */]: [],
        ["Fox" /* Fox */]: [],
        ["Empty" /* Empty */]: []
      };
      for (const pattern of filteredPatterns) {
        let match = false;
        if (pattern.boundingBox.Sword.indexes().includes(index)) {
          if (tilesByState.foundSword !== true) {
            map["Sword" /* Sword */].push(pattern);
            match = true;
          }
        } else if (pattern.boundingBox.Present.indexes().includes(index)) {
          if (tilesByState.foundPresent !== true) {
            map["Present" /* Present */].push(pattern);
            match = true;
          }
        } else if (pattern.pattern.ConfirmedFoxes.includes(index)) {
          if (tilesByState.foundFox !== true) {
            map["Fox" /* Fox */].push(pattern);
            match = true;
          }
        }
        if (!match) {
          map["Empty" /* Empty */].push(pattern);
        }
      }
      if (map["Sword" /* Sword */].length > 0 || map["Present" /* Present */].length > 0 || map["Fox" /* Fox */].length > 0) {
        patternsByIndexes.set(index, map);
      }
    }
    for (const [index, map] of patternsByIndexes) {
      for (const state of [
        "Sword" /* Sword */,
        "Present" /* Present */,
        "Fox" /* Fox */,
        "Empty" /* Empty */
      ]) {
        const patterns = map[state];
        for (const pattern of patterns) {
          assert(tiles[index] === "Unknown" /* Unknown */);
          let val = 0;
          let moves = 1;
          if (state === "Fox" /* Fox */) {
            const newTilesFoxPresent = [...tiles];
            newTilesFoxPresent[index] = "Fox" /* Fox */;
            const newTilesByState = { ...tilesByState };
            newTilesByState["Fox" /* Fox */] += 1;
            newTilesByState.foundFox = true;
            newTilesByState.patternFox = index;
            const newTilesFoxMissing = [...tiles];
            const foxMissingFilteredPatterns = filterForEmpty2(
              filteredPatterns,
              index
            );
            val = // We are branching into two different paths here
            // This is the fox tile
            fillFilterRecurse2(
              newTilesByState,
              newTilesFoxPresent,
              filteredPatterns
            ) + 1 + // This is not the fox tile
            (foxMissingFilteredPatterns.length > 0 ? fillFilterRecurse2(
              tilesByState,
              newTilesFoxMissing,
              foxMissingFilteredPatterns
            ) + 1 : 0);
            moves = foxMissingFilteredPatterns.length > 0 ? 2 : 1;
          } else if (state === "Empty" /* Empty */) {
            const newTiles = [...tiles];
            const newTilesByState = { ...tilesByState };
            const newFilteredPatterns = filterForEmpty2(filteredPatterns, index);
            val = fillFilterRecurse2(newTilesByState, newTiles, newFilteredPatterns) + 1;
            moves = 1;
          } else {
            const newTiles = [...tiles];
            const newTilesByState = { ...tilesByState };
            assert(state === "Sword" /* Sword */ || state === "Present" /* Present */);
            const indexesToFill = pattern.boundingBox[state].indexes();
            for (const index2 of indexesToFill) {
              newTiles[index2] = state;
              newTilesByState[state] += 1;
            }
            const newBoundingBox = getBoundingBox(indexesToFill);
            assert(newBoundingBox !== null);
            newTilesByState[`boundingBox${state}`] = newBoundingBox;
            newTilesByState[`found${state}`] = true;
            newTilesByState[`pattern${state}`] = pattern.pattern[state];
            if (state === "Sword" /* Sword */) {
              newTilesByState.patternSword3x2 = pattern.pattern.Sword3x2;
            }
            val = fillFilterRecurse2(newTilesByState, newTiles, filteredPatterns) + 1;
            moves = 1;
          }
          const score = scoreByIndex.get(index) ?? {
            min: Number.MAX_SAFE_INTEGER,
            max: -1,
            total: 0,
            count: 0
          };
          score.min = Math.min(val, score.min);
          score.max = Math.max(val, score.max);
          score.total += val;
          score.count += moves;
          scoreByIndex.set(index, score);
        }
      }
    }
    return scoreByIndex;
  }
  var cacheForFillRecursive2 = {};
  function fillFilterRecurse2(tileStats, tiles, filteredPatterns) {
    validateTiles2(tileStats, tiles);
    if (done2(tileStats)) {
      return 0;
    }
    const newFilteredPatterns = [];
    for (const otherPattern of filteredPatterns) {
      if (tileStats.foundSword) {
        if (otherPattern.pattern.Sword !== tileStats.patternSword || otherPattern.pattern.Sword3x2 !== tileStats.patternSword3x2) {
          continue;
        }
      } else if (tileStats.boundingBoxSword !== null && otherPattern.boundingBox.Sword.contains(tileStats.boundingBoxSword) !== true) {
        continue;
      }
      if (tileStats.foundPresent) {
        if (otherPattern.pattern.Present !== tileStats.patternPresent) {
          continue;
        }
      } else if (tileStats.boundingBoxPresent !== null && otherPattern.boundingBox.Present.contains(
        tileStats.boundingBoxPresent
      ) !== true) {
        continue;
      }
      if (tileStats.foundFox && otherPattern.pattern.ConfirmedFoxes.find(
        (i) => tiles[i] === "Fox" /* Fox */
      ) === void 0) {
        continue;
      }
      if (!tileStats.foundFox && otherPattern.pattern.ConfirmedFoxes.every(
        (i) => tiles[i] !== "Unknown" /* Unknown */ && tiles[i] !== "Empty" /* Empty */
      )) {
        continue;
      }
      newFilteredPatterns.push(otherPattern);
    }
    if (tileStats.foundSword && tileStats.foundPresent && newFilteredPatterns.every(
      (p) => p.pattern.ConfirmedFoxes.every(
        (f) => tiles[f] !== "Unknown" /* Unknown */ && tiles[f] !== "Empty" /* Empty */
      )
    )) {
      return 0;
    }
    if (void 0) {
      for (let i = 0; i < newFilteredPatterns.length; i++) {
        const iVal = newFilteredPatterns[i];
        for (let j = 0; j < newFilteredPatterns.length; j++) {
          if (i === j) {
            continue;
          }
          const jVal = newFilteredPatterns[j];
          if (iVal?.pattern.Present === jVal?.pattern.Present && iVal?.pattern.Sword === jVal?.pattern.Sword && iVal?.pattern.Sword3x2 === jVal?.pattern.Sword3x2) {
            throw new Error(`Duplicate pattern`);
          }
        }
      }
    }
    if (newFilteredPatterns.length === 0) {
      throw new Error(`Failed to find any matching patterns`);
    }
    if (newFilteredPatterns.length > filteredPatterns.length) {
      throw new Error(`Gained patterns`);
    }
    const postKey = `${tileStats.patternSword}${tileStats.patternSword3x2 ? "w" : "h"} ${tileStats.patternPresent} ${tileStats.patternFox}${getCacheKey2(tiles, newFilteredPatterns)}`;
    const postCache = cacheForFillRecursive2[postKey];
    if (postCache !== void 0) {
      return postCache;
    }
    const result = recursiveSolver2(tileStats, tiles, newFilteredPatterns);
    const weight = calculateWeight2(result);
    cacheForFillRecursive2[postKey] = weight;
    return weight;
  }
  function getCacheKey2(tiles, filteredPatterns) {
    let result = "";
    for (const p of filteredPatterns) {
      const pattern = p.pattern;
      result += `${pattern.Sword}${pattern.Sword3x2 ? "w" : "t"}${pattern.Present}z`;
    }
    return result;
  }
  function validateTiles2(tileStats, tiles) {
    if (void 0) {
      assert(tiles.length === BOARD_CELLS);
      assert(tileStats["Blocked" /* Blocked */] === 5);
      assert(
        tileStats["Sword" /* Sword */] === 0 || tileStats["Sword" /* Sword */] === 6
      );
      assert(
        tileStats["Present" /* Present */] === 0 || tileStats["Present" /* Present */] === 4
      );
      assert(tileStats["Fox" /* Fox */] === 0 || tileStats["Fox" /* Fox */] === 1);
    }
  }
  function calculateTileStats2(tiles) {
    const tilesByState = {
      ["Blocked" /* Blocked */]: 0,
      ["Empty" /* Empty */]: 0,
      ["Unknown" /* Unknown */]: 0,
      ["Sword" /* Sword */]: 0,
      ["Present" /* Present */]: 0,
      ["Fox" /* Fox */]: 0
    };
    let Sword = -1;
    let swordMax = -1;
    let Present = -1;
    let presentMax = -1;
    let Fox = -1;
    for (let i = 0; i < tiles.length; i++) {
      const tileState = tiles[i];
      assert(tileState !== void 0);
      tilesByState[tileState] += 1;
      if (tileState === "Sword" /* Sword */) {
        if (Sword === -1) {
          Sword = i;
        }
        swordMax = i;
      } else if (tileState === "Present" /* Present */) {
        if (Present === -1) {
          Present = i;
        }
        presentMax = i;
      } else if (tileState === "Fox" /* Fox */) {
        Fox = i;
      }
    }
    const SwordMin = Sword > -1 ? indexToCord(Sword) : null;
    const SwordMax = Sword > -1 ? indexToCord(swordMax) : null;
    const SwordBoundingBox = SwordMin !== null && SwordMax !== null ? BoundingBox.fromPoints(SwordMin, SwordMax) : null;
    const Sword3x2 = SwordMin !== null && SwordMax !== null && SwordMax.x - SwordMin.x === 2;
    const PresentBoundingBox = Present > -1 ? BoundingBox.fromPoints(indexToCord(Present), indexToCord(presentMax)) : null;
    return {
      ...tilesByState,
      foundSword: tilesByState["Sword" /* Sword */] === 6,
      foundPresent: tilesByState["Present" /* Present */] === 4,
      foundFox: tilesByState["Fox" /* Fox */] === 1,
      patternSword: Sword,
      patternSword3x2: Sword3x2,
      patternPresent: Present,
      patternFox: Fox,
      boundingBoxSword: SwordBoundingBox,
      boundingBoxPresent: PresentBoundingBox
    };
  }
  function done2(tileStats) {
    return tileStats.foundSword === true && tileStats.foundPresent === true;
  }

  // src/game/solver/modules/calculate-suggestion-weight/s6p4-f1-weighter.ts
  var PRESENT_WEIGHT_FACTOR = 4;
  var SWORD_WEIGHT_FACTOR = 6;
  var DISAMBIGUATION_FACTOR = 1e3;
  function calculateSuggestionWeight2(suggestion) {
    const finalPresentWeight = suggestion["Present" /* Present */] * PRESENT_WEIGHT_FACTOR;
    const finalSwordWeight = suggestion["Sword" /* Sword */] * SWORD_WEIGHT_FACTOR;
    const finalWeight = (finalPresentWeight + finalSwordWeight) * DISAMBIGUATION_FACTOR + suggestion["Fox" /* Fox */];
    return finalWeight;
  }

  // src/game/solver/modules/index.ts
  var calculateStatesCandidates8 = false ? calculateStatesCandidates7 : false ? calculateStatesCandidates6 : false ? calculateStatesCandidates2 : false ? calculateStatesCandidates : false ? calculateStatesCandidates3 : false ? calculateStatesCandidates4 : true ? calculateStatesCandidates5 : assertUnreachable();
  var calculateSuggestionWeight = calculateSuggestionWeight2;

  // src/game/solver/solve-state.ts
  function calculatedSolveState(userSelected, _userStatesIndexList) {
    const issues = [];
    const solveState = new IndeterminateSolveState(
      userSelected,
      _userStatesIndexList
    );
    const {
      identifierCandidates,
      patternIdentifierCandidates,
      error: identifierCandidatesError,
      warning: identifierCandidatesWarning
    } = getIdentifierCandidates(_userStatesIndexList["Blocked" /* Blocked */]);
    if (identifierCandidatesWarning instanceof BoardIssue) {
      issues.push(identifierCandidatesWarning);
    }
    if (identifierCandidatesError instanceof BoardIssue) {
      issues.push(identifierCandidatesError);
      return { solveState: solveState.finalize("FillBlocked" /* FillBlocked */), issues };
    }
    const allBlockedIdentified = lengthEquals(identifierCandidates, 1);
    if (allBlockedIdentified) {
      for (const index of identifierCandidates[0].Blocked) {
        solveState.setSmartFill(index, "Blocked" /* Blocked */);
      }
    }
    if (!allBlockedIdentified) {
      solveState.setCandidatePatterns(
        identifierCandidates.flatMap((p) => p.Patterns)
      );
      return { solveState: solveState.finalize("FillBlocked" /* FillBlocked */), issues };
    }
    const identifierCandidate = identifierCandidates[0];
    solveState.setPatternIdentifier(patternIdentifierCandidates[0] ?? "Missing");
    const {
      solved,
      solveState: calculateStatesCandidatesSolvedState,
      issues: calculateStatesCandidatesIssues,
      candidatePatterns
    } = calculateStatesCandidates8(solveState, identifierCandidate.Patterns);
    issues.push(...calculateStatesCandidatesIssues);
    if (calculateStatesCandidatesSolvedState !== null) {
      return { solveState: calculateStatesCandidatesSolvedState, issues };
    }
    const mainShapesSolved = solved.Present > -1 && solved.Sword > -1;
    solveState.setCandidatePatterns(candidatePatterns);
    if (mainShapesSolved && solveState.anyFoxes() === false) {
      return { solveState: solveState.finalize("Done" /* Done */), issues };
    }
    return {
      solveState: solveState.finalize(
        mainShapesSolved ? "SuggestFoxes" /* SuggestFoxes */ : "SuggestTiles" /* SuggestTiles */
      ),
      issues
    };
  }

  // src/game/solver/solver.ts
  function solve(userSelected, userStatesIndexList) {
    const { solveState, issues } = calculatedSolveState(
      userSelected,
      userStatesIndexList
    );
    const tiles = [];
    const maxTileWeight = solveState.getMaxTileWeight();
    for (let i = 0; i < BOARD_CELLS; i++) {
      const userState = userSelected[i];
      if (userState !== void 0 && userState !== "Unknown" /* Unknown */) {
        tiles[i] = userState;
        continue;
      }
      const smartFill = solveState.getSmartFill(i);
      if (smartFill !== null) {
        switch (smartFill) {
          case "Sword" /* Sword */: {
            tiles[i] = "SmartFillSword" /* SmartFillSword */;
            continue;
          }
          case "Present" /* Present */: {
            tiles[i] = "SmartFillPresent" /* SmartFillPresent */;
            continue;
          }
          case "Blocked" /* Blocked */: {
            tiles[i] = "SmartFillBlocked" /* SmartFillBlocked */;
            continue;
          }
          default: {
            assertNever(smartFill);
          }
        }
      }
      const suggestion = solveState.getSuggestion(i);
      const solveStep = solveState.solveStep;
      if (solveStep === "FillSword" /* FillSword */) {
        if ((suggestion?.["Sword" /* Sword */] ?? 0) > 0) {
          tiles[i] = "SuggestSword" /* SuggestSword */;
          continue;
        }
      } else if (solveStep === "FillPresent" /* FillPresent */) {
        if ((suggestion?.["Present" /* Present */] ?? 0) > 0) {
          tiles[i] = "SuggestPresent" /* SuggestPresent */;
          continue;
        }
      } else if (solveStep === "SuggestTiles" /* SuggestTiles */) {
        const finalWeight = solveState.getFinalWeight(i);
        if (finalWeight?.value === maxTileWeight) {
          const tileSuggestions = [];
          if (suggestion !== null) {
            if (suggestion["Present" /* Present */] > 0) {
              tileSuggestions.push("SuggestPresent" /* SuggestPresent */);
            }
            if (suggestion["Sword" /* Sword */] > 0) {
              tileSuggestions.push("SuggestSword" /* SuggestSword */);
            }
            if (suggestion["Fox" /* Fox */] > 0) {
              tileSuggestions.push("SuggestFox" /* SuggestFox */);
            }
          }
          if (tileSuggestions.length === 0) {
            if (void 0) {
              throw new Error(`Failed to generate any suggestions for ${i}`);
            } else {
              tileSuggestions.push(
                "SuggestSword" /* SuggestSword */,
                "SuggestPresent" /* SuggestPresent */,
                "SuggestFox" /* SuggestFox */
              );
            }
          }
          tiles[i] = tileSuggestions;
          continue;
        } else {
          const foxOdds = solveState.getFoxOdds(i);
          tiles[i] = foxOdds !== null && foxOdds.odds > 0.249 ? "SuggestFox" /* SuggestFox */ : "Unknown" /* Unknown */;
          continue;
        }
      } else if (solveStep === "SuggestFoxes" /* SuggestFoxes */) {
        const foxOdds = solveState.getFoxOdds(i);
        tiles[i] = foxOdds !== null && foxOdds.confirmedFoxes > 0 ? "SuggestFox" /* SuggestFox */ : "Unknown" /* Unknown */;
        continue;
      }
      tiles[i] = "Unknown" /* Unknown */;
    }
    return { tiles, solveState, issues };
  }

  // src/game/board.ts
  var Board = class _Board {
    #userSelectedStates = [];
    #tiles = [];
    #solveState;
    #boardIssues = [];
    #tilesWithIssues = /* @__PURE__ */ new Set();
    #trackedUserSelectedStates = {
      ["Blocked" /* Blocked */]: /* @__PURE__ */ new Set(),
      ["Present" /* Present */]: /* @__PURE__ */ new Set(),
      ["Sword" /* Sword */]: /* @__PURE__ */ new Set(),
      ["Fox" /* Fox */]: /* @__PURE__ */ new Set(),
      ["Empty" /* Empty */]: /* @__PURE__ */ new Set()
    };
    constructor() {
      this.#userSelectedStates = new Array(BOARD_CELLS).fill(
        "Unknown" /* Unknown */
      );
      const { tiles, solveState, issues } = this.#solve();
      this.#solveState = solveState;
      this.#boardIssues = issues;
      this.#tiles = tiles;
    }
    get tiles() {
      return this.#tiles;
    }
    get solveState() {
      return this.#solveState;
    }
    get issues() {
      return this.#boardIssues;
    }
    get tilesWithIssues() {
      return this.#tilesWithIssues;
    }
    get anyUserSelectedStates() {
      return this.#trackedUserSelectedStates["Blocked" /* Blocked */].size > 0;
    }
    getUserState(index) {
      const userState = this.#userSelectedStates[index];
      if (void 0) {
        assert2(userState !== void 0, "Out of range");
      }
      return userState ?? "Unknown" /* Unknown */;
    }
    setUserState(index, state) {
      this.#setUserStateWithoutRecalculation(index, state);
      this.#recalculateSolveState();
    }
    #setUserStateWithoutRecalculation(index, state) {
      const oldState = this.#userSelectedStates[index];
      if (oldState === void 0) {
        if (void 0) {
          console.error(`Index out of range: ${index}`);
        }
        return;
      }
      if (oldState === state) {
        return;
      }
      this.#userSelectedStates[index] = state;
      if (this.#isTrackedState(oldState)) {
        this.#trackedUserSelectedStates[oldState].delete(index);
      }
      if (this.#isTrackedState(state)) {
        this.#trackedUserSelectedStates[state].add(index);
      }
    }
    #recalculateSolveState() {
      const { tiles, solveState, issues } = this.#solve();
      this.#solveState = solveState;
      this.#boardIssues = issues;
      this.#tilesWithIssues = /* @__PURE__ */ new Set();
      for (const issue of issues) {
        for (const index of issue.issueTiles) {
          this.#tilesWithIssues.add(index);
        }
      }
      this.#tiles = tiles;
    }
    #solve() {
      return solve(this.#userSelectedStates, this.#trackedUserSelectedStates);
    }
    #isTrackedState(tileState) {
      return Object.hasOwn(this.#trackedUserSelectedStates, tileState);
    }
    clone() {
      const newBoard = new _Board();
      for (let index = 0; index < this.#userSelectedStates.length; index++) {
        const state = this.#userSelectedStates[index];
        if (state === "Unknown" /* Unknown */ || state === void 0) {
          continue;
        }
        newBoard.#setUserStateWithoutRecalculation(index, state);
      }
      newBoard.#recalculateSolveState();
      return newBoard;
    }
  };
  return __toCommonJS(entry_exports);
})();
