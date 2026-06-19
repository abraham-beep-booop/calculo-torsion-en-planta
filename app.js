const $ = (selector) => document.querySelector(selector);
const NS = "http://www.w3.org/2000/svg";
let walls = [];
let result = null;
let drawMode = false;
let drawStart = null;
let editingIndex = null;
let draggingCM = false;

const fields = {
  baseA: $("#base-a"), ratioX: $("#ratio-x"), ratioY: $("#ratio-y"), height: $("#height"), force: $("#force"),
  kMode: $("#k-mode"), baseK: $("#base-k"), direction: $("#direction"), cmX: $("#cm-x"), cmY: $("#cm-y"),
  accidentalFactor: $("#acc-factor"), accidentalSign: $("#acc-sign"),
  limitCMRatio: $("#limit-cm"), limitRelativeRatio: $("#limit-rel"),
};

function loadExample() {
  Object.entries({ baseA: 1, ratioX: 2, ratioY: 1, height: 2.5, force: 30, kMode: "solve", baseK: 2100, direction: "X", cmX: 1, cmY: .5, accidentalFactor: .1, accidentalSign: 1, limitCMRatio: .002, limitRelativeRatio: .001 })
    .forEach(([key, value]) => { fields[key].value = value; });
  walls = [
    { id: "M1", x1: .5, y1: 1, x2: 1.5, y2: 1, multiplier: 2 },
    { id: "M2", x1: .5, y1: 0, x2: 1.5, y2: 0, multiplier: 1 },
    { id: "M3", x1: 0, y1: .15, x2: 0, y2: .85, multiplier: 1 },
    { id: "M4", x1: 2, y1: .15, x2: 2, y2: .85, multiplier: 1 },
  ];
  editingIndex = null;
  $("#wall-editor").classList.add("hidden");
  calculate();
  $("#status").textContent = "Ejemplo del PDF cargado";
}

function getInput(baseKOverride) {
  const a = Number(fields.baseA.value);
  return {
    ...Object.fromEntries(Object.entries(fields).map(([key, element]) => [key, element.value])),
    width: a * Number(fields.ratioX.value),
    depth: a * Number(fields.ratioY.value),
    baseK: baseKOverride ?? (fields.kMode.value === "solve" ? 1 : fields.baseK.value),
    cmX: a * Number(fields.cmX.value),
    cmY: a * Number(fields.cmY.value),
    walls: walls.map((wall) => ({ ...wall, x1: wall.x1 * a, y1: wall.y1 * a, x2: wall.x2 * a, y2: wall.y2 * a })),
  };
}

function saveState() {
  const state = { fields: Object.fromEntries(Object.entries(fields).map(([key, element]) => [key, element.value])), walls };
  localStorage.setItem("torsion-planta-state-v2", JSON.stringify(state));
}

function restoreState() {
  try {
    const state = JSON.parse(localStorage.getItem("torsion-planta-state-v2"));
    if (!state?.walls?.length) return false;
    Object.entries(state.fields || {}).forEach(([key, value]) => { if (fields[key]) fields[key].value = value; });
    walls = state.walls;
    return true;
  } catch { return false; }
}

function fmt(value, digits = 4) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
}

function calculate() {
  try {
    const coefficientResult = TorsionEngine.calculate(getInput(1));
    const kCalculation = calculateKFromFractions(coefficientResult);
    result = fields.kMode.value === "solve"
      ? TorsionEngine.calculate(getInput(kCalculation.requiredK))
      : TorsionEngine.calculate(getInput());
    result.coefficientResult = coefficientResult;
    result.kCalculation = kCalculation;
    saveState();
    renderAll();
    $("#status").textContent = "Cálculo actualizado";
    $("#status").classList.remove("error");
  } catch (error) {
    result = null;
    $("#status").textContent = error.message;
    $("#status").classList.add("error");
    renderPlan();
    renderWalls();
  }
}

function renderAll() {
  renderPlan();
  renderWalls();
  renderResults();
}

function svgElement(name, attributes = {}, text = "") {
  const element = document.createElementNS(NS, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  if (text) element.textContent = text;
  return element;
}

function planTransform() {
  const svg = $("#plan");
  const width = Number(fields.ratioX.value) || 1;
  const depth = Number(fields.ratioY.value) || 1;
  const box = svg.getBoundingClientRect();
  const padding = 70;
  const scale = Math.min((box.width - padding * 2) / width, (box.height - padding * 2) / depth);
  const ox = (box.width - width * scale) / 2;
  const oy = (box.height + depth * scale) / 2;
  return {
    width, depth, scale, ox, oy,
    toScreen: (x, y) => ({ x: ox + x * scale, y: oy - y * scale }),
    toWorld: (x, y) => ({ x: Math.max(0, Math.min(width, (x - ox) / scale)), y: Math.max(0, Math.min(depth, (oy - y) / scale)) }),
  };
}

function renderPlan() {
  const svg = $("#plan");
  svg.replaceChildren();
  const t = planTransform();
  const p0 = t.toScreen(0, 0);
  svg.append(svgElement("rect", { x: p0.x, y: p0.y - t.depth * t.scale, width: t.width * t.scale, height: t.depth * t.scale, fill: "#fffdf8", stroke: "#38413f", "stroke-width": 2 }));

  const dimensionStyle = { stroke: "#6c7774", "stroke-width": 1 };
  svg.append(svgElement("line", { x1: p0.x, y1: p0.y + 28, x2: p0.x + t.width * t.scale, y2: p0.y + 28, ...dimensionStyle }));
  svg.append(svgElement("text", { x: p0.x + t.width * t.scale / 2, y: p0.y + 50, "text-anchor": "middle", fill: "#596360", "font-size": 13 }, `${fmt(t.width)}a`));
  svg.append(svgElement("line", { x1: p0.x - 28, y1: p0.y, x2: p0.x - 28, y2: p0.y - t.depth * t.scale, ...dimensionStyle }));
  svg.append(svgElement("text", { x: p0.x - 42, y: p0.y - t.depth * t.scale / 2, "text-anchor": "middle", fill: "#596360", "font-size": 13, transform: `rotate(-90 ${p0.x - 42} ${p0.y - t.depth * t.scale / 2})` }, `${fmt(t.depth)}a`));

  walls.forEach((wall, index) => {
    const a = t.toScreen(wall.x1, wall.y1);
    const b = t.toScreen(wall.x2, wall.y2);
    const orientation = Math.abs(wall.x2 - wall.x1) >= Math.abs(wall.y2 - wall.y1) ? "X" : "Y";
    const color = orientation === "X" ? "#d65f2f" : "#247a91";
    const group = svgElement("g", { "data-index": index, style: "cursor:pointer" });
    group.append(svgElement("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: color, "stroke-width": 10, "stroke-linecap": "square" }));
    group.append(svgElement("text", { x: (a.x + b.x) / 2 + (orientation === "Y" ? 13 : 0), y: (a.y + b.y) / 2 - (orientation === "X" ? 12 : 0), "text-anchor": "middle", fill: "#17201f", "font-size": 12, "font-weight": 800 }, `${wall.id} · ${fmt(wall.multiplier)}K`));
    group.addEventListener("click", (event) => { event.stopPropagation(); editWall(index); });
    svg.append(group);
  });

  if (result) {
    const a = Number(fields.baseA.value) || 1;
    const cr = t.toScreen(result.cr.x / a, result.cr.y / a);
    svg.append(svgElement("rect", { x: cr.x - 6, y: cr.y - 6, width: 12, height: 12, fill: "#0f6b56", transform: `rotate(45 ${cr.x} ${cr.y})` }));
    svg.append(svgElement("text", { x: cr.x + 10, y: cr.y - 10, fill: "#0f6b56", "font-size": 12, "font-weight": 800 }, "CR"));

    const critical = t.toScreen(result.criticalPoint.x, result.criticalPoint.y);
    svg.append(svgElement("circle", { cx: critical.x, cy: critical.y, r: 9, fill: "none", stroke: "#d65f2f", "stroke-width": 2 }));
    svg.append(svgElement("text", { x: critical.x + 12, y: critical.y + 4, fill: "#d65f2f", "font-size": 11, "font-weight": 800 }, `Punto ${result.criticalPoint.id}`));
  }

  const cm = t.toScreen(Number(fields.cmX.value) || 0, Number(fields.cmY.value) || 0);
  const cmGroup = svgElement("g", { style: "cursor:grab" });
  cmGroup.append(svgElement("circle", { cx: cm.x, cy: cm.y, r: 8, fill: "#b33b32" }));
  cmGroup.append(svgElement("line", { x1: cm.x - 13, y1: cm.y, x2: cm.x + 13, y2: cm.y, stroke: "#b33b32", "stroke-width": 2 }));
  cmGroup.append(svgElement("line", { x1: cm.x, y1: cm.y - 13, x2: cm.x, y2: cm.y + 13, stroke: "#b33b32", "stroke-width": 2 }));
  cmGroup.append(svgElement("text", { x: cm.x + 12, y: cm.y + 18, fill: "#b33b32", "font-size": 12, "font-weight": 800 }, "CM"));
  cmGroup.addEventListener("pointerdown", (event) => { draggingCM = true; cmGroup.setPointerCapture(event.pointerId); event.stopPropagation(); });
  svg.append(cmGroup);

  if (drawStart) {
    const start = t.toScreen(drawStart.x, drawStart.y);
    svg.append(svgElement("circle", { cx: start.x, cy: start.y, r: 6, fill: "#d65f2f" }));
  }
}

function renderWalls() {
  const body = $("#walls-table tbody");
  body.replaceChildren();
  walls.forEach((wall, index) => {
    const orientation = Math.abs(wall.x2 - wall.x1) >= Math.abs(wall.y2 - wall.y1) ? "X" : "Y";
    const x = (Number(wall.x1) + Number(wall.x2)) / 2;
    const y = (Number(wall.y1) + Number(wall.y2)) / 2;
    const row = document.createElement("tr");
    row.innerHTML = `<td><strong>${wall.id}</strong></td><td>${orientation}</td><td>(${fmt(x, 3)}; ${fmt(y, 3)})</td><td>${fmt(wall.multiplier)}K</td><td><button class="delete-wall" title="Eliminar">×</button></td>`;
    row.addEventListener("click", () => editWall(index));
    row.querySelector("button").addEventListener("click", (event) => { event.stopPropagation(); walls.splice(index, 1); calculate(); });
    body.append(row);
  });
}

function renderResults() {
  if (!result) return;
  const metrics = [
    ["Centro de rigidez", `(${fmt(result.cr.x)}; ${fmt(result.cr.y)}) m`],
    ["Excentricidad", `${fmt(result.eccentricity, 6)} m`],
    ["Traslación Δ", `${fmt(result.translation, 6)} m`],
    ["Momento total", `${fmt(result.totalMoment, 5)} tf·m`],
    ["Rigidez torsional", `${fmt(result.torsionalStiffness, 3)} tf·m`],
    ["Giro φ", `${fmt(result.rotation, 8)} rad`],
  ];
  $("#result-summary").innerHTML = metrics.map(([label, value]) => `<div class="metric"><small>${label}</small><strong>${value}</strong></div>`).join("");

  const forceSymbol = result.direction === "X" ? "Hₓ" : "Hᵧ";
  const symbolicWalls = (result.coefficientResult || result).walls;
  const appliedForce = Number(fields.force.value);
  $("#forces-table tbody").innerHTML = result.walls.map((wall, index) => {
    const symbolicWall = symbolicWalls[index];
    const forceFraction = rationalApproximation(symbolicWall.totalForce / appliedForce);
    return `<tr>
      <td><strong>${wall.id}</strong> · ${wall.orientation}</td>
      <td><strong>${multiplierK(wall.multiplier)}</strong><br><small>${fmt(wall.k, 3)} tf/m</small></td>
      <td>${fmt(wall.translationalForce, 5)}</td>
      <td>${fmt(wall.rotationalForce, 5)}</td>
      <td><strong>${fmt(wall.totalForce, 5)}</strong></td>
      <td><strong class="force-expression">${forceProportion(forceFraction, forceSymbol)}</strong></td>
    </tr>`;
  }).join("");

  const mostLoaded = result.walls.reduce((best, wall) => Math.abs(wall.totalForce) > Math.abs(best.totalForce) ? wall : best);
  $("#most-loaded").innerHTML = `<small>Muro más solicitado · valor absoluto</small><strong>ID: ${mostLoaded.id} · ${fmt(Math.abs(mostLoaded.totalForce), 4)} tf</strong>`;
  const symbolicResult = result.coefficientResult || result;
  const kForCoefficient = 1;
  const force = Number(fields.force.value);
  const cmCoefficient = force ? symbolicResult.cmDisplacement.alongLoad * kForCoefficient / force : 0;
  const farCoefficient = force ? symbolicResult.criticalPoint.alongLoad * kForCoefficient / force : 0;
  $("#symbolic-displacements").innerHTML = `<small>Desplazamientos en función de ${forceSymbol} y K</small><div class="symbolic-lines"><span>CM: <b class="formula">${coefficientFormula(cmCoefficient, forceSymbol)}</b></span><span>Punto ${symbolicResult.criticalPoint.id}: <b class="formula">${coefficientFormula(farCoefficient, forceSymbol)}</b></span></div>`;

  const cmValue = Math.abs(result.cmDisplacement.alongLoad);
  const relValue = Math.abs(result.criticalRelative.relative);
  $("#checks").innerHTML = `
    <div class="check ${result.checks.cm ? "pass" : "fail"}"><div><strong>Centro de masas</strong><br><span>${fmt(cmValue, 6)} ≤ ${fmt(result.limits.cm, 6)} m</span></div><strong>${result.checks.cm ? "Cumple" : "No cumple"}</strong></div>
    <div class="check ${result.checks.relative ? "pass" : "fail"}"><div><strong>Desplazamiento relativo</strong><br><span>Punto ${result.criticalRelative.id}: ${fmt(relValue, 6)} ≤ ${fmt(result.limits.relative, 6)} m</span></div><strong>${result.checks.relative ? "Cumple" : "No cumple"}</strong></div>`;
  const kCalc = result.kCalculation || calculateKFromFractions(symbolicResult);
  $("#minimum-k").innerHTML = `
    <small>Gobierna: ${kCalc.governingCheck}</small>
    <strong>${fmt(kCalc.requiredK, 3)} tf/m</strong>
    <div class="k-substitution">
      <span>K<sub>CM</sub> = ${fmt(kCalc.force)} × (${fractionPlain(kCalc.cmFraction)}) / ${fmt(kCalc.limitCM, 6)} = <b>${fmt(kCalc.requiredByCM, 3)} tf/m</b></span>
      <span>K<sub>rel</sub> = ${fmt(kCalc.force)} × (${fractionPlain(kCalc.relativeFraction)}) / ${fmt(kCalc.limitRelative, 6)} = <b>${fmt(kCalc.requiredByRelative, 3)} tf/m</b></span>
    </div>`;

  const fixedK = fields.kMode.value === "fixed";
  $("#normative-results").classList.toggle("hidden", fixedK);
  $("#fixed-k-note").classList.toggle("hidden", !fixedK);
  $("#base-k-label").classList.toggle("hidden", !fixedK);

  const expected = Math.abs(Number(fields.ratioX.value) - 2) < 1e-9 && Math.abs(Number(fields.ratioY.value) - 1) < 1e-9 && Number(fields.direction.value === "X");
  const matches = expected && Math.abs(result.requiredK - 2100) < 1e-6;
  $("#validation").textContent = matches ? "✓ Coincide con K mín = 2100 tf/m" : `Punto crítico: ${result.criticalPoint.id}`;
}

function rationalApproximation(value, maxDenominator = 1000) {
  const sign = value < 0 ? -1 : 1;
  const target = Math.abs(value);
  let best = { numerator: Math.round(target), denominator: 1, error: Infinity };
  for (let denominator = 1; denominator <= maxDenominator; denominator++) {
    const numerator = Math.round(target * denominator);
    const error = Math.abs(target - numerator / denominator);
    if (error < best.error) best = { numerator, denominator, error };
    if (error < 1e-10) break;
  }
  return { numerator: sign * best.numerator, denominator: best.denominator };
}

function calculateKFromFractions(unitKResult) {
  const force = Math.abs(Number(fields.force.value));
  if (!force) throw new Error("La fuerza H debe ser distinta de cero para calcular K mínima.");
  const cmCoefficient = Math.abs(unitKResult.cmDisplacement.alongLoad / force);
  const relativeCoefficient = Math.abs(unitKResult.criticalRelative.relative / force);
  const cmFraction = rationalApproximation(cmCoefficient);
  const relativeFraction = rationalApproximation(relativeCoefficient);
  const requiredByCM = force * Math.abs(cmFraction.numerator / cmFraction.denominator) / unitKResult.limits.cm;
  const requiredByRelative = force * Math.abs(relativeFraction.numerator / relativeFraction.denominator) / unitKResult.limits.relative;
  return {
    force,
    cmFraction,
    relativeFraction,
    limitCM: unitKResult.limits.cm,
    limitRelative: unitKResult.limits.relative,
    requiredByCM,
    requiredByRelative,
    requiredK: Math.max(requiredByCM, requiredByRelative),
    governingCheck: requiredByCM >= requiredByRelative ? "Desplazamiento del CM" : "Desplazamiento relativo",
  };
}

function fractionPlain(fraction) {
  return fraction.denominator === 1 ? `${fraction.numerator}` : `${fraction.numerator}/${fraction.denominator}`;
}

function multiplierK(multiplier) {
  if (Math.abs(multiplier - 1) < 1e-12) return "K";
  return `${fmt(multiplier, 4)}K`;
}

function forceProportion(fraction, forceSymbol) {
  const numerator = fraction.numerator;
  const denominator = fraction.denominator;
  if (numerator === 0) return "0";
  const sign = numerator < 0 ? "−" : "";
  const absoluteNumerator = Math.abs(numerator);
  const numeratorText = absoluteNumerator === 1 ? forceSymbol : `${absoluteNumerator}${forceSymbol}`;
  return denominator === 1 ? `${sign}${numeratorText}` : `${sign}${numeratorText}/${denominator}`;
}

function coefficientFormula(coefficient, forceSymbol) {
  const fraction = rationalApproximation(coefficient);
  const numerator = fraction.numerator === 1 ? forceSymbol : fraction.numerator === -1 ? `−${forceSymbol}` : `${forceSymbol}·${fraction.numerator}`;
  return fraction.denominator === 1 ? `${numerator}/K` : `(${numerator})/(K·${fraction.denominator})`;
}

function editWall(index) {
  editingIndex = index;
  const wall = walls[index];
  $("#wall-editor").classList.remove("hidden");
  $("#edit-wall-name").textContent = wall.id;
  [["#edit-x1", "x1"], ["#edit-y1", "y1"], ["#edit-x2", "x2"], ["#edit-y2", "y2"], ["#edit-m", "multiplier"]]
    .forEach(([selector, key]) => { $(selector).value = wall[key]; });
}

function saveWall() {
  if (editingIndex == null) return;
  const values = ["x1", "y1", "x2", "y2", "multiplier"].map((key) => Number($(key === "multiplier" ? "#edit-m" : `#edit-${key}`).value));
  [walls[editingIndex].x1, walls[editingIndex].y1, walls[editingIndex].x2, walls[editingIndex].y2, walls[editingIndex].multiplier] = values;
  calculate();
}

function addDefaultWall() {
  const width = Number(fields.ratioX.value) || 1;
  const depth = Number(fields.ratioY.value) || 1;
  walls.push({ id: `M${walls.length + 1}`, x1: width * .3, y1: depth * .5, x2: width * .7, y2: depth * .5, multiplier: 1 });
  calculate();
  editWall(walls.length - 1);
}

function pointerWorld(event) {
  const svg = $("#plan");
  const box = svg.getBoundingClientRect();
  return planTransform().toWorld(event.clientX - box.left, event.clientY - box.top);
}

$("#plan").addEventListener("pointermove", (event) => {
  if (!draggingCM) return;
  const point = pointerWorld(event);
  fields.cmX.value = point.x.toFixed(3);
  fields.cmY.value = point.y.toFixed(3);
  renderPlan();
});
$("#plan").addEventListener("pointerup", () => { if (draggingCM) { draggingCM = false; calculate(); } });
$("#plan").addEventListener("click", (event) => {
  if (!drawMode || draggingCM) return;
  const point = pointerWorld(event);
  if (!drawStart) {
    drawStart = point;
    renderPlan();
    return;
  }
  const dx = Math.abs(point.x - drawStart.x);
  const dy = Math.abs(point.y - drawStart.y);
  const end = dx >= dy ? { x: point.x, y: drawStart.y } : { x: drawStart.x, y: point.y };
  if (Math.hypot(end.x - drawStart.x, end.y - drawStart.y) > 1e-6) {
    walls.push({ id: `M${walls.length + 1}`, x1: drawStart.x, y1: drawStart.y, x2: end.x, y2: end.y, multiplier: Number($("#new-multiplier").value) || 1 });
  }
  drawStart = null;
  drawMode = false;
  $("#draw-wall").textContent = "Dibujar muro";
  calculate();
});

$("#draw-wall").addEventListener("click", () => {
  drawMode = !drawMode;
  drawStart = null;
  $("#draw-wall").textContent = drawMode ? "Cancelar dibujo" : "Dibujar muro";
  renderPlan();
});
$("#load-example").addEventListener("click", loadExample);
$("#calculate").addEventListener("click", calculate);
$("#add-wall").addEventListener("click", addDefaultWall);
$("#save-wall").addEventListener("click", saveWall);
Object.values(fields).forEach((field) => field.addEventListener("change", calculate));
window.addEventListener("resize", renderPlan);

if (restoreState()) calculate(); else loadExample();
