// ============================================================================
// 1. 전역 데이터 및 상태 설정 (500 x 500)
// ============================================================================
const MAP_SIZE = 500;
const CELL_EMPTY = 0; // 복도
const CELL_WALL = 1;  // 벽
const CELL_ZONE = 2;  // 지정 영역
const CELL_STAIR = 3; // 계단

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
  brushSize: 1, // 붓 크기 (1 ~ 20칸)
  drawValue: 1, // 1: 참(그리기), 0: 거짓(지우기)
  camX: 0,
  camY: 0,
  zoom: 12,
  isDragging: false,
  isPanning: false, // 휠 클릭 드래그 이동 상태
  lastMouse: { x: 0, y: 0 },
  hoverCell: null,  // 마우스 커서가 가리키는 격자 좌표 { x, y }
  selectedImageId: null,
  navStart: null,
  navEnd: null,
  navPath: []
};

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

// 우클릭 메뉴 방지 (우클릭 지우기 기능을 위해 필수)
canvas.addEventListener("contextmenu", e => e.preventDefault());

const overlayLayer = el("div", {
  position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
  pointerEvents: "none", overflow: "hidden"
});
document.body.appendChild(overlayLayer);

// ============================================================================
// 3. 상단 툴바 UI (붓 크기 조절 포함)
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
  rebuildRegionsAndButtons();
  render();
};

const addFloorBtn = el("button", { padding: "5px 8px", cursor: "pointer" }, "+층");
addFloorBtn.onclick = () => {
  const nextF = Math.max(...Object.keys(floors).map(Number)) + 1;
  floors[nextF] = createEmptyFloor(nextF);
  state.currentFloor = nextF;
  updateFloorSelect();
  rebuildRegionsAndButtons();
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

// 붓 크기 조절 컨트롤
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

// 단축키 [ , ] 로 붓 크기 조절
window.addEventListener("keydown", e => {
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

const imgBtn = el("button", { padding: "6px 10px", background: "#06b6d4", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🖼️ 이미지 추가/관리");
imgBtn.onclick = openImageModal;

const teacherBtn = el("button", { padding: "6px 10px", background: "#10b981", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "👨‍🏫 선생님/조직실");
teacherBtn.onclick = openTeacherModal;

const stairLinkBtn = el("button", { padding: "6px 10px", background: "#f59e0b", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🔗 계단 연결");
stairLinkBtn.onclick = openStairModal;

const findPathBtn = el("button", { padding: "6px 10px", background: "#ef4444", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🧭 길찾기 실행");
findPathBtn.onclick = runPathfinding;

const exportBtn = el("button", { padding: "6px 10px", background: "#8b5cf6", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🗺️ 맵 내보내기");
exportBtn.onclick = openMapExportModal;

toolbar.append(imgBtn, teacherBtn, stairLinkBtn, findPathBtn, exportBtn);

// ============================================================================
// 4. 이어진 영역 / 계단 자동 병합 (BFS) 및 중앙 버튼 생성
// ============================================================================
let zoneButtons = [];

function rebuildRegionsAndButtons() {
  const floorData = floors[state.currentFloor];
  const visited = new Uint8Array(MAP_SIZE * MAP_SIZE);

  const oldZones = floorData.zones;
  const oldStairs = floorData.stairs;
  const newZones = [];
  const newStairs = [];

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
        newZones.push({
          id: matched ? matched.id : `z_${state.currentFloor}_${Date.now()}_${newZones.length}`,
          name: matched ? matched.name : `영역 ${newZones.length + 1}`,
          teachers: matched ? matched.teachers : [],
          center,
          cells
        });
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

  overlayLayer.innerHTML = "";
  zoneButtons = [];

  newZones.forEach(zone => {
    const btn = el("button", {
      position: "absolute", transform: "translate(-50%, -50%)",
      pointerEvents: "auto", background: "rgba(37, 99, 235, 0.9)", color: "#fff",
      border: "1px solid #fff", borderRadius: "4px", padding: "3px 7px",
      fontSize: "12px", fontWeight: "bold", cursor: "pointer", whiteSpace: "nowrap"
    }, zone.name);
    btn.onclick = () => openZoneInfoModal(zone);
    overlayLayer.appendChild(btn);
    zoneButtons.push({ btn, center: zone.center });
  });

  newStairs.forEach(stair => {
    const btn = el("button", {
      position: "absolute", transform: "translate(-50%, -50%)",
      pointerEvents: "auto", background: "rgba(217, 119, 6, 0.9)", color: "#fff",
      border: "1px solid #fff", borderRadius: "4px", padding: "2px 6px",
      fontSize: "11px", cursor: "pointer", whiteSpace: "nowrap"
    }, `🪜 ${stair.name}`);
    btn.onclick = openStairModal;
    overlayLayer.appendChild(btn);
    zoneButtons.push({ btn, center: stair.center });
  });
}

// ============================================================================
// 5. 뷰포트 고정 슬롯 풀(Pool) 기반 순환 렌더링 & 마우스 제어
// ============================================================================
let tilePool = [];
let poolCols = 0;
let poolRows = 0;
let baseCol = 0;
let baseRow = 0;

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

// 붓 크기에 따른 시작 오프셋 계산 (중앙 기준)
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

function paintCell(clientX, clientY) {
  const gx = Math.floor((clientX + state.camX) / state.zoom);
  const gy = Math.floor((clientY + state.camY) / state.zoom);
  const floorData = floors[state.currentFloor];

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
  render();
}

canvas.addEventListener("mousedown", e => {
  state.lastMouse = { x: e.clientX, y: e.clientY };

  // 1) 마우스 휠 버튼(button === 1) 클릭: 무조건 지도 이동 모드
  if (e.button === 1) {
    e.preventDefault();
    state.isPanning = true;
    canvas.style.cursor = "grabbing";
    return;
  }

  // 2) 이미지 이동 모드 (좌클릭 드래그)
  if (state.mode === "IMAGE_MOVE" && e.button === 0) {
    state.isDragging = true;
    const gx = (e.clientX + state.camX) / state.zoom;
    const gy = (e.clientY + state.camY) / state.zoom;
    const imgs = floors[state.currentFloor].images;
    const hit = [...imgs].reverse().find(im => gx >= im.x && gx <= im.x + im.width && gy >= im.y && gy <= im.y + im.height);
    state.selectedImageId = hit ? hit.id : null;
    render();
    return;
  }

  // 3) 좌클릭(button === 0)은 참(1), 우클릭(button === 2)은 거짓(0) 고정
  if (e.button === 0 || e.button === 2) {
    state.isDragging = true;
    state.drawValue = (e.button === 0) ? 1 : 0;
    paintCell(e.clientX, e.clientY);
  }
});

window.addEventListener("mousemove", e => {
  const dx = e.clientX - state.lastMouse.x;
  const dy = e.clientY - state.lastMouse.y;

  // 마우스 호버 위치 업데이트 (붓 크기 미리보기용)
  state.hoverCell = {
    x: Math.floor((e.clientX + state.camX) / state.zoom),
    y: Math.floor((e.clientY + state.camY) / state.zoom)
  };

  // 휠 드
