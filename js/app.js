const ZONE_LABEL = { green: "초록", orange: "주황", pink: "분홍", blue: "파랑" };

const mapEl = document.getElementById("map");
const popup = document.getElementById("popup");
const statusEl = document.getElementById("status");
const searchEl = document.getElementById("search");
// 목원 명단: 좌석ID별 / 목자 이름별
let rosters = { byId: new Map(), byName: new Map() };

// 좌석 버튼 배치 (이미지 대비 퍼센트 좌표)
for (const seat of SEATS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "seat";
  btn.dataset.id = seat.id;
  btn.title = seat.name;
  btn.setAttribute("aria-label", `${seat.name} 목장 명단 보기`);
  btn.style.left = (seat.x / MAP_WIDTH * 100) + "%";
  btn.style.top = (seat.y / MAP_HEIGHT * 100) + "%";
  btn.style.width = (seat.w / MAP_WIDTH * 100) + "%";
  btn.style.height = (seat.h / MAP_HEIGHT * 100) + "%";
  btn.addEventListener("click", () => openPopup(seat));
  mapEl.appendChild(btn);
}

// 한 행 = 목원 한 명 (열: 좌석ID, 목자, 목원, 비고)
function setMembers(rows, source) {
  const byId = new Map(), byName = new Map();
  const push = (map, key, item) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  };
  for (const row of rows) {
    const clean = {};
    for (const [k, v] of Object.entries(row)) clean[String(k).trim()] = String(v ?? "").trim();
    if (!clean["목원"]) continue;
    if (clean["좌석ID"]) push(byId, clean["좌석ID"], clean);
    else if (clean["목자"]) push(byName, clean["목자"], clean);
  }
  rosters = { byId, byName };
  const matched = SEATS.filter(s => findRoster(s).length).length;
  const total = SEATS.reduce((sum, s) => sum + findRoster(s).length, 0);
  statusEl.textContent = `${source} · 목장 ${SEATS.length}개 중 ${matched}개 연결 · 목원 ${total}명`;
}

// 좌석ID 우선, 없으면 목자 이름으로 매칭 (같은 이름의 좌석이 여러 개면 이름 매칭 안 함)
function findRoster(seat) {
  if (rosters.byId.has(seat.id)) return rosters.byId.get(seat.id);
  const sameName = SEATS.filter(s => s.name === seat.name).length;
  return (sameName === 1 && rosters.byName.get(seat.name)) || [];
}

// 이름 가운데 글자 가리기 (홍길동 → 홍*동, 김철 → 김*, 남궁민수 → 남**수)
function maskName(name) {
  const chars = [...name];
  if (chars.length < 2) return name;
  if (chars.length === 2) return chars[0] + "*";
  return chars[0] + "*".repeat(chars.length - 2) + chars[chars.length - 1];
}

function openPopup(seat) {
  const list = findRoster(seat);
  const q = searchEl.value.trim();
  document.getElementById("pName").textContent = `${seat.name} 목장`;
  const zoneEl = document.getElementById("pZone");
  zoneEl.textContent = ZONE_LABEL[seat.zone] + " 구역";
  zoneEl.className = "badge " + seat.zone;
  document.getElementById("pCount").textContent = `목자 ${seat.name} · 목원 ${list.length}명`;

  const ul = document.getElementById("pList");
  ul.replaceChildren();
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "등록된 목원이 없습니다.";
    ul.appendChild(li);
  }
  list.forEach((m, i) => {
    const li = document.createElement("li");
    if (q && m["목원"].includes(q)) li.className = "hit";
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = i + 1;
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = maskName(m["목원"]);
    li.append(num, name);
    if (m["비고"]) {
      const note = document.createElement("span");
      note.className = "note";
      note.textContent = m["비고"];
      li.appendChild(note);
    }
    ul.appendChild(li);
  });
  popup.showModal();
}

// 확대/축소 (화면 중심 유지)
const scrollEl = document.getElementById("mapScroll");
const ZOOM_MIN = 1, ZOOM_MAX = 4;
let zoom = 1;
function setZoom(next) {
  next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
  const cx = (scrollEl.scrollLeft + scrollEl.clientWidth / 2) / scrollEl.scrollWidth;
  const cy = (scrollEl.scrollTop + scrollEl.clientHeight / 2) / scrollEl.scrollHeight;
  zoom = next;
  mapEl.style.setProperty("--zoom", zoom);
  scrollEl.scrollLeft = cx * scrollEl.scrollWidth - scrollEl.clientWidth / 2;
  scrollEl.scrollTop = cy * scrollEl.scrollHeight - scrollEl.clientHeight / 2;
}
document.getElementById("zoomIn").addEventListener("click", () => setZoom(zoom * 1.4));
document.getElementById("zoomOut").addEventListener("click", () => setZoom(zoom / 1.4));
document.getElementById("zoomFit").addEventListener("click", () => setZoom(1));

popup.querySelector(".close").addEventListener("click", () => popup.close());
popup.addEventListener("click", e => { if (e.target === popup) popup.close(); });

// 목자·목원 이름 검색 → 해당 목장 좌석 강조
searchEl.addEventListener("input", () => {
  const q = searchEl.value.trim();
  let first = null;
  for (const seat of SEATS) {
    const btn = mapEl.querySelector(`[data-id="${seat.id}"]`);
    const hit = q && (seat.name.includes(q) || findRoster(seat).some(m => m["목원"].includes(q)));
    btn.classList.toggle("match", !!hit);
    if (hit && !first) first = btn;
  }
  if (first) first.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
});

// 엑셀/CSV 불러오기
const fileInput = document.getElementById("fileInput");
document.getElementById("loadBtn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file) return;
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    setMembers(rows, `불러온 파일: ${file.name}`);
  } catch (err) {
    statusEl.textContent = `파일을 읽지 못했습니다: ${err.message}`;
  }
  fileInput.value = "";
});

// 기본 목데이터
if (window.XLSX) {
  const wb = XLSX.read(DEFAULT_MEMBERS_CSV, { type: "string" });
  setMembers(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" }), "목데이터 사용 중");
} else {
  statusEl.textContent = "엑셀 라이브러리를 불러오지 못했습니다 (인터넷 연결 확인)";
}
