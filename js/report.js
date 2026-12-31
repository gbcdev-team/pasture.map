// 목장 보고: 목자(담당 목장)·admin이 목원별 출석·결석 사유와 목장 전체 기도 제목을 정리해 디모데 앱에 복사한다.
// 입력은 화면 메모리에 두고, '저장'을 눌렀을 때만 마스킹 이름 기준으로 서버(pasture_map_save_report)에 올린다. 기도 제목만 서버가 아닌 이 기기의 IndexedDB에 저장한다. localStorage·sessionStorage는 쓰지 않는다. sb·role·mySeats·findRoster·maskName은 app.js 전역이라 함수 안에서만 쓴다.
// reportBtn·reportDlg 선언은 attendance.js에 있다.
const REPORT_ITEMS = [
  { key: "onsite", label: "주일예배 현장" },
  { key: "online", label: "주일예배 온라인" },
  { key: "meeting", label: "목장 모임" },
];
const REPORT_DIRTY_NOTE = "목장·일자를 바꿔도 이 입력은 이 화면에 남아 있습니다.";
const REPORT_NEED_KEY_MSG = "목장과 일자를 선택하세요.";

const reportSeat = document.getElementById("reportSeat");
const reportDate = document.getElementById("reportDate");
const reportPlace = document.getElementById("reportPlace");
const reportLoad = document.getElementById("reportLoad");
const reportMsg = document.getElementById("reportMsg");
const reportList = document.getElementById("reportList");
const reportPrayer = document.getElementById("reportPrayer");
const reportPrayerCopy = document.getElementById("reportPrayerCopy");
const reportSave = document.getElementById("reportSave");
const reportSaved = document.getElementById("reportSaved");
const reportPrayerExport = document.getElementById("reportPrayerExport");
const reportPrayerImport = document.getElementById("reportPrayerImport");
const reportPrayerFile = document.getElementById("reportPrayerFile");
const PRAYER_BACKUP_VERSION = 1;
const PRAYER_KEY_RE = /^[A-Z]\d+\|\d{4}-\d{2}-\d{2}$/; // 좌석ID|일자
const PRAYER_FILE_MAX = 2 * 1024 * 1024;
const PRAYER_TEXT_MAX = 20000;
const PRAYER_ITEMS_MAX = 2000;
enhanceSelect(reportSeat);
enhanceSelect(reportSaved);
enhanceDate(reportDate);

// 목장·일자 키(`좌석ID|YYYY-MM-DD`)별 입력 상태. 페이지가 살아 있는 동안만 유지된다.
const reportStates = new Map();
let reportKey = null; // 지금 화면에 보이는 키

const reportKeyOf = (seatId, date) => `${seatId}|${date}`;

// 기도 제목은 서버에 올리지 않고 이 기기의 IndexedDB에만 둔다 (키: 좌석ID|일자). 실패해도 화면은 계속 동작한다.
let prayerDbPromise = null;
function openPrayerDb() {
  if (!prayerDbPromise) {
    prayerDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("no-indexeddb"));
      const req = indexedDB.open("pasture_map_prayer", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("prayers");
      req.onsuccess = () => {
        req.result.onversionchange = () => req.result.close(); // 다른 탭의 버전 올림을 막지 않는다
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    }).catch(err => {
      prayerDbPromise = null; // 실패를 캐시하지 않아 다음에 다시 열어 본다
      throw err;
    });
  }
  return prayerDbPromise;
}
async function prayerStore(mode) {
  const db = await openPrayerDb();
  return db.transaction("prayers", mode).objectStore("prayers");
}
const idbRequest = req => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function prayerGet(key) {
  try {
    return String((await idbRequest((await prayerStore("readonly")).get(key))) ?? "");
  } catch {
    return "";
  }
}
// 이 목장(좌석)으로 저장된 일자 목록 (키가 `좌석ID|일자`라서 접두사로 거른다)
async function prayerDays(seatId) {
  try {
    const keys = await idbRequest((await prayerStore("readonly")).getAllKeys());
    const prefix = `${seatId}|`;
    return keys.filter(k => typeof k === "string" && k.startsWith(prefix)).map(k => k.slice(prefix.length));
  } catch {
    return [];
  }
}
// 빈 값이면 지운다. 트랜잭션이 커밋(oncomplete)된 뒤에야 성공으로 돌려준다 (용량 부족은 커밋 때 드러난다).
async function prayerPut(key, text) {
  try {
    const db = await openPrayerDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("prayers", "readwrite");
      const store = tx.objectStore("prayers");
      if (text) store.put(text, key);
      else store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}
// 이 기기에 저장된 기도 제목 전체 [{ key, text }] (내보내기용)
async function prayerAll() {
  const store = await prayerStore("readonly");
  const [keys, vals] = await Promise.all([idbRequest(store.getAllKeys()), idbRequest(store.getAll())]);
  return keys.map((key, i) => ({ key: String(key), text: String(vals[i] ?? "") })).filter(it => it.text);
}
// 키가 없을 때만 넣는다 (이미 있으면 "kept", 읽기·쓰기 오류는 "failed"). 한 트랜잭션이라 사이에 다른 저장이 끼어도 덮어쓰지 않는다.
async function prayerAdd(key, text) {
  try {
    const db = await openPrayerDb();
    return await new Promise(resolve => {
      const tx = db.transaction("prayers", "readwrite");
      let res = "added";
      const req = tx.objectStore("prayers").add(text, key);
      req.onerror = e => {
        if (req.error?.name === "ConstraintError") {
          e.preventDefault(); // 트랜잭션을 중단하지 않는다
          res = "kept";
        }
      };
      tx.oncomplete = () => resolve(res);
      tx.onerror = tx.onabort = () => resolve(res === "kept" ? "kept" : "failed");
    });
  } catch {
    return "failed";
  }
}
const collapseText = text => text.replace(/\s+/g, " ").trim(); // 줄바꿈을 공백 하나로 접는다

function newMember() {
  return {
    status: { onsite: null, online: null, meeting: null }, // "present" | "absent" | null
    reason: { onsite: "", online: "", meeting: "" },
    touched: false, // 사용자가 출석 버튼을 한 번이라도 눌렀는지 (QR 자동 채움은 제외)
  };
}

function getReportState(seatId, date) {
  const key = reportKeyOf(seatId, date);
  if (!reportStates.has(key)) reportStates.set(key, { seatId, date, place: "", prayer: "", members: new Map(), saved: null, loaded: false });
  return reportStates.get(key);
}

function getMember(st, name) {
  if (!st.members.has(name)) st.members.set(name, newMember());
  return st.members.get(name);
}

const currentReportState = () => (reportKey ? reportStates.get(reportKey) : null);
const seatOfState = st => SEATS.find(s => s.id === st.seatId);

// 원문 목원 이름은 findRoster 결과에서 여기서만 읽고 곧바로 maskName()을 거친다. 다른 곳에서 findRoster 결과를 직접 쓰지 않는다.
// 같은 마스킹 이름은 한 카드로 합친다
function rosterNames(seat) {
  if (!seat) return [];
  return [...new Set(findRoster(seat).map(m => maskName(m["목원"])))];
}

// 사용자가 무언가 입력했는지 (QR로 자동 채운 출석은 입력으로 치지 않는다)
function isDirtyMember(m) {
  return m.touched || REPORT_ITEMS.some(item => m.reason[item.key].trim() !== "");
}
function isDirtyState(st) {
  return st.place.trim() !== "" || st.prayer.trim() !== "" || [...st.members.values()].some(isDirtyMember);
}
// 서버에 저장하거나 불러온 시점의 내용(st.saved)과 같으면 잃을 입력이 없다
const isUnsaved = st => isDirtyState(st) && serializeReport(st) !== st.saved;
const anyReportDirty = () => [...reportStates.values()].some(isUnsaved);

// 저장용 직렬화: 출석·사유를 입력한 목원만, 이름은 이미 마스킹된 키다
function reportMembersOf(st) {
  const out = {};
  for (const [name, m] of st.members) {
    const hasValue = REPORT_ITEMS.some(i => m.status[i.key] !== null || m.reason[i.key].trim() !== "");
    if (hasValue) out[name] = { status: m.status, reason: m.reason };
  }
  return out;
}
const serializeReport = st => JSON.stringify([st.place, st.prayer, reportMembersOf(st)]);

function setReportMsg(text, tone = "") {
  reportMsg.hidden = !text;
  reportMsg.textContent = text;
  reportMsg.className = `ck-msg ${tone}`.trim();
  if (text) reportMsg.scrollIntoView({ block: "nearest" }); // 목록 아래 버튼을 눌러도 결과가 보이게
}

// 목장·일자가 없을 때 화면을 비운다 (상태는 키별로 그대로 남는다)
function clearReportView(msg = "") {
  reportKey = null;
  reportPlace.value = "";
  reportPrayer.value = "";
  reportPrayer.disabled = true;
  reportList.replaceChildren();
  setReportMsg(msg, msg ? "warn" : "");
}

// 동적으로 만든 복사 버튼 아이콘을 SVG로 바꾼다 (카드를 DOM에 붙인 뒤 부른다)
const reportIcons = () => {
  if (window.lucide) lucide.createIcons({ attrs: { width: 16, height: 16, "aria-hidden": "true" } });
};

// 목원 카드 하나 (이름·항목별 출석 토글·결석 사유)
function buildCard(st, name) {
  const m = getMember(st, name);
  const li = document.createElement("li");
  li.className = "report-card";
  li.dataset.name = name; // 토글을 누른 카드만 다시 그리려고 찾는 용도
  const title = document.createElement("span");
  title.className = "report-name";
  title.textContent = name;
  li.append(title);

  for (const item of REPORT_ITEMS) {
    const row = document.createElement("div");
    row.className = "report-row";
    const label = document.createElement("span");
    label.className = "report-label";
    label.textContent = item.label;
    const group = document.createElement("div");
    group.className = "report-toggle";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", `${name} ${item.label}`);
    for (const [value, text] of [["present", "출석"], ["absent", "결석"]]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "report-opt";
      btn.dataset.item = item.key;
      btn.dataset.value = value;
      btn.textContent = text;
      btn.setAttribute("aria-pressed", String(m.status[item.key] === value));
      btn.addEventListener("click", () => toggleReportStatus(st, name, item.key, value));
      group.append(btn);
    }
    row.append(label, group);
    if (m.status[item.key] === "absent") {
      const reason = document.createElement("input");
      reason.type = "text";
      reason.className = "field";
      reason.placeholder = "결석 사유";
      reason.setAttribute("aria-label", `${name} ${item.label} 결석 사유`);
      reason.value = m.reason[item.key];
      reason.addEventListener("input", () => {
        m.reason[item.key] = reason.value;
      });
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn report-copy-one";
      copyBtn.dataset.copyItem = item.key;
      copyBtn.setAttribute("aria-label", `${name} ${item.label} 사유 복사`);
      const icon = document.createElement("i");
      icon.setAttribute("data-lucide", "copy");
      copyBtn.append(icon);
      copyBtn.addEventListener("click", () => copyReason(m, item.key));
      // 입력칸과 복사 버튼을 한 줄로 묶는다.
      const wrap = document.createElement("div");
      wrap.className = "report-reason";
      wrap.append(reason, copyBtn);
      row.append(wrap);
    }
    li.append(row);
  }

  return li;
}

function renderReportList() {
  const st = currentReportState();
  reportList.replaceChildren();
  if (!st) return;
  const names = rosterNames(seatOfState(st));
  if (!names.length) reportList.appendChild(emptyItem("등록된 목원이 없습니다."));
  for (const name of names) reportList.appendChild(buildCard(st, name));
  reportIcons();
}

// 같은 버튼을 다시 누르면 해제(null). 사유는 지우지 않고 칸만 숨긴다(다시 결석을 누르면 되살아난다). 카드 하나만 다시 그린다.
function toggleReportStatus(st, name, itemKey, value) {
  const m = getMember(st, name);
  m.status[itemKey] = m.status[itemKey] === value ? null : value;
  m.touched = true;
  const card = [...reportList.children].find(li => li.dataset.name === name);
  if (!card) return;
  const fresh = buildCard(st, name);
  card.replaceWith(fresh);
  reportIcons();
  fresh.querySelector(`[data-item="${itemKey}"][data-value="${value}"]`)?.focus();
}

// 클립보드 API가 막히면(권한·비보안 컨텍스트) 임시 textarea를 선택해 execCommand로 복사한다
async function copyReportText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 아래 대체 방법으로 넘어간다
  }
  // 열린 다이얼로그 안에 붙여야 showModal 상태에서도 선택·복사가 된다. iOS는 선택 범위를 따로 준다.
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  ta.style.fontSize = "16px";
  reportDlg.append(ta);
  let ok = false;
  try {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  } finally {
    ta.remove();
  }
  return ok;
}

async function copyAndReport(text) {
  const ok = await copyReportText(text);
  setReportMsg(ok ? "복사했습니다." : "복사하지 못했습니다.", ok ? "ok" : "error");
}

// 목원 한 명·한 항목의 결석 사유 글만 복사한다. 값은 클릭 시점에 읽는다.
async function copyReason(m, itemKey) {
  const text = collapseText(m.reason[itemKey]);
  if (!text) return setReportMsg("복사할 사유가 없습니다.", "warn");
  await copyAndReport(text);
}

// 날짜·목장의 QR 출석자를 '주일예배 현장 출석'으로 채운다. 이미 null이 아닌 값(사용자가 정한 값)은 건드리지 않는다.
async function loadQrAttendance(st, prefix = "") {
  const shownHere = () => reportKey === reportKeyOf(st.seatId, st.date);
  const show = (text, tone) => { if (shownHere()) setReportMsg(prefix + text, tone); };
  if (!sb) return show("서버에 연결되지 않아 QR 출석을 불러올 수 없습니다.", "error");

  reportLoad.disabled = true;
  const { ids, error } = await sessionIdsOnDay(new Date(`${st.date}T00:00:00`), st.seatId);
  if (error) {
    reportLoad.disabled = false;
    return show(`불러오지 못했습니다 (오류 ${error.code ?? "알 수 없음"})`, "error");
  }
  if (!ids.length) {
    reportLoad.disabled = false;
    return show("이 날짜에 QR 출석 기록이 없습니다.", "warn");
  }
  const { data, error: attError } = await sb.from("pasture_map_attendance").select("member_masked")
    .eq("seat_id", st.seatId).in("session_id", ids);
  reportLoad.disabled = false;
  if (attError || !data) return show(`불러오지 못했습니다 (오류 ${attError?.code ?? "알 수 없음"})`, "error");
  if (!data.length) return show("이 날짜에 QR 출석 기록이 없습니다.", "warn");

  const present = new Set(data.map(r => r.member_masked));
  const filled = [];
  for (const name of rosterNames(seatOfState(st))) {
    const m = getMember(st, name);
    if (present.has(name) && m.status.onsite === null) {
      m.status.onsite = "present";
      filled.push(name);
    }
  }
  if (shownHere()) {
    if (reportList.contains(document.activeElement)) {
      // 입력·포커스 중인 목록은 다시 그리지 않고, QR로 바뀐 카드만 새로 만든다 (입력 중인 카드는 다음 렌더에 반영)
      for (const name of filled) {
        const card = [...reportList.children].find(li => li.dataset.name === name);
        if (card && !card.contains(document.activeElement)) card.replaceWith(buildCard(st, name));
      }
      reportIcons();
    } else {
      renderReportList();
    }
  }
  show(`QR 출석 ${present.size}명을 불러왔습니다.`, "ok");
}

// 이 목장에 저장된 보고 일자 목록을 '저장된 보고' 선택창에 채운다 (지금 일자가 목록에 있으면 선택해 둔다)
async function refreshSavedList(seatId, date) {
  const blank = n => {
    const o = document.createElement("option");
    o.value = "";
    o.textContent = n ? `저장된 보고 ${n}건` : "저장된 보고 없음";
    return o;
  };
  const [res, local] = await Promise.all([
    sb ? sb.rpc("pasture_map_list_reports", { p_seat: seatId }) : { data: null, error: null },
    prayerDays(seatId),
  ]);
  if (reportSeat.value !== seatId) return; // 그 사이 목장이 바뀌었으면 버린다
  // 서버에 저장된 일자와 이 기기(IndexedDB)에 저장된 기도 제목 일자를 합쳐 최신순으로 보여 준다
  const days = [...new Set([...(res.error ? [] : res.data ?? []).map(r => r.report_day), ...local])].sort().reverse();
  reportSaved.replaceChildren(blank(days.length), ...days.map(day => {
    const o = document.createElement("option");
    o.value = day;
    o.textContent = day;
    return o;
  }));
  reportSaved.value = days.includes(date) ? date : "";
}

// 서버에 저장된 보고와 이 기기의 기도 제목을 이 키의 상태로 불러온다 (사용자가 이미 입력한 키는 덮어쓰지 않는다). 실패해도 QR 불러오기는 계속한다.
async function loadSavedReport(st) {
  if (st.loaded) return "";
  const [local, res] = await Promise.all([
    prayerGet(reportKeyOf(st.seatId, st.date)),
    sb ? sb.rpc("pasture_map_get_report", { p_seat: st.seatId, p_day: st.date }) : { data: null, error: null },
  ]);
  if (reportStates.get(reportKeyOf(st.seatId, st.date)) !== st) return ""; // 그 사이 캐시가 비워졌으면 버린다
  if (sb && !res.error) st.loaded = true;
  const saved = res.error ? null : res.data?.[0];
  const prayer = local;
  if (!saved && !prayer) return "";
  const info = "저장된 보고를 불러왔습니다.";
  if (isDirtyState(st)) return ""; // 이미 입력한 키는 덮어쓰지 않는다
  st.place = saved?.place ?? "";
  st.prayer = prayer;
  for (const [name, v] of Object.entries(saved?.members ?? {})) {
    const m = getMember(st, name);
    for (const { key } of REPORT_ITEMS) {
      const status = v?.status?.[key];
      m.status[key] = status === "present" || status === "absent" ? status : null;
      m.reason[key] = String(v?.reason?.[key] ?? "");
    }
  }
  st.saved = serializeReport(st);
  if (reportKey === reportKeyOf(st.seatId, st.date)) {
    reportPlace.value = st.place;
    reportPrayer.value = st.prayer;
    renderReportList();
  }
  return info;
}

// 현재 목장·일자의 보고를 서버에 저장한다 (같은 목장·일자는 덮어쓴다)
async function saveReport() {
  const st = currentReportState();
  if (!st) return setReportMsg(REPORT_NEED_KEY_MSG, "warn");
  if (!sb) return setReportMsg("서버에 연결되지 않아 저장할 수 없습니다.", "error");
  const snapshot = serializeReport(st);
  reportSave.disabled = true;
  // 기도 제목은 서버에 열이 없다. 이 기기의 IndexedDB에 먼저 저장하고, 실패하면 저장을 멈춘다.
  const prayerOk = await prayerPut(reportKeyOf(st.seatId, st.date), st.prayer.trim());
  if (!prayerOk) {
    reportSave.disabled = false;
    return setReportMsg("이 브라우저에 기도 제목을 저장하지 못해 저장을 멈췄습니다.", "error");
  }
  const { error } = await sb.rpc("pasture_map_save_report", {
    p_seat: st.seatId, p_day: st.date, p_place: st.place.trim(), p_members: reportMembersOf(st),
  });
  reportSave.disabled = false;
  if (error) return setReportMsg(`서버에 저장하지 못했습니다 (오류 ${error.code ?? "알 수 없음"}). 기도 제목은 이 기기에 저장했습니다.`, "error");
  st.saved = snapshot;
  st.loaded = true;
  setReportMsg("저장했습니다.", "ok");
  refreshSavedList(st.seatId, st.date);
}

// 목장·일자를 보여준다. 키의 상태를 불러 목록을 다시 그리고, QR 출석을 한 번 불러온다.
function showReportKey(seatId, date, note = "") {
  reportKey = reportKeyOf(seatId, date);
  const st = getReportState(seatId, date);
  reportPlace.value = st.place;
  reportPrayer.disabled = false;
  if (reportPrayer.value !== st.prayer) reportPrayer.value = st.prayer; // 같은 값이면 건드리지 않아 커서·포커스가 유지된다
  renderReportList();
  setReportMsg(note, note ? "warn" : "");
  refreshSavedList(seatId, date);
  loadSavedReport(st).then(info => {
    const prefix = [note, info].filter(Boolean).join(" ");
    loadQrAttendance(st, prefix ? `${prefix} ` : "");
  });
}

// 목장·일자가 바뀌면 키를 바꾼다. 지금 입력이 있으면 바꾸기 전에 안내만 남긴다 (상태는 키별로 보존)
function onReportKeyChange() {
  const seatId = reportSeat.value;
  const date = reportDate.value;
  if (!seatId || !date) return clearReportView(REPORT_NEED_KEY_MSG);
  if (reportKeyOf(seatId, date) === reportKey) return;
  const prev = currentReportState();
  const note = prev && isUnsaved(prev) ? REPORT_DIRTY_NOTE : "";
  showReportKey(seatId, date, note);
}

function openReport() {
  // 목자는 담당 목장만, admin은 전체 (attBtn 핸들러와 같은 필터)
  const seats = sortedSeats().filter(s => role === "admin" || mySeats.includes(s.id));
  const prev = reportSeat.value;
  reportSeat.replaceChildren(...seats.map(seatOption));
  if (seats.some(s => s.id === prev)) reportSeat.value = prev;
  if (!reportDate.value) reportDate.value = new Date().toLocaleDateString("sv-SE");
  reportDlg.showModal();
  if (!reportSeat.value) return clearReportView("담당 목장이 없습니다.");
  // 같은 키로 다시 열면 입력 상태를 그대로 둔다
  if (reportKeyOf(reportSeat.value, reportDate.value) !== reportKey) {
    showReportKey(reportSeat.value, reportDate.value);
  }
}

reportBtn.addEventListener("click", openReport);
reportSeat.addEventListener("change", onReportKeyChange);
reportDate.addEventListener("change", onReportKeyChange);
reportPlace.addEventListener("input", () => {
  const st = currentReportState();
  if (st) st.place = reportPlace.value;
});
reportSave.addEventListener("click", saveReport);
// 저장된 보고를 고르면 그 일자로 바꿔 불러온다
reportSaved.addEventListener("change", () => {
  if (!reportSaved.value) return;
  reportDate.value = reportSaved.value;
  onReportKeyChange();
});
reportLoad.addEventListener("click", () => {
  const st = currentReportState();
  if (!st) return setReportMsg(REPORT_NEED_KEY_MSG, "warn");
  loadQrAttendance(st);
});
reportPrayer.addEventListener("input", () => {
  const st = currentReportState();
  if (st) st.prayer = reportPrayer.value;
});
reportPrayerCopy.addEventListener("click", async () => {
  const st = currentReportState();
  if (!st) return setReportMsg(REPORT_NEED_KEY_MSG, "warn");
  const text = st.prayer.trim();
  if (!text) return setReportMsg("복사할 기도 제목이 없습니다.", "warn");
  await copyAndReport(text);
});

// CSV 한 칸: 따옴표로 감싸고, 엑셀이 수식으로 읽는 시작 문자(= + - @)는 앞에 '를 붙여 막는다 (가져올 때 다시 뗀다)
const csvCell = v => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
};
const unguardCell = s => s.replace(/^'(?=[=+\-@\t\r])/, "");

// 선택한 파일(JSON·CSV·엑셀)을 {key, text} 목록으로 바꾼다. 형식이 맞지 않으면 null
async function readPrayerFile(file) {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (ext === "json") {
    try {
      const data = JSON.parse(await file.text());
      return data?.version === PRAYER_BACKUP_VERSION && Array.isArray(data.items) ? data.items : null;
    } catch {
      return null;
    }
  }
  if (!["csv", "xlsx", "xls"].includes(ext) || !window.XLSX) return null;
  try {
    // 엑셀이 날짜로 바꿔 저장했어도 yyyy-mm-dd 문자열로 읽는다
    const wb = ext === "csv"
      ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string", raw: true })
      : XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: true });
    if (!rows.length || !("좌석ID" in rows[0] && "일자" in rows[0] && "기도제목" in rows[0])) return null;
    const dayOf = v => (v instanceof Date ? v.toLocaleDateString("sv-SE") : String(v).trim());
    return rows.map(r => ({
      key: `${String(r["좌석ID"]).trim()}|${dayOf(r["일자"])}`,
      text: unguardCell(String(r["기도제목"] ?? "")),
    }));
  } catch {
    return null;
  }
}

// 기도 제목 백업: 이 기기의 기도 제목을 CSV(엑셀로 열림)로 내보내고, 다른 기기·주소에서 CSV·엑셀·JSON으로 가져온다 (서버로는 보내지 않는다)
reportPrayerExport.addEventListener("click", async () => {
  if (!role) return setReportMsg("로그인한 뒤에 내보낼 수 있습니다.", "warn");
  let items;
  try {
    // 이 기기에는 다른 운영자가 저장한 목장 것도 있을 수 있어, 내 담당 목장만 내보낸다
    items = (await prayerAll()).filter(it => role === "admin" || mySeats.includes(it.key.split("|")[0]));
  } catch {
    return setReportMsg("이 브라우저의 기도 제목을 읽지 못했습니다.", "error");
  }
  if (!items.length) return setReportMsg("내보낼 기도 제목이 없습니다.", "warn");
  // UTF-8 BOM을 붙여야 엑셀에서 한글이 깨지지 않는다
  const lines = [["좌석ID", "일자", "기도제목"].map(csvCell).join(",")];
  for (const it of items) {
    const [seat, day] = it.key.split("|");
    lines.push([seat, day, it.text].map(csvCell).join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `prayer-backup-${new Date().toLocaleDateString("sv-SE")}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setReportMsg(`기도 제목 ${items.length}건을 내보냈습니다. 파일에는 적은 내용이 그대로 들어 있으니 이름을 가려서 적은 내용만 담고 안전한 곳에만 보관하세요.`, "ok");
});
reportPrayerImport.addEventListener("click", () => reportPrayerFile.click());
reportPrayerFile.addEventListener("change", async () => {
  const file = reportPrayerFile.files[0];
  reportPrayerFile.value = ""; // 같은 파일을 다시 골라도 change가 오게 한다
  if (!file) return;
  const bad = () => setReportMsg("기도 제목 백업 파일이 아닙니다.", "error");
  if (file.size > PRAYER_FILE_MAX) return bad();
  const items = await readPrayerFile(file);
  if (!items || items.length > PRAYER_ITEMS_MAX) return bad();
  if (!role) return setReportMsg("로그인한 뒤에 가져올 수 있습니다.", "warn");
  reportPrayerImport.disabled = reportPrayerExport.disabled = true; // 연속 실행 방지
  let added = 0, kept = 0, skipped = 0, failed = 0;
  const addedKeys = [];
  for (const it of items) {
    const key = String(it?.key ?? "");
    const text = typeof it?.text === "string" ? it.text.trim() : "";
    const [seat, day] = key.split("|");
    // 형식이 틀렸거나 없는 목장·날짜이거나 담당 목장이 아니면 건너뛴다
    if (!PRAYER_KEY_RE.test(key) || !text || text.length > PRAYER_TEXT_MAX || Number.isNaN(Date.parse(day))
      || !SEATS.some(s => s.id === seat) || !(role === "admin" || mySeats.includes(seat))) {
      skipped++;
      continue;
    }
    const res = await prayerAdd(key, text);
    if (res === "added") {
      added++;
      addedKeys.push(key);
    } else if (res === "kept") kept++;
    else failed++;
  }
  reportPrayerImport.disabled = reportPrayerExport.disabled = false;
  const parts = [`기도 제목 ${added}건을 가져왔습니다.`];
  if (kept) parts.push(`이미 있어 건너뜀 ${kept}건.`);
  if (skipped) parts.push(`형식·권한 문제로 건너뜀 ${skipped}건.`);
  if (failed) parts.push(`저장 실패 ${failed}건.`);
  const msg = parts.join(" ");
  // 입력이 없는 키는 캐시를 비워 새로 불러오게 하고, 입력 중인 키는 기도 제목이 비어 있을 때만 가져온 값을 채운다 (저장 때 지워지지 않게)
  for (const [k, st] of reportStates) {
    if (!isDirtyState(st)) reportStates.delete(k);
    else if (!st.prayer.trim() && addedKeys.includes(k)) {
      const v = await prayerGet(k);
      if (!st.prayer.trim()) st.prayer = v; // 읽는 사이 입력했다면 덮어쓰지 않는다
    }
  }
  if (reportSeat.value && reportDate.value) showReportKey(reportSeat.value, reportDate.value, msg);
  else setReportMsg(msg, failed ? "error" : "ok");
});

// 저장하지 않은 입력이 남아 있으면 페이지를 떠날 때 브라우저 경고를 띄운다
window.addEventListener("beforeunload", e => {
  if (!anyReportDirty()) return;
  e.preventDefault();
  e.returnValue = "";
});
