// shadcn Select(+검색) 모양의 커스텀 선택창. 원본 <select>는 숨겨 두고 값·옵션·disabled·change를 그대로 쓴다.
const SELECT_SEARCH_MIN = 10; // 옵션이 이만큼 넘으면 검색창을 보인다

function enhanceSelect(select) {
  const wrap = document.createElement("div");
  wrap.className = "ui-select";
  select.before(wrap);
  wrap.append(select);
  select.classList.add("ui-select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "ui-select-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  const label = document.createElement("span");
  label.className = "ui-select-label";
  const chevron = document.createElement("i");
  chevron.dataset.lucide = "chevrons-up-down";
  trigger.append(label, chevron);
  wrap.append(trigger);

  const labelledBy = document.querySelector(`label[for="${select.id}"]`);
  if (labelledBy) labelledBy.addEventListener("click", () => trigger.focus());

  const panel = document.createElement("div");
  panel.className = "ui-select-panel";
  panel.hidden = true;
  const search = document.createElement("input");
  search.type = "search";
  search.className = "ui-select-search";
  search.placeholder = "검색";
  search.setAttribute("aria-label", "목록 검색");
  const list = document.createElement("div");
  list.className = "ui-select-list";
  list.setAttribute("role", "listbox");
  panel.append(search, list);
  (select.closest("dialog") || document.body).append(panel);

  let active = -1;
  const items = () => [...list.querySelectorAll(".ui-select-item")];
  const icons = () => { if (window.lucide) lucide.createIcons({ attrs: { width: 16, height: 16, "aria-hidden": "true" } }); };

  function syncTrigger() {
    const opt = select.options[select.selectedIndex];
    label.textContent = opt ? opt.textContent : "";
    label.classList.toggle("placeholder", !opt || !opt.value);
    trigger.disabled = select.disabled;
  }

  function renderList() {
    const q = search.value.trim();
    list.replaceChildren(...[...select.options].filter(o => !q || o.textContent.includes(q)).map(o => {
      const item = document.createElement("div");
      item.className = "ui-select-item";
      item.setAttribute("role", "option");
      item.dataset.value = o.value;
      const selected = o.value === select.value;
      item.setAttribute("aria-selected", String(selected));
      const text = document.createElement("span");
      text.textContent = o.textContent;
      item.append(text);
      if (selected) {
        const check = document.createElement("i");
        check.dataset.lucide = "check";
        item.append(check);
      }
      return item;
    }));
    if (!list.children.length) {
      const empty = document.createElement("p");
      empty.className = "ui-select-empty";
      empty.textContent = "결과가 없습니다.";
      list.append(empty);
    }
    icons();
  }

  function setActive(i) {
    const els = items();
    if (!els.length) return;
    active = (i + els.length) % els.length;
    els.forEach((el, k) => el.classList.toggle("active", k === active));
    els[active].scrollIntoView({ block: "nearest" });
  }

  // 모바일 키보드가 올라오면 보이는 영역(visualViewport)이 줄어든다. 검색창이 있는 목록은 보이는 영역 맨 위에 붙인다
  function place() {
    const vv = window.visualViewport || { offsetTop: 0, offsetLeft: 0, width: window.innerWidth, height: window.innerHeight };
    if (!search.hidden && window.matchMedia("(max-width: 600px)").matches) {
      panel.style.left = `${vv.offsetLeft + 12}px`;
      panel.style.width = `${vv.width - 24}px`;
      panel.style.top = `${vv.offsetTop + 12}px`;
      panel.style.bottom = "auto";
      panel.style.maxHeight = `${vv.height - 24}px`;
      return;
    }
    const r = trigger.getBoundingClientRect();
    const below = vv.offsetTop + vv.height - r.bottom - 12;
    const above = r.top - vv.offsetTop - 12;
    const up = below < 200 && above > below;
    panel.style.left = `${r.left}px`;
    panel.style.width = `${r.width}px`;
    panel.style.maxHeight = `${Math.min(320, up ? above : below)}px`;
    panel.style.top = up ? "auto" : `${r.bottom + 4}px`;
    panel.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : "auto";
  }

  function open() {
    if (select.disabled || !panel.hidden) return;
    search.value = "";
    search.hidden = select.options.length <= SELECT_SEARCH_MIN;
    renderList();
    panel.hidden = false;
    place();
    trigger.setAttribute("aria-expanded", "true");
    const sel = items().findIndex(el => el.getAttribute("aria-selected") === "true");
    setActive(sel < 0 ? 0 : sel);
    if (!search.hidden && window.matchMedia("(hover: hover)").matches) search.focus();
    document.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("resize", place);
    if (window.visualViewport) {
      visualViewport.addEventListener("resize", place);
      visualViewport.addEventListener("scroll", place);
    }
  }

  function close(focus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onOutside, true);
    window.removeEventListener("resize", place);
    if (window.visualViewport) {
      visualViewport.removeEventListener("resize", place);
      visualViewport.removeEventListener("scroll", place);
    }
    if (focus === true) trigger.focus();
  }

  function onOutside(e) {
    if (!panel.contains(e.target) && !trigger.contains(e.target)) close();
  }

  function choose(value) {
    close(true);
    if (value === select.value) return;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  trigger.addEventListener("click", () => (panel.hidden ? open() : close(true)));
  list.addEventListener("click", e => {
    const item = e.target.closest(".ui-select-item");
    if (item) choose(item.dataset.value);
  });
  list.addEventListener("pointermove", e => {
    const item = e.target.closest(".ui-select-item");
    if (item) setActive(items().indexOf(item));
  });
  search.addEventListener("input", () => { renderList(); setActive(0); });

  const onKey = e => {
    if (panel.hidden) {
      if (["ArrowDown", "ArrowUp"].includes(e.key) && e.target === trigger) { e.preventDefault(); open(); }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Enter") { e.preventDefault(); const el = items()[active]; if (el) choose(el.dataset.value); }
    else if (e.key === "Tab") close();
  };
  trigger.addEventListener("keydown", onKey);
  panel.addEventListener("keydown", onKey);

  // 코드가 select.value를 바꾸거나 옵션·disabled를 바꿔도 표시를 맞춘다
  const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(select, "value", {
    get() { return proto.get.call(this); },
    set(v) { proto.set.call(this, v); syncTrigger(); },
  });
  new MutationObserver(syncTrigger).observe(select, { childList: true, attributes: true, attributeFilter: ["disabled"] });
  select.addEventListener("change", syncTrigger);
  syncTrigger();
  icons();
}
