'use strict';

(() => {
  const { size, maxFolds, dayMs, epoch, newSheet, bounds, fold, edgePoints,
    cutScrap, unfoldScraps, difference, totalArea, puzzleFor } = OneCut;
  const byId = id => document.getElementById(id);
  const paper = byId('paper');
  const targetCanvas = byId('target');
  const axisSelect = byId('axis');
  const creaseSelect = byId('crease');
  const sideSelect = byId('side');
  const startSelect = byId('start');
  const endSelect = byId('end');
  const notice = byId('notice');

  let day;
  let puzzle;
  let actions;
  let stacks;
  let best;
  let mode;
  let start = -1;
  let end = -1;
  let flip = false;
  let result;
  let view;
  const currentDay = () => Math.floor((Date.now() - epoch) / dayMs);
  const layers = () => stacks.at(-1);
  const key = () => 'one-cut-v1-' + day;

  function save() {
    try { localStorage.setItem(key(), JSON.stringify({ actions, best })); } catch {}
  }
  function restore() {
    actions = [];
    stacks = [newSheet()];
    best = null;
    try {
      const saved = JSON.parse(localStorage.getItem(key()));
      if (Number.isInteger(saved?.best) && saved.best >= 0 && saved.best <= maxFolds) best = saved.best;
      if (!Array.isArray(saved?.actions)) return;
      for (const action of saved.actions.slice(0, maxFolds)) {
        if (!Array.isArray(action)) break;
        const [axis, line, low] = action;
        if ((axis !== 0 && axis !== 1) || !Number.isInteger(line) || typeof low !== 'boolean') break;
        const [min, max] = bounds(layers())[axis];
        if (line <= min || line >= max) break;
        actions.push(action);
        stacks.push(fold(layers(), ...action));
      }
    } catch {}
  }
  function resetCut() {
    start = -1;
    end = -1;
    flip = false;
    result = null;
  }
  function loadDay() {
    day = currentDay();
    puzzle = puzzleFor(day);
    restore();
    mode = 'fold';
    resetCut();
    notice.textContent = '';
    byId('edition').textContent = 'DAILY PUZZLE / ' + (day + 1);
    byId('date').textContent = new Date(epoch + day * dayMs).toLocaleDateString('en', {
      month:'short', day:'numeric', timeZone:'UTC'
    });
    byId('puzzle-name').textContent = puzzle.name;
    targetCanvas.setAttribute('aria-label', 'Target cutout: ' + puzzle.name);
    byId('solution').open = false;
    renderSolution();
    drawFinished(targetCanvas, puzzle.target);
    render();
  }
  function checkDay() {
    if (day === currentDay()) return false;
    loadDay();
    notice.textContent = 'A new daily pattern is ready.';
    return true;
  }

  function makeView(canvas, ranges = [[0, size], [0, size]]) {
    const left = Math.min(0, ranges[0][0]);
    const right = Math.max(size, ranges[0][1]);
    const top = Math.min(0, ranges[1][0]);
    const bottom = Math.max(size, ranges[1][1]);
    const unit = (canvas.width * .81) / Math.max(right - left, bottom - top);
    const x = (canvas.width - (right - left) * unit) / 2 - left * unit;
    const y = (canvas.height - (bottom - top) * unit) / 2 - top * unit;
    return { x, y, unit, left, right, top, bottom };
  }
  function mat(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e7ddce';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#bdae9766';
    const spacing = canvas.width / 29;
    for (let x = spacing / 2; x < canvas.width; x += spacing) {
      for (let y = spacing / 2; y < canvas.height; y += spacing) ctx.fillRect(x, y, 1.5, 1.5);
    }
    return ctx;
  }
  function polygon(ctx, points) {
    if (!points.length) return;
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
  }
  function grid(ctx, frame) {
    ctx.beginPath();
    for (let x = frame.left; x <= frame.right; x++) {
      ctx.moveTo(x, frame.top);
      ctx.lineTo(x, frame.bottom);
    }
    for (let y = frame.top; y <= frame.bottom; y++) {
      ctx.moveTo(frame.left, y);
      ctx.lineTo(frame.right, y);
    }
    ctx.strokeStyle = '#8a755c38';
    ctx.lineWidth = .75 / frame.unit;
    ctx.stroke();
  }
  function drawFinished(canvas, scraps) {
    const ctx = mat(canvas);
    const frame = makeView(canvas);
    ctx.save();
    ctx.translate(frame.x, frame.y);
    ctx.scale(frame.unit, frame.unit);
    ctx.beginPath();
    polygon(ctx, newSheet()[0].poly);
    for (const scrap of scraps) polygon(ctx, scrap);
    ctx.clip('evenodd');
    ctx.fillStyle = '#fffaf1';
    ctx.fillRect(0, 0, size, size);
    grid(ctx, frame);
    ctx.restore();
  }
  function labelGrid(ctx, frame) {
    ctx.fillStyle = '#675646';
    ctx.font = '13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (let x = frame.left; x <= frame.right; x++) ctx.fillText(x, frame.x + x * frame.unit, frame.y + frame.top * frame.unit - 14);
    for (let y = frame.top; y <= frame.bottom; y++) ctx.fillText(y, frame.x + frame.left * frame.unit - 16, frame.y + y * frame.unit + 5);
  }
  function drawPaper() {
    if (result) {
      drawFinished(paper, result.scraps);
      return;
    }
    const ctx = mat(paper);
    const ranges = bounds(layers());
    view = makeView(paper, ranges);
    labelGrid(ctx, view);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.unit, view.unit);
    const shades = ['#fffaf1', '#f7ead3', '#fff4de', '#f5e8d4'];
    const options = edgePoints(layers());
    for (const [i, layer] of layers().entries()) {
      ctx.beginPath();
      polygon(ctx, layer.poly);
      ctx.fillStyle = shades[i % shades.length];
      ctx.fill();
      ctx.strokeStyle = '#89775e';
      ctx.lineWidth = 1.1 / view.unit;
      ctx.stroke();
    }
    grid(ctx, view);
    if (mode === 'fold' && !creaseSelect.disabled) {
      const xAxis = axisSelect.value === 'x';
      const line = Number(creaseSelect.value);
      const low = sideSelect.value === 'low';
      const [[left, right], [top, bottom]] = ranges;
      ctx.fillStyle = '#bd4b3020';
      if (xAxis) ctx.fillRect(low ? left : line, top, low ? line - left : right - line, bottom - top);
      else ctx.fillRect(left, low ? top : line, right - left, low ? line - top : bottom - line);
      drawLine(ctx, xAxis ? [line, top] : [left, line], xAxis ? [line, bottom] : [right, line], true);
    }
    if (mode === 'cut') {
      if (start >= 0 && end >= 0 && start !== end) {
        ctx.beginPath();
        for (const layer of layers()) polygon(ctx, cutScrap(layer.poly, options[start], options[end], flip));
        ctx.fillStyle = '#e6542d50';
        ctx.fill();
        drawLine(ctx, options[start], options[end], false);
      }
      const dotScale = paper.clientWidth > 0 ? Math.min(1.8, paper.width / paper.clientWidth) : 1;
      for (const [i, point] of options.entries()) {
        ctx.beginPath();
        ctx.arc(...point, (i === start || i === end ? 8 : 4) * dotScale / view.unit, 0, Math.PI * 2);
        ctx.fillStyle = i === start || i === end ? '#b64126' : '#5b523f';
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawLine(ctx, a, b, dashed) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = '#b64126';
    ctx.lineWidth = 2.5 / view.unit;
    ctx.setLineDash(dashed ? [7 / view.unit, 5 / view.unit] : []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const pointLabel = ([x, y]) => 'Column ' + x + ', row ' + y;
  function foldInstruction([axis, line, low]) {
    const direction = axis === 0 ? 'vertical' : 'horizontal';
    const side = axis === 0 ? (low ? 'left' : 'right') : (low ? 'top' : 'bottom');
    return 'Use a ' + direction + ' crease at ' + line + ' and fold the ' + side + ' side over.';
  }
  function renderSolution() {
    const steps = puzzle.folds.map(foldInstruction);
    steps.push('Switch to Cut. Set Start to ' + pointLabel(puzzle.start) +
      ' and End to ' + pointLabel(puzzle.end) + '.');
    steps.push((puzzle.flip ? 'Turn on' : 'Leave off') + ' Flip scrap side, then select Cut & unfold.');
    byId('solution-steps').replaceChildren(...steps.map(step => {
      const item = document.createElement('li');
      item.textContent = step;
      return item;
    }));
  }
  function setOptions(select, options, selected) {
    select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
    if (options.some(([value]) => String(value) === String(selected))) select.value = selected;
  }
  function render() {
    const folding = mode === 'fold' && !result;
    const cutting = mode === 'cut' && !result;
    byId('fold-controls').hidden = !folding;
    byId('cut-controls').hidden = !cutting;
    byId('result-controls').hidden = !result;
    byId('mode-fold').setAttribute('aria-pressed', folding);
    byId('mode-cut').setAttribute('aria-pressed', cutting);
    paper.dataset.cut = cutting;
    paper.setAttribute('aria-label', result ? 'Your result unfolded on the original square' :
      'Paper on a numbered grid, with ' + layers().length + (layers().length === 1 ? ' piece' : ' overlapping pieces'));
    byId('fold-count').textContent = actions.length + ' / ' + maxFolds + ' folds';
    byId('undo').disabled = !actions.length && !result;
    byId('reset').disabled = !actions.length && !result && mode === 'fold';
    byId('best').textContent = best === null ? '' : 'Solved today · Best in ' + best + (best === 1 ? ' fold' : ' folds');

    const axis = axisSelect.value === 'x' ? 0 : 1;
    const [min, max] = bounds(layers())[axis];
    const creases = Array.from({ length:max - min - 1 }, (_, i) => [min + i + 1, min + i + 1]);
    const oldCrease = creaseSelect.value || Math.round((min + max) / 2);
    const oldSide = sideSelect.value;
    setOptions(creaseSelect, creases.length ? creases : [['', 'No crease on this axis']], oldCrease);
    creaseSelect.disabled = !creases.length || actions.length >= maxFolds;
    setOptions(sideSelect, [['low', axis === 0 ? 'Left side' : 'Top side'], ['high', axis === 0 ? 'Right side' : 'Bottom side']], oldSide);
    byId('fold').disabled = creaseSelect.disabled;
    sideSelect.disabled = creaseSelect.disabled;
    const edges = edgePoints(layers());
    const points = [[-1, 'Choose a point'], ...edges.map((point, i) => [i, pointLabel(point)])];
    setOptions(startSelect, points, start);
    setOptions(endSelect, points, end);
    byId('flip').setAttribute('aria-pressed', flip);
    byId('cut').disabled = start < 0 || end < 0 || start === end;
    byId('cut-shortcut').hidden = !cutting;
    byId('cut-shortcut').disabled = byId('cut').disabled;
    if (result) {
      const title = byId('result-title');
      title.textContent = result.win ? 'Perfect match!' : result.percent + '% match';
      title.dataset.win = result.win;
      byId('result-detail').textContent = result.win ? 'You matched today’s target with one cut.' :
        'Compare the unfolded paper with the target, then adjust your cut or folds.';
      byId('retry').textContent = result.win ? 'Try another solution' : 'Adjust cut';
    }
    drawPaper();
  }

  byId('fold').addEventListener('click', () => {
    if (checkDay() || creaseSelect.disabled || result || mode !== 'fold') return;
    const action = [axisSelect.value === 'x' ? 0 : 1, Number(creaseSelect.value), sideSelect.value === 'low'];
    stacks.push(fold(layers(), ...action));
    actions.push(action);
    resetCut();
    creaseSelect.value = '';
    notice.textContent = actions.length === maxFolds ? 'All folds used. Switch to Cut when ready.' : '';
    save();
    render();
  });
  byId('cut').addEventListener('click', () => {
    if (checkDay() || result || mode !== 'cut' || start < 0 || end < 0 || start === end) return;
    const points = edgePoints(layers());
    const scraps = unfoldScraps(layers(), points[start], points[end], flip);
    const removed = totalArea(scraps);
    if (removed < 1e-8 || removed > size * size - 1e-8) {
      notice.textContent = 'Choose a line that crosses through the paper.';
      return;
    }
    const delta = difference(scraps, puzzle.target);
    const targetArea = totalArea(puzzle.target);
    const union = (removed + targetArea + delta) / 2;
    const win = delta < 1e-7;
    result = { scraps, win, percent:Math.max(0, Math.min(99, Math.round(100 * (1 - delta / union)))) };
    notice.textContent = win ? 'Puzzle solved.' : 'Paper unfolded for comparison.';
    if (win) {
      best = best === null ? actions.length : Math.min(best, actions.length);
      save();
    }
    render();
    byId('retry').focus();
  });
  byId('cut-shortcut').addEventListener('click', () => byId('cut').click());
  window.addEventListener('resize', drawPaper);
  function changeMode(next) {
    if (checkDay()) return;
    result = null;
    mode = next;
    notice.textContent = '';
    render();
  }
  byId('mode-fold').addEventListener('click', () => changeMode('fold'));
  byId('mode-cut').addEventListener('click', () => changeMode('cut'));
  byId('retry').addEventListener('click', () => changeMode('cut'));
  byId('undo').addEventListener('click', () => {
    if (checkDay()) return;
    if (result) {
      changeMode('cut');
      return;
    }
    actions.pop();
    if (stacks.length > 1) stacks.pop();
    resetCut();
    mode = 'fold';
    notice.textContent = '';
    save();
    render();
  });
  byId('reset').addEventListener('click', () => {
    if (checkDay()) return;
    actions = [];
    stacks = [newSheet()];
    mode = 'fold';
    resetCut();
    creaseSelect.value = '';
    notice.textContent = '';
    save();
    render();
  });
  axisSelect.addEventListener('change', () => {
    creaseSelect.value = '';
    render();
  });
  creaseSelect.addEventListener('change', drawPaper);
  sideSelect.addEventListener('change', drawPaper);
  startSelect.addEventListener('change', () => {
    start = Number(startSelect.value);
    notice.textContent = '';
    render();
  });
  endSelect.addEventListener('change', () => {
    end = Number(endSelect.value);
    notice.textContent = '';
    render();
  });
  byId('flip').addEventListener('click', () => {
    flip = !flip;
    notice.textContent = '';
    render();
  });
  paper.addEventListener('click', event => {
    if (mode !== 'cut' || result || checkDay()) return;
    const rect = paper.getBoundingClientRect();
    const x = (event.clientX - rect.left) * paper.width / rect.width;
    const y = (event.clientY - rect.top) * paper.height / rect.height;
    let nearest = -1;
    let minimum = view.unit * .49;
    for (const [i, point] of edgePoints(layers()).entries()) {
      const distance = Math.hypot(x - (view.x + point[0] * view.unit), y - (view.y + point[1] * view.unit));
      if (distance < minimum) {
        nearest = i;
        minimum = distance;
      }
    }
    if (nearest < 0) return;
    if (start < 0 || end >= 0) {
      start = nearest;
      end = -1;
    } else if (nearest !== start) end = nearest;
    notice.textContent = '';
    render();
  });
  byId('hint').addEventListener('click', () => {
    if (checkDay()) return;
    notice.textContent = 'On a fresh sheet: ' + foldInstruction(puzzle.folds[0]);
  });
  byId('help').addEventListener('click', () => byId('rules').showModal());
  byId('close').addEventListener('click', () => byId('rules').close());
  loadDay();
  setInterval(checkDay, 15000);
})();
