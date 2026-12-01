// ============================================================================
// 1. 전역 데이터 및 상태 설정 (충남삼성고 캠퍼스 내비게이션 전용)
// ============================================================================
const MAP_SIZE = 500;
const CELL_EMPTY = 0; // 복도
const CELL_WALL = 1;  // 벽
const CELL_ZONE = 2;  // 지정 영역(교실/시설)
const CELL_STAIR = 3; // 계단

const floors = {};
let teachers = [];

const state = {
  currentFloor: 1,
  camX: 0,
  camY: 0,
  zoom: 8,
  isPanning: false,
  lastMouse: { x: 0, y: 0 },
  navStartZone: null, // { floor, zone }
  navEndZone: null,   // { floor, zone }
  navPath: []         // [{ floor, x, y }, ...]
};

function formatFloorName(f) {
  return Number(f) === 0 ? "지하1층" : `${f}층`;
}

// ============================================================================
// 2. UI 헬퍼 및 캔버스 초기화
// ============================================================================
function el(tag, styles = {}, text = "") {
  const node = document.createElement(tag);
  Object.assign(node.style, styles);
  if (text) node.textContent = text;
  return node;
}

document.body.style.margin = "0";
document.body.style.overflow = "hidden";
document.body.style.fontFamily = "'Pretendard', 'Malgun Gothic', sans-serif";

const canvas = el("canvas", { display: "block", cursor: "grab" });
const ctx = canvas.getContext("2d");
document.body.appendChild(canvas);

const overlayLayer = el("div", {
  position: "absolute", top: "0", left: "0", width: "100%", height: "100%",
  pointerEvents: "none", overflow: "hidden"
});
document.body.appendChild(overlayLayer);

// ============================================================================
// 3. 상단 내비게이션 & 선생님 검색 패널 UI
// ============================================================================
const topPanel = el("div", {
  position: "fixed", top: "12px", left: "12px", zIndex: "100",
  background: "rgba(15, 23, 42, 0.94)", color: "#fff", padding: "12px 14px",
  borderRadius: "10px", boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
  display: "flex", flexDirection: "column", gap: "10px", maxWidth: "calc(100vw - 24px)"
});
document.body.appendChild(topPanel);

const mainRow = el("div", {
  display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center"
});

const floorSelect = el("select", {
  padding: "7px 10px", borderRadius: "6px", border: "1px solid #475569",
  background: "#1e293b", color: "#fff", fontWeight: "bold", fontSize: "13px", cursor: "pointer"
});

function updateFloorSelect() {
  floorSelect.innerHTML = "";
  Object.keys(floors)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach(f => {
      const opt = el("option", {}, formatFloorName(f));
      opt.value = f;
      if (f === state.currentFloor) opt.selected = true;
      floorSelect.appendChild(opt);
    });
}

floorSelect.onchange = () => {
  switchFloor(Number(floorSelect.value), false);
};

function switchFloor(floorNum, centerCamera = false, targetPos = null) {
  if (!floors[floorNum]) return;
  state.currentFloor = floorNum;
  updateFloorSelect();
  rebuildOverlayLabels();
  if (centerCamera && targetPos) {
    state.camX = targetPos.x * state.zoom - canvas.width / 2;
    state.camY = targetPos.y * state.zoom - canvas.height / 2;
  }
  render();
}

function createZoneSearchBox(placeholder, badgeColor, onSelectZone) {
  const wrapper = el("div", { position: "relative", display: "flex", alignItems: "center" });
  const input = el("input", {
    padding: "7px 10px", borderRadius: "6px", border: `2px solid ${badgeColor}`,
    background: "#f8fafc", color: "#0f172a", fontSize: "13px", width: "185px", outline: "none"
  });
  input.placeholder = placeholder;

  const dropdown = el("div", {
    position: "absolute", top: "100%", left: "0", width: "250px", maxHeight: "240px",
    overflowY: "auto", background: "#fff", color: "#0f172a", borderRadius: "6px",
    boxShadow: "0 10px 25px rgba(0,0,0,0.25)", zIndex: "150", display: "none", marginTop: "4px"
  });

  function updateDropdown() {
    const kw = input.value.trim().toLowerCase();
    dropdown.innerHTML = "";
    const allZones = getAllZones();
    const matches = kw
      ? allZones.filter(z => z.name.toLowerCase().includes(kw) || formatFloorName(z.floor).includes(kw))
      : allZones;

    if (matches.length === 0) {
      dropdown.appendChild(el("div", { padding: "8px 10px", fontSize: "12px", color: "#64748b" }, "일치하는 영역이 없습니다."));
    } else {
      matches.slice(0, 40).forEach(item => {
        const row = el("div", {
          padding: "8px 10px", fontSize: "13px", cursor: "pointer",
          borderBottom: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center"
        });
        row.onmouseenter = () => { row.style.background = "#eff6ff"; };
        row.onmouseleave = () => { row.style.background = "#fff"; };

        const nameSpan = el("span", { fontWeight: "600" }, item.name);
        const floorTag = el("span", {
          fontSize: "11px", background: "#e2e8f0", color: "#334155",
          padding: "2px 6px", borderRadius: "4px"
        }, formatFloorName(item.floor));

        row.append(nameSpan, floorTag);
        row.onmousedown = e => {
          e.preventDefault();
          input.value = `[${formatFloorName(item.floor)}] ${item.name}`;
          dropdown.style.display = "none";
          onSelectZone(item.floor, item.zone);
        };
        dropdown.appendChild(row);
      });
    }
    dropdown.style.display = "block";
  }

  input.onfocus = updateDropdown;
  input.oninput = updateDropdown;
  input.onblur = () => { setTimeout(() => { dropdown.style.display = "none"; }, 150); };

  wrapper.append(input, dropdown);
  return {
    wrapper,
    setZoneDisplay: (floor, zone) => {
      input.value = `[${formatFloorName(floor)}] ${zone.name}`;
    },
    clear: () => { input.value = ""; }
  };
}

const startSearch = createZoneSearchBox("🚩 현재 위치 검색...", "#16a34a", (floor, zone) => {
  state.navStartZone = { floor, zone };
  state.navPath = [];
  switchFloor(floor, true, zone.center);
});

const endSearch = createZoneSearchBox("🏁 도착 위치 검색...", "#dc2626", (floor, zone) => {
  state.navEndZone = { floor, zone };
  state.navPath = [];
  switchFloor(floor, true, zone.center);
});

const findPathBtn = el("button", {
  padding: "7px 14px", background: "#2563eb", color: "#fff",
  border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", fontSize: "13px"
}, "🧭 길찾기");
findPathBtn.onclick = runPathfinding;

const resetNavBtn = el("button", {
  padding: "7px 10px", background: "#334155", color: "#cbd5e1",
  border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "12px"
}, "초기화");
resetNavBtn.onclick = () => {
  state.navStartZone = null;
  state.navEndZone = null;
  state.navPath = [];
  startSearch.clear();
  endSearch.clear();
  routeStatusBar.style.display = "none";
  render();
};

const teacherSearchBtn = el("button", {
  padding: "7px 14px", background: "#10b981", color: "#fff",
  border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", fontSize: "13px"
}, "👨‍🏫 선생님 검색");
teacherSearchBtn.onclick = openTeacherSearchModal;

mainRow.append(floorSelect, startSearch.wrapper, endSearch.wrapper, findPathBtn, resetNavBtn, teacherSearchBtn);
topPanel.appendChild(mainRow);

const routeStatusBar = el("div", {
  display: "none", alignItems: "center", gap: "8px", flexWrap: "wrap",
  background: "#1e293b", padding: "7px 10px", borderRadius: "6px", fontSize: "13px"
});
topPanel.appendChild(routeStatusBar);

function getAllZones() {
  const list = [];
  Object.keys(floors)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach(fNum => {
      floors[fNum].zones.forEach(z => {
        list.push({ floor: fNum, name: z.name, zone: z });
      });
    });
  return list;
}

// ============================================================================
// 4. 영역 / 계단 라벨 렌더링
// ============================================================================
let overlayLabels = [];

function rebuildOverlayLabels() {
  const floorData = floors[state.currentFloor];
  overlayLayer.innerHTML = "";
  overlayLabels = [];
  if (!floorData) return;

  floorData.zones.forEach(zone => {
    const btn = el("button", {
      position: "absolute", transform: "translate(-50%, -50%)",
      pointerEvents: "auto", background: "rgba(30, 58, 138, 0.88)", color: "#fff",
      border: "1px solid rgba(255,255,255,0.75)", borderRadius: "4px", padding: "2px 6px",
      fontSize: "11px", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap"
    }, zone.name);
    btn.onclick = () => openZoneActionModal(state.currentFloor, zone);
    overlayLayer.appendChild(btn);
    overlayLabels.push({ btn, center: zone.center });
  });

  floorData.stairs.forEach(stair => {
    const btn = el("button", {
      position: "absolute", transform: "translate(-50%, -50%)",
      pointerEvents: "none", background: "rgba(180, 83, 9, 0.9)", color: "#fff",
      border: "1px solid #fff", borderRadius: "4px", padding: "2px 5px",
      fontSize: "10px", whiteSpace: "nowrap"
    }, `🪜 ${stair.name}`);
    overlayLayer.appendChild(btn);
    overlayLabels.push({ btn, center: stair.center });
  });
}

function openZoneActionModal(floorNum, zone) {
  const { box, close } = createModal(`[${formatFloorName(floorNum)}] ${zone.name}`);

  const assignedTeachers = teachers.filter(t => zone.teachers.includes(t.id));
  const infoBox = el("div", {
    background: "#f8fafc", padding: "10px", borderRadius: "6px",
    border: "1px solid #e2e8f0", fontSize: "13px", lineHeight: "1.6"
  });
  if (assignedTeachers.length > 0) {
    infoBox.innerHTML = `<strong>담당/소속 선생님:</strong><br>${assignedTeachers.map(t => `${t.name} (${t.org})`).join(", ")}`;
  } else {
    infoBox.textContent = "등록된 담당 선생님이 없습니다.";
  }

  const btnRow = el("div", { display: "flex", gap: "8px" });
  const setStartBtn = el("button", {
    flex: "1", padding: "9px", background: "#16a34a", color: "#fff",
    border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold"
  }, "🚩 현재 위치로 설정");
  setStartBtn.onclick = () => {
    state.navStartZone = { floor: floorNum, zone };
    startSearch.setZoneDisplay(floorNum, zone);
    state.navPath = [];
    render();
    close();
  };

  const setEndBtn = el("button", {
    flex: "1", padding: "9px", background: "#dc2626", color: "#fff",
    border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold"
  }, "🏁 도착 위치로 설정");
  setEndBtn.onclick = () => {
    state.navEndZone = { floor: floorNum, zone };
    endSearch.setZoneDisplay(floorNum, zone);
    state.navPath = [];
    render();
    close();
  };

  btnRow.append(setStartBtn, setEndBtn);
  box.append(infoBox, btnRow);
}

// ============================================================================
// 5. 선생님 이름 검색 및 사무실 확인 모달
// ============================================================================
function openTeacherSearchModal() {
  const { box, close } = createModal("👨‍🏫 선생님 검색 및 사무실 위치 확인");

  const searchInput = el("input", {
    padding: "10px 12px", width: "100%", boxSizing: "border-box",
    border: "2px solid #10b981", borderRadius: "6px", fontSize: "14px", outline: "none"
  });
  searchInput.placeholder = "선생님 성함을 입력하세요 (예: 이성일, 김중일, Eric...)";

  const resultList = el("div", {
    display: "flex", flexDirection: "column", gap: "8px", maxHeight: "420px", overflowY: "auto"
  });

  const allZones = getAllZones();

  function renderTeacherResults() {
    resultList.innerHTML = "";
    const kw = searchInput.value.trim().toLowerCase();
    const matched = kw
      ? teachers.filter(t => t.name.toLowerCase().includes(kw) || t.org.toLowerCase().includes(kw))
      : teachers;

    if (matched.length === 0) {
      resultList.appendChild(el("p", { fontSize: "13px", color: "#64748b", textAlign: "center", padding: "16px" }, "검색된 선생님이 없습니다."));
      return;
    }

    matched.forEach(t => {
      const card = el("div", {
        border: "1px solid #cbd5e1", background: "#f8fafc", padding: "10px 12px",
        borderRadius: "8px", display: "flex", flexDirection: "column", gap: "6px"
      });

      const titleRow = el("div", { display: "flex", justifyContent: "space-between", alignItems: "center" });
      titleRow.append(
        el("strong", { fontSize: "15px", color: "#0f172a" }, t.name),
        el("span", { fontSize: "12px", color: "#475569", background: "#e2e8f0", padding: "2px 8px", borderRadius: "4px" }, t.org)
      );
      card.appendChild(titleRow);

      const relatedZones = allZones.filter(z => z.zone.teachers.includes(t.id) || z.zone.id === t.officeZoneId);

      if (relatedZones.length === 0) {
        card.appendChild(el("div", { fontSize: "12px", color: "#64748b" }, "배정된 사무실/호실 정보가 없습니다."));
      } else {
        relatedZones.forEach(rz => {
          const isPrimary = rz.zone.id === t.officeZoneId;
          const roomRow = el("div", {
            display: "flex", justifyContent: "space-between", alignItems: "center",
            background: "#fff", padding: "6px 8px", borderRadius: "6px", border: "1px solid #e2e8f0", gap: "6px"
          });

          const roomLabel = el("span", { fontSize: "13px", fontWeight: isPrimary ? "bold" : "normal" },
            `${isPrimary ? "🏢 [사무실] " : "📍 "}${formatFloorName(rz.floor)} ${rz.name}`
          );

          const actions = el("div", { display: "flex", gap: "4px" });

          const viewBtn = el("button", {
            padding: "4px 7px", background: "#eff6ff", color: "#1d4ed8",
            border: "1px solid #93c5fd", borderRadius: "4px", cursor: "pointer", fontSize: "11px"
          }, "위치 보기");
          viewBtn.onclick = () => {
            switchFloor(rz.floor, true, rz.zone.center);
            close();
          };

          const goEndBtn = el("button", {
            padding: "4px 7px", background: "#fef2f2", color: "#dc2626",
            border: "1px solid #fca5a5", borderRadius: "4px", cursor: "pointer", fontSize: "11px", fontWeight: "bold"
          }, "도착지 설정");
          goEndBtn.onclick = () => {
            state.navEndZone = { floor: rz.floor, zone: rz.zone };
            endSearch.setZoneDisplay(rz.floor, rz.zone);
            state.navPath = [];
            switchFloor(rz.floor, true, rz.zone.center);
            close();
          };

          actions.append(viewBtn, goEndBtn);
          roomRow.append(roomLabel, actions);
          card.appendChild(roomRow);
        });
      }

      resultList.appendChild(card);
    });
  }

  searchInput.oninput = renderTeacherResults;
  renderTeacherResults();
  box.append(searchInput, resultList);
  setTimeout(() => searchInput.focus(), 20);
}

// ============================================================================
// 6. 다층 A* 길찾기 실행
// ============================================================================
function getWalkableCell(floorNum, zone) {
  const f = floors[floorNum];
  if (!f || !zone) return null;
  const cx = Math.floor(zone.center.x);
  const cy = Math.floor(zone.center.y);
  if (f.grid[cy * MAP_SIZE + cx] !== CELL_WALL) {
    return { floor: floorNum, x: cx, y: cy };
  }
  if (zone.cells && zone.cells.length > 0) {
    const idx = zone.cells[0];
    return { floor: floorNum, x: idx % MAP_SIZE, y: Math.floor(idx / MAP_SIZE) };
  }
  return null;
}

function runPathfinding() {
  if (!state.navStartZone || !state.navEndZone) {
    alert("상단 검색창에서 '현재 위치'와 '도착 위치'를 모두 선택해주세요.");
    return;
  }

  const startNode = getWalkableCell(state.navStartZone.floor, state.navStartZone.zone);
  const endNode = getWalkableCell(state.navEndZone.floor, state.navEndZone.zone);
  if (!startNode || !endNode) return;

  const startKey = `${startNode.floor},${startNode.x},${startNode.y}`;
  const endKey = `${endNode.floor},${endNode.x},${endNode.y}`;

  const openSet = [{ ...startNode, g: 0, f: 0 }];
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
      updateRouteStatusBar();
      switchFloor(startNode.floor, true, startNode);
      return;
    }

    const floorData = floors[curr.floor];
    if (!floorData) continue;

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
      if (stair && stair.targetFloor !== null && stair.targetStairId) {
        const targetStair = floors[stair.targetFloor]?.stairs.find(s => s.id === stair.targetStairId);
        if (targetStair && targetStair.cells.length > 0) {
          const tIdx = targetStair.cells[0];
          neighbors.push({
            floor: stair.targetFloor,
            x: tIdx % MAP_SIZE,
            y: Math.floor(tIdx / MAP_SIZE),
            cost: 5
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
        const h = Math.abs(next.x - endNode.x) + Math.abs(next.y - endNode.y) + Math.abs(next.floor - endNode.floor) * 20;
        openSet.push({ floor: next.floor, x: next.x, y: next.y, g: tentativeG, f: tentativeG + h });
      }
    }
  }

  alert("도착 위치까지 연결된 경로를 찾지 못했습니다.");
}

function updateRouteStatusBar() {
  routeStatusBar.innerHTML = "";
  if (state.navPath.length === 0) {
    routeStatusBar.style.display = "none";
    return;
  }

  const usedFloors = [...new Set(state.navPath.map(p => p.floor))];
  const summary = el("span", { color: "#e2e8f0" },
    `✅ 경로 안내 (${state.navPath.length}칸) : ${formatFloorName(state.navStartZone.floor)} ${state.navStartZone.zone.name} → ${formatFloorName(state.navEndZone.floor)} ${state.navEndZone.zone.name}`
  );
  routeStatusBar.appendChild(summary);

  usedFloors.forEach(fNum => {
    const fBtn = el("button", {
      padding: "3px 8px", background: "#3b82f6", color: "#fff",
      border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "12px"
    }, `${formatFloorName(fNum)} 경로 보기`);
    fBtn.onclick = () => {
      const firstPt = state.navPath.find(p => p.floor === fNum);
      switchFloor(fNum, true, firstPt);
    };
    routeStatusBar.appendChild(fBtn);
  });

  routeStatusBar.style.display = "flex";
}

// ============================================================================
// 7. 뷰포트 슬롯 풀(Pool) 순환 렌더링 & 지도 이동/줌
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
      tilePool.push({ mapX: baseCol + c, mapY: baseRow + r });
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

function render() {
  if (tilePool.length === 0) rebuildTilePool();
  updateTilePoolWrapping();

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const floorData = floors[state.currentFloor];
  if (!floorData) return;
  const z = state.zoom;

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

  if (z >= 7) {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx.lineWidth = 1;
    for (let i = 0; i < tilePool.length; i++) {
      const tile = tilePool[i];
      if (tile.mapX < 0 || tile.mapX >= MAP_SIZE || tile.mapY < 0 || tile.mapY >= MAP_SIZE) continue;
      ctx.strokeRect(tile.mapX * z - state.camX, tile.mapY * z - state.camY, z, z);
    }
  }

  if (state.navPath.length > 0) {
    ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
    for (let i = 0; i < state.navPath.length; i++) {
      const p = state.navPath[i];
      if (p.floor === state.currentFloor &&
          p.x >= baseCol && p.x < baseCol + poolCols &&
          p.y >= baseRow && p.y < baseRow + poolRows) {
        ctx.fillRect(p.x * z - state.camX, p.y * z - state.camY, z, z);
      }
    }
  }

  if (state.navStartZone && state.navStartZone.floor === state.currentFloor) {
    ctx.fillStyle = "rgba(22, 163, 74, 0.45)";
    state.navStartZone.zone.cells.forEach(idx => {
      const cx = idx % MAP_SIZE, cy = Math.floor(idx / MAP_SIZE);
      ctx.fillRect(cx * z - state.camX, cy * z - state.camY, z, z);
    });
  }

  if (state.navEndZone && state.navEndZone.floor === state.currentFloor) {
    ctx.fillStyle = "rgba(220, 38, 38, 0.45)";
    state.navEndZone.zone.cells.forEach(idx => {
      const cx = idx % MAP_SIZE, cy = Math.floor(idx / MAP_SIZE);
      ctx.fillRect(cx * z - state.camX, cy * z - state.camY, z, z);
    });
  }

  overlayLabels.forEach(item => {
    const sx = item.center.x * z - state.camX;
    const sy = item.center.y * z - state.camY;
    item.btn.style.left = `${sx}px`;
    item.btn.style.top = `${sy}px`;
    item.btn.style.display = (sx < -120 || sy < -120 || sx > canvas.width + 120 || sy > canvas.height + 120) ? "none" : "block";
  });
}

canvas.addEventListener("mousedown", e => {
  if (e.button === 0 || e.button === 1) {
    e.preventDefault();
    state.isPanning = true;
    state.lastMouse = { x: e.clientX, y: e.clientY };
    canvas.style.cursor = "grabbing";
  }
});

window.addEventListener("mousemove", e => {
  if (!state.isPanning) return;
  const dx = e.clientX - state.lastMouse.x;
  const dy = e.clientY - state.lastMouse.y;
  state.camX -= dx;
  state.camY -= dy;
  state.lastMouse = { x: e.clientX, y: e.clientY };
  render();
});

window.addEventListener("mouseup", () => {
  if (state.isPanning) {
    state.isPanning = false;
    canvas.style.cursor = "grab";
  }
});

canvas.addEventListener("wheel", e => {
  e.preventDefault();
  const prevZoom = state.zoom;
  state.zoom = Math.max(3, Math.min(36, state.zoom + (e.deltaY < 0 ? 2 : -2)));
  state.camX = (e.clientX + state.camX) * (state.zoom / prevZoom) - e.clientX;
  state.camY = (e.clientY + state.camY) * (state.zoom / prevZoom) - e.clientY;
  rebuildTilePool();
  render();
}, { passive: false });

// ============================================================================
// 8. 공통 모달 & 맵 데이터 로드(importMapData)
// ============================================================================
function createModal(title) {
  const backdrop = el("div", {
    position: "fixed", inset: "0", background: "rgba(0,0,0,0.55)",
    display: "flex", justifyContent: "center", alignItems: "center", zIndex: "200"
  });
  const box = el("div", {
    background: "#fff", padding: "20px", borderRadius: "10px", width: "460px",
    maxWidth: "92vw", maxHeight: "85vh", overflowY: "auto",
    display: "flex", flexDirection: "column", gap: "12px"
  });
  const header = el("div", { display: "flex", justifyContent: "space-between", alignItems: "center" });
  const h3 = el("h3", { margin: "0", fontSize: "16px", color: "#0f172a" }, title);
  const closeBtn = el("button", {
    padding: "4px 9px", cursor: "pointer", border: "none",
    background: "#e2e8f0", borderRadius: "4px", fontWeight: "bold"
  }, "✕");
  closeBtn.onclick = () => backdrop.remove();
  backdrop.onclick = e => { if (e.target === backdrop) backdrop.remove(); };
  header.append(h3, closeBtn);
  box.appendChild(header);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  return { box, close: () => backdrop.remove() };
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
      stairs: fObj.stairs || []
    };
  });

  if (savedData.teachers) {
    teachers = savedData.teachers.filter(t => t.name && t.name !== "명단 확인 실패");
  }

  state.currentFloor = floors[1] ? 1 : (Number(Object.keys(floors)[0]) || 1);
  updateFloorSelect();
  rebuildOverlayLabels();
}

// ============================================================================
// 9. 초기 실행 (1층 본관 중앙으로 시점 정렬)
// ============================================================================
if (typeof SAVED_MAP_DATA !== "undefined") {
  importMapData(SAVED_MAP_DATA);
}
resize();
state.camX = 235 * state.zoom - canvas.width / 2;
state.camY = 145 * state.zoom - canvas.height / 2;
render();
