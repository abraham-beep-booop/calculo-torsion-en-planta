const assert = require("node:assert/strict");
const { calculate } = require("./calc.js");

const walls = [
  { id: "M1", x1: 0, y1: 0, x2: 0.3, y2: 0, multiplier: 2 },
  { id: "M2", x1: 1, y1: 0, x2: 1, y2: 0.2, multiplier: 2 },
  { id: "M3", x1: 0.7, y1: 0.5, x2: 1, y2: 0.5, multiplier: 0.5 },
  { id: "M4", x1: 0.5, y1: 0.3, x2: 0.5, y2: 0.6, multiplier: 2 },
  { id: "M5", x1: 0, y1: 1, x2: 0.4, y2: 1, multiplier: 1 },
];

const common = {
  width: 1, depth: 1, height: 2.7, force: 20, baseK: 1,
  cmX: 0.5, cmY: 0.5, accidentalFactor: 0.1,
  accidentalSign: 1, limitCMRatio: 0.002,
  limitRelativeRatio: 0.001, walls,
};

const x = calculate({ ...common, direction: "X" });
assert.ok(Math.abs(x.cmDisplacement.alongLoad / 20 - 21 / 65) < 1e-12);
assert.ok(Math.abs(x.walls.find((wall) => wall.id === "M1").totalForce - 7.692307692307693) < 1e-12);

const y = calculate({ ...common, direction: "Y" });
assert.ok(Math.abs(y.walls.find((wall) => wall.id === "M4").totalForce - 13.76923076923077) < 1e-12);

console.log("Modelo actual: combinación torsional desfavorable verificada.");
