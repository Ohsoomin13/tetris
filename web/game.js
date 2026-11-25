(() => {
  'use strict';
  const COLS = 10;
  const ROWS = 20;
  const CELL = 30;
  const COLORS = { I: '#59dce8', O: '#ffd166', T: '#b68cff', S: '#78e09a', Z: '#ff718b', J: '#6f9cff', L: '#ffad68' };
  const SHAPES = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]],
    O: [[1, 0], [2, 0], [1, 1], [2, 1]],
    T: [[1, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]],
    L: [[2, 0], [0, 1], [1, 1], [2, 1]]
  };
  const boardCanvas = document.getElementById('game-canvas');
  const ctx = boardCanvas.getContext('2d');
  const nextCtx = document.getElementById('next-canvas').getContext('2d');
  const holdCtx = document.getElementById('hold-canvas').getContext('2d');
  const $ = (id) => document.getElementById(id);
  let board, current, bag, queue, held, holdUsed, score, lines, level, state, lastTime, gravityClock, elapsed;
  const downKeys = new Set();
  const heldMovement = new Map();
  let best = Number(localStorage.getItem('tetris-best') || 0);

  function newBag() {
    const pieces = Object.keys(SHAPES);
    for (let i = pieces.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    return pieces;
  }

  function takePiece() {
    if (!bag.length) bag = newBag();
    return bag.pop();
  }

  function fillQueue() {
    while (queue.length < 6) queue.push(takePiece());
  }

  function makePiece(type) {
    return { type, cells: SHAPES[type].map(([x, y]) => [x, y]), x: 3, y: 0 };
  }

  function collides(piece, dx = 0, dy = 0, cells = piece.cells) {
    return cells.some(([x, y]) => {
      const px = piece.x + x + dx;
      const py = piece.y + y + dy;
      return px < 0 || px >= COLS || py >= ROWS || (py >= 0 && board[py][px] !== null);
    });
  }

  function spawn() {
    fillQueue();
    current = makePiece(queue.shift());
    fillQueue();
    holdUsed = false;
    if (collides(current)) finishGame();
    drawPreviews();
  }

  function resetGame() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    bag = [];
    queue = [];
    held = null;
    holdUsed = false;
    score = 0;
    lines = 0;
    level = 1;
    elapsed = 0;
    gravityClock = 0;
    lastTime = 0;
    state = 'running';
    spawn();
    updateStats();
    setStatus('PLAYING');
    hideOverlay();
    draw();
  }

  function setStatus(label) {
    $('status-label').textContent = label;
    const indicator = $('status-indicator');
    indicator.className = 'status-indicator' + (label === 'PAUSED' ? ' paused' : label === 'GAME OVER' ? ' over' : '');
  }

  function showOverlay(kind) {
    const overlay = $('overlay');
    overlay.classList.remove('hidden');
    if (kind === 'ready') {
      $('overlay-icon').textContent = '▦';
      $('overlay-eyebrow').textContent = 'READY WHEN YOU ARE';
      $('overlay-title').textContent = '시작해 볼까요?';
      $('overlay-copy').textContent = '블록을 쌓아 가로줄을 완성하세요.';
      $('start-button').innerHTML = '게임 시작 <span>→</span>';
      $('start-button').onclick = resetGame;
    } else if (kind === 'paused') {
      $('overlay-icon').textContent = 'Ⅱ';
      $('overlay-eyebrow').textContent = 'TAKE YOUR TIME';
      $('overlay-title').textContent = '잠시 쉬어가기';
      $('overlay-copy').textContent = '준비되면 이어서 플레이하세요.';
      $('start-button').innerHTML = '계속하기 <span>→</span>';
      $('start-button').onclick = togglePause;
    } else {
      $('overlay-icon').textContent = '↻';
      $('overlay-eyebrow').textContent = 'NICE RUN';
      $('overlay-title').textContent = '게임 오버';
      $('overlay-copy').textContent = `최종 점수 ${String(score).padStart(6, '0')} · ${lines}줄 클리어`;
      $('start-button').innerHTML = '다시 시작 <span>↻</span>';
      $('start-button').onclick = resetGame;
    }
  }

  function hideOverlay() {
    $('overlay').classList.add('hidden');
  }

  function finishGame() {
    state = 'over';
    setStatus('GAME OVER');
    if (score > best) {
      best = score;
      localStorage.setItem('tetris-best', String(best));
    }
    $('best-score').textContent = String(best).padStart(6, '0');
    showOverlay('over');
  }

  function togglePause() {
    if (state === 'running') {
      state = 'paused';
      setStatus('PAUSED');
      showOverlay('paused');
    } else if (state === 'paused') {
      state = 'running';
      lastTime = 0;
      setStatus('PLAYING');
      hideOverlay();
    }
  }

  function move(dx, dy = 0) {
    if (state !== 'running' || !current || collides(current, dx, dy)) return false;
    current.x += dx;
    current.y += dy;
    draw();
    return true;
  }

  function rotate() {
    if (state !== 'running' || !current) return;
    const rotated = current.cells.map(([x, y]) => [3 - y, x]);
    const minX = Math.min(...rotated.map(([x]) => x));
    const minY = Math.min(...rotated.map(([, y]) => y));
    const normalized = rotated.map(([x, y]) => [x - minX, y - minY]);
    for (const [kickX, kickY] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]) {
      if (!collides(current, kickX, kickY, normalized)) {
        current.cells = normalized;
        current.x += kickX;
        current.y += kickY;
        draw();
        return;
      }
    }
  }

  function softDrop() {
    if (move(0, 1)) {
      score += 1;
      updateStats();
    } else if (state === 'running') lockPiece();
  }

  function hardDrop() {
    if (state !== 'running' || !current) return;
    let distance = 0;
    while (!collides(current, 0, distance + 1)) distance += 1;
    current.y += distance;
    score += distance * 2;
    lockPiece();
  }

  function holdPiece() {
    if (state !== 'running' || !current || holdUsed) return;
    const outgoing = current.type;
    if (held === null) {
      held = outgoing;
      spawn();
    } else {
      const incoming = held;
      held = outgoing;
      current = makePiece(incoming);
      if (collides(current)) finishGame();
    }
    holdUsed = true;
    drawPreviews();
    draw();
  }

  function lockPiece() {
    current.cells.forEach(([x, y]) => {
      const px = current.x + x;
      const py = current.y + y;
      if (py >= 0) board[py][px] = current.type;
    });
    let cleared = 0;
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      if (board[row].every((cell) => cell !== null)) {
        board.splice(row, 1);
        board.unshift(Array(COLS).fill(null));
        cleared += 1;
        row += 1;
      }
    }
    if (cleared) {
      const points = [0, 100, 300, 500, 800][cleared] || cleared * 200;
      score += points * level;
      lines += cleared;
      level = Math.floor(lines / 10) + 1;
    }
    updateStats();
    if (state === 'running') spawn();
    draw();
  }

  function updateStats() {
    $('score').textContent = String(score).padStart(6, '0');
    $('lines').textContent = String(lines).padStart(2, '0');
    $('level').textContent = String(level).padStart(2, '0');
    const progress = lines % 10;
    $('level-progress').style.width = `${progress * 10}%`;
    $('lines-to-next').textContent = String(10 - progress);
    $('best-score').textContent = String(Math.max(best, score)).padStart(6, '0');
  }

  function paintCell(context, x, y, type, alpha = 1, size = CELL) {
    const color = COLORS[type];
    const px = x * size;
    const py = y * size;
    context.save();
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.shadowColor = color;
    context.shadowBlur = alpha < 1 ? 0 : 10;
    context.beginPath();
    context.roundRect(px + 2, py + 2, size - 4, size - 4, Math.max(3, size * .18));
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = 'rgba(255,255,255,.22)';
    context.beginPath();
    context.roundRect(px + 4, py + 4, size - 8, Math.max(2, size * .13), 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,.22)';
    context.lineWidth = 1;
    context.stroke();
    context.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);
    ctx.fillStyle = '#0a1020';
    ctx.fillRect(0, 0, boardCanvas.width, boardCanvas.height);
    ctx.strokeStyle = 'rgba(137,154,190,.075)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x += 1) {
      ctx.beginPath(); ctx.moveTo(x * CELL + .5, 0); ctx.lineTo(x * CELL + .5, ROWS * CELL); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y += 1) {
      ctx.beginPath(); ctx.moveTo(0, y * CELL + .5); ctx.lineTo(COLS * CELL, y * CELL + .5); ctx.stroke();
    }
    if (board) board.forEach((row, y) => row.forEach((type, x) => { if (type) paintCell(ctx, x, y, type); }));
    if (current) {
      let ghostY = current.y;
      while (!collides(current, 0, ghostY - current.y + 1)) ghostY += 1;
      current.cells.forEach(([x, y]) => paintCell(ctx, current.x + x, ghostY + y, current.type, .22));
      current.cells.forEach(([x, y]) => paintCell(ctx, current.x + x, current.y + y, current.type));
    }
  }

  function drawPreviews() {
    nextCtx.clearRect(0, 0, 160, 300);
    queue.slice(0, 5).forEach((type, index) => {
      const cells = SHAPES[type];
      const size = 20;
      const width = Math.max(...cells.map(([x]) => x)) + 1;
      const height = Math.max(...cells.map(([, y]) => y)) + 1;
      const startX = (160 - width * size) / 2;
      const startY = index * 58 + (54 - height * size) / 2;
      cells.forEach(([x, y]) => paintCell(nextCtx, (startX / size) + x, (startY / size) + y, type, index === 0 ? 1 : .68, size));
    });
    holdCtx.clearRect(0, 0, 160, 120);
    $('hold-empty').style.display = held ? 'none' : 'block';
    if (held) {
      const cells = SHAPES[held];
      const size = 22;
      const width = Math.max(...cells.map(([x]) => x)) + 1;
      const height = Math.max(...cells.map(([, y]) => y)) + 1;
      const startX = (160 - width * size) / 2;
      const startY = (120 - height * size) / 2;
      cells.forEach(([x, y]) => paintCell(holdCtx, (startX / size) + x, (startY / size) + y, held, holdUsed ? .4 : 1, size));
    }
  }

  function formatTime(total) {
    const mins = Math.floor(total / 60).toString().padStart(2, '0');
    const secs = Math.floor(total % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function performHeldAction(action) {
    if (action === 'left') move(-1);
    else if (action === 'right') move(1);
    else if (action === 'down') softDrop();
  }

  function advanceHeldMovement(delta) {
    if (state !== 'running') return;
    for (const input of heldMovement.values()) {
      input.elapsed += delta;
      while (input.elapsed >= input.nextAt) {
        performHeldAction(input.action);
        input.nextAt += input.interval;
        if (state !== 'running') return;
      }
    }
  }

  function frame(timestamp) {
    if (state === 'running') {
      if (!lastTime) lastTime = timestamp;
      const delta = Math.min(timestamp - lastTime, 100);
      lastTime = timestamp;
      gravityClock += delta;
      elapsed += delta / 1000;
      $('time-played').textContent = formatTime(elapsed);
      advanceHeldMovement(delta);
      if (state === 'running') {
        const interval = Math.max(75, 850 * Math.pow(.82, level - 1));
        if (gravityClock >= interval) {
          gravityClock %= interval;
          if (collides(current, 0, 1)) lockPiece();
          else { current.y += 1; draw(); }
        }
      }
    }
    requestAnimationFrame(frame);
  }

  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const controlledKeys = ['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' ', 'shift', 'c', 'a', 'd', 's', 'w', 'x', 'p', 'escape', 'enter'];
    if (['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' ', 'shift'].includes(key)) event.preventDefault();
    if (!controlledKeys.includes(key) || downKeys.has(key)) return;
    downKeys.add(key);

    if (key === 'p' || key === 'escape') {
      if (state === 'running' || state === 'paused') togglePause();
      heldMovement.clear();
      return;
    }
    if (state !== 'running') {
      if (state === 'over' && (key === 'enter' || key === ' ')) resetGame();
      return;
    }

    const movement = {
      arrowleft: 'left', a: 'left',
      arrowright: 'right', d: 'right',
      arrowdown: 'down', s: 'down'
    }[key];
    if (movement) {
      heldMovement.set(key, { action: movement, elapsed: 0, nextAt: 170, interval: 45 });
      performHeldAction(movement);
    } else if (key === 'arrowup' || key === 'w' || key === 'x') rotate();
    else if (key === ' ') hardDrop();
    else if (key === 'c' || key === 'shift') holdPiece();
  });

  document.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    downKeys.delete(key);
    heldMovement.delete(key);
  });

  window.addEventListener('blur', () => {
    downKeys.clear();
    heldMovement.clear();
  });

  $('start-button').onclick = resetGame;
  $('best-score').textContent = String(best).padStart(6, '0');
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  bag = [];
  queue = [];
  fillQueue();
  drawPreviews();
  draw();
  showOverlay('ready');
  requestAnimationFrame(frame);
})();
