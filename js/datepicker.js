// shadcn Calendar(Popover) 모양의 날짜 선택창. 원본 <input type="date">는 숨겨 두고 값(YYYY-MM-DD)·change를 그대로 쓴다.
const DATE_WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const pad2 = n => String(n).padStart(2, "0");
const toISO = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`; // m은 0부터

function enhanceDate(input) {
  const wrap = document.createElement("div");
  wrap.className = "ui-select";
  input.before(wrap);
  wrap.append(input);
  input.classList.add("ui-select-native");
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "ui-select-trigger";
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  const label = document.createElement("span");
  label.className = "ui-select-label";
  const icon = document.createElement("i");
  icon.dataset.lucide = "calendar";
  trigger.append(label, icon);
  wrap.append(trigger);

  const labelledBy = document.querySelector(`label[for="${input.id}"]`);
  if (labelledBy) labelledBy.addEventListener("click", () => trigger.focus());

  const panel = document.createElement("div");
  panel.className = "ui-cal";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "날짜 선택");
  const head = document.createElement("div");
  head.className = "ui-cal-head";
  const prev = document.createElement("button");
  const next = document.createElement("button");
  const title = document.createElement("div");
  title.className = "ui-cal-title";
  title.setAttribute("aria-live", "polite");
  for (const [btn, name, text] of [[prev, "chevron-left", "이전 달"], [next, "chevron-right", "다음 달"]]) {
    btn.type = "button";
    btn.className = "ui-cal-nav";
    btn.setAttribute("aria-label", text);
    const i = document.createElement("i");
    i.dataset.lucide = name;
    btn.append(i);
  }
  head.append(prev, title, next);
  const grid = document.createElement("div");
  grid.className = "ui-cal-grid";
  grid.setAttribute("role", "grid");
  const foot = document.createElement("div");
  foot.className = "ui-cal-foot";
  const todayBtn = document.createElement("button");
  todayBtn.type = "button";
  todayBtn.className = "btn";
  todayBtn.textContent = "오늘";
  foot.append(todayBtn);
  panel.append(head, grid, foot);
  wrap.append(panel); // 입력칸 바로 아래에 펼쳐 팝업 안에서 같이 스크롤되게 한다 (떠 있는 팝오버는 팝업 밖으로 넘친다)

  let viewY = 0;
  let viewM = 0; // 보이는 달 (0부터)
  let focusISO = ""; // 키보드로 짚은 날
  const icons = () => { if (window.lucide) lucide.createIcons({ attrs: { width: 16, height: 16, "aria-hidden": "true" } }); };
  const todayISO = () => new Date().toLocaleDateString("sv-SE");

  function syncTrigger() {
    const v = input.value;
    label.textContent = v ? v.replaceAll("-", ". ") + "." : "날짜 선택";
    label.classList.toggle("placeholder", !v);
    trigger.disabled = input.disabled;
  }

  function render() {
    title.textContent = `${viewY}년 ${viewM + 1}월`;
    const first = new Date(viewY, viewM, 1);
    const start = new Date(viewY, viewM, 1 - first.getDay()); // 그 주 일요일부터 6주
    const today = todayISO();
    const cells = DATE_WEEKDAYS.map(w => {
      const h = document.createElement("div");
      h.className = "ui-cal-wd";
      h.textContent = w;
      return h;
    });
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = toISO(d.getFullYear(), d.getMonth(), d.getDate());
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ui-cal-day";
      b.dataset.date = iso;
      b.textContent = d.getDate();
      b.tabIndex = iso === focusISO ? 0 : -1;
      if (d.getMonth() !== viewM) b.classList.add("outside");
      if (iso === today) b.classList.add("today");
      if (iso === input.value) b.setAttribute("aria-pressed", "true");
      b.setAttribute("aria-label", `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`);
      cells.push(b);
    }
    grid.replaceChildren(...cells);
    icons();
  }

  function show(iso) {
    const [y, m] = iso.split("-").map(Number);
    viewY = y;
    viewM = m - 1;
    focusISO = iso;
    render();
  }

  function open() {
    if (input.disabled || !panel.hidden) return;
    show(input.value || todayISO());
    panel.hidden = false;
    panel.scrollIntoView({ block: "nearest" }); // 달력 전체가 보이게 팝업을 스크롤한다
    trigger.setAttribute("aria-expanded", "true");
    panel.querySelector(".ui-cal-day[tabindex='0']")?.focus();
    document.addEventListener("pointerdown", onOutside, true);
  }

  function close(focus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onOutside, true);
    if (focus === true) trigger.focus();
  }

  function onOutside(e) {
    if (!panel.contains(e.target) && !trigger.contains(e.target)) close();
  }

  function choose(iso) {
    close(true);
    if (iso === input.value) return;
    input.value = iso;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const moveMonth = delta => {
    const d = new Date(viewY, viewM + delta, 1);
    show(toISO(d.getFullYear(), d.getMonth(), 1));
  };

  trigger.addEventListener("click", () => (panel.hidden ? open() : close(true)));
  prev.addEventListener("click", () => moveMonth(-1));
  next.addEventListener("click", () => moveMonth(1));
  todayBtn.addEventListener("click", () => choose(todayISO()));
  grid.addEventListener("click", e => {
    const day = e.target.closest(".ui-cal-day");
    if (day) choose(day.dataset.date);
  });

  // 화살표로 날짜를 옮기고(달이 넘어가면 달도 넘김) Enter/Space는 버튼 기본 동작으로 선택한다
  panel.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(true); }
    if (e.key === "Tab") return close();
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step || !e.target.classList.contains("ui-cal-day")) return;
    e.preventDefault();
    const [y, m, d] = focusISO.split("-").map(Number);
    const nd = new Date(y, m - 1, d + step);
    show(toISO(nd.getFullYear(), nd.getMonth(), nd.getDate()));
    panel.querySelector(".ui-cal-day[tabindex='0']")?.focus();
  });
  trigger.addEventListener("keydown", e => {
    if (panel.hidden && ["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); open(); }
  });

  // 코드가 input.value를 바꿔도 표시를 맞춘다
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  Object.defineProperty(input, "value", {
    get() { return proto.get.call(this); },
    set(v) { proto.set.call(this, v); syncTrigger(); },
  });
  input.addEventListener("change", syncTrigger);
  syncTrigger();
  icons();
}
