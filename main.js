// ============================================================================
// 1. 전역 데이터 및 상태 설정 (500 x 500)
// ============================================================================
const MAP_SIZE = 500;
const CELL_EMPTY = 0; // 복도
const CELL_WALL = 1;  // 벽
const CELL_ZONE = 2;  // 지정 영역
const CELL_STAIR = 3; // 계단

const PRESET_IMAGES = [
  { label: "도면 1 (KakaoTalk_20261128_214224409.jpg)", path: "./KakaoTalk_20261128_214224409.jpg" },
  { label: "도면 2 (KakaoTalk_20261128_214224409_01.jpg)", path: "./KakaoTalk_20261128_214224409_01.jpg" },
  { label: "도면 3 (KakaoTalk_20261128_214224409_02.jpg)", path: "./KakaoTalk_20261128_214224409_02.jpg" }
];

const floors = {
  1: createEmptyFloor(1),
  2: createEmptyFloor(2)
};

function createEmptyFloor(floorNum) {
  return {
    floor: floorNum,
    grid: new Uint8Array(MAP_SIZE * MAP_SIZE),
    zones: [],   // { id, name, teachers: [teacherId], center: {x, y}, cells: [idx...] }
    stairs: [],  // { id, name, targetFloor, targetStairId, center: {x, y}, cells: [idx...] }
    images: []   // { id, name, src, x, y, width, height, opacity }
  };
}

let teachers = [
  { id: "t1", name: "김철수", org: "교무기획부", officeZoneId: null },
  { id: "t2", name: "이영희", org: "과학정보부", officeZoneId: null },
  { id: "t3", name: "박민수", org: "학생생활부", officeZoneId: null }
];

const state = {
  currentFloor: 1,
  mode: "WALL", // WALL, ZONE, STAIR, IMAGE_MOVE, NAV_START, NAV_END
  brushSize: 1,
  drawValue: 1,
  camX: 0,
  camY: 0,
  zoom: 12,
  isDragging: false,
  isPanning: false,
  lastMouse: { x: 0, y: 0 },
  hoverCell: null,
  selectedImageId: null,
  navStart: null,
  navEnd: null,
  navPath: []
};

// 실행 취소(Undo) 히스토리 스택 (최대 30단계)
const undoStack = [];
const MAX_UNDO_STEPS = 30;

function saveHistory() {
  const floorNum = state.currentFloor;
  const f = floors[floorNum];
  if (!f) return;

  undoStack.push({
    floorNum,
    grid: new Uint8Array(f.grid), // 25만 바이트 고속 복사
    zones: JSON.parse(JSON.stringify(f.zones)),
    stairs: JSON.parse(JSON.stringify(f.stairs)),
    images: JSON.parse(JSON.stringify(f.images))
  });

  if (undoStack.length > MAX_UNDO_STEPS) {
    undoStack.shift();
  }
  updateUndoButtonState();
}

function undo() {
  if (undoStack.length === 0) return;
  const prev = undoStack.pop();

  if (!floors[prev.floorNum]) {
    floors[prev.floorNum] = createEmptyFloor(prev.floorNum);
  }
  const f = floors[prev.floorNum];
  f.grid = prev.grid;
  f.zones = prev.zones;
  f.stairs = prev.stairs;
  f.images = prev.images;

  state.currentFloor = prev.floorNum;
  state.selectedImageId = null;
  updateFloorSelect();
  refreshZoneButtonsDOM();
  updateUndoButtonState();
  render();
}

const imageCache = new Map();
function getLoadedImage(src) {
  if (!imageCache.has(src)) {
    const img = new Image();
    img.onload = () => render();
    img.src = src;
    imageCache.set(src, img);
  }
  return imageCache.get(src);
}

// ============================================================================
// 2. UI 인스턴스화 헬퍼 및 캔버스 초기화
// ============================================================================
function el(tag, styles = {}, text = "") {
  const node = document.createElement(tag);
  Object.assign(node.style, styles);
  if (text) node.textContent = text;
  return node;
}

const canvas = el("canvas", { display: "block", cursor: "crosshair" });
const ctx = canvas.getContext("2d");
document.body.appendChild(canvas);

canvas.addEventListener("contextmenu", e => e.preventDefault());

const overlayLayer = el("div", {
  position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
  pointerEvents: "none", overflow: "hidden"
});
document.body.appendChild(overlayLayer);

// ============================================================================
// 3. 상단 툴바 UI
// ============================================================================
const toolbar = el("div", {
  position: "fixed", top: "10px", left: "10px", zIndex: "100",
  background: "rgba(15, 23, 42, 0.92)", color: "#fff", padding: "10px",
  borderRadius: "8px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center"
});
document.body.appendChild(toolbar);

const floorSelect = el("select", { padding: "5px", borderRadius: "4px" });
function updateFloorSelect() {
  floorSelect.innerHTML = "";
  Object.keys(floors).forEach(f => {
    const opt = el("option", {}, `${f}층`);
    opt.value = f;
    if (Number(f) === state.currentFloor) opt.selected = true;
    floorSelect.appendChild(opt);
  });
}
floorSelect.onchange = () => {
  state.currentFloor = Number(floorSelect.value);
  state.selectedImageId = null;
  rebuildRegionsAndButtons(false);
  render();
};

const addFloorBtn = el("button", { padding: "5px 8px", cursor: "pointer" }, "+층");
addFloorBtn.onclick = () => {
  const nextF = Math.max(...Object.keys(floors).map(Number)) + 1;
  floors[nextF] = createEmptyFloor(nextF);
  state.currentFloor = nextF;
  updateFloorSelect();
  rebuildRegionsAndButtons(false);
  render();
};

toolbar.append(floorSelect, addFloorBtn);
updateFloorSelect();

const modes = [
  { id: "WALL", label: "🧱 벽 설정" },
  { id: "ZONE", label: "🏫 영역 설정" },
  { id: "STAIR", label: "🪜 계단 설정" },
  { id: "IMAGE_MOVE", label: "📐 이미지 이동" },
  { id: "NAV_START", label: "🚩 출발지" },
  { id: "NAV_END", label: "🏁 도착지" }
];

const modeButtons = {};
modes.forEach(m => {
  const btn = el("button", {
    padding: "6px 10px", borderRadius: "4px", border: "none", cursor: "pointer",
    background: state.mode === m.id ? "#3b82f6" : "#334155", color: "#fff"
  }, m.label);
  btn.onclick = () => {
    state.mode = m.id;
    Object.entries(modeButtons).forEach(([k, b]) => {
      b.style.background = k === m.id ? "#3b82f6" : "#334155";
    });
    canvas.style.cursor = m.id === "IMAGE_MOVE" ? "grab" : "crosshair";
    render();
  };
  modeButtons[m.id] = btn;
  toolbar.appendChild(btn);
});

const brushBox = el("div", {
  display: "flex", alignItems: "center", gap: "4px",
  background: "#1e293b", padding: "4px 8px", borderRadius: "4px", fontSize: "13px"
});
const brushInput = el("input", { width: "48px", padding: "2px 4px", textAlign: "center" });
brushInput.type = "number";
brushInput.min = "1";
brushInput.max = "20";
brushInput.value = state.brushSize;
brushInput.onchange = () => {
  state.brushSize = Math.max(1, Math.min(20, Number(brushInput.value) || 1));
  brushInput.value = state.brushSize;
  render();
};
brushBox.append("🖌️ 붓 크기:", brushInput);
toolbar.appendChild(brushBox);

// 실행 취소 버튼
const undoBtn = el("button", {
  padding: "6px 10px", background: "#475569", color: "#94a3b8",
  border: "none", borderRadius: "4px", cursor: "not-allowed", fontWeight: "bold"
}, "↩️ 실행 취소 (0)");
undoBtn.disabled = true;
undoBtn.onclick = undo;

function updateUndoButtonState() {
  const count = undoStack.length;
  undoBtn.textContent = `↩️ 실행 취소 (${count})`;
  if (count > 0) {
    undoBtn.disabled = false;
    undoBtn.style.background = "#e11d48";
    undoBtn.style.color = "#fff";
    undoBtn.style.cursor = "pointer";
  } else {
    undoBtn.disabled = true;
    undoBtn.style.background = "#475569";
    undoBtn.style.color = "#94a3b8";
    undoBtn.style.cursor = "not-allowed";
  }
}

window.addEventListener("keydown", e => {
  // Ctrl+Z / Cmd+Z 실행 취소 단축키
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    e.preventDefault();
    undo();
    return;
  }

  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  if (e.key === "[") {
    state.brushSize = Math.max(1, state.brushSize - 1);
    brushInput.value = state.brushSize;
    render();
  } else if (e.key === "]") {
    state.brushSize = Math.min(20, state.brushSize + 1);
    brushInput.value = state.brushSize;
    render();
  }
});

const zoneListBtn = el("button", { padding: "6px 10px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🏷️ 영역 이름 정하기");
zoneListBtn.onclick = openAllZonesModal;

const imgBtn = el("button", { padding: "6px 10px", background: "#06b6d4", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🖼️ 이미지 추가/관리");
imgBtn.onclick = openImageModal;

const teacherBtn = el("button", { padding: "6px 10px", background: "#10b981", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "👨‍🏫 선생님 추가/삭제");
teacherBtn.onclick = openTeacherModal;

const stairLinkBtn = el("button", { padding: "6px 10px", background: "#f59e0b", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🔗 계단 연결");
stairLinkBtn.onclick = openStairModal;

const findPathBtn = el("button", { padding: "6px 10px", background: "#ef4444", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🧭 길찾기 실행");
findPathBtn.onclick = runPathfinding;

const exportBtn = el("button", { padding: "6px 10px", background: "#8b5cf6", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🗺️ 맵 내보내기");
exportBtn.onclick = openMapExportModal;

toolbar.append(undoBtn, zoneListBtn, imgBtn, teacherBtn, stairLinkBtn, findPathBtn, exportBtn);

// ============================================================================
// 4. 이어진 영역 / 계단 자동 병합 (BFS) 및 중앙 버튼 생성
// ============================================================================
let zoneButtons = [];

function rebuildRegionsAndButtons(promptNewZone = false) {
  const floorData = floors[state.currentFloor];
  const visited = new Uint8Array(MAP_SIZE * MAP_SIZE);

  const oldZones = floorData.zones;
  const oldStairs = floorData.stairs;
  const newZones = [];
  const newStairs = [];
  let newlyCreatedZone = null;

  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const idx = y * MAP_SIZE + x;
      const type = floorData.grid[idx];
      if (visited[idx] || (type !== CELL_ZONE && type !== CELL_STAIR)) continue;

      const queue = [idx];
      visited[idx] = 1;
      const cells = [];
      let sumX = 0, sumY = 0;

      while (queue.length > 0) {
        const curr = queue.shift();
        cells.push(curr);
        const cx = curr % MAP_SIZE;
        const cy = Math.floor(curr / MAP_SIZE);
        sumX += cx;
        sumY += cy;

        const neighbors = [
          cy > 0 ? curr - MAP_SIZE : -1,
          cy < MAP_SIZE - 1 ? curr + MAP_SIZE : -1,
          cx > 0 ? curr - 1 : -1,
          cx < MAP_SIZE - 1 ? curr + 1 : -1
        ];
        for (const n of neighbors) {
          if (n !== -1 && !visited[n] && floorData.grid[n] === type) {
            visited[n] = 1;
            queue.push(n);
          }
        }
      }

      const center = { x: sumX / cells.length + 0.5, y: sumY / cells.length + 0.5 };

      if (type === CELL_ZONE) {
        const matched = oldZones.find(oz => oz.cells.some(c => cells.includes(c)));
        const zoneObj = {
          id: matched ? matched.id : `z_${state.currentFloor}_${Date.now()}_${newZones.length}`,
          name: matched ? matched.name : `영역 ${newZones.length + 1}`,
          teachers: matched ? matched.teachers : [],
          center,
          cells
        };
        if (!matched) newlyCreatedZone = zoneObj;
        newZones.push(zoneObj);
      } else if (type === CELL_STAIR) {
        const matched = oldStairs.find(os => os.cells.some(c => cells.includes(c)));
        newStairs.push({
          id: matched ? matched.id : `s_${state.currentFloor}_${Date.now()}_${newStairs.length}`,
          name: matched ? matched.name : `${state.currentFloor}층 계단 ${newStairs.length + 1}`,
          targetFloor: matched ? matched.targetFloor : null,
          targetStairId: matched ? matched.targetStairId : null,
          center,
          cells
        });
      }
    }
  }

  floorData.zones = newZones;
  floorData.stairs = newStairs;

  refreshZoneButtonsDOM();

  if (promptNewZone && newlyCreatedZone) {
    openZoneInfoModal(newlyCreatedZone, true);
  }
}

function refreshZoneButtonsDOM() {
  const floorData = floors[state.currentFloor];
  overlayLayer.innerHTML = "";
  zoneButtons = [];

  floorData.zones.forEach(zone => {
    const btn = el("button", {
      position: "absolute", transform: "translate(-50%, -50%)",
      pointerEvents: "auto", background: "rgba(37, 99, 235, 0.92)", color: "#fff",
      border: "1px solid #fff", borderRadius: "4px", padding: "3px 8px",
      fontSize: "12px", fontWeight: "bold", cursor: "pointer", whiteSpace: "nowrap"
    }, zone.name);
    btn.onclick = () => openZoneInfoModal(zone, false);
    overlayLayer.appendChild(btn);
    zoneButtons.push({ btn, center: zone.center });
  });

  floorData.stairs.forEach(stair => {
    const btn = el("button", {
      position: "absolute", transform: "translate(-50%, -50%)",
      pointerEvents: "auto", background: "rgba(217, 119, 6, 0.92)", color: "#fff",
      border: "1px solid #fff", borderRadius: "4px", padding: "2px 6px",
      fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap"
    }, `🪜 ${stair.name}`);
    btn.onclick = openStairModal;
    overlayLayer.appendChild(btn);
    zoneButtons.push({ btn, center: stair.center });
  });
}

// ============================================================================
// 5. 뷰포트 고정 슬롯 풀(Pool) 기반 순환 렌더링 & 직선 보간 마우스 제어
// ============================================================================
let tilePool = [];
let poolCols = 0;
let poolRows = 0;
let baseCol = 0;
let baseRow = 0;
let lastPaintCell = null;

function rebuildTilePool() {
  const z = state.zoom;
  poolCols = Math.ceil(canvas.width / z) + 2;
  poolRows = Math.ceil(canvas.height / z) + 2;
  baseCol = Math.floor(state.camX / z);
  baseRow = Math.floor(state.camY / z);

  tilePool = [];
  for (let r = 0; r < poolRows; r++) {
    for (let c = 0; c < poolCols; c++) {
      tilePool.push({
        slotCol: c,
        slotRow: r,
        mapX: baseCol + c,
        mapY: baseRow + r
      });
    }
  }
}

function updateTilePoolWrapping() {
  const z = state.zoom;
  const targetBaseCol = Math.floor(state.camX / z);
  const targetBaseRow = Math.floor(state.camY / z);

  while (baseCol < targetBaseCol) {
    for (let i = 0; i < tilePool.length; i++) {
      if (tilePool[i].mapX === baseCol) tilePool[i].mapX += poolCols;
    }
    baseCol++;
  }
  while (baseCol > targetBaseCol) {
    baseCol--;
    for (let i = 0; i < tilePool.length; i++) {
      if (tilePool[i].mapX === baseCol + poolCols) tilePool[i].mapX -= poolCols;
    }
  }

  while (baseRow < targetBaseRow) {
    for (let i = 0; i < tilePool.length; i++) {
      if (tilePool[i].mapY === baseRow) tilePool[i].mapY += poolRows;
    }
    baseRow++;
  }
  while (baseRow > targetBaseRow) {
    baseRow--;
    for (let i = 0; i < tilePool.length; i++) {
      if (tilePool[i].mapY === baseRow + poolRows) tilePool[i].mapY -= poolRows;
    }
  }
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  rebuildTilePool();
  render();
}
window.addEventListener("resize", resize);

function getBrushBounds(gx, gy) {
  const half = Math.floor((state.brushSize - 1) / 2);
  const startX = gx - half;
  const startY = gy - half;
  return {
    startX,
    startY,
    endX: startX + state.brushSize,
    endY: startY + state.brushSize
  };
}

function render() {
  if (tilePool.length === 0) rebuildTilePool();
  updateTilePoolWrapping();

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const floorData = floors[state.currentFloor];
  const z = state.zoom;

  // 1) 화면 슬롯 풀 기본 타일 그리기
  for (let i = 0; i < tilePool.length; i++) {
    const tile = tilePool[i];
    const mx = tile.mapX;
    const my = tile.mapY;
    if (mx < 0 || mx >= MAP_SIZE || my < 0 || my >= MAP_SIZE) continue;

    const screenX = mx * z - state.camX;
    const screenY = my * z - state.camY;
    const val = floorData.grid[my * MAP_SIZE + mx];

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(screenX, screenY, z, z);

    if (val === CELL_WALL) {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(screenX, screenY, z, z);
    } else if (val === CELL_ZONE) {
      ctx.fillStyle = "#dbeafe";
      ctx.fillRect(screenX, screenY, z, z);
    } else if (val === CELL_STAIR) {
      ctx.fillStyle = "#fef3c7";
      ctx.fillRect(screenX, screenY, z, z);
    }
  }

  // 2) 배치된 이미지 그리기
  if (floorData.images && floorData.images.length > 0) {
    floorData.images.forEach(imgObj => {
      const img = getLoadedImage(imgObj.src);
      const sx = imgObj.x * z - state.camX;
      const sy = imgObj.y * z - state.camY;
      const sw = imgObj.width * z;
      const sh = imgObj.height * z;

      if (sx + sw < 0 || sy + sh < 0 || sx > canvas.width || sy > canvas.height) return;

      ctx.save();
      ctx.globalAlpha = imgObj.opacity ?? 0.7;
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, sx, sy, sw, sh);
      } else {
        ctx.fillStyle = "rgba(6, 182, 212, 0.3)";
        ctx.fillRect(sx, sy, sw, sh);
      }

      if (state.selectedImageId === imgObj.id) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#06b6d4";
        ctx.lineWidth = 2;
        ctx.strokeRect(sx, sy, sw, sh);
      }
      ctx.restore();
    });
  }

  // 3) 격자선 그리기
  if (z >= 6) {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1;
    for (let i = 0; i < tilePool.length; i++) {
      const tile = tilePool[i];
      if (tile.mapX < 0 || tile.mapX >= MAP_SIZE || tile.mapY < 0 || tile.mapY >= MAP_SIZE) continue;
      ctx.strokeRect(tile.mapX * z - state.camX, tile.mapY * z - state.camY, z, z);
    }
  }

  // 4) 길찾기 경로 및 출발/도착 마커
  if (state.navPath.length > 0) {
    ctx.fillStyle = "rgba(239, 68, 68, 0.75)";
    for (let i = 0; i < state.navPath.length; i++) {
      const p = state.navPath[i];
      if (p.floor === state.currentFloor &&
          p.x >= baseCol && p.x < baseCol + poolCols &&
          p.y >= baseRow && p.y < baseRow + poolRows) {
        ctx.fillRect(p.x * z - state.camX, p.y * z - state.camY, z, z);
      }
    }
  }

  if (state.navStart && state.navStart.floor === state.currentFloor) {
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(state.navStart.x * z - state.camX, state.navStart.y * z - state.camY, z, z);
  }
  if (state.navEnd && state.navEnd.floor === state.currentFloor) {
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(state.navEnd.x * z - state.camX, state.navEnd.y * z - state.camY, z, z);
  }

  // 5) 붓 크기 미리보기 하이라이트
  if (state.hoverCell && ["WALL", "ZONE", "STAIR"].includes(state.mode)) {
    const { startX, startY } = getBrushBounds(state.hoverCell.x, state.hoverCell.y);
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2;
    ctx.strokeRect(startX * z - state.camX, startY * z - state.camY, state.brushSize * z, state.brushSize * z);
  }

  // 6) 영역/계단 중앙 버튼 좌표 동기화
  zoneButtons.forEach(item => {
    const sx = item.center.x * z - state.camX;
    const sy = item.center.y * z - state.camY;
    item.btn.style.left = `${sx}px`;
    item.btn.style.top = `${sy}px`;
    item.btn.style.display = (sx < -100 || sy < -100 || sx > canvas.width + 100 || sy > canvas.height + 100) ? "none" : "block";
  });
}

function applyBrushAt(gx, gy) {
  const floorData = floors[state.currentFloor];
  const targetVal = state.drawValue === 0
    ? CELL_EMPTY
    : (state.mode === "WALL" ? CELL_WALL : state.mode === "ZONE" ? CELL_ZONE : CELL_STAIR);

  const { startX, startY, endX, endY } = getBrushBounds(gx, gy);
  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      if (x >= 0 && x < MAP_SIZE && y >= 0 && y < MAP_SIZE) {
        floorData.grid[y * MAP_SIZE + x] = targetVal;
      }
    }
  }
}

function paintLine(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  let cx = x0;
  let cy = y0;

  while (true) {
    applyBrushAt(cx, cy);
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}

function handlePaint(clientX, clientY) {
  const gx = Math.floor((clientX + state.camX) / state.zoom);
  const gy = Math.floor((clientY + state.camY) / state.zoom);

  if (state.mode === "NAV_START") {
    if (gx >= 0 && gx < MAP_SIZE && gy >= 0 && gy < MAP_SIZE) {
      state.navStart = { floor: state.currentFloor, x: gx, y: gy };
      render();
    }
    return;
  }
  if (state.mode === "NAV_END") {
    if (gx >= 0 && gx < MAP_SIZE && gy >= 0 && gy < MAP_SIZE) {
      state.navEnd = { floor: state.currentFloor, x: gx, y: gy };
      render();
    }
    return;
  }

  if (lastPaintCell) {
    paintLine(lastPaintCell.x, lastPaintCell.y, gx, gy);
  } else {
    applyBrushAt(gx, gy);
  }
  lastPaintCell = { x: gx, y: gy };
  render();
}

canvas.addEventListener("mousedown", e => {
  state.lastMouse = { x: e.clientX, y: e.clientY };

  if (e.button === 1) {
    e.preventDefault();
    state.isPanning = true;
    canvas.style.cursor = "grabbing";
    return;
  }

  if (state.mode === "IMAGE_MOVE" && e.button === 0) {
    state.isDragging = true;
    const gx = (e.clientX + state.camX) / state.zoom;
    const gy = (e.clientY + state.camY) / state.zoom;
    const imgs = floors[state.currentFloor].images;
    const hit = [...imgs].reverse().find(im => gx >= im.x && gx <= im.x + im.width && gy >= im.y && gy <= im.y + im.height);
    state.selectedImageId = hit ? hit.id : null;
    if (hit) saveHistory(); // 이미지 드래그 시작 전 상태 저장
    render();
    return;
  }

  if (e.button === 0 || e.button === 2) {
    // 벽/영역/계단 그리기 시작 직전에 히스토리 저장
    if (["WALL", "ZONE", "STAIR"].includes(state.mode)) {
      saveHistory();
    }
    state.isDragging = true;
    state.drawValue = (e.button === 0) ? 1 : 0;
    lastPaintCell = null;
    handlePaint(e.clientX, e.clientY);
  }
});

window.addEventListener("mousemove", e => {
  const dx = e.clientX - state.lastMouse.x;
  const dy = e.clientY - state.lastMouse.y;

  state.hoverCell = {
    x: Math.floor((e.clientX + state.camX) / state.zoom),
    y: Math.floor((e.clientY + state.camY) / state.zoom)
  };

  if (state.isPanning) {
    state.camX -= dx;
    state.camY -= dy;
    state.lastMouse = { x: e.clientX, y: e.clientY };
    render();
    return;
  }

  if (state.isDragging) {
    if (state.mode === "IMAGE_MOVE" && state.selectedImageId) {
      const imgObj = floors[state.currentFloor].images.find(im => im.id === state.selectedImageId);
      if (imgObj) {
        imgObj.x += dx / state.zoom;
        imgObj.y += dy / state.zoom;
        state.lastMouse = { x: e.clientX, y: e.clientY };
        render();
      }
      return;
    } else if (["WALL", "ZONE", "STAIR"].includes(state.mode)) {
      handlePaint(e.clientX, e.clientY);
      return;
    }
  }

  render();
});

window.addEventListener("mouseup", () => {
  if (state.isPanning) {
    state.isPanning = false;
    canvas.style.cursor = state.mode === "IMAGE_MOVE" ? "grab" : "crosshair";
  }
  if (state.isDragging && ["WALL", "ZONE", "STAIR"].includes(state.mode)) {
    const shouldPrompt = (state.mode === "ZONE" && state.drawValue === 1);
    rebuildRegionsAndButtons(shouldPrompt);
    render();
  }
  state.isDragging = false;
  lastPaintCell = null;
});

canvas.addEventListener("wheel", e => {
  e.preventDefault();
  const prevZoom = state.zoom;
  state.zoom = Math.max(2, Math.min(40, state.zoom + (e.deltaY < 0 ? 2 : -2)));
  state.camX = (e.clientX + state.camX) * (state.zoom / prevZoom) - e.clientX;
  state.camY = (e.clientY + state.camY) * (state.zoom / prevZoom) - e.clientY;
  rebuildTilePool();
  render();
}, { passive: false });

// ============================================================================
// 6. 모달 창 공통 함수 & 이미지 추가/관리 모달
// ============================================================================
function createModal(title) {
  const backdrop = el("div", {
    position: "fixed", inset: "0", background: "rgba(0,0,0,0.5)",
    display: "flex", justifyContent: "center", alignItems: "center", zIndex: "200"
  });
  const box = el("div", {
    background: "#fff", padding: "20px", borderRadius: "10px", width: "480px",
    maxHeight: "85vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px"
  });
  const header = el("div", { display: "flex", justifyContent: "space-between", alignItems: "center" });
  const h3 = el("h3", {}, title);
  const closeBtn = el("button", { padding: "4px 8px", cursor: "pointer" }, "✕");
  closeBtn.onclick = () => backdrop.remove();
  header.append(h3, closeBtn);
  box.appendChild(header);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  return { box, close: () => backdrop.remove() };
}

function openImageModal() {
  const { box } = createModal(`지도 위 이미지 띄우기 (${state.currentFloor}층)`);

  const presetLabel = el("label", { fontSize: "13px", fontWeight: "bold" }, "1. 저장소 도면 이미지 선택:");
  const presetRow = el("div", { display: "flex", gap: "6px" });
  const presetSelect = el("select", { flex: "1", padding: "6px", border: "1px solid #cbd5e1", borderRadius: "4px" });

  PRESET_IMAGES.forEach(item => {
    const opt = el("option", {}, item.label);
    opt.value = item.path;
    presetSelect.appendChild(opt);
  });

  const presetAddBtn = el("button", {
    padding: "6px 12px", background: "#06b6d4", color: "#fff",
    border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold"
  }, "띄우기");
  presetAddBtn.onclick = () => {
    const selectedOpt = PRESET_IMAGES.find(p => p.path === presetSelect.value);
    if (!selectedOpt) return;
    addImageToCurrentFloor(selectedOpt.label, selectedOpt.path);
    renderImageList();
  };
  presetRow.append(presetSelect, presetAddBtn);

  const urlLabel = el("label", { fontSize: "13px", fontWeight: "bold" }, "2. 또는 기타 이미지 경로/URL 입력:");
  const urlRow = el("div", { display: "flex", gap: "6px" });
  const urlInput = el("input", { flex: "1", padding: "6px", border: "1px solid #cbd5e1", borderRadius: "4px" });
  urlInput.placeholder = "./other_image.png";
  const urlAddBtn = el("button", {
    padding: "6px 12px", background: "#334155", color: "#fff",
    border: "none", borderRadius: "4px", cursor: "pointer"
  }, "추가");
  urlAddBtn.onclick = () => {
    if (!urlInput.value.trim()) return;
    addImageToCurrentFloor(urlInput.value.trim(), urlInput.value.trim());
    urlInput.value = "";
    renderImageList();
  };
  urlRow.append(urlInput, urlAddBtn);

  const listDiv = el("div", { display: "flex", flexDirection: "column", gap: "8px", marginTop: "6px" });

  function addImageToCurrentFloor(name, src) {
    saveHistory(); // 이미지 추가 전 상태 저장
    const centerGX = Math.max(0, Math.floor((state.camX + canvas.width / 2) / state.zoom) - 25);
    const centerGY = Math.max(0, Math.floor((state.camY + canvas.height / 2) / state.zoom) - 25);

    const newImg = {
      id: `img_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name,
      src,
      x: centerGX,
      y: centerGY,
      width: 50,
      height: 50,
      opacity: 0.65
    };

    const loader = getLoadedImage(src);
    if (loader.complete && loader.naturalWidth > 0) {
      newImg.height = Math.max(1, Math.round(newImg.width * (loader.naturalHeight / loader.naturalWidth)));
    } else {
      loader.addEventListener("load", () => {
        if (loader.naturalWidth > 0) {
          newImg.height = Math.max(1, Math.round(newImg.width * (loader.naturalHeight / loader.naturalWidth)));
          render();
          renderImageList();
        }
      }, { once: true });
    }

    floors[state.currentFloor].images.push(newImg);
    state.selectedImageId = newImg.id;
    render();
  }

  function renderImageList() {
    listDiv.innerHTML = "";
    const imgs = floors[state.currentFloor].images;
    if (imgs.length === 0) {
      listDiv.appendChild(el("p", { fontSize: "13px", color: "#64748b" }, "현재 층에 띄워진 이미지가 없습니다."));
      return;
    }

    imgs.forEach((im, idx) => {
      const card = el("div", {
        border: "1px solid #cbd5e1", background: "#f8fafc", padding: "10px",
        borderRadius: "6px", fontSize: "13px", display: "flex", flexDirection: "column", gap: "8px"
      });

      const topRow = el("div", { display: "flex", justifyContent: "space-between", alignItems: "center" });
      topRow.append(el("strong", {}, `#${idx + 1} ${im.name}`));
      const delBtn = el("button", {
        padding: "3px 8px", background: "#ef4444", color: "#fff",
        border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "12px"
      }, "삭제");
      delBtn.onclick = () => {
        saveHistory();
        floors[state.currentFloor].images = floors[state.currentFloor].images.filter(x => x.id !== im.id);
        if (state.selectedImageId === im.id) state.selectedImageId = null;
        render();
        renderImageList();
      };
      topRow.appendChild(delBtn);

      const sizeRow = el("div", { display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" });
      const wIn = el("input", { width: "60px", padding: "4px", border: "1px solid #cbd5e1", borderRadius: "4px" });
      wIn.type = "number"; wIn.min = "1"; wIn.max = "500"; wIn.value = Math.round(im.width);
      wIn.onchange = () => { saveHistory(); im.width = Math.max(1, Number(wIn.value) || 1); render(); };

      const hIn = el("input", { width: "60px", padding: "4px", border: "1px solid #cbd5e1", borderRadius: "4px" });
      hIn.type = "number"; hIn.min = "1"; hIn.max = "500"; hIn.value = Math.round(im.height);
      hIn.onchange = () => { saveHistory(); im.height = Math.max(1, Number(hIn.value) || 1); render(); };

      const ratioBtn = el("button", {
        padding: "4px 6px", background: "#e2e8f0", border: "none",
        borderRadius: "4px", cursor: "pointer", fontSize: "11px"
      }, "비율 맞춤");
      ratioBtn.onclick = () => {
        const loaded = getLoadedImage(im.src);
        if (loaded.complete && loaded.naturalWidth > 0) {
          saveHistory();
          im.height = Math.max(1, Math.round(im.width * (loaded.naturalHeight / loaded.naturalWidth)));
          hIn.value = im.height;
          render();
        }
      };

      sizeRow.append("가로(칸):", wIn, "세로(칸):", hIn, ratioBtn);

      const posRow = el("div", { display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" });
      const xIn = el("input", { width: "55px", padding: "4px", border: "1px solid #cbd5e1", borderRadius: "4px" });
      xIn.type = "number"; xIn.value = Math.round(im.x);
      xIn.onchange = () => { saveHistory(); im.x = Number(xIn.value) || 0; render(); };

      const yIn = el("input", { width: "55px", padding: "4px", border: "1px solid #cbd5e1", borderRadius: "4px" });
      yIn.type = "number"; yIn.value = Math.round(im.y);
      yIn.onchange = () => { saveHistory(); im.y = Number(yIn.value) || 0; render(); };

      const opIn = el("input", { width: "75px" });
      opIn.type = "range"; opIn.min = "0.1"; opIn.max = "1"; opIn.step = "0.05"; opIn.value = im.opacity;
      opIn.oninput = () => { im.opacity = Number(opIn.value); render(); };

      posRow.append("X좌표:", xIn, "Y좌표:", yIn, "투명도:", opIn);

      card.append(topRow, sizeRow, posRow);
      listDiv.appendChild(card);
    });
  }

  renderImageList();
  box.append(
    presetLabel, presetRow,
    urlLabel, urlRow,
    el("hr"),
    el("strong", { fontSize: "13px" }, "현재 층에 배치된 이미지 목록 (개별 크기/위치/투명도 조정):"),
    listDiv
  );
}

// ============================================================================
// 7. 영역 이름 정하기 (개별 창 & 전체 목록 일괄 수정)
// ============================================================================
function openZoneInfoModal(zone, isNew = false) {
  const { box, close } = createModal(isNew ? "새 영역 이름 정하기" : "영역 이름 및 담당 선생님 설정");
  const nameInput = el("input", { padding: "8px", width: "100%", border: "1px solid #ccc", fontSize: "14px" });
  nameInput.value = zone.name;
  nameInput.placeholder = "예: 1-1반, 교무실, 과학실 등";

  const selectedTeachers = new Set(zone.teachers);

  const teacherListDiv = el("div", { display: "flex", flexDirection: "column", gap: "6px", maxHeight: "200px", overflowY: "auto", border: "1px solid #eee", padding: "8px" });
  if (teachers.length === 0) {
    teacherListDiv.appendChild(el("p", { fontSize: "13px", color: "#64748b" }, "등록된 선생님이 없습니다. '선생님 추가/삭제' 메뉴에서 먼저 추가해주세요."));
  } else {
    teachers.forEach(t => {
      const label = el("label", { display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" });
      const chk = el("input");
      chk.type = "checkbox";
      chk.checked = selectedTeachers.has(t.id);
      chk.onchange = () => {
        if (chk.checked) selectedTeachers.add(t.id);
        else selectedTeachers.delete(t.id);
      };
      label.append(chk, `${t.name} (${t.org})`);
      teacherListDiv.appendChild(label);
    });
  }

  const saveAction = () => {
    saveHistory(); // 영역 정보 수정 전 상태 저장
    zone.name = nameInput.value.trim() || zone.name;
    zone.teachers = Array.from(selectedTeachers);
    refreshZoneButtonsDOM();
    render();
    close();
  };

  nameInput.addEventListener("keydown", e => {
    if (e.key === "Enter") saveAction();
  });

  const saveBtn = el("button", { padding: "8px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }, "저장하기");
  saveBtn.onclick = saveAction;

  box.append(el("label", { fontWeight: "bold" }, "영역 이름:"), nameInput, el("label", { fontWeight: "bold" }, "담당 선생님 선택:"), teacherListDiv, saveBtn);
  setTimeout(() => { nameInput.focus(); nameInput.select(); }, 10);
}

function openAllZonesModal() {
  const { box, close } = createModal(`영역 이름 목록 및 일괄 수정 (${state.currentFloor}층)`);
  const floorData = floors[state.currentFloor];

  if (floorData.zones.length === 0) {
    box.appendChild(el("p", { fontSize: "13px", color: "#64748b" }, "현재 층에 지정된 영역이 없습니다. 툴바에서 '🏫 영역 설정'으로 영역을 먼저 칠해주세요."));
    return;
  }

  floorData.zones.forEach((zone, idx) => {
    const row = el("div", { display: "flex", gap: "6px", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" });
    const badge = el("span", { fontSize: "12px", color: "#64748b", width: "36px" }, `#${idx + 1}`);
    const input = el("input", { flex: "1", padding: "6px", border: "1px solid #cbd5e1", borderRadius: "4px" });
    input.value = zone.name;
    input.onchange = () => {
      saveHistory();
      zone.name = input.value.trim() || `영역 ${idx + 1}`;
      refreshZoneButtonsDOM();
      render();
    };

    const detailBtn = el("button", { padding: "6px 8px", background: "#e2e8f0", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "12px" }, "담당자 설정");
    detailBtn.onclick = () => {
      close();
      openZoneInfoModal(zone, false);
    };

    const moveBtn = el("button", { padding: "6px 8px", background: "#eff6ff", border: "1px solid #3b82f6", borderRadius: "4px", cursor: "pointer", fontSize: "12px" }, "📍 이동");
    moveBtn.onclick = () => {
      state.camX = zone.center.x * state.zoom - canvas.width / 2;
      state.camY = zone.center.y * state.zoom - canvas.height / 2;
      render();
      close();
    };

    row.append(badge, input, detailBtn, moveBtn);
    box.appendChild(row);
  });
}

// ============================================================================
// 8. 선생님 추가 / 삭제 / 검색 / 소속 조직실 관리
// ============================================================================
function openTeacherModal() {
  const { box, close } = createModal("선생님 추가 / 삭제 및 소속 조직실 관리");

  const addBox = el("div", { background: "#f8fafc", padding: "10px", borderRadius: "6px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "6px" });
  addBox.appendChild(el("strong", { fontSize: "13px" }, "➕ 새 선생님 추가"));
  const addRow = el("div", { display: "flex", gap: "6px" });
  const newName = el("input", { flex: "1", padding: "6px", border: "1px solid #cbd5e1", borderRadius: "4px" });
  newName.placeholder = "선생님 이름 (필수)";
  const newOrg = el("input", { flex: "1", padding: "6px", border: "1px solid #cbd5e1", borderRadius: "4px" });
  newOrg.placeholder = "소속 조직/부서";
  const addBtn = el("button", { padding: "6px 12px", background: "#10b981", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }, "추가");

  const handleAddTeacher = () => {
    if (!newName.value.trim()) {
      alert("선생님 이름을 입력해주세요.");
      return;
    }
    teachers.push({
      id: `t_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: newName.value.trim(),
      org: newOrg.value.trim() || "미지정",
      officeZoneId: null
    });
    newName.value = "";
    newOrg.value = "";
    renderTeacherList();
  };
  addBtn.onclick = handleAddTeacher;
  newName.addEventListener("keydown", e => { if (e.key === "Enter") handleAddTeacher(); });
  newOrg.addEventListener("keydown", e => { if (e.key === "Enter") handleAddTeacher(); });

  addRow.append(newName, newOrg, addBtn);
  addBox.appendChild(addRow);

  const searchInput = el("input", { padding: "8px", width: "100%", border: "1px solid #ccc", borderRadius: "4px" });
  searchInput.placeholder = "🔍 선생님 이름으로 검색...";
  const listContainer = el("div", { display: "flex", flexDirection: "column", gap: "10px" });

  function getAllZones() {
    const all = [];
    Object.values(floors).forEach(f => f.zones.forEach(z => all.push({ floor: f.floor, ...z })));
    return all;
  }

  function deleteTeacher(teacherId, teacherName) {
    if (!confirm(`'${teacherName}' 선생님을 목록에서 삭제하시겠습니까?`)) return;
    teachers = teachers.filter(t => t.id !== teacherId);
    Object.values(floors).forEach(f => {
      f.zones.forEach(z => {
        z.teachers = z.teachers.filter(id => id !== teacherId);
      });
    });
    renderTeacherList();
  }

  function renderTeacherList() {
    listContainer.innerHTML = "";
    const keyword = searchInput.value.trim();
    const allZones = getAllZones();
    const filtered = teachers.filter(t => t.name.includes(keyword));

    if (filtered.length === 0) {
      listContainer.appendChild(el("p", { fontSize: "13px", color: "#64748b", textAlign: "center", padding: "10px" }, "표시할 선생님이 없습니다."));
      return;
    }

    filtered.forEach(t => {
      const card = el("div", { border: "1px solid #cbd5e1", padding: "10px", borderRadius: "6px", display: "flex", flexDirection: "column", gap: "8px" });

      const headerRow = el("div", { display: "flex", justifyContent: "space-between", alignItems: "center" });
      headerRow.appendChild(el("strong", {}, `${t.name} [${t.org}]`));

      const delBtn = el("button", {
        padding: "3px 8px", background: "#ef4444", color: "#fff",
        border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "12px"
      }, "삭제");
      delBtn.onclick = () => deleteTeacher(t.id, t.name);
      headerRow.appendChild(delBtn);
      card.appendChild(headerRow);

      const officeRow = el("div", { display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" });
      const officeSelect = el("select", { padding: "4px", flex: "1" });
      officeSelect.appendChild(el("option", {}, "-- 소속 조직실 선택 --"));
      allZones.forEach(z => {
        const opt = el("option", {}, `${z.floor}층 - ${z.name}`);
        opt.value = z.id;
        if (t.officeZoneId === z.id) opt.selected = true;
        officeSelect.appendChild(opt);
      });
      officeSelect.onchange = () => { t.officeZoneId = officeSelect.value || null; };
      officeRow.append("소속 조직실:", officeSelect);
      card.appendChild(officeRow);

      const assignedZones = allZones.filter(z => z.teachers.includes(t.id));
      const zoneLinks = el("div", { display: "flex", flexWrap: "wrap", gap: "4px", alignItems: "center", fontSize: "13px" });
      zoneLinks.append("담당 영역: ");
      if (assignedZones.length === 0) zoneLinks.append("없음");
      else {
        assignedZones.forEach(az => {
          const goBtn = el("button", { padding: "2px 6px", background: "#eff6ff", border: "1px solid #3b82f6", borderRadius: "4px", cursor: "pointer" }, `📍 ${az.floor}층 ${az.name}`);
          goBtn.onclick = () => {
            state.currentFloor = az.floor;
            updateFloorSelect();
            rebuildRegionsAndButtons(false);
            state.camX = az.center.x * state.zoom - canvas.width / 2;
            state.camY = az.center.y * state.zoom - canvas.height / 2;
            render();
            close();
          };
          zoneLinks.appendChild(goBtn);
        });
      }
      card.appendChild(zoneLinks);
      listContainer.appendChild(card);
    });
  }

  searchInput.oninput = renderTeacherList;
  renderTeacherList();
  box.append(addBox, searchInput, listContainer);
}

// ============================================================================
// 9. 계단 연결 및 다층 A* 길찾기
// ============================================================================
function openStairModal() {
  const { box } = createModal("계단 목록 및 층간 연결");
  const allStairs = [];
  Object.values(floors).forEach(f => f.stairs.forEach(s => allStairs.push({ floor: f.floor, stair: s })));

  if (allStairs.length === 0) {
    box.appendChild(el("p", {}, "배치된 계단이 없습니다. '계단 설정' 모드로 맵에 계단을 먼저 그려주세요."));
    return;
  }

  allStairs.forEach(({ floor, stair }) => {
    const row = el("div", { border: "1px solid #ddd", padding: "8px", borderRadius: "6px", display: "flex", flexDirection: "column", gap: "6px" });
    const nameInput = el("input", { padding: "4px" });
    nameInput.value = stair.name;
    nameInput.onchange = () => {
      saveHistory();
      stair.name = nameInput.value;
      refreshZoneButtonsDOM();
      render();
    };

    const linkSelect = el("select", { padding: "4px" });
    linkSelect.appendChild(el("option", {}, "-- 연결될 반대편 계단 선택 --"));
    allStairs.forEach(target => {
      if (target.stair.id === stair.id) return;
      const opt = el("option", {}, `${target.floor}층 - ${target.stair.name}`);
      opt.value = `${target.floor}:${target.stair.id}`;
      if (stair.targetStairId === target.stair.id) opt.selected = true;
      linkSelect.appendChild(opt);
    });

    linkSelect.onchange = () => {
      saveHistory();
      if (!linkSelect.value) { stair.targetFloor = null; stair.targetStairId = null; }
      else {
        const [tf, tid] = linkSelect.value.split(":");
        stair.targetFloor = Number(tf);
        stair.targetStairId = tid;
      }
    };
    row.append(el("strong", {}, `[${floor}층 계단]`), nameInput, linkSelect);
    box.appendChild(row);
  });
}

function runPathfinding() {
  if (!state.navStart || !state.navEnd) {
    alert("툴바에서 '출발지'와 '도착지'를 먼저 맵에 찍어주세요.");
    return;
  }
  const startKey = `${state.navStart.floor},${state.navStart.x},${state.navStart.y}`;
  const endKey = `${state.navEnd.floor},${state.navEnd.x},${state.navEnd.y}`;
  const openSet = [{ ...state.navStart, g: 0, f: 0 }];
  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);

  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f);
    const curr = openSet.shift();
    const currKey = `${curr.floor},${curr.x},${curr.y}`;

    if (currKey === endKey) {
      const path = [];
      let trace = currKey;
      while (trace) {
        const [f, x, y] = trace.split(",").map(Number);
        path.push({ floor: f, x, y });
        trace = cameFrom.get(trace);
      }
      state.navPath = path.reverse();
      render();
      alert(`경로 탐색 완료! 총 이동 거리: ${state.navPath.length}칸`);
      return;
    }

    const floorData = floors[curr.floor];
    const neighbors = [];
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [dx, dy] of dirs) {
      const nx = curr.x + dx, ny = curr.y + dy;
      if (nx >= 0 && nx < MAP_SIZE && ny >= 0 && ny < MAP_SIZE) {
        if (floorData.grid[ny * MAP_SIZE + nx] !== CELL_WALL) {
          neighbors.push({ floor: curr.floor, x: nx, y: ny, cost: 1 });
        }
      }
    }

    const currIdx = curr.y * MAP_SIZE + curr.x;
    if (floorData.grid[currIdx] === CELL_STAIR) {
      const stair = floorData.stairs.find(s => s.cells.includes(currIdx));
      if (stair && stair.targetFloor && stair.targetStairId) {
        const targetStair = floors[stair.targetFloor]?.stairs.find(s => s.id === stair.targetStairId);
        if (targetStair && targetStair.cells.length > 0) {
          const tIdx = targetStair.cells[0];
          neighbors.push({ floor: stair.targetFloor, x: tIdx % MAP_SIZE, y: Math.floor(tIdx / MAP_SIZE), cost: 5 });
        }
      }
    }

    for (const next of neighbors) {
      const nextKey = `${next.floor},${next.x},${next.y}`;
      const tentativeG = gScore.get(currKey) + next.cost;
      if (tentativeG < (gScore.get(nextKey) ?? Infinity)) {
        cameFrom.set(nextKey, currKey);
        gScore.set(nextKey, tentativeG);
        const h = Math.abs(next.x - state.navEnd.x) + Math.abs(next.y - state.navEnd.y) + Math.abs(next.floor - state.navEnd.floor) * 20;
        openSet.push({ floor: next.floor, x: next.x, y: next.y, g: tentativeG, f: tentativeG + h });
      }
    }
  }
  alert("도착지까지 갈 수 있는 경로가 없습니다.");
}

// ============================================================================
// 10. 맵 내보내기 (RLE 초경량 압축) & 수입 함수
// ============================================================================
function encodeGridRLE(uint8Arr) {
  let res = "";
  let count = 1;
  for (let i = 1; i <= uint8Arr.length; i++) {
    if (i < uint8Arr.length && uint8Arr[i] === uint8Arr[i - 1]) {
      count++;
    } else {
      res += `${count}x${uint8Arr[i - 1]},`;
      count = 1;
    }
  }
  return res.slice(0, -1);
}

function decodeGridRLE(rleStr) {
  const arr = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const parts = rleStr.split(",");
  let idx = 0;
  for (const part of parts) {
    if (!part) continue;
    const [cnt, val] = part.split("x").map(Number);
    arr.fill(val, idx, idx + cnt);
    idx += cnt;
  }
  return arr;
}

function importMapData(savedData) {
  if (!savedData || !savedData.floors) return;
  Object.keys(floors).forEach(k => delete floors[k]);

  Object.entries(savedData.floors).forEach(([fNum, fObj]) => {
    floors[fNum] = {
      floor: Number(fNum),
      grid: decodeGridRLE(fObj.rleGrid),
      zones: fObj.zones || [],
      stairs: fObj.stairs || [],
      images: fObj.images || []
    };
  });

  if (savedData.teachers) teachers = savedData.teachers;
  state.currentFloor = Number(Object.keys(floors)[0]) || 1;
  updateFloorSelect();
  rebuildRegionsAndButtons(false);
  render();
}

function openMapExportModal() {
  const { box } = createModal("🗺️ 맵 내보내기 (코드 선언용)");

  const exportPayload = {
    teachers,
    floors: {}
  };

  Object.entries(floors).forEach(([fNum, fObj]) => {
    exportPayload.floors[fNum] = {
      rleGrid: encodeGridRLE(fObj.grid),
      zones: fObj.zones,
      stairs: fObj.stairs,
      images: fObj.images
    };
  });

  const codeOutput = `// mapData.js 파일에 아래 코드를 그대로 붙여넣고 저장하세요.\nconst SAVED_MAP_DATA = ${JSON.stringify(exportPayload)};`;

  const desc = el("p", { fontSize: "13px", color: "#334155" }, "아래 코드를 복사하여 'mapData.js' 파일에 붙여넣으면, 깃허브에 접속할 때마다 현재 그린 지도와 이미지, 선생님 정보가 자동으로 불러와집니다.");
  const textArea = el("textarea", { width: "100%", height: "200px", fontFamily: "monospace", fontSize: "12px", padding: "8px" });
  textArea.value = codeOutput;

  const copyBtn = el("button", { padding: "10px", background: "#8b5cf6", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }, "📋 코드 전체 복사하기");
  copyBtn.onclick = () => {
    navigator.clipboard?.writeText(codeOutput);
    copyBtn.textContent = "✅ 복사 완료! mapData.js에 붙여넣으세요";
  };

  box.append(desc, textArea, copyBtn);
}

// ============================================================================
// 11. 초기 실행
// ============================================================================
if (typeof SAVED_MAP_DATA !== "undefined") {
  importMapData(SAVED_MAP_DATA);
}
resize();
