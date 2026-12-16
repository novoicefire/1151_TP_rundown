"use strict";

(() => {
  const toggle = ui("review-toggle");
  const links = ui("review-links");
  const dialog = ui("review-dialog");
  const form = ui("review-export-form");
  const status = ui("review-export-status");
  const chapters = document.querySelector(".chapter-nav");
  const masthead = document.querySelector(".running-head");
  function measureHeader() {
    const style = document.documentElement.style;
    style.setProperty("--chapter-height", chapters.offsetHeight + "px");
    style.setProperty("--header-height", masthead.offsetHeight + chapters.offsetHeight + "px");
  }
  measureHeader();
  const headerObserver = new ResizeObserver(measureHeader);
  headerObserver.observe(chapters);
  headerObserver.observe(masthead);
  const expanded = () => toggle.getAttribute("aria-expanded") === "true";
  const collapse = () => toggle.setAttribute("aria-expanded", "false");

  toggle.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", String(!expanded()));
    if (expanded()) highlightSection(true);
  });
  document.addEventListener("pointerdown", event => {
    if (!review.contains(event.target)) collapse();
  });
  document.addEventListener("focusin", event => {
    if (!review.contains(event.target)) collapse();
  });
  review.addEventListener("keydown", event => {
    if (event.key === "Escape" && expanded()) {
      collapse();
      toggle.focus();
    }
  });
  // Reserve the collapsed bar's actual height, including wrapped labels and safe areas.
  new ResizeObserver(() => {
    if (getComputedStyle(review).position === "fixed" && !expanded()) {
      document.documentElement.style.setProperty("--bar-height", review.offsetHeight + "px");
    }
  }).observe(review);

  function highlightSection(reveal = false) {
    const edge = Math.max(chapters.offsetHeight + 24, Math.min(160, innerHeight * .25));
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    const current = reviewSections.find(section => {
      const rect = section.getBoundingClientRect();
      return rect.height && rect.top < innerHeight && rect.bottom > edge &&
        (rect.top <= edge || section === reviewSections[0]);
    });
    const last = reviewSections.at(-1);
    const reading = atEnd && last.getBoundingClientRect().bottom > edge ? last : current;
    const active = links.querySelector("[aria-current]");
    const next = reading && links.querySelector('a[href="#' + reading.id + '"]');
    if (active !== next) {
      active?.removeAttribute("aria-current");
      next?.setAttribute("aria-current", "location");
      reveal = true;
    }
    if (!next || !reveal || !links.clientHeight || links.matches(":focus-within")) return;
    const box = links.getBoundingClientRect();
    const row = next.getBoundingClientRect();
    if (row.top < box.top) links.scrollTop += row.top - box.top;
    if (row.bottom > box.bottom) links.scrollTop += row.bottom - box.bottom;
  }

  let queued = false;
  function scheduleHighlight() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      highlightSection();
    });
  }
  window.addEventListener("scroll", scheduleHighlight, {passive:true});
  window.addEventListener("resize", scheduleHighlight);
  new ResizeObserver(scheduleHighlight).observe(ui("main"));
  new MutationObserver(() => {
    scheduleHighlight();
    if (dialog.open) showProgress();
  }).observe(links, {childList:true});
  scheduleHighlight();

  function showProgress() {
    const {total, remaining} = reviewCounts(collectReview());
    const count = (total - remaining) + " / " + total;
    ui("export-meter").max = total || 1;
    ui("export-meter").value = total - remaining;
    ui("export-progress").textContent = remaining
      ? tr("完成 " + count + "，尚有 " + remaining + " 項未完成，仍可匯出。",
           count + " complete. You can export with " + remaining + " remaining.")
      : tr("已完成全部檢核（" + count + "）。", "All checks complete (" + count + ").");
  }

  ui("review-export").addEventListener("click", () => {
    collapse();
    for (const id of ["group", "company"]) ui("export-" + id).value = ui(id).value;
    for (const field of form.querySelectorAll("input")) field.removeAttribute("aria-invalid");
    status.textContent = "";
    ui("export-close").setAttribute("aria-label", tr("關閉", "Close"));
    showProgress();
    const {group, company} = groupIdentity();
    const focus = ui(!group ? "export-group" : !company ? "export-company" : "review-url");
    focus.autofocus = true;
    dialog.showModal();
    focus.autofocus = false;
  });
  ui("export-close").addEventListener("click", () => dialog.close());
  form.addEventListener("input", event => {
    event.target.removeAttribute("aria-invalid");
    status.textContent = "";
  });
  function invalid(field, message) {
    field.setAttribute("aria-invalid", "true");
    status.textContent = message;
    field.focus();
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const identity = groupIdentity("export-");
    if (!identity.group) return invalid(ui("export-group"), tr("請輸入組別，例如 1 或 G1。", "Enter a group number such as 1 or G1."));
    if (!identity.company) return invalid(ui("export-company"), tr("請填寫公司名稱。", "Enter your company name."));
    const field = ui("review-url");
    let url;
    try { url = new URL(field.value.trim()); } catch {}
    if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      return invalid(field, tr("請輸入完整的作品網址，例如 https://小組.github.io/專題/。", "Enter the full project URL, including https://."));
    }
    // Only apply edits to the Moodle title after validation. Cancel leaves it intact.
    for (const id of ["group", "company"]) ui(id).value = ui("export-" + id).value;
    state.copy = "";
    updateTitle();
    status.textContent = downloadReview(identity, url);
  });
})();
