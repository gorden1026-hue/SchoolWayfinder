// ============================================================================
// 충남삼성고등학교 1~5층 통합 맵 데이터 생성기 (mapData.js)
// - 2번(2층)·3번(5층) 피난대피도 방위 기준(위: 남쪽 다산관, 오른쪽: A/S동, 왼쪽: C동, 아래: 북쪽 충무관/운동장)
// - 1~4층 본관 동일 절단면, 5층 N동 + 4층 옥상 반영, 1층 충무관·운동장·인재관 반영
// ============================================================================
const SAVED_MAP_DATA = (function () {
  const SIZE = 500;
  const EMPTY = 0, WALL = 1, ZONE = 2, STAIR = 3;

  function makeGrid() {
    return new Uint8Array(SIZE * SIZE);
  }

  // 사각형 영역 채우기 (내부 값 val, 외곽 1칸 벽 borderWall 옵션)
  function fillRect(grid, x, y, w, h, val, borderWall = false) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const gx = x + dx, gy = y + dy;
        if (gx < 0 || gx >= SIZE || gy < 0 || gy >= SIZE) continue;
        const isEdge = dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1;
        if (borderWall && isEdge) {
          grid[gy * SIZE + gx] = WALL;
        } else {
          grid[gy * SIZE + gx] = val;
        }
      }
    }
  }

  // 외벽만 두르기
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

  // 방(교실) 생성 + 출입문(복도 방향 2칸 통로) 자동 개방 + 영역 객체 등록
  function addRoom(floorObj, idPrefix, name, x, y, w, h, doorSide = "bottom") {
    const g = floorObj.grid;
    fillRect(g, x, y, w, h, ZONE, true);

    // 출입문 열기 (복도와 연결되도록 벽 2칸을 복도(0)로 개방)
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

  // 계단 생성 및 등록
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
      name: `${floorObj.floor}층 ${name}`,
      targetFloor: null,
      targetStairId: null,
      center: { x: sx / cells.length + 0.5, y: sy / cells.length + 0.5 },
      cells
    });
  }

  // RLE 압축 함수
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

  // --------------------------------------------------------------------------
  // 기준 좌표계 (N동 중앙: X=215~263, Y=70~205)
  // --------------------------------------------------------------------------
  function buildStandardMainBuilding(floorNum) {
    const f = {
      floor: floorNum,
      grid: makeGrid(),
      zones: [],
      stairs: [],
      images: [
        {
          id: `img_plan_f${floorNum}`,
          name: "2층 피난대피도 (본관 기준)",
          src: "./KakaoTalk_20261128_214224409_01.jpg",
          x: 68,
          y: 35,
          width: 305,
          height: 215,
          opacity: 0.45
        }
      ]
    };
    const g = f.grid;
    const prefix = floorNum === 1 ? "1" : String(floorNum);

    // 1. N동 (행정동) 외벽 및 중앙 복도/아트리움(OPEN)
    strokeRect(g, 215, 70, 48, 135);
    // 남쪽 끝 원형/곡선 로비 외벽 (Y=52~70)
    strokeRect(g, 215, 52, 48, 19);
    g[70 * SIZE + 238] = EMPTY; g[70 * SIZE + 239] = EMPTY; // 남쪽 로비 연결 통로

    // 중앙 OPEN(중정 보이드) 3개 블록 벽체
    fillRect(g, 234, 92, 10, 14, WALL);
    fillRect(g, 234, 120, 10, 18, WALL);
    fillRect(g, 234, 152, 10, 18, WALL);

    // N동 남쪽 부속실(다산관/Lake View 상부)
    addRoom(f, "n_south", `${floorNum}층 다산관(남쪽홀)`, 216, 53, 46, 17, "bottom");

    // N동 서측(오른쪽 열, X=248~262) 교실/교무실
    addRoom(f, "n_r1", `N${prefix}06 강의실`, 248, 72, 14, 16, "left");
    addRoom(f, "n_r2", `N${prefix}05 교육과정센터`, 248, 90, 14, 18, "left");
    addRoom(f, "n_r3", `N${prefix}04 교무실`, 248, 110, 14, 22, "left");
    addRoom(f, "n_r4", `N${prefix}03 세미나실`, 248, 144, 14, 15, "left");
    addRoom(f, "n_r5", `N${prefix}02 진로진학부`, 248, 160, 14, 15, "left");
    addRoom(f, "n_r6", `N${prefix}01 두리실(상담실)`, 248, 176, 14, 18, "left");

    // N동 동측(왼쪽 열, X=216~230) 실 및 화장실
    addRoom(f, "n_l1", `${floorNum}층 N동 북서창고`, 216, 72, 14, 14, "right");
    addRoom(f, "n_l2", `${floorNum}층 N동 화장실(북)`, 216, 87, 14, 14, "right");
    addRoom(f, "n_l3", `${floorNum}층 홈베이스(북)`, 216, 108, 14, 22, "right");
    addRoom(f, "n_l4", `${floorNum}층 N동 화장실(남)`, 216, 144, 14, 14, "right");
    addRoom(f, "n_l5", `${floorNum}층 홈베이스(남)`, 216, 160, 14, 22, "right");
    addRoom(f, "n_l6", `${floorNum}층 N동 회의실`, 216, 184, 14, 18, "right");

    // N동 계단 2곳 (북측 계단, 중앙 서측 계단)
    addStair(f, "N_NORTH", "N동 북측계단", 217, 63, 7, 6);
    addStair(f, "N_MID", "N동 중앙계단", 217, 134, 8, 8);

    // 2. S동 (이과동, 오른쪽 상단 X=263~360, Y=110~148)
    strokeRect(g, 263, 110, 97, 38);
    // N동-S동 연결 통로 개방 (Y=125~132)
    for (let y = 125; y <= 132; y++) g[y * SIZE + 263] = EMPTY;

    // S동 북쪽(아래쪽) 실들
    addRoom(f, "s_1", `S${prefix}01 물리실험실`, 276, 132, 22, 15, "top");
    addRoom(f, "s_2", `S${prefix}02 실험준비실`, 299, 132, 12, 15, "top");
    addRoom(f, "s_3", `S${prefix}03 IT공학실`, 312, 132, 24, 15, "top");
    addRoom(f, "s_4", `S${prefix}04 화학·생명실험실`, 337, 132, 22, 15, "top");

    // S동 남쪽(위쪽) 실들
    addRoom(f, "s_wc", `${floorNum}층 S동 화장실`, 265, 111, 14, 13, "bottom");
    addRoom(f, "s_6", `S${prefix}06 강의실`, 284, 111, 20, 13, "bottom");
    addRoom(f, "s_7", `${floorNum}층 S동 중정/휴게`, 305, 111, 28, 13, "bottom");
    addRoom(f, "s_5", `S${prefix}05 강의실`, 338, 111, 15, 13, "bottom");

    // S동 동쪽 끝 계단
    addStair(f, "S_EAST", "S동 동측계단", 354, 111, 5, 13);

    // 3. A동 (문과동, 오른쪽 하단 X=263~360, Y=175~213)
    strokeRect(g, 263, 175, 97, 38);
    // N동-A동 연결 통로 개방 (Y=190~197)
    for (let y = 190; y <= 197; y++) g[y * SIZE + 263] = EMPTY;

    // A동 북쪽(아래쪽) 실들
    addRoom(f, "a_1", `A${prefix}01 강의실`, 276, 197, 18, 15, "top");
    addRoom(f, "a_2", `A${prefix}02 강의실`, 295, 197, 14, 15, "top");
    addRoom(f, "a_3", `A${prefix}03 국어과연구실`, 310, 197, 18, 15, "top");
    addRoom(f, "a_4", `A${prefix}04 강의실`, 329, 197, 14, 15, "top");
    addRoom(f, "a_5", `A${prefix}05 강의실`, 344, 197, 15, 15, "top");

    // A동 남쪽(위쪽) 실들
    addRoom(f, "a_wc", `${floorNum}층 A동 화장실`, 265, 176, 14, 13, "bottom");
    addRoom(f, "a_7", `A${prefix}07 강의실`, 284, 176, 20, 13, "bottom");
    addRoom(f, "a_mid", `${floorNum}층 A동 홈베이스`, 305, 176, 28, 13, "bottom");
    addRoom(f, "a_6", `A${prefix}06 강의실`, 338, 176, 15, 13, "bottom");

    // A동 동쪽 끝 계단
    addStair(f, "A_EAST", "A동 동측계단", 354, 176, 5, 13);

    // 4. C동 (특별교과동, 왼쪽 X=95~215, Y=168~215)
    strokeRect(g, 95, 168, 120, 47);
    // N동-C동 연결 브릿지 개방 (Y=186~192)
    for (let y = 186; y <= 192; y++) g[y * SIZE + 215] = EMPTY;

    // C동 남쪽(위쪽) 실들
    addRoom(f, "c_1", `C${prefix}01 3학년어학부교무실`, 178, 169, 16, 15, "bottom");
    addRoom(f, "c_2", `C${prefix}02 강의실`, 161, 169, 16, 15, "bottom");
    addRoom(f, "c_wc", `${floorNum}층 C동 화장실`, 146, 169, 14, 15, "bottom");
    addRoom(f, "c_3", `C${prefix}03 강의실`, 114, 169, 24, 17, "bottom");
    addRoom(f, "c_4", `C${prefix}04 강의실`, 96, 169, 17, 28, "right");

    // C동 북쪽(아래쪽) 실들
    addRoom(f, "c_5", `C${prefix}05 강의실`, 108, 198, 28, 16, "top");
    addRoom(f, "c_6", `C${prefix}06 강의실`, 137, 198, 16, 16, "top");
    addRoom(f, "c_7", `C${prefix}07 강의실`, 154, 198, 14, 16, "top");
    addRoom(f, "c_8", `C${prefix}08 3학년문과반교무실`, 169, 198, 18, 16, "top");
    addRoom(f, "c_9", `C${prefix}09 강의실`, 188, 198, 16, 16, "top");

    // C동 계단 2곳
    addStair(f, "C_WEST", "C동 서측계단", 114, 161, 8, 7);
    addStair(f, "C_MID", "C동 중앙계단", 139, 169, 6, 12);

    return f;
  }

  // --------------------------------------------------------------------------
  // 1층 전용: 본관 1층 + 충무관(체육관) + 대운동장 + 인재관(기숙사)
  // --------------------------------------------------------------------------
  const floor1 = buildStandardMainBuilding(1);
  // 1층 배경에 캠퍼스 전체 안내도(1번 사진) 축적 맞춤 추가
  floor1.images.unshift({
    id: "img_campus_f1",
    name: "캠퍼스 전체 안내도 (1층 외부시설 포함)",
    src: "./KakaoTalk_20261128_214224409.jpg",
    x: 65,
    y: 25,
    width: 315,
    height: 440,
    opacity: 0.35
  });

  // 1층 충무관 (체육관: 본관 북쪽 Y=222~288, X=215~275)
  addRoom(floor1, "gym", "충무관 (체육관)", 215, 225, 60, 62, "top");

  // 1층 대운동장 (북동쪽 트랙 및 구기장: X=105~195, Y=245~415)
  addRoom(floor1, "field", "대운동장 (트랙/구기장)", 108, 250, 84, 160, "top");

  // 1층 인재관 (기숙사: 동측 C동 남쪽 Y=72~158, X=95~185)
  addRoom(floor1, "dorm", "인재관 (기숙사)", 98, 75, 86, 82, "bottom");

  // --------------------------------------------------------------------------
  // 2층, 3층, 4층 (동일 절단면 적용)
  // --------------------------------------------------------------------------
  const floor2 = buildStandardMainBuilding(2);
  const floor3 = buildStandardMainBuilding(3);
  const floor4 = buildStandardMainBuilding(4);

  // --------------------------------------------------------------------------
  // 5층 전용: 3번 도면(5층 피난대피도) 기준 N동 5층 + A/S/C동 4층 옥상
  // --------------------------------------------------------------------------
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

  // N동 5층 외벽 (1~4층 N동과 동일 좌표 X=215~263, Y=70~205)
  strokeRect(g5, 215, 70, 48, 135);
  fillRect(g5, 234, 92, 10, 14, WALL);
  fillRect(g5, 234, 120, 10, 18, WALL);
  fillRect(g5, 234, 152, 10, 18, WALL);

  // N동 5층 서측(오른쪽 열)
  addRoom(floor5, "n506", "N506 강의실", 248, 72, 14, 16, "left");
  addRoom(floor5, "n507", "N507 교사휴게실(남)", 248, 90, 14, 14, "left");
  addRoom(floor5, "n508", "N508 교사휴게실(여)", 248, 106, 14, 14, "left");
  addRoom(floor5, "n509", "N509 음악연습실", 248, 144, 14, 9, "left");
  addRoom(floor5, "n510", "N510 음악연습실", 248, 154, 14, 9, "left");
  addRoom(floor5, "n511", "N511 음악연습실", 248, 164, 14, 9, "left");
  addRoom(floor5, "n512", "N512 음악연습실", 248, 174, 14, 9, "left");
  addRoom(floor5, "n5_inst", "악기보관실", 248, 184, 14, 7, "left");
  addRoom(floor5, "n513", "N513 음악실", 242, 192, 20, 12, "top");

  // N동 5층 동측(왼쪽 열)
  addRoom(floor5, "n505", "N505 강의실", 216, 86, 14, 18, "right");
  addRoom(floor5, "n504", "N504 강의실", 216, 108, 14, 18, "right");
  addRoom(floor5, "n5_wc", "5층 N동 화장실", 216, 130, 14, 14, "right");
  addRoom(floor5, "n503", "N503 예체과연구실", 216, 148, 14, 18, "right");
  addRoom(floor5, "n502", "N502 디자인실", 216, 168, 14, 18, "right");
  addRoom(floor5, "n501", "N501 미술실", 216, 188, 22, 16, "top");

  // 5층 계단 (1~4층과 동일 위치)
  addStair(floor5, "N_NORTH", "N동 북측계단", 217, 72, 7, 7);
  addStair(floor5, "N_MID", "N동 중앙계단", 248, 134, 8, 8);

  // 5층에서 보이는 A동·S동·C동의 4층 옥상(옥외 구역)
  addRoom(floor5, "roof_s", "S동 4층 옥상", 264, 110, 96, 38, "left");
  addRoom(floor5, "roof_a", "A동 4층 옥상", 264, 175, 96, 38, "left");
  addRoom(floor5, "roof_c", "C동 4층 옥상", 95, 168, 119, 47, "right");

  // --------------------------------------------------------------------------
  // 1~5층 계단 자동 층간 연결 (위층·아래층 계단 매칭)
  // --------------------------------------------------------------------------
  const allFloors = [floor1, floor2, floor3, floor4, floor5];
  for (let i = 0; i < allFloors.length; i++) {
    const currF = allFloors[i];
    currF.stairs.forEach(st => {
      // 위층에 같은 코드의 계단이 있으면 연결 (예: 1층 -> 2층, 2층 -> 3층 ...)
      const code = st.id.replace(/^stair_/, "").replace(/_f\d+$/, "");
      if (i + 1 < allFloors.length) {
        const upStair = allFloors[i + 1].stairs.find(u => u.id.includes(`stair_${code}_`));
        if (upStair) {
          st.targetFloor = allFloors[i + 1].floor;
          st.targetStairId = upStair.id;
        }
      } else if (i - 1 >= 0) {
        // 최상층 계단은 아래층 계단으로 연결
        const downStair = allFloors[i - 1].stairs.find(d => d.id.includes(`stair_${code}_`));
        if (downStair) {
          st.targetFloor = allFloors[i - 1].floor;
          st.targetStairId = downStair.id;
        }
      }
    });
  }

  // 최종 내보내기 규격으로 변환
  const result = {
    teachers: [
      { id: "t1", name: "교무기획부", org: "N동 2층", officeZoneId: "n_r3_f2" },
      { id: "t2", name: "3학년부", org: "C동 2층", officeZoneId: "c_1_f2" }
    ],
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