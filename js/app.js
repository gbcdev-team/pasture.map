const ZONE_LABEL = { green: "초록", orange: "주황", pink: "분홍", blue: "파랑" };

const mapEl = document.getElementById("map");
const popup = document.getElementById("popup");
const statusEl = document.getElementById("status");
const searchEl = document.getElementById("search");
// 목원 명단: 좌석ID별 / 목자 이름별
let rosters = { byId: new Map(), byName: new Map() };
let selected = null; // 선택한 좌석

// 좌석 버튼 배치 (이미지 대비 퍼센트 좌표)
for (const seat of SEATS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "seat";
  btn.dataset.id = seat.id;
  btn.title = seat.name;
  btn.setAttribute("aria-label", `${seat.name} 목장 선택`);
  btn.setAttribute("aria-pressed", "false");
  btn.style.left = (seat.x / MAP_WIDTH * 100) + "%";
  btn.style.top = (seat.y / MAP_HEIGHT * 100) + "%";
  btn.style.width = (seat.w / MAP_WIDTH * 100) + "%";
  btn.style.height = (seat.h / MAP_HEIGHT * 100) + "%";
  // 영화 예매처럼: 첫 탭은 선택, 선택된 좌석을 다시 누르면 명단
  btn.addEventListener("click", () => (selected === seat ? openPopup(seat) : selectSeat(seat)));
  mapEl.appendChild(btn);
}

// 한 행 = 목원 한 명 (열: 좌석ID, 목자, 목원, 비고)
function cleanRow(row) {
  const clean = {};
  for (const [k, v] of Object.entries(row)) clean[String(k).trim()] = String(v ?? "").trim();
  return clean;
}
function setMembers(rows, source) {
  const byId = new Map(), byName = new Map();
  const push = (map, key, item) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  };
  for (const row of rows) {
    const clean = cleanRow(row);
    if (!clean["목원"]) continue;
    if (clean["좌석ID"]) push(byId, clean["좌석ID"], clean);
    else if (clean["목자"]) push(byName, clean["목자"], clean);
  }
  rosters = { byId, byName };
  const matched = SEATS.filter(s => findRoster(s).length).length;
  const total = SEATS.reduce((sum, s) => sum + findRoster(s).length, 0);
  statusEl.textContent = `${source} · 목장 ${SEATS.length}개 중 ${matched}개 연결 · 목원 ${total}명`;
  renderSelection();
}

// 좌석 선택 → 하단 바에 요약 표시
const selZone = document.getElementById("selZone");
const selName = document.getElementById("selName");
const selMeta = document.getElementById("selMeta");
const openRosterBtn = document.getElementById("openRoster");
function selectSeat(seat) {
  selected = seat;
  for (const btn of mapEl.querySelectorAll(".seat")) {
    const on = btn.dataset.id === seat?.id;
    btn.classList.toggle("selected", on);
    btn.setAttribute("aria-pressed", String(on));
  }
  renderSelection();
}
function renderSelection() {
  openRosterBtn.disabled = !selected;
  selZone.hidden = !selected;
  if (!selected) return;
  selZone.textContent = ZONE_LABEL[selected.zone];
  selZone.className = "badge " + selected.zone;
  selName.textContent = `${selected.name} 목장`;
  selMeta.textContent = `목원 ${findRoster(selected).length}명 · 좌석 ${selected.id}`;
}
openRosterBtn.addEventListener("click", () => selected && openPopup(selected));

// 좌석ID 우선, 없으면 목자 이름으로 매칭 (같은 이름의 좌석이 여러 개면 이름 매칭 안 함)
function findRoster(seat) {
  if (rosters.byId.has(seat.id)) return rosters.byId.get(seat.id);
  const sameName = SEATS.filter(s => s.name === seat.name).length;
  return (sameName === 1 && rosters.byName.get(seat.name)) || [];
}

// 이름 가운데 글자 가리기 (홍길동 → 홍*동, 김철 → 김*, 남궁민수 → 남**수, 1글자는 전부 가려 *)
function maskName(name) {
  const chars = [...name];
  if (chars.length < 2) return chars.length ? "*" : name;
  if (chars.length === 2) return chars[0] + "*";
  return chars[0] + "*".repeat(chars.length - 2) + chars[chars.length - 1];
}

// 서버 명단은 이미 가려져 있으므로 검색어도 같은 방식으로 가려 비교
const nameMatches = (name, q) => name.includes(q) || ([...q].length >= 2 && name === maskName(q));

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
  const staff = role === "admin" || role === "leader";
  setRateTarget(staff && list.length ? { seat, names: list.map(m => maskName(m["목원"])) } : null);
  resetPopupView();
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "등록된 목원이 없습니다.";
    ul.appendChild(li);
  }
  list.forEach((m, i) => {
    const li = document.createElement("li");
    if (q && nameMatches(m["목원"], q)) li.className = "hit";
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = i + 1;
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = maskName(m["목원"]);
    li.append(num, name);
    if (staff) { // admin·목자: 누르면 연간 출석 히스토리
      const open = () => showMemberHistory(seat, name.textContent);
      li.className += " clickable";
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.addEventListener("click", open);
      li.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
      });
    }
    if (m["비고"]) {
      const note = document.createElement("span");
      note.className = "note";
      note.textContent = m["비고"];
      li.appendChild(note);
    }
    ul.appendChild(li);
  });
  ul.dataset.seat = seat.id;
  popup.showModal();
  markTodayPresent(seat, ul); // admin·목자에게만 오늘 출석 라벨을 비동기로 붙인다
}

// 확대/축소: (fx, fy) 화면 좌표의 지점이 제자리에 남도록 스크롤 보정 (기본은 화면 중심)
const scrollEl = document.getElementById("mapScroll");
const ZOOM_MIN = 1, ZOOM_MAX = 5;
let zoom = 1;
function setZoom(next, fx, fy) {
  next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
  const view = scrollEl.getBoundingClientRect();
  fx ??= view.left + view.width / 2;
  fy ??= view.top + view.height / 2;
  const before = mapEl.getBoundingClientRect();
  const rx = (fx - before.left) / before.width;
  const ry = (fy - before.top) / before.height;
  zoom = next;
  mapEl.style.setProperty("--zoom", zoom);
  const after = mapEl.getBoundingClientRect();
  scrollEl.scrollLeft += after.left + rx * after.width - fx;
  scrollEl.scrollTop += after.top + ry * after.height - fy;
  updateMinimap();
}

// 미니맵: 스크롤·확대할 때 잠깐 나타나 현재 보이는 영역을 빨간 박스로 표시
const minimap = document.getElementById("minimap");
const mmView = document.getElementById("mmView");
let mmTimer = 0;
function updateMinimap() {
  const map = mapEl.getBoundingClientRect(), view = scrollEl.getBoundingClientRect();
  const clamp = v => Math.min(1, Math.max(0, v));
  const l = clamp((view.left - map.left) / map.width), r = clamp((view.right - map.left) / map.width);
  const t = clamp((view.top - map.top) / map.height), b = clamp((view.bottom - map.top) / map.height);
  mmView.style.left = l * 100 + "%";
  mmView.style.top = t * 100 + "%";
  mmView.style.width = (r - l) * 100 + "%";
  mmView.style.height = (b - t) * 100 + "%";
  // 지도 전체가 보이면 숨김
  if (r - l > .98 && b - t > .98) { minimap.classList.remove("show"); return; }
  minimap.classList.add("show");
  clearTimeout(mmTimer);
  mmTimer = setTimeout(() => { if (!mmDrag) minimap.classList.remove("show"); }, 1500);
}
scrollEl.addEventListener("scroll", () => requestAnimationFrame(updateMinimap), { passive: true });
// 미니맵을 누르거나 끌면 그 지점이 화면 가운데로
let mmDrag = false;
function mmMove(e) {
  const mm = document.getElementById("mmInner").getBoundingClientRect(), map = mapEl.getBoundingClientRect();
  const rx = (e.clientX - mm.left) / mm.width, ry = (e.clientY - mm.top) / mm.height;
  scrollEl.scrollLeft += map.left + rx * map.width - (scrollEl.getBoundingClientRect().left + scrollEl.clientWidth / 2);
  scrollEl.scrollTop += map.top + ry * map.height - (scrollEl.getBoundingClientRect().top + scrollEl.clientHeight / 2);
}
minimap.addEventListener("pointerdown", e => {
  mmDrag = true;
  minimap.setPointerCapture(e.pointerId);
  mmMove(e);
});
minimap.addEventListener("pointermove", e => { if (mmDrag) mmMove(e); });
minimap.addEventListener("pointerup", () => { mmDrag = false; updateMinimap(); });
minimap.addEventListener("pointercancel", () => { mmDrag = false; });
document.getElementById("zoomIn").addEventListener("click", () => setZoom(zoom * 1.4));
document.getElementById("zoomOut").addEventListener("click", () => setZoom(zoom / 1.4));
document.getElementById("zoomFit").addEventListener("click", () => focusZone(null));

// 두 손가락 핀치 확대 (한 손가락 이동은 브라우저 기본 스크롤)
let pinch = null;
const touchDist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
scrollEl.addEventListener("touchstart", e => {
  if (e.touches.length === 2) pinch = { dist: touchDist(e.touches), zoom };
}, { passive: true });
scrollEl.addEventListener("touchmove", e => {
  if (!pinch || e.touches.length !== 2) return;
  e.preventDefault();
  const [a, b] = e.touches;
  setZoom(pinch.zoom * touchDist(e.touches) / pinch.dist, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
}, { passive: false });
scrollEl.addEventListener("touchend", e => { if (e.touches.length < 2) pinch = null; });
// iOS Safari의 페이지 전체 확대 제스처 막기 (지도 확대와 겹침)
document.addEventListener("gesturestart", e => e.preventDefault());

// 구역 칩: 누르면 그 구역이 화면에 꽉 차게 확대 (null이면 전체 보기)
const legendEl = document.getElementById("legend");
function focusZone(zone) {
  for (const chip of legendEl.children) chip.setAttribute("aria-pressed", String(chip.dataset.zone === (zone ?? "")));
  if (!zone) { setZoom(1); return; }
  const seats = SEATS.filter(s => s.zone === zone);
  const x1 = Math.min(...seats.map(s => s.x)), x2 = Math.max(...seats.map(s => s.x + s.w));
  const y1 = Math.min(...seats.map(s => s.y)), y2 = Math.max(...seats.map(s => s.y + s.h));
  const scale = mapEl.offsetWidth / zoom / MAP_WIDTH; // zoom 1일 때 원본 1px의 화면 크기
  setZoom(Math.min(scrollEl.clientWidth / ((x2 - x1) * scale), scrollEl.clientHeight / ((y2 - y1) * scale)) * 0.9);
  const rect = mapEl.getBoundingClientRect(), view = scrollEl.getBoundingClientRect();
  const s = rect.width / MAP_WIDTH;
  scrollEl.scrollTo({
    left: scrollEl.scrollLeft + rect.left + (x1 + x2) / 2 * s - (view.left + view.width / 2),
    top: scrollEl.scrollTop + rect.top + (y1 + y2) / 2 * s - (view.top + view.height / 2),
    behavior: "smooth",
  });
}
for (const [zone, label] of [["", "전체"], ...Object.entries(ZONE_LABEL)]) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "chip";
  chip.dataset.zone = zone;
  chip.setAttribute("aria-pressed", String(!zone));
  if (zone) {
    const dot = document.createElement("span");
    dot.className = "dot " + zone;
    chip.appendChild(dot);
  }
  chip.append(label);
  chip.addEventListener("click", () => focusZone(zone || null));
  legendEl.appendChild(chip);
}

// 모바일: 이름이 읽히는 2배로 확대한 상태로 시작 (화면 높이를 넘지 않게, 가로는 가운데)
const MOBILE_START_ZOOM = 2;
if (matchMedia("(max-width: 600px)").matches) {
  const pad = parseFloat(getComputedStyle(scrollEl).paddingTop) * 2;
  setZoom(Math.min(MOBILE_START_ZOOM, (scrollEl.clientHeight - pad) / (mapEl.offsetHeight / zoom)));
  scrollEl.scrollLeft = (scrollEl.scrollWidth - scrollEl.clientWidth) / 2;
}

popup.querySelector(".close").addEventListener("click", () => popup.close());
popup.addEventListener("click", e => { if (e.target === popup) popup.close(); });

// 목자·목원 이름 검색 → 해당 목장 좌석 강조
searchEl.addEventListener("input", () => {
  const q = searchEl.value.trim();
  let first = null;
  for (const seat of SEATS) {
    const btn = mapEl.querySelector(`[data-id="${seat.id}"]`);
    const hit = q && (seat.name.includes(q) || findRoster(seat).some(m => nameMatches(m["목원"], q)));
    btn.classList.toggle("match", !!hit);
    if (hit && !first) first = seat;
  }
  if (!first) return;
  selectSeat(first);
  mapEl.querySelector(`[data-id="${first.id}"]`).scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
});

// Supabase 연결 (config.js가 비어 있으면 null → 목데이터·로컬 불러오기만 사용)
const sb = window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
const authBtn = document.getElementById("authBtn");
const loadBtn = document.getElementById("loadBtn");
let signedIn = false;
let role = null; // 허용 목록의 역할: "viewer" | "leader" | "admin" | null
let mySeats = []; // 목자(leader)의 담당 좌석ID

async function refreshRole() {
  const { data: { session } } = await sb.auth.getSession();
  signedIn = !!session;
  role = null;
  mySeats = [];
  if (signedIn) {
    let { data, error } = await sb.from("pasture_map_access").select("role, seat_ids").maybeSingle();
    // seat_ids는 출석 마이그레이션이 만드는 열이다. 아직 없으면 role만 읽어 기존 기능(명단 불러오기)을 유지한다.
    if (error) ({ data } = await sb.from("pasture_map_access").select("role").maybeSingle());
    role = data?.role ?? null;
    mySeats = data?.seat_ids ?? [];
  }
  authBtn.hidden = false;
  loadBtn.hidden = role !== "admin"; // 명단 불러오기는 admin만
  applyAttendanceRole();
  authBtn.textContent = signedIn ? "로그아웃" : "로그인";
  authBtn.classList.toggle("primary", !signedIn); // 로그인만 강조, 로그아웃은 outline
}

function useMock(source) {
  const wb = XLSX.read(DEFAULT_MEMBERS_CSV, { type: "string" });
  setMembers(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" }), source);
}

// 기본 명단: 허용된 계정이면 서버 명단, 아니면 목데이터
async function useDefault() {
  // 서버 명단은 로그인 없이도 공개로 읽는다 (쓰기는 admin만)
  if (sb) {
    const { data, error } = await sb.from("pasture_map_roster").select("seat_id, member_masked, note");
    if (!error && data.length) {
      setMembers(data.map(r => ({ "좌석ID": r.seat_id ?? "", "목원": r.member_masked, "비고": r.note })), "서버 명단");
      return;
    }
    useMock(error ? "서버 명단을 불러오지 못해 목데이터를 표시합니다" : "서버 명단이 비어 있어 목데이터를 표시합니다");
    return;
  }
  useMock("목데이터 사용 중");
}

// 담당자(admin) 업로드: 목원 이름은 가리고, 목자 이름은 보내지 않고 좌석ID로 바꿔 서버 명단 전체 교체
function seatIdOf(row) {
  if (row["좌석ID"]) return row["좌석ID"];
  const same = SEATS.filter(s => s.name === row["목자"]);
  return same.length === 1 ? same[0].id : "";
}
async function uploadToServer(rows, fileName) {
  const members = rows.map(cleanRow).filter(r => r["목원"]);
  const payload = members.map(r => ({
    seat_id: seatIdOf(r),
    member_masked: maskName(r["목원"]),
    note: r["비고"] ?? "",
  })).filter(r => r.seat_id);
  const skipped = members.length - payload.length;
  const skipNote = skipped ? ` (좌석을 찾지 못한 ${skipped}명 제외)` : "";
  if (!confirm(`서버 명단 전체를 ${fileName}의 목원 ${payload.length}명으로 바꿉니다${skipNote}. 계속할까요?`)) return;
  const { data, error } = await sb.rpc("pasture_map_replace_roster", { rows: payload });
  // 오류 메시지에 행 내용(이름)이 섞일 수 있어 코드만 표시
  if (error) {
    statusEl.textContent = `서버에 올리지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return;
  }
  await useDefault();
  statusEl.textContent += ` · 방금 ${data}명 올림`;
}

// 모바일: 불러오기·로그인 버튼은 ⋯ 메뉴 안에
const headerEl = document.querySelector("header");
const menuBtn = document.getElementById("menuBtn");
function setMenu(open) {
  headerEl.classList.toggle("menu-open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
}
menuBtn.addEventListener("click", () => setMenu(!headerEl.classList.contains("menu-open")));
document.addEventListener("click", e => { if (!e.target.closest("#menuBtn")) setMenu(false); });

// 엑셀/CSV 불러오기: admin만 버튼이 보이고, 불러온 명단은 서버 명단을 교체한다
const fileInput = document.getElementById("fileInput");
loadBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file || !sb || role !== "admin") return;
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    await uploadToServer(rows, file.name);
  } catch (err) {
    statusEl.textContent = `파일을 읽지 못했습니다: ${err.message}`;
  }
  fileInput.value = "";
});

// 로그인: 이메일로 받은 링크를 누르면 이 페이지로 돌아와 로그인된다 (허용 목록에 없는 이메일은 계정을 만들지 않음)
const loginDlg = document.getElementById("login");
const loginForm = document.getElementById("loginForm");
const emailEl = document.getElementById("loginEmail");
const loginMsg = document.getElementById("loginMsg");
const loginSubmit = document.getElementById("loginSubmit");

authBtn.addEventListener("click", async () => {
  if (signedIn) {
    await sb.auth.signOut();
    await refreshRole();
    await useDefault();
    return;
  }
  loginMsg.textContent = "";
  loginDlg.showModal();
});

loginForm.addEventListener("submit", async e => {
  e.preventDefault();
  loginSubmit.disabled = true;
  const email = emailEl.value.trim().toLowerCase();
  // 링크가 지금 보고 있는 주소(로컬·실서버)로 돌아오게 한다
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
  });
  loginMsg.textContent = error
    ? "메일을 보내지 못했습니다. 등록된 이메일인지 확인하세요."
    : "메일을 보냈습니다. 메일의 'Sign in' 링크를 누르면 로그인됩니다.";
  loginSubmit.disabled = false;
});
loginDlg.querySelector(".close").addEventListener("click", () => loginDlg.close());
loginDlg.addEventListener("click", e => { if (e.target === loginDlg) loginDlg.close(); });

// 시작: 서버 명단(공개) → 목데이터 순
async function start() {
  if (!window.XLSX) {
    statusEl.textContent = "엑셀 라이브러리를 불러오지 못했습니다 (인터넷 연결 확인)";
    return;
  }
  if (sb) await refreshRole().catch(() => {});
  await useDefault();
  initCheckin(); // 명단을 불러온 뒤 QR 출석 화면 열기
}
// lucide 아이콘(CDN): <i data-lucide="이름">을 SVG로 바꾼다. CDN 실패 시 아이콘만 빠진다
if (window.lucide) lucide.createIcons({ attrs: { width: 16, height: 16, "aria-hidden": "true" } });
start();
