// ============================================================================
// 충남삼성고등학교 지하1층(0) ~ 5층 통합 맵 데이터 및 전 층 선생님·교실 매핑 (mapData.js)
// - 1층 N동 피난대피도 실측 기반 근간 전면 재설계 (보이드, 복도, 4+4실 배열, 측면계단, 사선 중앙계단)
// ============================================================================
const SAVED_MAP_DATA = (function () {
  const SIZE = 500;
  const EMPTY = 0, WALL = 1, ZONE = 2, STAIR = 3;

  function makeGrid() {
    return new Uint8Array(SIZE * SIZE);
  }

  function fillRect(grid, x, y, w, h, val, borderWall = false) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const gx = x + dx, gy = y + dy;
        if (gx < 0 || gx >= SIZE || gy < 0 || gy >= SIZE) continue;
        const isEdge = dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1;
        grid[gy * SIZE + gx] = (borderWall && isEdge) ? WALL : val;
      }
    }
  }

  function strokeRect(grid, x, y, w, h) {
    for (let dx = 0; dx < w; dx++) {
      if (x + dx >= 0 && x + dx < SIZE) {
        if (y >= 0 && y < SIZE) grid[y * SIZE + (x + dx)] = WALL;
        if (y + h - 1 >= 0 && y + h - 1 < SIZE) grid[(y + h - 1) * SIZE + (x + dx)] = WALL;
      }
    }
    for (let dy = 0; dy < h; dy++) {
      if (y + dy >= 0 && y + dy < SIZE) {
        if (x >= 0 && x < SIZE) grid[(y + dy) * SIZE + x] = WALL;
        if (x + w - 1 >= 0 && x + w - 1 < SIZE) grid[(y + dy) * SIZE + (x + w - 1)] = WALL;
      }
    }
  }

  function floorLabel(fNum) {
    return fNum === 0 ? "지하1층" : `${fNum}층`;
  }

  function addRoom(floorObj, idPrefix, name, x, y, w, h, doorSide = "bottom") {
    const g = floorObj.grid;
    fillRect(g, x, y, w, h, ZONE, true);

    const mx = Math.floor(x + w / 2);
    const my = Math.floor(y + h / 2);
    if (doorSide === "top") {
      g[y * SIZE + mx] = EMPTY; g[y * SIZE + (mx - 1)] = EMPTY;
    } else if (doorSide === "bottom") {
      g[(y + h - 1) * SIZE + mx] = EMPTY; g[(y + h - 1) * SIZE + (mx - 1)] = EMPTY;
    } else if (doorSide === "left") {
      g[my * SIZE + x] = EMPTY; g[(my - 1) * SIZE + x] = EMPTY;
    } else if (doorSide === "right") {
      g[my * SIZE + (x + w - 1)] = EMPTY; g[(my - 1) * SIZE + (x + w - 1)] = EMPTY;
    }

    const cells = [];
    let sx = 0, sy = 0;
    for (let dy = 1; dy < h - 1; dy++) {
      for (let dx = 1; dx < w - 1; dx++) {
        const idx = (y + dy) * SIZE + (x + dx);
        cells.push(idx);
        sx += (x + dx);
        sy += (y + dy);
      }
    }
    floorObj.zones.push({
      id: `${idPrefix}_f${floorObj.floor}`,
      name,
      teachers: [],
      center: { x: sx / cells.length + 0.5, y: sy / cells.length + 0.5 },
      cells
    });
  }

  function addStair(floorObj, code, name, x, y, w, h) {
    const g = floorObj.grid;
    fillRect(g, x, y, w, h, STAIR, false);
    const cells = [];
    let sx = 0, sy = 0;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const idx = (y + dy) * SIZE + (x + dx);
        cells.push(idx);
        sx += (x + dx);
        sy += (y + dy);
      }
    }
    floorObj.stairs.push({
      id: `stair_${code}_f${floorObj.floor}`,
      name: `${floorLabel(floorObj.floor)} ${name}`,
      targetFloor: null,
      targetStairId: null,
      center: { x: sx / cells.length + 0.5, y: sy / cells.length + 0.5 },
      cells
    });
  }

  function encodeRLE(arr) {
    let res = "";
    let count = 1;
    for (let i = 1; i <= arr.length; i++) {
      if (i < arr.length && arr[i] === arr[i - 1]) count++;
      else {
        res += `${count}x${arr[i - 1]},`;
        count = 1;
      }
    }
    return res.slice(0, -1);
  }

  // N동 중앙계단(N_MID): 1층→5층으로 올라갈수록 시작·끝이 연쇄적으로 이어지는 사선 Y좌표
  const N_MID_STAIR_Y = {
    0: { y: 184, h: 12 }, // 지하1층
    1: { y: 172, h: 22 }, // 1층: Y=172~194 (하단 행정실 왼쪽에서 시작)
    2: { y: 152, h: 20 }, // 2층: Y=152~172 (1층 끝 Y=172와 맞물려 연쇄 이동)
    3: { y: 132, h: 20 }, // 3층: Y=132~152 (2층 끝 Y=152와 맞물려 연쇄 이동)
    4: { y: 112, h: 20 }, // 4층: Y=112~132 (3층 끝 Y=132와 맞물려 연쇄 이동)
    5: { y: 92,  h: 20 }  // 5층: Y=92~112  (4층 끝 Y=112와 맞물려 연쇄 이동)
  };

  // ==========================================================================
  // 0층 (지하 1층)
  // ==========================================================================
  const floor0 = {
    floor: 0,
    grid: makeGrid(),
    zones: [],
    stairs: [],
    images: []
  };
  const g0 = floor0.grid;
  strokeRect(g0, 92, 52, 273, 170);

  addRoom(floor0, "nb04", "NB04 (창의공학실)", 225, 114, 18, 16, "bottom");
  addRoom(floor0, "nb03", "NB03 (융합기술실)", 244, 114, 18, 16, "bottom");
  addRoom(floor0, "nb05", "NB05 (공작기계실습실)", 225, 131, 18, 16, "left");
  addRoom(floor0, "nb02", "NB02 (가정실습실)", 244, 131, 18, 28, "right");
  addRoom(floor0, "nb01", "NB01 (FAB LAB)", 225, 152, 18, 16, "bottom");

  addRoom(floor0, "cb_gym", "지하 다목적체육실", 112, 170, 22, 26, "right");
  addRoom(floor0, "cb_gal", "CNSA Gallery", 112, 198, 28, 22, "top");
  addRoom(floor0, "cb03", "CB03~06 동아리실", 142, 198, 36, 22, "top");
  addRoom(floor0, "cb07", "CB07~09 동아리실", 179, 198, 24, 22, "top");
  addRoom(floor0, "cb10", "CB10~12 동아리실", 179, 174, 24, 22, "left");

  addRoom(floor0, "park_a", "주차A존 (지하주차장)", 142, 85, 76, 75, "bottom");
  addRoom(floor0, "park_b", "주차B존 (지하주차장)", 272, 85, 82, 82, "bottom");
  addRoom(floor0, "b_elec", "B21 전기실 / 비상발전기실", 142, 54, 42, 24, "bottom");
  addRoom(floor0, "b_mech", "B18~B20 기계실/펌프실", 185, 54, 42, 24, "bottom");
  addRoom(floor0, "b_ahu", "B12 공조실", 268, 54, 34, 24, "bottom");
  addRoom(floor0, "b_fac", "B01~B06 시설기계·방재실", 215, 185, 78, 35, "top");

  addStair(floor0, "N_SIDE", "N동 측면계단", 216, 154, 8, 14);
  addStair(floor0, "N_MID", "N동 중앙계단", 235, N_MID_STAIR_Y[0].y, 8, N_MID_STAIR_Y[0].h);
  addStair(floor0, "C_WEST", "C동 서측계단", 125, 162, 8, 7);
  addStair(floor0, "S_EAST", "서측 비상계단", 356, 114, 7, 10);
  addStair(floor0, "A_EAST", "남서측 비상계단", 356, 176, 7, 10);

  // ==========================================================================
  // 1층 : 1층 피난대피도 실측 기반 N동 근간 전면 재설계
  // ==========================================================================
  const floor1 = {
    floor: 1,
    grid: makeGrid(),
    zones: [],
    stairs: [],
    images: []
  };
  const g1 = floor1.grid;

  // 1) 북측 독립 블록: 다산홀 구역 (Y=38~65, N동 본관과 분리)
  strokeRect(g1, 215, 38, 62, 27);
  addStair(floor1, "N_DASAN_STAIR", "다산홀 계단", 216, 39, 6, 8);
  addRoom(floor1, "n1_ev", "다산홀 EV(3대)", 216, 48, 6, 16, "right");
  addRoom(floor1, "n1_dasan", "다산홀", 224, 39, 27, 25, "bottom");
  addRoom(floor1, "n1_prep", "다산홀 준비실", 252, 39, 12, 25, "bottom");
  addRoom(floor1, "n1_dasan_wc", "다산홀 화장실", 265, 45, 11, 19, "left");

  // 2) N동 본관 외벽 (X=215~263, Y=70~205)
  strokeRect(g1, 215, 70, 48, 135);
  // N동 북측 주출입구(Y=70) 및 남측 출입구(Y=204) 개방
  g1[70 * SIZE + 231] = EMPTY; g1[70 * SIZE + 232] = EMPTY;
  g1[70 * SIZE + 244] = EMPTY; g1[70 * SIZE + 245] = EMPTY;
  g1[204 * SIZE + 231] = EMPTY; g1[204 * SIZE + 232] = EMPTY;
  g1[204 * SIZE + 244] = EMPTY; g1[204 * SIZE + 245] = EMPTY;

  // N동 중앙 보이드(X표시 공간 2개: Y=96~110, Y=126~140) — 양옆 복도는 통행 가능(EMPTY)
  fillRect(g1, 234, 96, 10, 14, WALL);
  fillRect(g1, 234, 126, 10, 14, WALL);

  // N동 왼쪽 열(동측 외벽, 위→아래): N105 학교운영위원회실 -> 소통카페 -> 당직실 -> 창고 -> 측면 EV·계단
  addRoom(floor1, "n105", "N105 학교운영위원회실", 216, 74, 14, 20, "right");
  addRoom(floor1, "n1_cafe", "소통카페", 216, 98, 14, 18, "right");
  // (Y=116~121: 왼쪽 외부 비상구 통로)
  g1[118 * SIZE + 215] = EMPTY; g1[119 * SIZE + 215] = EMPTY;
  addRoom(floor1, "n1_guard", "당직실", 216, 122, 14, 15, "right");
  addRoom(floor1, "n1_store", "1층 N동 창고", 216, 138, 14, 14, "right");
  addRoom(floor1, "n1_side_ev", "1층 N동 측면 EV", 216, 153, 8, 7, "right");
  addStair(floor1, "N_SIDE", "N동 측면계단", 216, 161, 8, 14);

  // N동 오른쪽 열(서측 외벽, 위→아래): N104 입학홍보부 -> (S동 통로) -> N103 법인실 -> N102 이사장실 -> (A동 통로·화장실) -> N101 행정실
  addRoom(floor1, "n104", "N104 입학홍보부", 248, 74, 14, 22, "left");
  // (Y=97~107: S동 연결 복도 구간)
  addRoom(floor1, "n103", "N103 법인실", 248, 108, 14, 20, "left");
  addRoom(floor1, "n102", "N102 이사장실", 248, 129, 14, 18, "left");
  // (Y=148~155: A동 연결 복도 구간)
  addRoom(floor1, "n1_r_wc", "1층 N동 화장실(남/여)", 248, 156, 14, 14, "left");
  addRoom(floor1, "n101", "N101 행정실", 248, 172, 14, 26, "left");

  // N동 중앙계단 (1층 시작부: 행정실 왼쪽 N동 X좌표 정중앙 X=235~242, Y=172~194)
  addStair(floor1, "N_MID", "N동 중앙계단", 235, N_MID_STAIR_Y[1].y, 8, N_MID_STAIR_Y[1].h);

  // 3) S동 1층 (N104와 N103 사이 복도 높이에 연결)
  strokeRect(g1, 263, 98, 97, 38);
  for (let y = 113; y <= 120; y++) g1[y * SIZE + 263] = EMPTY;
  addRoom(floor1, "s1_wc", "1층 S동 화장실", 265, 99, 14, 13, "bottom");
  addRoom(floor1, "s108", "S108 실험실", 284, 99, 20, 13, "bottom");
  addRoom(floor1, "s106", "첨단과학연구실", 305, 99, 28, 13, "bottom");
  addRoom(floor1, "s105", "S105 강의실", 338, 99, 15, 13, "bottom");
  addStair(floor1, "S_EAST", "S동 동측계단", 354, 99, 5, 13);

  addRoom(floor1, "s101", "S101 화학실험실", 276, 120, 22, 15, "top");
  addRoom(floor1, "s102", "S102 실험준비실", 299, 120, 12, 15, "top");
  addRoom(floor1, "s103", "S103 생물실험실", 312, 120, 24, 15, "top");
  addRoom(floor1, "s104", "S104 프로젝트실험실", 337, 120, 22, 15, "top");

  // 4) A동 1층 (N102와 N101 사이 복도 높이에 연결)
  strokeRect(g1, 263, 150, 97, 38);
  for (let y = 165; y <= 172; y++) g1[y * SIZE + 263] = EMPTY;
  addRoom(floor1, "a1_wc", "1층 A동 화장실", 265, 151, 14, 13, "bottom");
  addRoom(floor1, "a107", "A107 창의융합실", 284, 151, 36, 13, "bottom");
  addRoom(floor1, "a106", "A106 강의실", 335, 151, 18, 13, "bottom");
  addStair(floor1, "A_EAST", "A동 동측계단", 354, 151, 5, 13);

  addRoom(floor1, "a101", "A101 강의실", 276, 172, 18, 15, "top");
  addRoom(floor1, "a102", "A102 강의실", 295, 172, 14, 15, "top");
  addRoom(floor1, "a103", "A103 강의실", 310, 172, 18, 15, "top");
  addRoom(floor1, "a104", "A104 강의실", 329, 172, 14, 15, "top");
  addRoom(floor1, "a105", "A105 강의실", 344, 172, 15, 15, "top");

  // 5) C동 1층 (갤럭시홀 구역, X=72~215, Y=162~216)
  strokeRect(g1, 72, 162, 143, 54);
  for (let y = 186; y <= 192; y++) g1[y * SIZE + 215] = EMPTY;

  addRoom(floor1, "c1_stage", "갤럭시홀 무대상부", 73, 163, 18, 40, "right");
  addRoom(floor1, "c103", "C103 갤럭시홀", 92, 163, 32, 40, "right");
  addRoom(floor1, "c1_studio", "스튜디오", 92, 204, 18, 11, "top");
  addRoom(floor1, "c104", "C104 조정실", 111, 204, 13, 11, "top");

  addStair(floor1, "C_WEST", "C동 서측계단", 126, 169, 8, 12);
  addRoom(floor1, "c1_wc", "1층 C동 화장실", 148, 169, 20, 14, "bottom");
  addRoom(floor1, "c102", "C102 상담실", 174, 169, 18, 14, "bottom");
  addRoom(floor1, "c101", "C101 영상제작실", 193, 169, 21, 14, "bottom");

  addRoom(floor1, "c1_event", "행사준비실", 126, 186, 16, 14, "right");
  addRoom(floor1, "c1_store", "1층 C동 창고", 126, 201, 16, 14, "right");
  addRoom(floor1, "c105", "C105 보건실", 178, 199, 22, 16, "top");

  // 6) 1층 외부 시설 (충무관, 대운동장, 인재관)
  addRoom(floor1, "gym", "충무관 (체육관)", 215, 225, 60, 62, "top");
  addRoom(floor1, "field", "대운동장 (트랙/구기장)", 108, 250, 84, 160, "top");
  addRoom(floor1, "dorm", "인재관 (기숙사)", 98, 75, 86, 82, "bottom");

  // ==========================================================================
  // 2층, 3층, 4층 생성 함수
  // - N동 중앙계단(N_MID): 층마다 Y좌표가 한 구간씩 올라가며 사선 연쇄 배치
  // - N동 측면계단(N_SIDE): N동 왼쪽 측면(X=216~223, Y=161~175)에 수직 정렬
  // ==========================================================================
  function buildUpperMainFloor(floorNum) {
    const f = {
      floor: floorNum,
      grid: makeGrid(),
      zones: [],
      stairs: [],
      images: []
    };
    const g = f.grid;
    const p = String(floorNum);

    strokeRect(g, 215, 70, 48, 135);
    strokeRect(g, 215, 52, 48, 19);
    g[70 * SIZE + 238] = EMPTY; g[70 * SIZE + 239] = EMPTY;

    addRoom(f, "n_south", `${floorNum}층 다산관(남쪽홀)`, 216, 53, 46, 17, "bottom");

    const nNames = {
      2: ["N206 강의실", "N205 교육과정센터", "N204 교무실", "N203 세미나실", "N202 진로연구부", "N201 두리실(상담실)"],
      3: ["N306 해외진학상담실", "N305 교무운영부·교감실", "N304 빈 강의실", "N303 학사지원팀", "N302 연구실", "N301 연구실"],
      4: ["N406 강의실", "N405 교무실", "N404 강의실", "N403 세미나실", "N402 연구실", "N401 상담실"]
    }[floorNum];

    addRoom(f, `n${p}06`, nNames[0], 248, 72, 14, 16, "left");
    addRoom(f, `n${p}05`, nNames[1], 248, 90, 14, 18, "left");
    addRoom(f, `n${p}04`, nNames[2], 248, 110, 14, 22, "left");
    addRoom(f, `n${p}03`, nNames[3], 248, 144, 14, 15, "left");
    addRoom(f, `n${p}02`, nNames[4], 248, 160, 14, 15, "left");
    addRoom(f, `n${p}01`, nNames[5], 248, 176, 14, 18, "left");

    // N동 왼쪽 열(동측) + N동 측면계단(1층 측면계단과 수직 정렬)
    addRoom(f, "n_l1", `${floorNum}층 N동 창고`, 216, 72, 14, 14, "right");
    addRoom(f, "n_l2", `${floorNum}층 N동 화장실(북)`, 216, 87, 14, 14, "right");
    addRoom(f, "n_l3", `${floorNum}층 홈베이스(북)`, 216, 102, 14, 20, "right");
    addRoom(f, "n_l4", `${floorNum}층 N동 화장실(남)`, 216, 123, 14, 15, "right");
    addRoom(f, "n_l5", `${floorNum}층 홈베이스(남)`, 216, 139, 14, 20, "right");
    addStair(f, "N_SIDE", "N동 측면계단", 216, 161, 8, 14);
    addRoom(f, "n_l6", `${floorNum}층 N동 회의실`, 216, 177, 14, 25, "right");

    // N동 중앙계단 (사선 연쇄 이동)
    const midSt = N_MID_STAIR_Y[floorNum];
    addStair(f, "N_MID", "N동 중앙계단", 235, midSt.y, 8, midSt.h);

    // S동
    strokeRect(g, 263, 110, 97, 38);
    for (let y = 125; y <= 132; y++) g[y * SIZE + 263] = EMPTY;

    if (floorNum === 2) {
      addRoom(f, "s201", "S201 물리실험실", 276, 132, 22, 15, "top");
      addRoom(f, "s202", "S202 실험준비실", 299, 132, 12, 15, "top");
      addRoom(f, "s203", "S203 IT공학실", 312, 132, 24, 15, "top");
      addRoom(f, "s204", "S204 화학·생명실험실", 337, 132, 22, 15, "top");
      addRoom(f, "s2_wc", "2층 S동 화장실", 265, 111, 14, 13, "bottom");
      addRoom(f, "s206", "S206 강의실", 284, 111, 20, 13, "bottom");
      addRoom(f, "s207", "S207 (S200) 강의실", 305, 111, 28, 13, "bottom");
      addRoom(f, "s205", "S205 강의실", 338, 111, 15, 13, "bottom");
    } else if (floorNum === 3) {
      addRoom(f, "s301", "S301 강의실", 276, 132, 14, 15, "top");
      addRoom(f, "s302", "S302 강의실", 291, 132, 14, 15, "top");
      addRoom(f, "s303", "S303 교육과정부", 306, 132, 14, 15, "top");
      addRoom(f, "s304", "S304·S305 진로진학부", 321, 132, 18, 15, "top");
      addRoom(f, "s306", "S306 강의실", 340, 132, 10, 15, "top");
      addRoom(f, "s307", "S307 빈 강의실", 351, 132, 8, 15, "top");
      addRoom(f, "s3_wc", "3층 S동 화장실", 265, 111, 14, 13, "bottom");
      addRoom(f, "s310", "S310 강의실", 284, 111, 20, 13, "bottom");
      addRoom(f, "s309", "S309 Tech & Art Lab", 305, 111, 28, 13, "bottom");
      addRoom(f, "s308", "S308 강의실", 338, 111, 15, 13, "bottom");
    } else {
      addRoom(f, "s401", "S401 강의실", 276, 132, 20, 15, "top");
      addRoom(f, "s402", "S402 강의실", 297, 132, 20, 15, "top");
      addRoom(f, "s403", "S403·S405 학과 연구실", 318, 132, 22, 15, "top");
      addRoom(f, "s406", "S406 강의실", 341, 132, 18, 15, "top");
      addRoom(f, "s4_wc", "4층 S동 화장실", 265, 111, 14, 13, "bottom");
      addRoom(f, "s409", "S409 강의실", 284, 111, 20, 13, "bottom");
      addRoom(f, "s408", "S408 강의실", 305, 111, 28, 13, "bottom");
      addRoom(f, "s407", "S407 강의실", 338, 111, 15, 13, "bottom");
    }
    addStair(f, "S_EAST", "S동 동측계단", 354, 111, 5, 13);

    // A동
    strokeRect(g, 263, 175, 97, 38);
    for (let y = 190; y <= 197; y++) g[y * SIZE + 263] = EMPTY;

    const aLabels = {
      2: ["A201 강의실", "A202 강의실", "A203 강의실", "A204 강의실", "A205 강의실", "A207 강의실", "A208 강의실", "A206 강의실"],
      3: ["A301 강의실", "A302 강의실", "A303 국제교육부", "A304 Learning Center", "A305 IB Center", "A307 강의실", "A308 강의실", "A306 강의실"],
      4: ["A401 강의실", "A402 강의실", "A403 강의실", "A404 강의실", "A405 강의실", "A407 프로젝트룸", "A408 강의실", "A406 강의실"]
    }[floorNum];

    addRoom(f, `a${p}01`, aLabels[0], 276, 197, 18, 15, "top");
    addRoom(f, `a${p}02`, aLabels[1], 295, 197, 14, 15, "top");
    addRoom(f, `a${p}03`, aLabels[2], 310, 197, 18, 15, "top");
    addRoom(f, `a${p}04`, aLabels[3], 329, 197, 14, 15, "top");
    addRoom(f, `a${p}05`, aLabels[4], 344, 197, 15, 15, "top");

    addRoom(f, `a${p}_wc`, `${floorNum}층 A동 화장실`, 265, 176, 14, 13, "bottom");
    addRoom(f, `a${p}07`, aLabels[5], 284, 176, 20, 13, "bottom");
    addRoom(f, `a${p}08`, aLabels[6], 305, 176, 28, 13, "bottom");
    addRoom(f, `a${p}06`, aLabels[7], 338, 176, 15, 13, "bottom");

    addStair(f, "A_EAST", "A동 동측계단", 354, 176, 5, 13);

    // C동
    strokeRect(g, 95, 168, 120, 47);
    for (let y = 186; y <= 192; y++) g[y * SIZE + 215] = EMPTY;

    const cLabels = {
      2: ["C201 3학년어학부교무실", "C202 강의실", "C203 강의실", "C204 강의실", "C205 강의실", "C206 강의실", "C207 강의실", "C208 3학년문과반교무실", "C209 강의실"],
      3: ["C301·C302 2학년부", "C302 강의실", "C303~C305 Study Hall II", "C304 Study Hall", "C305 Study Hall", "C306 강의실", "C307 강의실", "C308 2학년부 상담실", "C309 강의실"],
      4: ["C401 1학년부교무실", "C402 강의실", "C403 강의실", "C404 강의실", "C405 강의실", "C406 강의실", "C407 강의실", "C408 강의실", "C409 강의실"]
    }[floorNum];

    addRoom(f, `c${p}01`, cLabels[0], 178, 169, 16, 15, "bottom");
    addRoom(f, `c${p}02`, cLabels[1], 161, 169, 16, 15, "bottom");
    addRoom(f, `c${p}_wc`, `${floorNum}층 C동 화장실`, 146, 169, 14, 15, "bottom");
    addRoom(f, `c${p}03`, cLabels[2], 114, 169, 24, 17, "bottom");
    addRoom(f, `c${p}04`, cLabels[3], 96, 169, 17, 28, "right");

    addRoom(f, `c${p}05`, cLabels[4], 108, 198, 28, 16, "top");
    addRoom(f, `c${p}06`, cLabels[5], 137, 198, 16, 16, "top");
    addRoom(f, `c${p}07`, cLabels[6], 154, 198, 14, 16, "top");
    addRoom(f, `c${p}08`, cLabels[7], 169, 198, 18, 16, "top");
    addRoom(f, `c${p}09`, cLabels[8], 188, 198, 16, 16, "top");

    addStair(f, "C_WEST", "C동 서측계단", 114, 161, 8, 7);
    addStair(f, "C_MID", "C동 중앙계단", 139, 169, 6, 12);

    return f;
  }

  const floor2 = buildUpperMainFloor(2);
  const floor3 = buildUpperMainFloor(3);
  const floor4 = buildUpperMainFloor(4);

  // ==========================================================================
  // 5층 : N동 5층 + A·S·C동 4층 옥상
  // ==========================================================================
  const floor5 = {
    floor: 5,
    grid: makeGrid(),
    zones: [],
    stairs: [],
    images: []
  };
  const g5 = floor5.grid;
  strokeRect(g5, 215, 70, 48, 135);

  addRoom(floor5, "n506", "N506 강의실", 248, 72, 14, 16, "left");
  addRoom(floor5, "n507", "N507 교사휴게실(남)", 248, 90, 14, 14, "left");
  addRoom(floor5, "n508", "N508 교사휴게실(여)", 248, 106, 14, 14, "left");
  addRoom(floor5, "n509", "N509 음악연습실", 248, 144, 14, 9, "left");
  addRoom(floor5, "n510", "N510 음악연습실", 248, 154, 14, 9, "left");
  addRoom(floor5, "n511", "N511 음악연습실", 248, 164, 14, 9, "left");
  addRoom(floor5, "n512", "N512 음악연습실", 248, 174, 14, 9, "left");
  addRoom(floor5, "n5_inst", "악기보관실", 248, 184, 14, 7, "left");
  addRoom(floor5, "n513", "N513 음악실", 242, 192, 20, 12, "top");

  addRoom(floor5, "n505", "N505 강의실", 216, 86, 14, 16, "right");
  addRoom(floor5, "n504", "N504 강의실", 216, 104, 14, 16, "right");
  addRoom(floor5, "n5_wc", "5층 N동 화장실", 216, 122, 14, 14, "right");
  addRoom(floor5, "n503", "N503 예체과연구실", 216, 138, 14, 21, "right");
  addStair(floor5, "N_SIDE", "N동 측면계단", 216, 161, 8, 14);
  addRoom(floor5, "n502", "N502 디자인실", 216, 176, 14, 11, "right");
  addRoom(floor5, "n501", "N501 미술실", 216, 188, 22, 16, "top");

  addStair(floor5, "N_MID", "N동 중앙계단", 235, N_MID_STAIR_Y[5].y, 8, N_MID_STAIR_Y[5].h);

  addRoom(floor5, "roof_s", "S동 4층 옥상", 264, 110, 96, 38, "left");
  addRoom(floor5, "roof_a", "A동 4층 옥상", 264, 175, 96, 38, "left");
  addRoom(floor5, "roof_c", "C동 4층 옥상", 95, 168, 119, 47, "right");

  // ==========================================================================
  // 지하1층(0) ~ 5층 계단 자동 층간 연결
  // ==========================================================================
  const allFloors = [floor0, floor1, floor2, floor3, floor4, floor5];
  for (let i = 0; i < allFloors.length; i++) {
    const currF = allFloors[i];
    currF.stairs.forEach(st => {
      const code = st.id.replace(/^stair_/, "").replace(/_f\d+$/, "");
      if (i + 1 < allFloors.length) {
        const upStair = allFloors[i + 1].stairs.find(u => u.id.includes(`stair_${code}_`));
        if (upStair) {
          st.targetFloor = allFloors[i + 1].floor;
          st.targetStairId = upStair.id;
        }
      } else if (i - 1 >= 0) {
        const downStair = allFloors[i - 1].stairs.find(d => d.id.includes(`stair_${code}_`));
        if (downStair) {
          st.targetFloor = allFloors[i - 1].floor;
          st.targetStairId = downStair.id;
        }
      }
    });
  }

  // ==========================================================================
  // 전 층(지하1층 ~ 4층) 교실별 선생님 성함 및 소속 매핑
  // ==========================================================================
  const roomAssignments = [
    // ── 지하 1층 (0층) ──
    { zoneId: "nb01_f0", org: "지하 실습실", names: ["이대석", "김원우"] },
    { zoneId: "nb02_f0", org: "지하 실습실", names: ["박연서", "최승아"] },
    { zoneId: "nb03_f0", org: "지하 실습실", names: ["이대석", "김원우"] },
    { zoneId: "nb04_f0", org: "지하 실습실", names: ["이대석", "김원우"] },

    // ── 1층 ──
    { zoneId: "c105_f1", org: "보건실", names: ["서진이", "권규리"] },
    { zoneId: "n101_f1", org: "행정실", names: ["김재성", "이형빈", "한동탁", "이호빈", "임지영", "최준영", "정현진"] },
    { zoneId: "n103_f1", org: "법인실", names: ["이진수", "김희준", "박민준", "이진아"] },
    { zoneId: "n104_f1", org: "입학홍보부", names: ["박기석", "홍승민", "박희선"] },
    { zoneId: "s101_f1", org: "화학실험실", names: ["김준겸", "도혜진"] },
    { zoneId: "s102_f1", org: "S동 실험준비실", names: ["홍권능", "이수진"] },
    { zoneId: "s103_f1", org: "생물실험실", names: ["신도경", "박준원"] },
    { zoneId: "s104_f1", org: "프로젝트실험실", names: ["강현석", "최승아"] },
    { zoneId: "s105_f1", org: "S동 1층", names: ["강현석", "김태현", "홍권능"] },
    { zoneId: "s106_f1", org: "첨단과학연구실", names: ["이인호", "홍주연"] },
    { zoneId: "s108_f1", org: "S동 1층", names: ["김태현", "박기석", "박준원", "홍권능", "박주현", "이성일"] },
    { zoneId: "a101_f1", org: "A동 1층", names: ["정다은", "최연주", "최혜림"] },
    { zoneId: "a102_f1", org: "A동 1층", names: ["김지민", "최연주", "권일홍", "권용근", "김남수", "최혜림"] },
    { zoneId: "a103_f1", org: "A동 1층", names: ["한재호", "박숙녀"] },
    { zoneId: "a104_f1", org: "A동 1층", names: ["성진희", "박연서"] },
    { zoneId: "a105_f1", org: "A동 1층", names: ["박숙녀", "김지아"] },
    { zoneId: "a106_f1", org: "A동 1층", names: ["권용근", "최혜림", "권일홍", "엄선혜"] },
    { zoneId: "a107_f1", org: "A107 창의융합실", names: ["권용근", "서아진", "김지민", "정연영"] },

    // ── 2층 ──
    { zoneId: "a201_f2", org: "A동 2층", names: ["김도훈", "Eric"] },
    { zoneId: "a202_f2", org: "A동 2층", names: ["강면희", "김혜민", "Eric"] },
    { zoneId: "a208_f2", org: "A동 2층", names: ["맹사랑", "최연주", "구동현", "문성재"] },
    { zoneId: "a203_f2", org: "A동 2층", names: ["권용근", "김지민"] },
    { zoneId: "a204_f2", org: "A동 2층", names: ["강현석", "박성태", "최승아"] },
    { zoneId: "a205_f2", org: "A동 2층", names: ["진요한", "김나현", "김영경"] },
    { zoneId: "a206_f2", org: "A동 2층", names: ["정소희", "정다은", "진요한", "구동현"] },
    { zoneId: "a207_f2", org: "A동 2층", names: ["Chris"] },

    { zoneId: "c201_f2", org: "3학년어학부교무실", names: ["이정석", "김솔", "박숙녀", "김지아", "김준겸", "신도경", "장경준", "윤용철", "최혜림", "김민철", "최민식", "서아진", "김남수", "진요한"] },
    { zoneId: "c207_f2", org: "C동 2층", names: ["박세현", "장경준", "김시경"] },
    { zoneId: "c206_f2", org: "C동 2층", names: ["정소희", "정다은", "장경준", "김준겸"] },
    { zoneId: "c209_f2", org: "C동 2층", names: ["김시경", "장경준", "육종우"] },

    { zoneId: "s201_f2", org: "S동 2층", names: ["박성태", "신수지"] },
    { zoneId: "s202_f2", org: "S동 2층", names: ["김민철", "윤용철"] },
    { zoneId: "s207_f2", org: "S동 2층", names: ["한정민", "양병문", "김민철", "박준원", "이정석", "윤용철"] },
    { zoneId: "s203_f2", org: "S동 2층", names: ["이정석", "윤용철"] },
    { zoneId: "s206_f2", org: "S동 2층", names: ["이근산", "박성태"] },
    { zoneId: "s204_f2", org: "S동 2층", names: ["김동현", "신수지"] },
    { zoneId: "s205_f2", org: "S동 2층", names: ["김민철", "이수진", "한정민", "김진호"] },

    { zoneId: "n201_f2", org: "N동 2층", names: ["김나경", "김상일", "정재은"] },
    { zoneId: "n202_f2", org: "N동 2층", names: ["강현석", "김원우", "이준현", "임채호", "임원하", "박한비"] },
    { zoneId: "n204_f2", org: "N동 2층", names: ["공순택"] },
    { zoneId: "n205_f2", org: "N동 2층", names: ["정소희", "양병문", "김진호", "엄선혜", "이수진", "이성일", "문성재", "성진희", "김건희", "민수정"] },

    // ── 3층 ──
    { zoneId: "c301_f3", org: "2학년부", names: ["한재호", "윤보희", "정다은", "구상효", "맹사랑", "김도훈", "박성태", "김나현", "강명희", "육종우", "양하늘", "전호영", "김동현"] },
    { zoneId: "c306_f3", org: "C동 3층", names: ["정다은", "도혜진", "이근산"] },
    { zoneId: "c307_f3", org: "C동 3층", names: ["김준겸", "김동현", "권용근", "한정민"] },
    { zoneId: "c309_f3", org: "C동 3층", names: ["구동현", "윤인하", "한정민"] },

    { zoneId: "n301_f3", org: "N동 3층", names: ["김지민", "이인호", "김동현"] },
    { zoneId: "n302_f3", org: "N동 3층", names: ["고성민", "김지민"] },
    { zoneId: "n303_f3", org: "학사지원팀", names: ["김신기", "김종규", "이건우", "김지애", "조민경"] },
    { zoneId: "n305_f3", org: "교무운영부·교감실", names: ["임국진", "홍다은", "고재령", "이정호", "이지은", "김영경", "유정인", "홍권능", "강하빈", "서률지", "방주희", "최승아", "박정규"] },
    { zoneId: "n306_f3", org: "해외진학상담실", names: ["김태식"] },

    { zoneId: "s301_f3", org: "S동 3층", names: ["한정민", "이창훈", "박연서"] },
    { zoneId: "s302_f3", org: "S동 3층", names: ["한정민", "최부근", "이상미"] },
    { zoneId: "s303_f3", org: "교육과정부", names: ["손병희", "한정민", "이효정", "홍주연", "김정규", "이근산", "이창훈", "강현수"] },
    { zoneId: "s304_f3", org: "진로진학부", names: ["권일홍", "김지민", "박영국", "이상미", "박준원", "신수지", "조현정"] },
    { zoneId: "s306_f3", org: "S동 3층", names: ["김정규", "구상효"] },
    { zoneId: "s308_f3", org: "S동 3층", names: ["한재호", "최민식"] },
    { zoneId: "s309_f3", org: "Tech & Art Lab", names: ["김원우", "이근산"] },
    { zoneId: "s310_f3", org: "S동 3층", names: ["윤보희"] },

    { zoneId: "a301_f3", org: "A동 3층", names: ["김수빈", "이언지", "배종현", "김영경", "문성재", "이근산"] },
    { zoneId: "a302_f3", org: "A동 3층", names: ["강하빈", "이성일", "김수빈", "황유진", "김영경"] },
    { zoneId: "a303_f3", org: "국제교육부", names: ["최연주", "Eric", "김혜민", "이인호"] },
    { zoneId: "a305_f3", org: "IB Center", names: ["Chris", "권용근", "고성민"] },
    { zoneId: "a306_f3", org: "A동 3층", names: ["한정민", "손병희", "박성태"] },
    { zoneId: "a307_f3", org: "A동 3층", names: ["김수빈", "홍주연", "강명희", "유정인", "Eric"] },
    { zoneId: "a308_f3", org: "A동 3층", names: ["김수빈", "홍주연", "임국진", "임원하", "문성재"] },

    // ── 4층 ──
    { zoneId: "c401_f4", org: "1학년부교무실", names: ["김중일", "정연영", "윤인하", "홍정훈", "배대환", "배종현", "황유진", "김현아", "도혜진", "김수연", "박연서", "이언지"] },
    { zoneId: "c409_f4", org: "C동 4층", names: ["임국진", "김수연", "장경준"] },
    { zoneId: "c407_f4", org: "C동 4층", names: ["김현아", "마키코"] },
    { zoneId: "c406_f4", org: "C동 4층", names: ["이정석", "하수빈"] },

    { zoneId: "s401_f4", org: "S동 4층", names: ["배대환", "이효정", "박연서"] },
    { zoneId: "s402_f4", org: "S동 4층", names: ["이현경", "이상미", "한정민", "김수빈", "박준원"] },
    { zoneId: "s409_f4", org: "S동 4층", names: ["이효정", "신수지"] },
    { zoneId: "s408_f4", org: "S동 4층", names: ["이효정"] },
    { zoneId: "s407_f4", org: "S동 4층", names: ["이효정", "홍주연", "이정호"] },
    { zoneId: "s406_f4", org: "S동 4층", names: ["구상효", "최종민"] },
    { zoneId: "s403_f4", org: "학과 연구실", names: ["김시경", "김수빈", "최종민", "이호정", "최부근", "이현경", "박세현", "구동현", "이설", "박주현", "김태현", "정수빈"] },

    { zoneId: "a401_f4", org: "A동 4층", names: ["홍정훈", "임원하", "김중일", "유정인", "김수빈", "신도경"] },
    { zoneId: "a402_f4", org: "A동 4층", names: ["정연영", "김수빈", "황유진", "유정인", "성진희", "홍주연"] },
    { zoneId: "a403_f4", org: "A동 4층", names: ["정연영", "이언지", "김중일", "이근산", "신도경"] },
    { zoneId: "a404_f4", org: "A동 4층", names: ["강하빈", "이성일", "이언지"] },
    { zoneId: "a405_f4", org: "A동 4층", names: ["이언지", "김혜민", "홍정훈", "이수진"] },
    { zoneId: "a406_f4", org: "A동 4층", names: ["홍다은"] },
    { zoneId: "a407_f4", org: "외국어과 프로젝트룸", names: ["김태식"] },
    { zoneId: "a408_f4", org: "A동 4층", names: ["배종현", "신수지", "정연영", "유정인", "강하빈"] }
  ];

  const subjectHint = {
    "강하빈": "외국어과", "김수빈": "국어과", "김중일": "외국어과", "김태식": "외국어과",
    "김혜민": "외국어과", "배종현": "수학과", "성진희": "사회과", "신도경": "과학기술과",
    "신수지": "과학기술과", "유정인": "외국어과", "이근산": "과학기술과", "이성일": "과학기술과",
    "이수진": "과학기술과", "이언지": "국어과", "임원하": "사회과", "정연영": "국어과",
    "홍다은": "사회과", "홍정훈": "사회과", "홍주연": "과학기술과", "황유진": "수학과",
    "김시경": "국어과", "최종민": "수학과", "이호정": "수학과", "최부근": "영어과",
    "이현경": "영어과", "박세현": "일반사회", "구동현": "일반사회", "이설": "체육과",
    "박주현": "체육과", "김태현": "화학과", "정수빈": "행정실무사",
    "윤인하": "역사과", "배대환": "수학과", "김현아": "일본어과", "도혜진": "화학과",
    "김수연": "역사과", "박연서": "가정과"
  };

  const teacherMap = new Map();
  let tSeq = 1;

  roomAssignments.forEach(item => {
    let targetZone = null;
    for (const fObj of allFloors) {
      const found = fObj.zones.find(z => z.id === item.zoneId);
      if (found) { targetZone = found; break; }
    }

    item.names.forEach(tName => {
      if (!teacherMap.has(tName)) {
        const dept = subjectHint[tName] ? `${subjectHint[tName]} / ${item.org}` : item.org;
        teacherMap.set(tName, {
          id: `t_${tSeq++}`,
          name: tName,
          org: dept,
          officeZoneId: targetZone ? targetZone.id : null
        });
      }
      const tObj = teacherMap.get(tName);
      if (targetZone && !targetZone.teachers.includes(tObj.id)) {
        targetZone.teachers.push(tObj.id);
      }
    });
  });

  const result = {
    teachers: Array.from(teacherMap.values()),
    floors: {}
  };

  allFloors.forEach(fObj => {
    result.floors[fObj.floor] = {
      rleGrid: encodeRLE(fObj.grid),
      zones: fObj.zones,
      stairs: fObj.stairs,
      images: []
    };
  });

  return result;
})();
