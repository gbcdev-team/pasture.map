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
const reportBtn = document.getElementById("reportBtn"); // 목장 보고 (report.js가 쓴다)
const reportDlg = document.getElementById("reportDlg");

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
  reportBtn.hidden = !staff;
  if (!staff) return;
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "전체 목장";
  const seats = sortedSeats().filter(s => role === "admin" || mySeats.includes(s.id));
  qrSeat.replaceChildren(...(role === "admin" ? [all] : []), ...seats.map(seatOption));
}

for (const dlg of [qrDlg, checkinDlg, attDlg, reportDlg]) {
  dlg.querySelector(".close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
}

// --- admin·목자: QR 만들기 ---
const qrSeat = document.getElementById("qrSeat");
enhanceSelect(qrSeat);
const qrCanvas = document.getElementById("qrCanvas");
const qrMeta = document.getElementById("qrMeta");
const qrStats = document.getElementById("qrStats");
const qrCount = document.getElementById("qrCount");
const qrUntil = document.getElementById("qrUntil");
const qrStart = document.getElementById("qrStart");
const qrEnd = document.getElementById("qrEnd");
const qrSave = document.getElementById("qrSave");
let qrSession = null; // { id, url, expires, seatId } — 토큰은 메모리에만 둔다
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
  qrSave.hidden = !live;
  qrStart.hidden = !!live; // 진행 중인 QR이 있으면 새로 만들지 않고 저장·종료만 보인다
  qrStats.hidden = !live;
  qrMeta.hidden = !!live; // 진행 중에는 상단 통계 칸이 상태를 보여준다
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
  qrCount.textContent = `${count ?? 0}명`;
  const e = qrSession.expires;
  qrUntil.textContent = e.getHours() === 0 && e.getMinutes() === 0 ? "오늘 자정까지" : `${timeText(e)}까지`;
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
  const endOfDay = new Date();
  endOfDay.setHours(24, 0, 0, 0); // 주일 하루 동안: 오늘 자정까지 유효
  const minutes = Math.max(5, Math.ceil((endOfDay - Date.now()) / 60000));
  const { data, error } = await sb.rpc("pasture_map_start_session", { p_minutes: minutes, p_label: label, p_seat: seatId || null });
  qrStart.disabled = false;
  if (error?.code === "PM001") { // 목자는 목장당 하루 한 번만 만들 수 있다 (서버가 검사)
    qrMeta.textContent = "오늘은 이미 출석 QR을 만들었습니다. 하루에 한 번만 만들 수 있습니다.";
    return;
  }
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
    seatId: seatId || "all",
  };
  showQr();
  updateQrMeta();
});

// 화면의 QR을 PNG로 저장한다. 휴대폰은 공유 시트('이미지 저장'), 컴퓨터는 바로 내려받기
qrSave.addEventListener("click", () => {
  if (!qrSession) return;
  qrCanvas.toBlob(async blob => {
    if (!blob) return;
    const name = `attendance-qr-${qrSession.seatId}-${new Date().toLocaleDateString("sv-SE")}.png`;
    const file = new File([blob], name, { type: "image/png" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e.name === "AbortError") return; // 사용자가 공유 시트를 닫음
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, "image/png");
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
enhanceSelect(ckSeat);
const ckList = document.getElementById("ckList");
const ckMsg = document.getElementById("ckMsg");
const ckDone = document.getElementById("ckDone");
ckDone.addEventListener("click", () => checkinDlg.close());
// 토큰은 로드 즉시 읽고 주소창에서 지운다 (이후 비동기 초기화 동안 주소에 남지 않게)
const checkinParams = new URLSearchParams(location.search);
const checkinToken = checkinParams.get(CHECKIN_PARAM);
const checkinSeat = checkinParams.get(SEAT_PARAM); // 목장 전용 QR이면 그 목장으로 고정 (검증은 서버가 한다)
if (checkinToken) history.replaceState(null, "", location.pathname);

// 결과 문구는 맨 위 배너로 보여 준다 (tone: ok | warn | error). 스크롤 중이어도 보이게 맨 위로 올린다.
function setCkMsg(text, tone = "") {
  ckMsg.textContent = text;
  ckMsg.className = `ck-msg ${tone}`.trim();
  ckDone.hidden = tone !== "ok" && tone !== "warn"; // 출석(또는 이미 출석)이 끝나면 확인 버튼으로 화면을 닫는다
  ckMsg.scrollIntoView({ block: "nearest" });
}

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
    setCkMsg("서버에 연결되지 않아 출석할 수 없습니다.", "error");
    return;
  }
  btn.disabled = true;
  const { data, error } = await sb.rpc("pasture_map_check_in", { p_token: checkinToken, p_seat: seatId, p_member: masked });
  btn.disabled = false;
  if (error) {
    setCkMsg(`출석 처리에 실패했습니다 (오류 ${error.code ?? "알 수 없음"})`, "error");
    return;
  }
  setCkMsg(CHECKIN_MSG[data] ?? "처리하지 못했습니다.", data === "ok" ? "ok" : data === "dup" ? "warn" : "error");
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

// --- admin·목자: 명단 팝업에 오늘 출석 라벨 ---
// 오늘 만든 세션(전체 목장용 + 해당 목장용)의 출석을 합쳐 이름 옆에 '출석'을 붙인다. 열람 권한이 없으면 아무것도 하지 않는다.
async function markTodayPresent(seat, ul) {
  if (!sb || (role !== "admin" && role !== "leader")) return;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const { data: sessions, error } = await sb.from("pasture_map_sessions")
    .select("id, seat_id").gte("created_at", today.toISOString());
  if (error || !sessions?.length) return;
  const ids = sessions.filter(s => !s.seat_id || s.seat_id === seat.id).map(s => s.id);
  if (!ids.length) return;
  const { data, error: attError } = await sb.from("pasture_map_attendance")
    .select("member_masked").eq("seat_id", seat.id).in("session_id", ids);
  if (attError || !data?.length || ul.dataset.seat !== seat.id) return; // 그 사이 다른 목장 팝업으로 바뀌었으면 무시
  const present = new Set(data.map(r => r.member_masked));
  for (const li of ul.querySelectorAll("li")) {
    const name = li.querySelector(".name");
    if (!name || !present.has(name.textContent)) continue;
    const badge = document.createElement("span");
    badge.className = "note present";
    badge.textContent = "출석";
    name.after(badge);
  }
}

// --- admin·목자: 목원 연간(한 회기) 출석 히스토리 ---
const pCount = document.getElementById("pCount");
const pList = document.getElementById("pList");
const pHistory = document.getElementById("pHistory");
const hBack = document.getElementById("hBack");
const hName = document.getElementById("hName");
const hSummary = document.getElementById("hSummary");
const hList = document.getElementById("hList");
const hChart = document.getElementById("hChart");
let historyReq = 0; // 늦게 도착한 응답이 다른 목원 화면을 덮어쓰지 않게 하는 번호

const dayKey = iso => new Date(iso).toLocaleDateString("sv-SE"); // 로컬 날짜 YYYY-MM-DD

// 그 목장에 적용되는 세션(전체용·해당 목장용)이 열린 날을 합쳐, 날짜별 출석 여부와 요약을 만든다
function buildHistory(sessions, attendance, seatId) {
  const sessionDay = new Map();
  const days = new Map();
  for (const s of sessions) {
    if (s.seat_id && s.seat_id !== seatId) continue;
    const day = dayKey(s.created_at);
    sessionDay.set(s.id, day);
    if (!days.has(day)) days.set(day, false);
  }
  for (const a of attendance) {
    const day = sessionDay.get(a.session_id);
    if (day) days.set(day, true);
  }
  const list = [...days].filter(([date]) => new Date(`${date}T00:00:00`).getDay() !== 1) // 월요일은 목록·집계에서 뺀다
    .map(([date, present]) => ({ date, present })).sort((a, b) => b.date.localeCompare(a.date));
  return { days: list, present: list.filter(d => d.present).length, total: list.length };
}

// 한 회기: 2026년 12월 ~ 2027년 11월 (12개월). 출석 집계·그래프·목록이 모두 이 기간만 다룬다
const TERM_START = { year: 2026, month: 11 }; // month는 0부터 (11 = 12월)
const TERM_MONTHS = 12;
const TERM_LABEL = "2026년 12월 ~ 2027년 11월";
function buildMonthly(days) {
  const months = [];
  for (let i = 0; i < TERM_MONTHS; i++) {
    const d = new Date(TERM_START.year, TERM_START.month + i, 1);
    months.push({ key: dayKey(d).slice(0, 7), month: d.getMonth() + 1, present: 0, total: 0 });
  }
  for (const day of days) {
    const m = months.find(x => x.key === day.date.slice(0, 7));
    if (!m) continue;
    m.total++;
    if (day.present) m.present++;
  }
  return months;
}

// 월별 출석률 막대 그래프 (막대 높이 = 출석률, 위 글자 = 출석/열린 횟수)
function renderChart(months) {
  hChart.replaceChildren(...months.map((m, i) => {
    const col = document.createElement("div");
    col.className = "bar-col";
    const val = document.createElement("span");
    val.className = "bar-val";
    val.textContent = m.total ? `${m.present}/${m.total}` : "–";
    const track = document.createElement("div");
    track.className = "bar-track";
    const bar = document.createElement("div");
    bar.className = m.key === dayKey(new Date()).slice(0, 7) ? "bar current" : "bar";
    bar.style.height = m.total ? `${Math.max(4, Math.round((m.present / m.total) * 100))}%` : "0";
    bar.style.setProperty("--i", i);
    track.append(bar);
    const label = document.createElement("span");
    label.className = "bar-label";
    label.textContent = `${m.month}월`;
    col.append(val, track, label);
    col.title = m.total ? `${m.month}월 ${m.present}/${m.total}회` : `${m.month}월 QR 기록 없음`;
    return col;
  }));
}

function dayLabel(key) {
  const date = new Date(`${key}T00:00:00`);
  const year = date.getFullYear() === new Date().getFullYear() ? "" : `${date.getFullYear()}년 `;
  const weekday = date.toLocaleDateString("ko-KR", { weekday: "short" });
  return `${year}${date.getMonth() + 1}월 ${date.getDate()}일 (${weekday})`;
}

// --- admin·목자: 목장 전체 목원 출석률 가로 막대 그래프 ---
const pRate = document.getElementById("pRate");
const pRateView = document.getElementById("pRateView");
const rSummary = document.getElementById("rSummary");
const rList = document.getElementById("rList");
let rateTarget = null; // { seat, names } — 지금 열린 명단 팝업의 목장과 마스킹된 목원 이름

// openPopup이 호출: staff가 아니면 null을 넘겨 버튼을 숨긴다
function setRateTarget(target) {
  rateTarget = target;
  pRate.hidden = !target;
}

async function showRateChart() {
  if (!rateTarget) return;
  const { seat, names } = rateTarget;
  const req = ++historyReq;
  pCount.hidden = true;
  pList.hidden = true;
  pRate.hidden = true;
  pHistory.hidden = true;
  pRateView.hidden = false;
  hBack.hidden = false;
  rSummary.textContent = "불러오는 중…";
  rList.replaceChildren();
  const since = new Date(TERM_START.year, TERM_START.month, 1);
  const until = new Date(TERM_START.year, TERM_START.month + TERM_MONTHS, 1);
  const [sess, att] = await Promise.all([
    sb.from("pasture_map_sessions").select("id, seat_id, created_at")
      .gte("created_at", since.toISOString()).lt("created_at", until.toISOString()),
    sb.from("pasture_map_attendance").select("session_id, member_masked").eq("seat_id", seat.id)
      .gte("checked_at", since.toISOString()).lt("checked_at", until.toISOString()),
  ]);
  if (req !== historyReq) return;
  const error = sess.error || att.error;
  if (error) {
    rSummary.textContent = `출석 기록을 불러오지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return;
  }
  const rows = [...new Set(names)].map(masked => {
    const { present, total } = buildHistory(sess.data, att.data.filter(a => a.member_masked === masked), seat.id);
    return { masked, present, total, rate: total ? present / total : 0 };
  }).sort((a, b) => b.rate - a.rate);
  const total = rows[0]?.total ?? 0;
  if (!total) {
    rSummary.textContent = `${TERM_LABEL} 출석 QR이 열린 기록이 없습니다.`;
    return;
  }
  const avg = Math.round((rows.reduce((sum, r) => sum + r.rate, 0) / rows.length) * 100);
  rSummary.textContent = `${TERM_LABEL} · 목장 평균 ${avg}% (QR ${total}회)`;
  rList.replaceChildren(...rows.map((r, i) => {
    const pct = Math.round(r.rate * 100);
    const li = document.createElement("li");
    li.className = "rate-row clickable";
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    const open = () => showMemberHistory(seat, r.masked);
    li.addEventListener("click", open);
    li.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = r.masked;
    const track = document.createElement("div");
    track.className = "rate-track";
    track.setAttribute("role", "img");
    track.setAttribute("aria-label", `${r.masked} 출석 ${r.present}/${r.total}회 ${pct}%`);
    const bar = document.createElement("div");
    bar.className = r.rate < 0.5 ? "rate-bar low" : "rate-bar";
    bar.style.width = `${pct}%`;
    bar.style.setProperty("--i", i);
    track.append(bar);
    const val = document.createElement("span");
    val.className = "rate-val";
    val.textContent = `${pct}% · ${r.present}/${r.total}`;
    li.append(name, track, val);
    return li;
  }));
}
pRate.addEventListener("click", showRateChart);

// 팝업을 열 때마다 목록 화면으로 되돌린다
function resetPopupView() {
  historyReq++;
  pHistory.hidden = true;
  pRateView.hidden = true;
  hBack.hidden = true;
  pCount.hidden = false;
  pList.hidden = false;
  pRate.hidden = !rateTarget;
}
hBack.addEventListener("click", resetPopupView);

async function showMemberHistory(seat, masked) {
  const req = ++historyReq;
  pCount.hidden = true;
  pList.hidden = true;
  pRate.hidden = true;
  pRateView.hidden = true;
  pHistory.hidden = false;
  hBack.hidden = false;
  hName.textContent = masked; // 목장 이름은 팝업 제목에 이미 있다
  hSummary.textContent = "불러오는 중…";
  hList.replaceChildren();
  hChart.replaceChildren();
  const since = new Date(TERM_START.year, TERM_START.month, 1);
  const until = new Date(TERM_START.year, TERM_START.month + TERM_MONTHS, 1);
  const [sess, att] = await Promise.all([
    sb.from("pasture_map_sessions").select("id, seat_id, created_at")
      .gte("created_at", since.toISOString()).lt("created_at", until.toISOString()),
    sb.from("pasture_map_attendance").select("session_id").eq("seat_id", seat.id).eq("member_masked", masked)
      .gte("checked_at", since.toISOString()).lt("checked_at", until.toISOString()),
  ]);
  if (req !== historyReq) return;
  const error = sess.error || att.error;
  if (error) {
    hSummary.textContent = `출석 기록을 불러오지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return;
  }
  const { days, present, total } = buildHistory(sess.data, att.data, seat.id);
  if (!total) {
    hSummary.textContent = `${TERM_LABEL} 출석 QR이 열린 기록이 없습니다.`;
    return;
  }
  hSummary.textContent = `${TERM_LABEL} 출석 ${present}/${total}회 (${Math.round((present / total) * 100)}%)`;
  renderChart(buildMonthly(days));
  hList.replaceChildren(...days.map(d => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = dayLabel(d.date);
    const state = document.createElement("span");
    state.className = d.present ? "note present" : "note";
    state.textContent = d.present ? "출석" : "결석";
    li.append(name, state);
    return li;
  }));
}

// --- admin·목자: 출석 기록 보기 ---
const attSession = document.getElementById("attSession");
enhanceSelect(attSession);
const attSeat = document.getElementById("attSeat");
enhanceSelect(attSeat);
const attCount = document.getElementById("attCount");
const attList = document.getElementById("attList");
const attMsg = document.getElementById("attMsg");
const attEdit = document.getElementById("attEdit");
const attEditText = document.getElementById("attEditText");
const attEditOk = document.getElementById("attEditOk");
const attEditNo = document.getElementById("attEditNo");
const attHint = document.getElementById("attHint");
let attPending = null; // 누른 목원 { seatId, masked, present }: 확인 칸에서 취소·처리를 기다린다

const EDIT_MSG = {
  ok: "출석을 고쳤습니다.",
  dup: "이미 출석으로 기록되어 있습니다.",
  none: "취소할 출석 기록이 없습니다.",
  wrong_seat: "이 예배는 해당 목장에 적용되지 않습니다.",
  unknown_member: "명단에서 찾지 못했습니다.",
};

// 그 날(로컬 자정~다음 자정)에 열린 세션 중 그 목장에 적용되는 세션 id들. 실패하면 error를 담아 돌려준다.
async function sessionIdsOnDay(day, seatId) {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const { data, error } = await sb.from("pasture_map_sessions").select("id, seat_id")
    .gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  if (error || !data) return { ids: [], error: error ?? { code: "알 수 없음" } };
  return { ids: data.filter(x => !x.seat_id || x.seat_id === seatId).map(x => x.id), error: null };
}

// 선택한 예배와 같은 날, 그 목장에 적용되는 세션 id들. 출석 히스토리가 날짜 단위라 보기·취소도 날짜 단위로 맞춘다.
async function daySessionIds(seatId) {
  const created = attSession.selectedOptions[0]?.dataset.created;
  if (!created) return [attSession.value];
  const { ids, error } = await sessionIdsOnDay(new Date(created), seatId);
  if (error) return [attSession.value];
  return ids.includes(attSession.value) ? ids : [attSession.value, ...ids];
}

function setAttMsg(text, tone = "") {
  attMsg.hidden = !text;
  attMsg.textContent = text;
  attMsg.className = `ck-msg ${tone}`.trim();
}
function closeAttEdit() {
  attPending = null;
  attEdit.hidden = true;
}

// 출석 기록 수정(admin·목자): 서버 함수가 담당 목장인지 다시 확인한다
async function applyAttEdit() {
  const edit = attPending;
  if (!edit) return;
  attEditOk.disabled = true;
  const call = session => sb.rpc("pasture_map_set_attendance", {
    p_session: session, p_seat: edit.seatId, p_member: edit.masked, p_present: !edit.present,
  });
  const targets = edit.present ? await daySessionIds(edit.seatId) : [attSession.value];
  const results = await Promise.all(targets.map(call));
  attEditOk.disabled = false;
  closeAttEdit();
  const failed = results.find(r => r.error);
  if (failed) {
    setAttMsg(`출석을 고치지 못했습니다 (오류 ${failed.error.code ?? "알 수 없음"})`, "error");
    return;
  }
  const codes = results.map(r => r.data);
  const code = codes.includes("ok") ? "ok" : codes[0];
  setAttMsg(EDIT_MSG[code] ?? "처리하지 못했습니다.", code === "ok" ? "ok" : "warn");
  await renderAttendance();
}
attEditOk.addEventListener("click", applyAttEdit);
attEditNo.addEventListener("click", closeAttEdit);

async function renderAttendance() {
  attList.replaceChildren();
  attCount.textContent = "";
  attHint.hidden = true;
  closeAttEdit();
  const seat = SEATS.find(s => s.id === attSeat.value);
  if (!attSession.value || !seat) return;
  const sessionIds = await daySessionIds(seat.id);
  const { data, error } = await sb.from("pasture_map_attendance").select("member_masked")
    .in("session_id", sessionIds).eq("seat_id", seat.id);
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
    const ask = () => {
      const isPresent = present.has(masked);
      attPending = { seatId: seat.id, masked, present: isPresent };
      attEditText.textContent = isPresent ? `${masked} 님의 이날 출석을 모두 취소할까요?` : `${masked} 님을 출석으로 처리할까요?`;
      attEditOk.textContent = isPresent ? "출석 취소" : "출석 처리";
      attEdit.hidden = false;
      attEdit.scrollIntoView({ block: "nearest" });
    };
    li.className = "clickable";
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    li.addEventListener("click", ask);
    li.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ask(); }
    });
    attList.appendChild(li);
  });
  attHint.hidden = !list.length;
}

// 예배 목록(select)을 서버에서 다시 채운다. 처음 열 때와 예배를 삭제한 뒤에 쓴다. 실패하면 false
async function loadAttSessions() {
  const { data, error } = await sb.from("pasture_map_sessions").select("id, label, created_at")
    .order("created_at", { ascending: false }).limit(30);
  if (error) {
    attSession.replaceChildren();
    attSeat.replaceChildren();
    attList.replaceChildren();
    attCount.textContent = `예배 목록을 불러오지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`;
    return false;
  }
  attSession.replaceChildren(...data.map(s => {
    const opt = document.createElement("option");
    opt.value = s.id;
    // 날짜 라벨(YYYY-MM-DD)이면 요일을 덧붙인다. 그 밖의 라벨(예: 출석 보정)은 그대로 둔다
    const isDate = /^\d{4}-\d{2}-\d{2}$/.test(s.label);
    const weekday = isDate ? ` (${new Date(`${s.label}T00:00:00`).toLocaleDateString("ko-KR", { weekday: "short" })})` : "";
    opt.dataset.created = s.created_at;
    opt.textContent = `${s.label || "예배"}${weekday} ${timeText(new Date(s.created_at))}`;
    return opt;
  }));
  const prevSeat = attSeat.value;
  const seats = sortedSeats().filter(s => role === "admin" || mySeats.includes(s.id));
  attSeat.replaceChildren(...seats.map(seatOption));
  if (seats.some(s => s.id === prevSeat)) attSeat.value = prevSeat;
  return true;
}

attBtn.addEventListener("click", async () => {
  closeAttDel();
  const ok = await loadAttSessions();
  setAttMsg("");
  attDlg.showModal();
  if (ok) renderAttendance();
});

// --- 잘못 만든 예배(QR) 삭제: 서버가 권한(admin·만든 목자)과 출석 0건을 다시 확인한다 ---
const attDelete = document.getElementById("attDelete");
const attDel = document.getElementById("attDel");
const attDelOk = document.getElementById("attDelOk");
const attDelNo = document.getElementById("attDelNo");
const DEL_MSG = {
  ok: "예배를 삭제했습니다.",
  has_attendance: "출석 기록이 있어 삭제할 수 없습니다.",
  forbidden: "내가 만든 QR만 삭제할 수 있습니다.",
  invalid: "이미 삭제되었거나 없는 예배입니다.",
};
function closeAttDel() {
  attDel.hidden = true;
}
attDelete.addEventListener("click", () => {
  if (!attSession.value) return;
  attDel.hidden = false;
  attDel.scrollIntoView({ block: "nearest" });
});
attDelNo.addEventListener("click", closeAttDel);
attDelOk.addEventListener("click", async () => {
  attDelOk.disabled = true;
  const { data, error } = await sb.rpc("pasture_map_delete_session", { p_session: attSession.value });
  attDelOk.disabled = false;
  closeAttDel();
  if (error) {
    setAttMsg(`삭제하지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`, "error");
    return;
  }
  const done = data === "ok";
  if (done && await loadAttSessions()) renderAttendance();
  setAttMsg(DEL_MSG[data] ?? "처리하지 못했습니다.", done ? "ok" : "warn");
});
attSession.addEventListener("change", () => { setAttMsg(""); closeAttDel(); renderAttendance(); });
attSeat.addEventListener("change", () => { setAttMsg(""); renderAttendance(); });
