const assert = require("node:assert/strict");
const { calculate } = require("./calc.js");

const result = calculate({
  width: 2,
  depth: 1,
  height: 2.5,
  force: 30,
  baseK: 2100,
  direction: "X",
  cmX: 1,
  cmY: 0.5,
  accidentalFactor: 0.1,
  accidentalSign: 1,
  limitCMRatio: 0.002,
  limitRelativeRatio: 0.001,
  walls: [
    { id: "M1", x1: 0.5, y1: 1, x2: 1.5, y2: 1, multiplier: 2 },
    { id: "M2", x1: 0.5, y1: 0, x2: 1.5, y2: 0, multiplier: 1 },
    { id: "M3", x1: 0, y1: 0.15, x2: 0, y2: 0.85, multiplier: 1 },
    { id: "M4", x1: 2, y1: 0.15, x2: 2, y2: 0.85, multiplier: 1 },
  ],
});

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} != ${expected}`);
}

close(result.cr.x, 1, "CR x");
close(result.cr.y, 2 / 3, "CR y");
close(result.eccentricity, 1 / 6, "Excentricidad");
close(result.totalMoment, 8, "Momento total");
close(result.ktCoefficient, 8 / 3, "Coeficiente KT");
close(result.rotation, 30 / (10 * 2100), "Rotación");
close(result.walls[0].totalForce, 18, "F1");
close(result.walls[1].totalForce, 12, "F2");
close(result.walls[2].totalForce, -3, "F3");
close(result.walls[3].totalForce, 3, "F4");
close(result.cmDisplacement.alongLoad, 7 * 30 / (20 * 2100), "Desplazamiento CM");
close(result.criticalPoint.alongLoad, 2 * 30 / (5 * 2100), "Desplazamiento máximo");
close(result.requiredByCM, 2100, "K mínima por CM");
close(result.requiredByRelative, 600, "K mínima relativa");
close(result.requiredK, 2100, "K mínima gobernante");

console.log("Caso PDF verificado correctamente.");
