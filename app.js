"use strict";

// 静止零空转、零常驻循环：所有光学高光与玻璃透镜仅在交互瞬间触发，手停即止。

const root = document.documentElement;
const body = document.body;
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

function setupTheme() {
  const toggle = document.getElementById("themeToggle");
  const meta = document.getElementById("themeColorMeta");
  if (!toggle || !meta) return;

  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  let chosen = null;
  try {
    const saved = localStorage.getItem("ziui-theme");
    if (saved === "light" || saved === "dark") chosen = saved;
  } catch {}

  function apply(theme) {
    root.dataset.theme = theme;
    const label = theme === "dark" ? "切换到浅色主题" : "切换到深色主题";
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
    meta.content = theme === "dark" ? "#000000" : "#f5f5f7";
  }

  apply(chosen || (systemTheme.matches ? "dark" : "light"));
  toggle.hidden = false;

  toggle.addEventListener("click", () => {
    chosen = root.dataset.theme === "dark" ? "light" : "dark";
    apply(chosen);
    try { localStorage.setItem("ziui-theme", chosen); } catch {}
  });

  systemTheme.addEventListener("change", () => {
    if (!chosen) apply(systemTheme.matches ? "dark" : "light");
  });
}

// 顶栏液态玻璃滑动透镜：随悬停和当前区块平滑弹性滑行，静止零消耗
function setupNavLens() {
  const nav = document.getElementById("desktopNav");
  const lens = document.getElementById("navLens");
  if (!nav || !lens) return;

  const links = [...nav.querySelectorAll("a[data-section]")];
  if (!links.length) return;

  let activeLink = null;
  let hoveredLink = null;

  function placeLens(target) {
    if (!target || nav.offsetWidth === 0) {
      lens.style.opacity = "0";
      return;
    }
    lens.style.width = target.offsetWidth + "px";
    lens.style.transform = "translateX(" + target.offsetLeft + "px)";
    lens.style.opacity = "1";
  }

  function setActive(link) {
    activeLink = link;
    links.forEach((item) => item.classList.toggle("is-active", item === link));
    if (!hoveredLink) placeLens(activeLink);
  }

  links.forEach((link) => {
    link.addEventListener("pointerenter", () => {
      hoveredLink = link;
      placeLens(link);
    });
    link.addEventListener("focus", () => {
      hoveredLink = link;
      placeLens(link);
    });
  });

  nav.addEventListener("pointerleave", () => {
    hoveredLink = null;
    placeLens(activeLink);
  });

  nav.addEventListener("focusout", (event) => {
    if (nav.contains(event.relatedTarget)) return;
    hoveredLink = null;
    placeLens(activeLink);
  });

  if ("IntersectionObserver" in window) {
    const sections = links
      .map((link) => ({ link, el: document.getElementById(link.dataset.section) }))
      .filter((item) => item.el);

    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) {
        const match = sections.find((item) => item.el === visible.target);
        if (match) setActive(match.link);
      } else if (window.scrollY < 260) {
        setActive(null);
      }
    }, { rootMargin: "-25% 0px -55% 0px", threshold: [0, 0.25, 0.5] });

    sections.forEach((item) => observer.observe(item.el));
  }

  window.addEventListener("resize", () => {
    placeLens(hoveredLink || activeLink);
  }, { passive: true });
}

// 卡片与徽章瞬态光标折射高光：独立隔离层 + GPU translate3d 平移，零卡片子树重算，手停即止
function setupSpotlight() {
  if (!finePointer.matches || prefersReducedMotion.matches) return;
  const cards = [...document.querySelectorAll("[data-spotlight]")];

  cards.forEach((card) => {
    const layer = document.createElement("span");
    layer.className = "spotlight-layer";
    layer.setAttribute("aria-hidden", "true");

    const fill = document.createElement("i");
    fill.className = "spotlight-fill";

    const rim = document.createElement("span");
    rim.className = "spotlight-rim";
    const orb = document.createElement("i");
    orb.className = "spotlight-rim-orb";
    rim.appendChild(orb);

    layer.append(fill, rim);
    card.appendChild(layer);

    let rect = null;
    let pending = false;
    let nextX = 0;
    let nextY = 0;

    function flush() {
      pending = false;
      const t = "translate3d(" + nextX + "px," + nextY + "px,0)";
      fill.style.transform = t;
      orb.style.transform = t;
    }

    card.addEventListener("pointerenter", (event) => {
      rect = card.getBoundingClientRect();
      nextX = Math.round(event.clientX - rect.left);
      nextY = Math.round(event.clientY - rect.top);
      flush();
      layer.classList.add("is-lit");
    });

    card.addEventListener("pointermove", (event) => {
      if (!rect) rect = card.getBoundingClientRect();
      nextX = Math.round(event.clientX - rect.left);
      nextY = Math.round(event.clientY - rect.top);
      if (!pending) {
        pending = true;
        requestAnimationFrame(flush);
      }
    }, { passive: true });

    card.addEventListener("pointerleave", () => {
      rect = null;
      layer.classList.remove("is-lit");
    });
  });
}

function setupCommandPalette() {
  const dialog = document.getElementById("commandPalette");
  if (!dialog || typeof dialog.showModal !== "function") return;

  const input = document.getElementById("commandInput");
  const links = [...dialog.querySelectorAll("[data-search]")];
  const empty = document.getElementById("noResults");
  const count = document.getElementById("resultCount");
  const triggers = [
    document.getElementById("openSearch"),
    document.getElementById("heroSearch")
  ].filter(Boolean);

  let previousFocus = null;

  function filter() {
    const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let visibleCount = 0;
    links.forEach((link) => {
      const haystack = (link.dataset.search + " " + link.textContent).toLocaleLowerCase();
      const matched = terms.every((term) => haystack.includes(term));
      link.hidden = !matched;
      if (matched) visibleCount += 1;
    });
    count.textContent = visibleCount + " 个项目入口";
    empty.hidden = visibleCount !== 0;
  }

  function open() {
    if (dialog.open) return;
    previousFocus = document.activeElement;
    input.value = "";
    filter();
    dialog.showModal();
    body.classList.add("palette-open");
    input.focus({ preventScroll: true });
  }

  triggers.forEach((button) => {
    button.addEventListener("click", open);
    button.hidden = false;
  });

  dialog.querySelector(".command-close")?.addEventListener("click", () => dialog.close());

  dialog.addEventListener("close", () => {
    body.classList.remove("palette-open");
    if (previousFocus && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
  });

  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom
    ) {
      dialog.close();
    }
  });

  input.addEventListener("input", filter);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
      return;
    }
    const visible = links.filter((link) => !link.hidden);
    if (event.key === "Enter") {
      event.preventDefault();
      visible[0]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      (event.key === "ArrowDown" ? visible[0] : visible.at(-1))?.focus();
    }
  });

  links.forEach((link) => {
    link.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const visible = links.filter((item) => !item.hidden);
      const next = visible.indexOf(link) + (event.key === "ArrowDown" ? 1 : -1);
      if (next < 0 || next >= visible.length) input.focus();
      else visible[next].focus();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.isComposing || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
    event.preventDefault();
    if (dialog.open) dialog.close();
    else open();
  });
}

function setupMobileMenu() {
  const toggle = document.getElementById("mobileMenuToggle");
  const nav = document.getElementById("mobileNav");
  const header = document.getElementById("siteHeader");
  if (!toggle || !nav || !header) return;

  const mobile = window.matchMedia("(max-width: 820px)");

  function setOpen(open) {
    const label = open ? "关闭导航菜单" : "打开导航菜单";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
    nav.classList.toggle("is-open", open);
  }

  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      setOpen(false);
      const target = document.querySelector(link.getAttribute("href"));
      target?.focus({ preventScroll: true });
    });
  });

  document.addEventListener("click", (event) => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true") return;
    setOpen(false);
    toggle.focus();
  });

  mobile.addEventListener("change", () => {
    if (!mobile.matches) {
      const hadFocus = nav.contains(document.activeElement) || document.activeElement === toggle;
      setOpen(false);
      if (hadFocus) header.querySelector(".brand")?.focus();
    }
  });
}

function setupReveals() {
  if (prefersReducedMotion.matches || !("IntersectionObserver" in window)) return;
  const elements = [...document.querySelectorAll(".reveal")];
  let remaining = 0;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove("reveal-pending");
      observer.unobserve(entry.target);
      remaining -= 1;
      if (remaining <= 0) observer.disconnect();
    });
  }, { threshold: 0.08 });

  elements.forEach((element) => {
    if (element.getBoundingClientRect().top < window.innerHeight * 0.96) return;
    element.classList.add("reveal-pending");
    element.addEventListener("focusin", () => element.classList.remove("reveal-pending"), { once: true });
    observer.observe(element);
    remaining += 1;
  });

  if (remaining === 0) {
    observer.disconnect();
    return;
  }

  prefersReducedMotion.addEventListener("change", () => {
    if (!prefersReducedMotion.matches) return;
    elements.forEach((element) => element.classList.remove("reveal-pending"));
    observer.disconnect();
  });
}

const yearEl = document.getElementById("currentYear");
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

[setupTheme, setupNavLens, setupSpotlight, setupCommandPalette, setupMobileMenu, setupReveals].forEach((init) => {
  try { init(); } catch (error) { console.error("初始化模块失败：", error); }
});

body.classList.remove("no-js");
