'use strict';

const OneCut = (() => {
  const size = 8;
  const maxFolds = 4;
  const epsilon = 1e-8;
  const dayMs = 86400000;
  const epoch = Date.UTC(2026, 10, 25);

  const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  function signedArea(poly) {
    return poly.reduce((sum, p, i) => {
      const q = poly[(i + 1) % poly.length];
      return sum + p[0] * q[1] - p[1] * q[0];
    }, 0) / 2;
  }
  const area = poly => Math.abs(signedArea(poly));
  const totalArea = polygons => polygons.reduce((sum, poly) => sum + area(poly), 0);
  function clip(poly, distance) {
    const output = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const da = distance(a);
      const db = distance(b);
      if (da >= -epsilon) output.push(a);
      if ((da > epsilon && db < -epsilon) || (da < -epsilon && db > epsilon)) {
        const ratio = da / (da - db);
        output.push(a.map((coord, axis) => coord + (b[axis] - coord) * ratio));
      }
    }
    return area(output) > epsilon ? output : [];
  }
  function newSheet() {
    return [{ poly:[[0,0], [size,0], [size,size], [0,size]], sign:[1,1], offset:[0,0] }];
  }
  function bounds(layers) {
    const points = layers.flatMap(layer => layer.poly);
    return [0, 1].map(i => [Math.min(...points.map(point => point[i])), Math.max(...points.map(point => point[i]))]);
  }
  function fold(layers, axis, line, low) {
    const move = point => low ? line - point[axis] : point[axis] - line;
    const stationary = [];
    const reflected = [];
    for (const layer of layers) {
      const stay = clip(layer.poly, point => -move(point));
      if (stay.length) stationary.push({ ...layer, poly:stay });
      const part = clip(layer.poly, move);
      if (part.length) {
        const poly = part.map(point => point.map((value, i) => i === axis ? 2 * line - value : value));
        const sign = layer.sign.slice();
        const offset = layer.offset.slice();
        offset[axis] += 2 * line * sign[axis];
        sign[axis] *= -1;
        reflected.push({ poly, sign, offset });
      }
    }
    return stationary.concat(reflected.reverse());
  }
  function edgePoints(layers) {
    const [[left, right], [top, bottom]] = bounds(layers);
    const points = [];
    for (let x = left; x <= right; x++) points.push([x, top]);
    for (let y = top + 1; y <= bottom; y++) points.push([right, y]);
    for (let x = right - 1; x >= left; x--) points.push([x, bottom]);
    for (let y = bottom - 1; y > top; y--) points.push([left, y]);
    return points;
  }
  const cutScrap = (poly, start, end, flip) => clip(poly, point => cross(start, end, point) * (flip ? 1 : -1));
  function unfoldScraps(layers, start, end, flip) {
    return layers.flatMap(({ poly, sign, offset }) => {
      const scrap = cutScrap(poly, start, end, flip);
      return scrap.length ? [scrap.map(point => point.map((coord, i) => coord * sign[i] + offset[i]))] : [];
    });
  }
  function difference(first, second) {
    let overlap = 0;
    for (const a of first) for (const b of second) {
      const orientation = Math.sign(signedArea(b));
      let intersection = a;
      for (let i = 0; i < b.length && intersection.length; i++) {
        const edge = b[i];
        const next = b[(i + 1) % b.length];
        intersection = clip(intersection, point => orientation * cross(edge, next, point));
      }
      overlap += area(intersection);
    }
    return Math.max(0, totalArea(first) + totalArea(second) - 2 * overlap);
  }

  const recipes = [
    { name:'Diamond Window', folds:[[0,4,true],[1,4,true]], start:[4,6], end:[6,4], flip:false },
    { name:'Twin Pennants', folds:[[0,4,true]], start:[4,3], end:[7,0], flip:false },
    { name:'Four Corners', folds:[[0,4,true],[1,4,true]], start:[6,8], end:[8,6], flip:true },
    { name:'Paper Ribbon', folds:[[0,3,true],[0,5,false]], start:[2,6], end:[5,2], flip:false },
    { name:'Pocket Kite', folds:[[1,4,true],[0,3,true]], start:[3,6], end:[5,4], flip:false },
    { name:'Folded Chevron', folds:[[1,4,true]], start:[0,5], end:[8,8], flip:true }
  ];
  const targetFor = ({ folds, start, end, flip }) => unfoldScraps(
    folds.reduce((layers, action) => fold(layers, ...action), newSheet()), start, end, flip);
  let collection;
  function puzzles() {
    if (collection) return collection;
    collection = recipes.map(recipe => ({ ...recipe, target:targetFor(recipe) }));
    const templates = [
      ['Window Study', [[0,4,true],[1,4,true]]],
      ['Pleat Study', [[0,2,true],[0,5,false]]],
      ['Corner Study', [[1,4,false],[0,3,true]]],
      ['Ribbon Study', [[1,3,true],[1,5,false]]],
      ['Fan Study', [[0,4,false],[1,4,true],[0,2,true]]],
      ['Chevron Study', [[1,4,false]]]
    ].map(([name, folds]) => {
      const layers = folds.reduce((stack, action) => fold(stack, ...action), newSheet());
      return { name, folds, layers, points:edgePoints(layers) };
    });
    let state = 31049;
    function random(max) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return Math.floor(state / 4294967296 * max);
    }
    for (let attempt = 0; attempt < 2000 && collection.length < 120; attempt++) {
      const { name, folds, layers, points } = templates[random(templates.length)];
      const start = points[random(points.length)];
      const end = points[random(points.length)];
      if (start[0] === end[0] || start[1] === end[1]) continue;
      const flip = random(2) === 1;
      const target = unfoldScraps(layers, start, end, flip);
      const removed = totalArea(target);
      if (removed < 4 || removed > 28 || target.length < 2) continue;
      if (collection.some(puzzle => Math.abs(totalArea(puzzle.target) - removed) < epsilon && difference(puzzle.target, target) < epsilon)) continue;
      collection.push({ name, folds, start, end, flip, target });
    }
    return collection;
  }
  function puzzleFor(day) {
    const list = puzzles();
    return list[((day % list.length) + list.length) % list.length];
  }
  return { size, maxFolds, dayMs, epoch, newSheet, bounds, fold, edgePoints, cutScrap, unfoldScraps, difference, totalArea, puzzleFor };
})();
