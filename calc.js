(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.TorsionEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const EPS = 1e-9;

  function number(value, name) {
    const result = Number(value);
    if (!Number.isFinite(result)) throw new Error(`${name} debe ser un número válido.`);
    return result;
  }

  function normalizeWall(wall, index) {
    const x1 = number(wall.x1, `x1 del muro ${index + 1}`);
    const y1 = number(wall.y1, `y1 del muro ${index + 1}`);
    const x2 = number(wall.x2, `x2 del muro ${index + 1}`);
    const y2 = number(wall.y2, `y2 del muro ${index + 1}`);
    const multiplier = number(wall.multiplier, `multiplicador del muro ${index + 1}`);
    if (multiplier <= 0) throw new Error(`El multiplicador del muro ${index + 1} debe ser mayor que cero.`);

    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    if (dx < EPS && dy < EPS) throw new Error(`El muro ${index + 1} no puede tener longitud cero.`);
    if (dx > EPS && dy > EPS) throw new Error(`El muro ${index + 1} debe ser horizontal o vertical.`);

    return {
      id: String(wall.id || `M${index + 1}`),
      x1, y1, x2, y2, multiplier,
      orientation: dx >= dy ? "X" : "Y",
      x: (x1 + x2) / 2,
      y: (y1 + y2) / 2,
    };
  }

  function calculate(input) {
    const width = number(input.width, "Ancho X");
    const depth = number(input.depth, "Ancho Y");
    const height = number(input.height, "Altura");
    const force = number(input.force, "Fuerza H");
    const baseK = number(input.baseK, "Rigidez K");
    const accidentalFactor = number(input.accidentalFactor, "Factor de torsión accidental");
    const heightRatio = input.heightRatio == null ? 1 : number(input.heightRatio, "Relación hi/ht");
    const cm = { x: number(input.cmX, "CM x"), y: number(input.cmY, "CM y") };
    const direction = input.direction === "Y" ? "Y" : "X";
    const accidentalSign = Number(input.accidentalSign) < 0 ? -1 : 1;
    const limitCMRatio = input.limitCMRatio == null ? 0.002 : number(input.limitCMRatio, "Límite CM");
    const limitRelativeRatio = input.limitRelativeRatio == null ? 0.001 : number(input.limitRelativeRatio, "Límite relativo");
    const walls = (input.walls || []).map(normalizeWall);

    if (width <= 0 || depth <= 0 || height <= 0) throw new Error("Las dimensiones de la planta y la altura deben ser mayores que cero.");
    if (baseK <= 0) throw new Error("La rigidez K debe ser mayor que cero.");
    if (!walls.length) throw new Error("Debe existir al menos un muro.");

    const xWalls = walls.filter((wall) => wall.orientation === "X");
    const yWalls = walls.filter((wall) => wall.orientation === "Y");
    const sumMx = xWalls.reduce((sum, wall) => sum + wall.multiplier, 0);
    const sumMy = yWalls.reduce((sum, wall) => sum + wall.multiplier, 0);
    if (sumMx < EPS || sumMy < EPS) throw new Error("Se necesita al menos un muro resistente en X y otro en Y para calcular la torsión.");

    const cr = {
      x: yWalls.reduce((sum, wall) => sum + wall.multiplier * wall.x, 0) / sumMy,
      y: xWalls.reduce((sum, wall) => sum + wall.multiplier * wall.y, 0) / sumMx,
    };
    const resisting = direction === "X" ? xWalls : yWalls;
    const sumM = direction === "X" ? sumMx : sumMy;
    const translation = force / (baseK * sumM);
    const eccentricity = direction === "X" ? cr.y - cm.y : cm.x - cr.x;
    const naturalMoment = force * eccentricity;
    const perpendicularDimension = direction === "X" ? depth : width;
    // La opción positiva representa la combinación desfavorable: la torsión
    // accidental actúa en el mismo sentido que la torsión natural. Esto evita
    // que una excentricidad negativa reduzca artificialmente el momento total.
    const naturalMomentSign = Math.sign(naturalMoment) || 1;
    const accidentalMoment = naturalMomentSign * accidentalSign * accidentalFactor * perpendicularDimension * heightRatio * Math.abs(force);
    const totalMoment = naturalMoment + accidentalMoment;

    const ktCoefficient = walls.reduce((sum, wall) => {
      const radius = wall.orientation === "X" ? wall.y - cr.y : wall.x - cr.x;
      return sum + wall.multiplier * radius * radius;
    }, 0);
    if (ktCoefficient < EPS) throw new Error("La rigidez torsional es nula; revise la distribución de muros.");
    const torsionalStiffness = baseK * ktCoefficient;
    const rotation = totalMoment / torsionalStiffness;

    const wallResults = walls.map((wall) => {
      const k = baseK * wall.multiplier;
      const translationalForce = wall.orientation === direction ? force * wall.multiplier / sumM : 0;
      const rotationalForce = wall.orientation === "X"
        ? -rotation * k * (wall.y - cr.y)
        : rotation * k * (wall.x - cr.x);
      return {
        ...wall,
        k,
        translationalForce,
        rotationalForce,
        totalForce: translationalForce + rotationalForce,
      };
    });

    function displacementAt(point) {
      const uxCR = direction === "X" ? translation : 0;
      const uyCR = direction === "Y" ? translation : 0;
      const ux = uxCR - rotation * (point.y - cr.y);
      const uy = uyCR + rotation * (point.x - cr.x);
      return {
        x: point.x,
        y: point.y,
        ux,
        uy,
        alongLoad: direction === "X" ? ux : uy,
        magnitude: Math.hypot(ux, uy),
      };
    }

    const cmDisplacement = displacementAt(cm);
    const vertices = [
      { id: "A", x: 0, y: 0 },
      { id: "B", x: width, y: 0 },
      { id: "C", x: width, y: depth },
      { id: "D", x: 0, y: depth },
    ].map((point) => ({ ...point, ...displacementAt(point) }));
    const criticalPoint = vertices.reduce((best, point) =>
      Math.abs(point.alongLoad) > Math.abs(best.alongLoad) ? point : best
    );
    const criticalRelative = vertices.reduce((best, point) => {
      const relative = point.alongLoad - cmDisplacement.alongLoad;
      return Math.abs(relative) > Math.abs(best.relative) ? { ...point, relative } : best;
    }, { ...vertices[0], relative: vertices[0].alongLoad - cmDisplacement.alongLoad });

    const limitCM = limitCMRatio * height;
    const limitRelative = limitRelativeRatio * height;
    const requiredByCM = baseK * Math.abs(cmDisplacement.alongLoad) / limitCM;
    const requiredByRelative = baseK * Math.abs(criticalRelative.relative) / limitRelative;
    const requiredK = Math.max(requiredByCM, requiredByRelative);

    return {
      direction, walls: wallResults, cm, cr,
      stiffnessX: baseK * sumMx,
      stiffnessY: baseK * sumMy,
      translation, eccentricity,
      naturalMoment, accidentalMoment, totalMoment,
      ktCoefficient, torsionalStiffness, rotation,
      cmDisplacement, vertices, criticalPoint, criticalRelative,
      limits: { cm: limitCM, relative: limitRelative },
      checks: {
        cm: Math.abs(cmDisplacement.alongLoad) <= limitCM + EPS,
        relative: Math.abs(criticalRelative.relative) <= limitRelative + EPS,
      },
      requiredByCM, requiredByRelative, requiredK,
      governingCheck: requiredByCM >= requiredByRelative ? "Desplazamiento del CM" : "Desplazamiento relativo",
    };
  }

  return { calculate };
});
