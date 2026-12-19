// QR 출석: admin(전체·목장별)과 목자(담당 목장)가 QR을 만들고, 목원이 QR로 들어와 본인을 눌러 출석한다.
// app.js보다 먼저 로드된다. sb·role·mySeats·findRoster·maskName·SEATS는 app.js 전역이며 함수가 호출될 때 쓴다.
const CHECKIN_PARAM = "checkin";
const SEAT_PARAM = "seat";
const CHECKIN_MSG = {
  ok: "출석했습니다.",
  dup: "이미 출석했습니다.",
  expired: "출석 시간이 끝났습니다. 담당자에게 문의하세요.",
  invalid: "올바르지 않은 QR입니다. 담당자에게 새 QR을 요청하세요.",
  wrong_seat: "이 QR은 다른 목장용입니다. 우리 목장 QR을 받으세요.",
  unknown_member: "명단에서 찾지 못했습니다.",
};

const qrBtn = document.getElementById("qrBtn");
const bookQr = document.getElementById("bookQr"); // 하단 예매 바의 QR 아이콘 버튼
const attBtn = document.getElementById("attBtn");
const qrDlg = document.getElementById("qrDlg");
const checkinDlg = document.getElementById("checkinDlg");
const attDlg = document.getElementById("attDlg");

const sortedSeats = () => [...SEATS].sort((a, b) => a.id.localeCompare(b.id));
const seatOption = seat => {
  const opt = document.createElement("option");
  opt.value = seat.id;
  opt.textContent = `${seat.name} 목장`;
  return opt;
};
const emptyItem = text => {
  const li = document.createElement("li");
  li.className = "empty";
  li.textContent = text;
  return li;
};
const timeText = date => date.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

// 역할에 따라 메뉴 버튼 표시: QR 만들기·기록 보기 모두 admin·목자. 목자는 담당 목장만 고른다.
function applyAttendanceRole() {
  const staff = role === "admin" || role === "leader";
  qrBtn.hidden = !staff;
  bookQr.hidden = !staff;
  attBtn.hidden = !staff;
  if (!staff) return;
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "전체 목장";
  const seats = sortedSeats().filter(s => role === "admin" || mySeats.includes(s.id));
  qrSeat.replaceChildren(...(role === "admin" ? [all] : []), ...seats.map(seatOption));
}

for (const dlg of [qrDlg, checkinDlg, attDlg]) {
  dlg.querySelector(".close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
}

// --- admin·목자: QR 만들기 ---
const qrSeat = document.getElementById("qrSeat");
const qrCanvas = document.getElementById("qrCanvas");
const qrMeta = document.getElementById("qrMeta");
const qrStart = document.getElementById("qrStart");
const qrEnd = document.getElementById("qrEnd");
let qrSession = null; // { id, url, expires } — 토큰은 메모리에만 둔다
let qrTimer = null;

function drawQr(canvas, text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const quiet = 4;
  const count = qr.getModuleCount() + quiet * 2;
  const cell = Math.floor(560 / count);
  canvas.width = canvas.height = cell * count;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let r = 0; r < count - quiet * 2; r++) {
    for (let c = 0; c < count - quiet * 2; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    }
  }
}

function showQr() {
  const live = qrSession && qrSession.expires > new Date();
  qrCanvas.hidden = !live;
  qrEnd.hidden = !live;
  qrSeat.disabled = live; // 진행 중인 QR의 목장은 바꾸지 못한다 (끝낸 뒤 새로 만든다)
  if (live) drawQr(qrCanvas, qrSession.url);
}

// 만료 시각과 출석 인원(개수만)을 주기적으로 갱신
async function updateQrMeta() {
  if (!qrSession) return;
  if (qrSession.expires <= new Date()) {
    qrMeta.textContent = "출석이 종료되었습니다.";
    showQr();
    return;
  }
  const { count } = await sb.from("pasture_map_attendance")
    .select("id", { count: "exact", head: true }).eq("session_id", qrSession.id);
  qrMeta.textContent = `${timeText(qrSession.expires)}까지 유효 · 출석 ${count ?? 0}명`;
}

function openQrDialog() {
  // 선택해 둔 목장이 대상 목록에 있으면 미리 골라 준다 (진행 중인 QR이 있으면 그대로 둔다)
  if (!qrSeat.disabled && selected && [...qrSeat.options].some(o => o.value === selected.id)) {
    qrSeat.value = selected.id;
  }
  qrDlg.showModal();
  showQr();
  updateQrMeta();
  qrTimer = setInterval(updateQrMeta, 5000);
}
qrBtn.addEventListener("click", openQrDialog);
bookQr.addEventListener("click", openQrDialog);
qrDlg.addEventListener("close", () => clearInterval(qrTimer));

qrStart.addEventListener("click", async () => {
  qrStart.disabled = true;
  const label = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD
  const seatId = qrSeat.value;
  const { data, error } = await sb.rpc("pasture_map_start_session", { p_minutes: 180, p_label: label, p_seat: seatId || null });
  qrStart.disabled = false;
  if (error || !data?.length) {
    qrMeta.textContent = `QR을 만들지 못했습니다 (오류 ${error?.code ?? "알 수 없음"})`;
    return;
  }
  const [s] = data;
  const seatQuery = seatId ? `&${SEAT_PARAM}=${encodeURIComponent(seatId)}` : "";
  qrSession = {
    id: s.session_id,
    url: `${location.origin}${location.pathname}?${CHECKIN_PARAM}=${s.token}${seatQuery}`,
    expires: new Date(s.expires_at),
  };
  showQr();
  updateQrMeta();
});

qrEnd.addEventListener("click", async () => {
  if (!qrSession) return;
  const { error } = await sb.rpc("pasture_map_end_session", { p_session: qrSession.id });
  if (error) {
    qrMeta.textContent = `종료하지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return;
  }
  qrSession.expires = new Date();
  updateQrMeta();
});

// --- 목원: QR로 들어와 본인 선택 ---
const ckSeat = document.getElementById("ckSeat");
const ckList = document.getElementById("ckList");
const ckMsg = document.getElementById("ckMsg");
// 토큰은 로드 즉시 읽고 주소창에서 지운다 (이후 비동기 초기화 동안 주소에 남지 않게)
const checkinParams = new URLSearchParams(location.search);
const checkinToken = checkinParams.get(CHECKIN_PARAM);
const checkinSeat = checkinParams.get(SEAT_PARAM); // 목장 전용 QR이면 그 목장으로 고정 (검증은 서버가 한다)
if (checkinToken) history.replaceState(null, "", location.pathname);

function renderPick() {
  ckList.replaceChildren();
  const seat = SEATS.find(s => s.id === ckSeat.value);
  if (!seat) return;
  const list = findRoster(seat);
  if (!list.length) ckList.appendChild(emptyItem("등록된 목원이 없습니다."));
  for (const m of list) {
    const masked = maskName(m["목원"]);
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn pick-btn";
    btn.textContent = masked;
    btn.addEventListener("click", () => checkIn(seat.id, masked, btn));
    li.appendChild(btn);
    ckList.appendChild(li);
  }
}

async function checkIn(seatId, masked, btn) {
  if (!sb) {
    ckMsg.textContent = "서버에 연결되지 않아 출석할 수 없습니다.";
    return;
  }
  btn.disabled = true;
  const { data, error } = await sb.rpc("pasture_map_check_in", { p_token: checkinToken, p_seat: seatId, p_member: masked });
  btn.disabled = false;
  if (error) {
    ckMsg.textContent = `출석 처리에 실패했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return;
  }
  ckMsg.textContent = CHECKIN_MSG[data] ?? "처리하지 못했습니다.";
  if (data === "ok" || data === "dup") btn.classList.add("done");
}

ckSeat.addEventListener("change", renderPick);

// 로드 때 토큰이 있었으면 출석 화면을 연다
function initCheckin() {
  if (!checkinToken) return;
  const first = document.createElement("option");
  first.value = "";
  first.textContent = "목장을 선택하세요";
  ckSeat.replaceChildren(first, ...sortedSeats().map(seatOption));
  ckList.replaceChildren();
  if (SEATS.some(s => s.id === checkinSeat)) {
    ckSeat.value = checkinSeat;
    ckSeat.disabled = true;
    renderPick();
  }
  checkinDlg.showModal();
}

// --- admin·목자: 출석 기록 보기 ---
const attSession = document.getElementById("attSession");
const attSeat = document.getElementById("attSeat");
const attCount = document.getElementById("attCount");
const attList = document.getElementById("attList");

async function renderAttendance() {
  attList.replaceChildren();
  attCount.textContent = "";
  const seat = SEATS.find(s => s.id === attSeat.value);
  if (!attSession.value || !seat) return;
  const { data, error } = await sb.from("pasture_map_attendance").select("member_masked")
    .eq("session_id", attSession.value).eq("seat_id", seat.id);
  if (error) {
    attCount.textContent = `출석 기록을 불러오지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return;
  }
  const present = new Set(data.map(r => r.member_masked));
  const list = findRoster(seat);
  attCount.textContent = `출석 ${present.size}명 · 목원 ${list.length}명`;
  if (!list.length) attList.appendChild(emptyItem("등록된 목원이 없습니다."));
  list.forEach((m, i) => {
    const masked = maskName(m["목원"]);
    const li = document.createElement("li");
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = i + 1;
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = masked;
    const state = document.createElement("span");
    state.className = present.has(masked) ? "note present" : "note";
    state.textContent = present.has(masked) ? "출석" : "미출석";
    li.append(num, name, state);
    attList.appendChild(li);
  });
}

attBtn.addEventListener("click", async () => {
  const { data, error } = await sb.from("pasture_map_sessions").select("id, label, created_at")
    .order("created_at", { ascending: false }).limit(30);
  if (error) {
    attSession.replaceChildren();
    attSeat.replaceChildren();
    attList.replaceChildren();
    attCount.textContent = `예배 목록을 불러오지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    attDlg.showModal();
    return;
  }
  attSession.replaceChildren(...data.map(s => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = `${s.label || "예배"} ${timeText(new Date(s.created_at))}`;
    return opt;
  }));
  const seats = sortedSeats().filter(s => role === "admin" || mySeats.includes(s.id));
  attSeat.replaceChildren(...seats.map(seatOption));
  attDlg.showModal();
  renderAttendance();
});
attSession.addEventListener("change", renderAttendance);
attSeat.addEventListener("change", renderAttendance);
