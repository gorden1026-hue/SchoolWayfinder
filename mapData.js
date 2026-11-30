// ============================================================================
// 충남삼성고등학교 지하1층(0) ~ 5층 통합 맵 데이터 및 선생님·교실 매핑 (mapData.js)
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

  // ==========================================================================
  // 0층 (지하 1층) : KakaoTalk_20261130_160719478.jpg 반영
  // ==========================================================================
  const floor0 = {
    floor: 0,
    grid: makeGrid(),
    zones: [],
    stairs: [],
    images: [
      {
        id: "img_plan_b1",
        name: "지하 피난대피도",
        src: "./KakaoTalk_20261130_160719478.jpg",
        x: 68,
        y: 35,
        width: 305,
        height: 215,
        opacity: 0.45
      }
    ]
  };
  const g0 = floor0.grid;

  // 지하 전체 외곽 외벽 (X=92~365, Y=52~222)
  strokeRect(g0, 92, 52, 273, 170);

  // 지하 중앙 N동 실습실 블록 (NB01 ~ NB05)
  addRoom(floor0, "nb04", "NB04 (창의공학실)", 225, 114, 18, 16, "bottom");
  addRoom(floor0, "nb03", "NB03 (융합기술실)", 244, 114, 18, 16, "bottom");
  addRoom(floor0, "nb05", "NB05 (공작기계실습실)", 225, 131, 18, 16, "left");
  addRoom(floor0, "nb02", "NB02 (가정실습실)", 244, 131, 18, 28, "right");
  addRoom(floor0, "nb01", "NB01 (FAB LAB)", 225, 152, 18, 16, "bottom");

  // 지하 동측(왼쪽) C동 동아리실·갤러리·체육실 (CB01~CB12)
  addRoom(floor0, "cb_gym", "지하 다목적체육실", 112, 170, 22, 26, "right");
  addRoom(floor0, "cb_gal", "CNSA Gallery", 112, 198, 28, 22, "top");
  addRoom(floor0, "cb03", "CB03~06 동아리실", 142, 198, 36, 22, "top");
  addRoom(floor0, "cb07", "CB07~09 동아리실", 179, 198, 24, 22, "top");
  addRoom(floor0, "cb10", "CB10~12 동아리실", 179, 174, 24, 22, "left");

  // 지하 주차장 A존(북동측) / B존(북서측) 및 기계·전기실
  addRoom(floor0, "park_a", "주차A존 (지하주차장)", 142, 85, 76, 75, "bottom");
  addRoom(floor0, "park_b", "주차B존 (지하주차장)", 272, 85, 82, 82, "bottom");
  addRoom(floor0, "b_elec", "B21 전기실 / 비상발전기실", 142, 54, 42, 24, "bottom");
  addRoom(floor0, "b_mech", "B18~B20 기계실/펌프실", 185, 54, 42, 24, "bottom");
  addRoom(floor0, "b_ahu", "B12 공조실", 268, 54, 34, 24, "bottom");
  addRoom(floor0, "b_fac", "B01~B06 시설기계·방재실", 215, 185, 78, 35, "top");

  // 지하 계단 (1층과 연결)
  addStair(floor0, "N_NORTH", "N동 북측계단", 232, 62, 8, 7);
  addStair(floor0, "N_MID", "N동 중앙계단", 225, 148, 8, 4);
  addStair(floor0, "C_WEST", "C동 서측계단", 125, 162, 8, 7);
  addStair(floor0, "S_EAST", "서측 비상계단", 356, 114, 7, 10);
  addStair(floor0, "A_EAST", "남서측 비상계단", 356, 176, 7, 10);

  // ==========================================================================
  // 1~4층 본관 표준 절단면 생성 함수 (2층 최신 도면 반영)
  // ==========================================================================
  function buildStandardMainBuilding(floorNum) {
    const planImgSrc = floorNum === 2
      ? "./KakaoTalk_20261130_160719478_01.jpg"
      : "./KakaoTalk_20261128_214224409_01.jpg";

    const f = {
      floor: floorNum,
      grid: makeGrid(),
      zones: [],
      stairs: [],
      images: [
        {
          id: `img_plan_f${floorNum}`,
          name: `${floorNum}층 피난대피도`,
          src: planImgSrc,
          x: 68,
          y: 35,
          width: 305,
          height: 215,
          opacity: 0.45
        }
      ]
    };
    const g = f.grid;
    const prefix = String(floorNum);

    // 1. N동 (행정동)
    strokeRect(g, 215, 70, 48, 135);
    strokeRect(g, 215, 52, 48, 19);
    g[70 * SIZE + 238] = EMPTY; g[70 * SIZE + 239] = EMPTY;

    fillRect(g, 234, 92, 10, 14, WALL);
    fillRect(g, 234, 120, 10, 18, WALL);
    fillRect(g, 234, 152, 10, 18, WALL);

    addRoom(f, "n_south", `${floorNum}층 다산관(남쪽홀)`, 216, 53, 46, 17, "bottom");

    // N동 서측(오른쪽 열)
    addRoom(f, "n_r1", `N${prefix}06 강의실`, 248, 72, 14, 16, "left");
    addRoom(f, "n_r2", `N${prefix}05 교육과정센터`, 248, 90, 14, 18, "left");
    addRoom(f, "n_r3", `N${prefix}04 교무실`, 248, 110, 14, 22, "left");
    addRoom(f, "n_r4", `N${prefix}03 세미나실`, 248, 144, 14, 15, "left");
    addRoom(f, "n_r5", `N${prefix}02 진로연구부`, 248, 160, 14, 15, "left");
    addRoom(f, "n_r6", `N${prefix}01 두리실(상담실)`, 248, 176, 14, 18, "left");

    // N동 동측(왼쪽 열)
    addRoom(f, "n_l1", `${floorNum}층 N동 창고`, 216, 72, 14, 14, "right");
    addRoom(f, "n_l2", `${floorNum}층 N동 화장실(북)`, 216, 87, 14, 14, "right");
    addRoom(f, "n_l3", `${floorNum}층 홈베이스(북)`, 216, 108, 14, 22, "right");
    addRoom(f, "n_l4", `${floorNum}층 N동 화장실(남)`, 216, 144, 14, 14, "right");
    addRoom(f, "n_l5", `${floorNum}층 홈베이스(남)`, 216, 160, 14, 22, "right");
    addRoom(f, "n_l6", `${floorNum}층 N동 회의실`, 216, 184, 14, 18, "right");

    addStair(f, "N_NORTH", "N동 북측계단", 217, 63, 7, 6);
    addStair(f, "N_MID", "N동 중앙계단", 217, 134, 8, 8);

    // 2. S동 (이과동, 오른쪽 상단)
    strokeRect(g, 263, 110, 97, 38);
    for (let y = 125; y <= 132; y++) g[y * SIZE + 263] = EMPTY;

    addRoom(f, "s_1", `S${prefix}01 물리실험실`, 276, 132, 22, 15, "top");
    addRoom(f, "s_2", `S${prefix}02 실험준비실`, 299, 132, 12, 15, "top");
    addRoom(f, "s_3", `S${prefix}03 IT공학실`, 312, 132, 24, 15, "top");
    addRoom(f, "s_4", `S${prefix}04 화학·생명실험실`, 337, 132, 22, 15, "top");

    addRoom(f, "s_wc", `${floorNum}층 S동 화장실`, 265, 111, 14, 13, "bottom");
    addRoom(f, "s_6", `S${prefix}06 강의실`, 284, 111, 20, 13, "bottom");
    addRoom(f, "s_7", floorNum === 2 ? "S207 (S200) 강의실" : `S${prefix}07 강의실`, 305, 111, 28, 13, "bottom");
    addRoom(f, "s_5", `S${prefix}05 강의실`, 338, 111, 15, 13, "bottom");

    addStair(f, "S_EAST", "S동 동측계단", 354, 111, 5, 13);

    // 3. A동 (문과동, 오른쪽 하단)
    strokeRect(g, 263, 175, 97, 38);
    for (let y = 190; y <= 197; y++) g[y * SIZE + 263] = EMPTY;

    addRoom(f, "a_1", `A${prefix}01 강의실`, 276, 197, 18, 15, "top");
    addRoom(f, "a_2", `A${prefix}02 강의실`, 295, 197, 14, 15, "top");
    addRoom(f, "a_3", `A${prefix}03 국어과연구실`, 310, 197, 18, 15, "top");
    addRoom(f, "a_4", `A${prefix}04 강의실`, 329, 197, 14, 15, "top");
    addRoom(f, "a_5", `A${prefix}05 강의실`, 344, 197, 15, 15, "top");

    addRoom(f, "a_wc", `${floorNum}층 A동 화장실`, 265, 176, 14, 13, "bottom");
    addRoom(f, "a_7", `A${prefix}07 강의실`, 284, 176, 20, 13, "bottom");
    addRoom(f, "a_8", `A${prefix}08 강의실`, 305, 176, 28, 13, "bottom");
    addRoom(f, "a_6", `A${prefix}06 강의실`, 338, 176, 15, 13, "bottom");

    addStair(f, "A_EAST", "A동 동측계단", 354, 176, 5, 13);

    // 4. C동 (특별교과동, 왼쪽)
    strokeRect(g, 95, 168, 120, 47);
    for (let y = 186; y <= 192; y++) g[y * SIZE + 215] = EMPTY;

    addRoom(f, "c_1", `C${prefix}01 3학년어학부교무실`, 178, 169, 16, 15, "bottom");
    addRoom(f, "c_2", `C${prefix}02 강의실`, 161, 169, 16, 15, "bottom");
    addRoom(f, "c_wc", `${floorNum}층 C동 화장실`, 146, 169, 14, 15, "bottom");
    addRoom(f, "c_3", `C${prefix}03 강의실`, 114, 169, 24, 17, "bottom");
    addRoom(f, "c_4", `C${prefix}04 강의실`, 96, 169, 17, 28, "right");

    addRoom(f, "c_5", `C${prefix}05 강의실`, 108, 198, 28, 16, "top");
    addRoom(f, "c_6", `C${prefix}06 강의실`, 137, 198, 16, 16, "top");
    addRoom(f, "c_7", `C${prefix}07 강의실`, 154, 198, 14, 16, "top");
    addRoom(f, "c_8", `C${prefix}08 3학년문과반교무실`, 169, 198, 18, 16, "top");
    addRoom(f, "c_9", `C${prefix}09 강의실`, 188, 198, 16, 16, "top");

    addStair(f, "C_WEST", "C동 서측계단", 114, 161, 8, 7);
    addStair(f, "C_MID", "C동 중앙계단", 139, 169, 6, 12);

    return f;
  }

  // 1층 (본관 + 충무관 + 대운동장 + 인재관)
  const floor1 = buildStandardMainBuilding(1);
  floor1.images.unshift({
    id: "img_campus_f1",
    name: "캠퍼스 전체 안내도 (1층 외부시설)",
    src: "./KakaoTalk_20261128_214224409.jpg",
    x: 65,
    y: 25,
    width: 315,
    height: 440,
    opacity: 0.35
  });
  addRoom(floor1, "gym", "충무관 (체육관)", 215, 225, 60, 62, "top");
  addRoom(floor1, "field", "대운동장 (트랙/구기장)", 108, 250, 84, 160, "top");
  addRoom(floor1, "dorm", "인재관 (기숙사)", 98, 75, 86, 82, "bottom");

  // 2층, 3층, 4층
  const floor2 = buildStandardMainBuilding(2);
  const floor3 = buildStandardMainBuilding(3);
  const floor4 = buildStandardMainBuilding(4);

  // 5층
  const floor5 = {
    floor: 5,
    grid: makeGrid(),
    zones: [],
    stairs: [],
    images: [
      {
        id: "img_plan_f5",
        name: "5층 피난대피도",
        src: "./KakaoTalk_20261128_214224409_02.jpg",
        x: 68,
        y: 35,
        width: 305,
        height: 215,
        opacity: 0.45
      }
    ]
  };
  const g5 = floor5.grid;
  strokeRect(g5, 215, 70, 48, 135);
  fillRect(g5, 234, 92, 10, 14, WALL);
  fillRect(g5, 234, 120, 10, 18, WALL);
  fillRect(g5, 234, 152, 10, 18, WALL);

  addRoom(floor5, "n506", "N506 강의실", 248, 72, 14, 16, "left");
  addRoom(floor5, "n507", "N507 교사휴게실(남)", 248, 90, 14, 14, "left");
  addRoom(floor5, "n508", "N508 교사휴게실(여)", 248, 106, 14, 14, "left");
  addRoom(floor5, "n509", "N509 음악연습실", 248, 144, 14, 9, "left");
  addRoom(floor5, "n510", "N510 음악연습실", 248, 154, 14, 9, "left");
  addRoom(floor5, "n511", "N511 음악연습실", 248, 164, 14, 9, "left");
  addRoom(floor5, "n512", "N512 음악연습실", 248, 174, 14, 9, "left");
  addRoom(floor5, "n5_inst", "악기보관실", 248, 184, 14, 7, "left");
  addRoom(floor5, "n513", "N513 음악실", 242, 192, 20, 12, "top");

  addRoom(floor5, "n505", "N505 강의실", 216, 86, 14, 18, "right");
  addRoom(floor5, "n504", "N504 강의실", 216, 108, 14, 18, "right");
  addRoom(floor5, "n5_wc", "5층 N동 화장실", 216, 130, 14, 14, "right");
  addRoom(floor5, "n503", "N503 예체과연구실", 216, 148, 14, 18, "right");
  addRoom(floor5, "n502", "N502 디자인실", 216, 168, 14, 18, "right");
  addRoom(floor5, "n501", "N501 미술실", 216, 188, 22, 16, "top");

  addStair(floor5, "N_NORTH", "N동 북측계단", 217, 72, 7, 7);
  addStair(floor5, "N_MID", "N동 중앙계단", 248, 134, 8, 8);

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
  // 선생님 명단 자동 생성 및 지하(B1)·2층 교실별 담당 선생님 연결
  // ==========================================================================
  const roomAssignments = [
    // 지하 (0층)
    { zoneId: "nb01_f0", org: "지하 실습실", names: ["이대석", "김원우"] },
    { zoneId: "nb02_f0", org: "지하 실습실", names: ["박연서", "최승아"] },
    { zoneId: "nb03_f0", org: "지하 실습실", names: ["이대석", "김원우"] },
    { zoneId: "nb04_f0", org: "지하 실습실", names: ["이대석", "김원우"] },

    // 2층 A동
    { zoneId: "a_1_f2", org: "A동 2층", names: ["김도훈", "Eric"] },
    { zoneId: "a_2_f2", org: "A동 2층", names: ["강면희", "김혜민", "Eric"] },
    { zoneId: "a_8_f2", org: "A동 2층", names: ["맹사랑", "최연주", "구동현", "문성재"] },
    { zoneId: "a_3_f2", org: "A동 2층", names: ["권용근", "김지민"] },
    { zoneId: "a_4_f2", org: "A동 2층", names: ["강현석", "박성태", "최승아"] },
    { zoneId: "a_5_f2", org: "A동 2층", names: ["진요한", "김나현", "김영경"] },
    { zoneId: "a_6_f2", org: "A동 2층", names: ["정소희", "정다은", "진요한", "구동현"] },

    // 2층 S동 (200번은 S207 위치에 매핑)
    { zoneId: "s_1_f2", org: "S동 2층", names: ["박성태", "신수지"] },
    { zoneId: "s_2_f2", org: "S동 2층", names: ["김민철", "윤용철"] },
    { zoneId: "s_7_f2", org: "S동 2층", names: ["한정민", "양병문", "김민철", "박준원", "이정석", "윤용철"] },
    { zoneId: "s_3_f2", org: "S동 2층", names: ["이정석", "윤용철"] },
    { zoneId: "s_6_f2", org: "S동 2층", names: ["이근산", "박성태"] },
    { zoneId: "s_4_f2", org: "S동 2층", names: ["김동현", "신수지"] },
    { zoneId: "s_5_f2", org: "S동 2층", names: ["김민철", "이수진", "한정민", "김진호"] },

    // 2층 N동
    { zoneId: "n_r6_f2", org: "N동 2층", names: ["김나경", "김상일", "정재은"] },
    { zoneId: "n_r5_f2", org: "N동 2층", names: ["강현석", "김원우", "이준현", "임채호", "임원하", "박한비"] },
    { zoneId: "n_r3_f2", org: "N동 2층", names: ["공순택"] },
    { zoneId: "n_r2_f2", org: "N동 2층", names: ["정소희", "양병문", "김진호", "엄선혜", "이수진", "이성일", "문성재", "성진희", "김건희", "민수정"] }
  ];

  const teacherMap = new Map();
  let tSeq = 1;

  roomAssignments.forEach(item => {
    // 해당 영역 찾기
    let targetZone = null;
    for (const fObj of allFloors) {
      const found = fObj.zones.find(z => z.id === item.zoneId);
      if (found) { targetZone = found; break; }
    }

    item.names.forEach(tName => {
      if (!teacherMap.has(tName)) {
        teacherMap.set(tName, {
          id: `t_${tSeq++}`,
          name: tName,
          org: item.org,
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
      images: fObj.images
    };
  });

  return result;
})();
