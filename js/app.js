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
    const hit = q && (seat.name.includes(q) || findRoster(seat).some(m => nameMatches(m["목원"], q)));
    btn.classList.toggle("match", !!hit);
    if (hit && !first) first = btn;
  }
  if (first) first.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
});

// Supabase 연결 (config.js가 비어 있으면 null → 목데이터·로컬 불러오기만 사용)
const sb = window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
const authBtn = document.getElementById("authBtn");
const resetBtn = document.getElementById("resetBtn");
let signedIn = false;
let role = null; // 허용 목록의 역할: "viewer" | "admin" | null

async function refreshRole() {
  const { data: { session } } = await sb.auth.getSession();
  signedIn = !!session;
  role = null;
  if (signedIn) {
    const { data } = await sb.from("pasture_map_access").select("role").maybeSingle();
    role = data?.role ?? null;
  }
  authBtn.hidden = false;
  authBtn.textContent = signedIn ? "로그아웃" : "로그인";
}

// 로컬로 불러온 명단은 sessionStorage에만 보관 (새로고침 유지, 탭을 닫으면 삭제, 서버 전송 없음)
const SESSION_KEY = "uploadedRoster";
function saveSession(rows, fileName) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ rows, fileName })); } catch {}
}
function loadSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}
function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
}

function useUploaded(rows, fileName) {
  setMembers(rows, `불러온 파일: ${fileName} (이 탭을 닫으면 지워짐)`);
  resetBtn.hidden = false;
}
function useMock(source) {
  const wb = XLSX.read(DEFAULT_MEMBERS_CSV, { type: "string" });
  setMembers(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" }), source);
}

// 기본 명단: 허용된 계정이면 서버 명단, 아니면 목데이터
async function useDefault() {
  resetBtn.hidden = true;
  if (sb && role) {
    const { data, error } = await sb.from("pasture_map_roster").select("seat_id, member_masked, note");
    if (!error) {
      setMembers(data.map(r => ({ "좌석ID": r.seat_id ?? "", "목원": r.member_masked, "비고": r.note })), "서버 명단");
      return;
    }
    useMock("서버 명단을 불러오지 못해 목데이터를 표시합니다");
    return;
  }
  useMock(signedIn ? "접근 권한이 없는 계정입니다 · 목데이터 사용 중" : "목데이터 사용 중");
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
  clearSession();
  await useDefault();
  statusEl.textContent += ` · 방금 ${data}명 올림`;
}

// 엑셀/CSV 불러오기 (admin이면 서버로, 아니면 이 탭에서만)
const fileInput = document.getElementById("fileInput");
document.getElementById("loadBtn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file) return;
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    if (sb && role === "admin") {
      await uploadToServer(rows, file.name);
    } else {
      useUploaded(rows, file.name);
      saveSession(rows, file.name);
    }
  } catch (err) {
    statusEl.textContent = `파일을 읽지 못했습니다: ${err.message}`;
  }
  fileInput.value = "";
});
resetBtn.addEventListener("click", () => {
  clearSession();
  useDefault();
});

// 로그인: 이메일로 받은 6자리 코드 입력 (허용 목록에 없는 이메일은 계정을 만들지 않음)
const loginDlg = document.getElementById("login");
const loginForm = document.getElementById("loginForm");
const emailEl = document.getElementById("loginEmail");
const codeEl = document.getElementById("loginCode");
const loginMsg = document.getElementById("loginMsg");
const loginSubmit = document.getElementById("loginSubmit");

function showCodeStep(show) {
  codeEl.hidden = codeEl.labels[0].hidden = !show;
  codeEl.required = show;
  codeEl.value = "";
  emailEl.disabled = show;
  loginSubmit.textContent = show ? "로그인" : "코드 받기";
}

authBtn.addEventListener("click", async () => {
  if (signedIn) {
    await sb.auth.signOut();
    clearSession();
    await refreshRole();
    await useDefault();
    return;
  }
  showCodeStep(false);
  loginMsg.textContent = "";
  loginDlg.showModal();
});

loginForm.addEventListener("submit", async e => {
  e.preventDefault();
  loginSubmit.disabled = true;
  const email = emailEl.value.trim().toLowerCase();
  if (codeEl.hidden) {
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error) {
      loginMsg.textContent = "코드를 보내지 못했습니다. 등록된 이메일인지 확인하세요.";
    } else {
      showCodeStep(true);
      loginMsg.textContent = "메일로 받은 6자리 코드를 입력하세요.";
      codeEl.focus();
    }
  } else {
    const { error } = await sb.auth.verifyOtp({ email, token: codeEl.value.trim(), type: "email" });
    if (error) {
      loginMsg.textContent = "코드가 맞지 않거나 만료되었습니다.";
    } else {
      loginDlg.close();
      clearSession();
      await refreshRole();
      await useDefault();
    }
  }
  loginSubmit.disabled = false;
});
loginDlg.querySelector(".close").addEventListener("click", () => loginDlg.close());
loginDlg.addEventListener("click", e => { if (e.target === loginDlg) loginDlg.close(); });

// 시작: 이 탭에서 불러온 명단 → 서버 명단(허용 계정) → 목데이터 순
async function start() {
  if (!window.XLSX) {
    statusEl.textContent = "엑셀 라이브러리를 불러오지 못했습니다 (인터넷 연결 확인)";
    return;
  }
  if (sb) await refreshRole().catch(() => {});
  const saved = loadSession();
  if (saved && Array.isArray(saved.rows)) useUploaded(saved.rows, saved.fileName);
  else await useDefault();
}
start();
