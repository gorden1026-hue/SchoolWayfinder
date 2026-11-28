// ============================================================================
// 1. 전역 데이터 및 상태 설정 (500 x 500)
// ============================================================================
const MAP_SIZE = 500;
const CELL_EMPTY = 0; // 복도
const CELL_WALL = 1;  // 벽
const CELL_ZONE = 2;  // 지정 영역 (교실, 조직실 등)
const CELL_STAIR = 3; // 계단

// 층별 데이터 구조 (초기 1층, 2층 생성)
const floors = {
  1: createEmptyFloor(1),
  2: createEmptyFloor(2)
};

function createEmptyFloor(floorNum) {
  return {
    floor: floorNum,
    // 500x500 2차원 배열 (메모리 절약을 위해 1차원 Uint8Array 25만 칸 사용)
    grid: new Uint8Array(MAP_SIZE * MAP_SIZE),
    zones: [],  // { id, name, teachers: [teacherId], center: {x, y}, cells: [idx...] }
    stairs: []  // { id, name, targetFloor, targetStairId, center: {x, y}, cells: [idx...] }
  };
}

// 선생님 데이터 (예시 초기값 + 직접 추가 가능)
let teachers = [
  { id: "t1", name: "김철수", org: "교무기획부", officeZoneId: null },
  { id: "t2", name: "이영희", org: "과학정보부", officeZoneId: null },
  { id: "t3", name: "박민수", org: "학생생활부", officeZoneId: null }
];

// 현재 에디터 상태
const state = {
  currentFloor: 1,
  mode: "PAN", // PAN(이동), WALL(벽), ZONE(영역), STAIR(계단), NAV_START, NAV_END
  drawValue: 1, // 1: 그리기, 0: 지우기
  camX: 0,
  camY: 0,
  zoom: 12, // 한 칸당 픽셀 크기
  isDragging: false,
  lastMouse: { x: 0, y: 0 },
  navStart: null, // { floor, x, y }
  navEnd: null,   // { floor, x, y }
  navPath: []     // [{ floor, x, y }, ...]
};

// ============================================================================
// 2. UI 인스턴스화 헬퍼 및 캔버스 초기화
// ============================================================================
function el(tag, styles = {}, text = "") {
  const node = document.createElement(tag);
  Object.assign(node.style, styles);
  if (text) node.textContent = text;
  return node;
}

const canvas = el("canvas", { display: "block", cursor: "grab" });
const ctx = canvas.getContext("2d");
document.body.appendChild(canvas);

// 영역 중앙 버튼들이 올라갈 오버레이 레이어
const overlayLayer = el("div", {
  position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
  pointerEvents: "none", overflow: "hidden"
});
document.body.appendChild(overlayLayer);

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  render();
}
window.addEventListener("resize", resize);

// ============================================================================
// 3. 상단 툴바 UI (100% JS 생성)
// ============================================================================
const toolbar = el("div", {
  position: "fixed", top: "10px", left: "10px", zIndex: "100",
  background: "rgba(15, 23, 42, 0.92)", color: "#fff", padding: "10px",
  borderRadius: "8px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center"
});
document.body.appendChild(toolbar);

// 층 선택 및 추가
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

// 모드 버튼 생성기
const modes = [
  { id: "PAN", label: "✋ 이동/줌" },
  { id: "WALL", label: "🧱 벽 설정" },
  { id: "ZONE", label: "🏫 영역 설정" },
  { id: "STAIR", label: "🪜 계단 설정" },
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
    canvas.style.cursor = m.id === "PAN" ? "grab" : "crosshair";
  };
  modeButtons[m.id] = btn;
  toolbar.appendChild(btn);
});

// 기능 팝업 열기 버튼들
const teacherBtn = el("button", { padding: "6px 10px", background: "#10b981", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "👨‍🏫 선생님/조직실");
teacherBtn.onclick = openTeacherModal;

const stairLinkBtn = el("button", { padding: "6px 10px", background: "#f59e0b", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🔗 계단 연결");
stairLinkBtn.onclick = openStairModal;

const findPathBtn = el("button", { padding: "6px 10px", background: "#ef4444", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "🧭 길찾기 실행");
findPathBtn.onclick = runPathfinding;

const ioBtn = el("button", { padding: "6px 10px", background: "#8b5cf6", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "💾 20분할 내보내기/수입");
ioBtn.onclick = openExportImportModal;

toolbar.append(teacherBtn, stairLinkBtn, findPathBtn, ioBtn);

// ============================================================================
// 4. 이어진 영역 / 계단 자동 병합 (BFS) 및 중앙 버튼 생성
// ============================================================================
let zoneButtons = []; // 화면에 띄울 버튼 객체 리스트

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

      // BFS로 상하좌우 연결된 같은 타입 칸 탐색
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
        // 기존 영역과 겹치는 칸이 있으면 이름과 담당 선생님 유지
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

  // DOM 버튼 재생성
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
// 5. 캔버스 렌더링 및 마우스 인터랙션 (500x500 고속 그리기)
// ============================================================================
function render() {
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const floorData = floors[state.currentFloor];
  const z = state.zoom;

  // 화면에 보이는 격자 범위만 계산하여 렌더링 (500x500 최적화 핵심)
  const startX = Math.max(0, Math.floor(state.camX / z));
  const startY = Math.max(0, Math.floor(state.camY / z));
  const endX = Math.min(MAP_SIZE, Math.ceil((state.camX + canvas.width) / z));
  const endY = Math.min(MAP_SIZE, Math.ceil((state.camY + canvas.height) / z));

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const val = floorData.grid[y * MAP_SIZE + x];
      const screenX = x * z - state.camX;
      const screenY = y * z - state.camY;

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

      // 줌이 일정 크기 이상일 때만 격자선 표시
      if (z >= 6) {
        ctx.strokeStyle = "#e2e8f0";
        ctx.strokeRect(screenX, screenY, z, z);
      }
    }
  }

  // 길찾기 경로 표시
  if (state.navPath.length > 0) {
    ctx.fillStyle = "rgba(239, 68, 68, 0.7)";
    state.navPath.forEach(p => {
      if (p.floor === state.currentFloor) {
        ctx.fillRect(p.x * z - state.camX, p.y * z - state.camY, z, z);
      }
    });
  }

  // 출발지 / 도착지 마커
  if (state.navStart && state.navStart.floor === state.currentFloor) {
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(state.navStart.x * z - state.camX, state.navStart.y * z - state.camY, z, z);
  }
  if (state.navEnd && state.navEnd.floor === state.currentFloor) {
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(state.navEnd.x * z - state.camX, state.navEnd.y * z - state.camY, z, z);
  }

  // 영역/계단 중앙 버튼 좌표 동기화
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
  if (gx < 0 || gx >= MAP_SIZE || gy < 0 || gy >= MAP_SIZE) return;

  const floorData = floors[state.currentFloor];
  const idx = gy * MAP_SIZE + gx;

  if (state.mode === "WALL") {
    floorData.grid[idx] = state.drawValue ? CELL_WALL : CELL_EMPTY;
  } else if (state.mode === "ZONE") {
    floorData.grid[idx] = state.drawValue ? CELL_ZONE : CELL_EMPTY;
  } else if (state.mode === "STAIR") {
    floorData.grid[idx] = state.drawValue ? CELL_STAIR : CELL_EMPTY;
  } else if (state.mode === "NAV_START") {
    state.navStart = { floor: state.currentFloor, x: gx, y: gy };
  } else if (state.mode === "NAV_END") {
    state.navEnd = { floor: state.currentFloor, x: gx, y: gy };
  }
  render();
}

canvas.addEventListener("mousedown", e => {
  state.isDragging = true;
  state.lastMouse = { x: e.clientX, y: e.clientY };

  if (state.mode !== "PAN") {
    const gx = Math.floor((e.clientX + state.camX) / state.zoom);
    const gy = Math.floor((e.clientY + state.camY) / state.zoom);
    if (gx >= 0 && gx < MAP_SIZE && gy >= 0 && gy < MAP_SIZE) {
      const currVal = floors[state.currentFloor].grid[gy * MAP_SIZE + gx];
      const targetType = state.mode === "WALL" ? CELL_WALL : state.mode === "ZONE" ? CELL_ZONE : CELL_STAIR;
      // 이미 해당 속성이면 지우기(0), 아니면 칠하기(1)
      state.drawValue = (currVal === targetType) ? 0 : 1;
    }
    paintCell(e.clientX, e.clientY);
  }
});

window.addEventListener("mousemove", e => {
  if (!state.isDragging) return;
  if (state.mode === "PAN") {
    state.camX -= e.clientX - state.lastMouse.x;
    state.camY -= e.clientY - state.lastMouse.y;
    state.lastMouse = { x: e.clientX, y: e.clientY };
    render();
  } else if (["WALL", "ZONE", "STAIR"].includes(state.mode)) {
    paintCell(e.clientX, e.clientY);
  }
});

window.addEventListener("mouseup", () => {
  if (state.isDragging && ["WALL", "ZONE", "STAIR"].includes(state.mode)) {
    rebuildRegionsAndButtons();
    render();
  }
  state.isDragging = false;
});

canvas.addEventListener("wheel", e => {
  e.preventDefault();
  const prevZoom = state.zoom;
  state.zoom = Math.max(2, Math.min(40, state.zoom + (e.deltaY < 0 ? 2 : -2)));
  // 마우스 포인터 기준 줌
  state.camX = (e.clientX + state.camX) * (state.zoom / prevZoom) - e.clientX;
  state.camY = (e.clientY + state.camY) * (state.zoom / prevZoom) - e.clientY;
  render();
}, { passive: false });

// ============================================================================
// 6. 모달 창 생성 공통 함수
// ============================================================================
function createModal(title) {
  const backdrop = el("div", {
    position: "fixed", inset: "0", background: "rgba(0,0,0,0.5)",
    display: "flex", justifyContent: "center", alignItems: "center", zIndex: "200"
  });
  const box = el("div", {
    background: "#fff", padding: "20px", borderRadius: "10px", width: "460px",
    maxHeight: "80vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "12px"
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

// ============================================================================
// 7. 영역 정보 창 (이름 & 담당 선생님 직접 수정)
// ============================================================================
function openZoneInfoModal(zone) {
  const { box, close } = createModal("영역 상세 정보 및 수정");

  const nameInput = el("input", { padding: "8px", width: "100%", border: "1px solid #ccc" });
  nameInput.value = zone.name;

  const teacherListDiv = el("div", { display: "flex", flexDirection: "column", gap: "6px", maxHeight: "200px", overflowY: "auto", border: "1px solid #eee", padding: "8px" });

  teachers.forEach(t => {
    const label = el("label", { display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" });
    const chk = el("input");
    chk.type = "checkbox";
    chk.checked = zone.teachers.includes(t.id);
    chk.onchange = () => {
      if (chk.checked) zone.teachers.push(t.id);
      else zone.teachers = zone.teachers.filter(id => id !== t.id);
    };
    label.append(chk, `${t.name} (${t.org})`);
    teacherListDiv.appendChild(label);
  });

  const saveBtn = el("button", { padding: "8px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer" }, "저장하기");
  saveBtn.onclick = () => {
    zone.name = nameInput.value.trim() || zone.name;
    rebuildRegionsAndButtons();
    render();
    close();
  };

  box.append(el("label", {}, "영역 이름:"), nameInput, el("label", {}, "담당 선생님 선택:"), teacherListDiv, saveBtn);
}

// ============================================================================
// 8. 선생님 목록 검색 / 소속 조직실 선택 / 담당 영역 지도 이동
// ============================================================================
function openTeacherModal() {
  const { box, close } = createModal("선생님 및 소속 조직실 관리");

  // 새 선생님 추가 폼
  const addRow = el("div", { display: "flex", gap: "4px" });
  const newName = el("input", { flex: "1", padding: "5px" });
  newName.placeholder = "선생님 이름";
  const newOrg = el("input", { flex: "1", padding: "5px" });
  newOrg.placeholder = "소속 조직(부서)";
  const addBtn = el("button", { padding: "5px 10px", cursor: "pointer" }, "추가");
  addBtn.onclick = () => {
    if (!newName.value.trim()) return;
    teachers.push({ id: `t_${Date.now()}`, name: newName.value.trim(), org: newOrg.value.trim() || "미지정", officeZoneId: null });
    newName.value = ""; newOrg.value = "";
    renderTeacherList();
  };
  addRow.append(newName, newOrg, addBtn);

  // 검색창
  const searchInput = el("input", { padding: "8px", width: "100%", border: "1px solid #ccc" });
  searchInput.placeholder = "선생님 이름으로 검색...";

  const listContainer = el("div", { display: "flex", flexDirection: "column", gap: "10px" });

  // 모든 층의 영역 목록 수집
  function getAllZones() {
    const all = [];
    Object.values(floors).forEach(f => {
      f.zones.forEach(z => all.push({ floor: f.floor, ...z }));
    });
    return all;
  }

  function renderTeacherList() {
    listContainer.innerHTML = "";
    const keyword = searchInput.value.trim();
    const allZones = getAllZones();

    teachers
      .filter(t => t.name.includes(keyword))
      .forEach(t => {
        const card = el("div", { border: "1px solid #cbd5e1", padding: "10px", borderRadius: "6px", display: "flex", flexDirection: "column", gap: "6px" });
        card.appendChild(el("strong", {}, `${t.name} [${t.org}]`));

        // 소속 조직실 선택 드롭다운
        const officeRow = el("div", { display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" });
        const officeSelect = el("select", { padding: "4px", flex: "1" });
        officeSelect.appendChild(el("option", {}, "-- 소속 조직실 선택 --"));
        allZones.forEach(z => {
          const opt = el("option", {}, `${z.floor}층 - ${z.name}`);
          opt.value = z.id;
          if (t.officeZoneId === z.id) opt.selected = true;
          officeSelect.appendChild(opt);
        });
        officeSelect.onchange = () => { t.officeZoneId = officeSelect.value; };
        officeRow.append("소속 조직실:", officeSelect);
        card.appendChild(officeRow);

        // 담당 영역 목록 및 지도 이동 버튼
        const assignedZones = allZones.filter(z => z.teachers.includes(t.id));
        const zoneLinks = el("div", { display: "flex", flexWrap: "wrap", gap: "4px", alignItems: "center", fontSize: "13px" });
        zoneLinks.append("담당 영역: ");
        if (assignedZones.length === 0) {
          zoneLinks.append("없음");
        } else {
          assignedZones.forEach(az => {
            const goBtn = el("button", { padding: "2px 6px", background: "#eff6ff", border: "1px solid #3b82f6", borderRadius: "4px", cursor: "pointer" }, `📍 ${az.floor}층 ${az.name}`);
            goBtn.onclick = () => {
              state.currentFloor = az.floor;
              updateFloorSelect();
              rebuildRegionsAndButtons();
              // 해당 영역 중앙으로 카메라 이동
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
  box.append(addRow, searchInput, listContainer);
}

// ============================================================================
// 9. 계단 목록 및 층간 계단 연결 설정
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
    nameInput.onchange = () => { stair.name = nameInput.value; rebuildRegionsAndButtons(); render(); };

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
      if (!linkSelect.value) {
        stair.targetFloor = null; stair.targetStairId = null;
      } else {
        const [tf, tid] = linkSelect.value.split(":");
        stair.targetFloor = Number(tf);
        stair.targetStairId = tid;
      }
    };

    row.append(el("strong", {}, `[${floor}층 계단]`), nameInput, linkSelect);
    box.appendChild(row);
  });
}

// ============================================================================
// 10. 다층(Multi-Floor) A* 길찾기 기능
// ============================================================================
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
      // 경로 역추적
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

    // 상하좌우 인접 칸
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const [dx, dy] of dirs) {
      const nx = curr.x + dx, ny = curr.y + dy;
      if (nx >= 0 && nx < MAP_SIZE && ny >= 0 && ny < MAP_SIZE) {
        const cellType = floorData.grid[ny * MAP_SIZE + nx];
        if (cellType !== CELL_WALL) {
          neighbors.push({ floor: curr.floor, x: nx, y: ny, cost: 1 });
        }
      }
    }

    // 현재 칸이 연결된 계단이면 반대편 층 계단으로 순간이동 이웃 추가
    const currIdx = curr.y * MAP_SIZE + curr.x;
    if (floorData.grid[currIdx] === CELL_STAIR) {
      const stair = floorData.stairs.find(s => s.cells.includes(currIdx));
      if (stair && stair.targetFloor && stair.targetStairId) {
        const targetFloorObj = floors[stair.targetFloor];
        const targetStair = targetFloorObj?.stairs.find(s => s.id === stair.targetStairId);
        if (targetStair && targetStair.cells.length > 0) {
          const tIdx = targetStair.cells[0];
          neighbors.push({
            floor: stair.targetFloor,
            x: tIdx % MAP_SIZE,
            y: Math.floor(tIdx / MAP_SIZE),
            cost: 5 // 계단 이동 가중치
          });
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
// 11. 20분할 내보내기(Export) 및 수입(Import) 함수
// ============================================================================
/**
 * 250,000칸(500x500)을 20등분하여 chunkIndex(0 ~ 19)번째 조각 문자열을 반환
 * 각 조각 크기 n = 12,500칸 (0 ~ n-1, n ~ 2n-1 ...)
 */
function exportFloorChunk(floorNum, chunkIndex) {
  const floorData = floors[floorNum];
  const total = MAP_SIZE * MAP_SIZE; // 250,000
  const n = Math.floor(total / 20);  // 12,500
  const start = chunkIndex * n;
  const end = chunkIndex === 19 ? total : (chunkIndex + 1) * n;

  // 맵 칸 데이터를 숫자 문자열로 압축 (예: "00011200...")
  let gridSliceStr = "";
  for (let i = start; i < end; i++) {
    gridSliceStr += floorData.grid[i];
  }

  const payload = {
    floor: floorNum,
    chunkIndex,
    start,
    end,
    gridData: gridSliceStr,
    // 0번 청크에만 영역/계단/선생님 메타데이터 포함
    meta: chunkIndex === 0 ? {
      zones: floorData.zones,
      stairs: floorData.stairs,
      teachers
    } : null
  };

  return JSON.stringify(payload);
}

/**
 * 20분할된 청크 JSON 문자열을 다시 맵 데이터로 수입(Import)하는 함수
 */
function importFloorChunk(jsonString) {
  const payload = JSON.parse(jsonString);
  const { floor, start, gridData, meta } = payload;

  if (!floors[floor]) floors[floor] = createEmptyFloor(floor);
  const floorData = floors[floor];

  for (let i = 0; i < gridData.length; i++) {
    floorData.grid[start + i] = Number(gridData[i]);
  }

  if (meta) {
    floorData.zones = meta.zones || [];
    floorData.stairs = meta.stairs || [];
    if (meta.teachers) teachers = meta.teachers;
  }

  updateFloorSelect();
  if (state.currentFloor === floor) {
    rebuildRegionsAndButtons();
    render();
  }
}

// 20분할 복사/수입 UI 모달
function openExportImportModal() {
  const { box } = createModal(`데이터 20분할 내보내기 / 수입 (${state.currentFloor}층)`);

  const chunkSelect = el("select", { padding: "6px" });
  const n = (MAP_SIZE * MAP_SIZE) / 20;
  for (let i = 0; i < 20; i++) {
    const opt = el("option", {}, `조각 ${i + 1}/20 (인덱스 ${i * n} ~ ${(i + 1) * n - 1})`);
    opt.value = i;
    chunkSelect.appendChild(opt);
  }

  const textArea = el("textarea", { width: "100%", height: "140px", fontFamily: "monospace", fontSize: "12px" });

  const btnRow = el("div", { display: "flex", gap: "8px" });
  const exportBtn = el("button", { flex: "1", padding: "8px", background: "#2563eb", color: "#fff", border: "none", cursor: "pointer" }, "선택 조각 출력 & 복사");
  exportBtn.onclick = () => {
    const str = exportFloorChunk(state.currentFloor, Number(chunkSelect.value));
    textArea.value = str;
    navigator.clipboard?.writeText(str);
  };

  const importBtn = el("button", { flex: "1", padding: "8px", background: "#10b981", color: "#fff", border: "none", cursor: "pointer" }, "텍스트 데이터 수입하기");
  importBtn.onclick = () => {
    try {
      importFloorChunk(textArea.value);
      alert("성공적으로 수입되었습니다!");
    } catch (e) {
      alert("올바른 청크 JSON 데이터가 아닙니다.");
    }
  };

  btnRow.append(exportBtn, importBtn);
  box.append(chunkSelect, btnRow, textArea);
}

// 초기 실행
resize();
