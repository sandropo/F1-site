(function () {
  const terms = document.querySelectorAll(".glossary-term[data-definition]");
  if (!terms.length) return;

  const popover = document.createElement("div");
  popover.className = "glossary-popover";
  popover.setAttribute("role", "tooltip");
  popover.hidden = true;

  const titleEl = document.createElement("strong");
  const bodyEl = document.createElement("span");
  popover.append(titleEl, bodyEl);
  document.body.appendChild(popover);

  let activeTerm = null;

  function positionPopover(term) {
    const rect = term.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    let left = rect.left + window.scrollX + rect.width / 2 - popRect.width / 2;
    const minLeft = window.scrollX + 12;
    const maxLeft = window.scrollX + document.documentElement.clientWidth - popRect.width - 12;
    left = Math.max(minLeft, Math.min(left, maxLeft));

    let top = rect.top + window.scrollY - popRect.height - 10;
    if (top < window.scrollY + 12) {
      top = rect.bottom + window.scrollY + 10;
    }

    popover.style.left = left + "px";
    popover.style.top = top + "px";
  }

  function showPopover(term) {
    activeTerm = term;
    titleEl.textContent = term.dataset.title || term.textContent.trim();
    bodyEl.textContent = term.dataset.definition;
    popover.hidden = false;
    positionPopover(term);
    term.setAttribute("aria-expanded", "true");
  }

  function hidePopover() {
    if (activeTerm) {
      activeTerm.setAttribute("aria-expanded", "false");
      activeTerm = null;
    }
    popover.hidden = true;
  }

  terms.forEach(function (term) {
    if (!term.hasAttribute("tabindex")) {
      term.setAttribute("tabindex", "0");
    }
    term.setAttribute("role", "button");
    term.setAttribute("aria-expanded", "false");

    term.addEventListener("pointerenter", function () {
      showPopover(term);
    });
    term.addEventListener("pointerleave", function () {
      if (document.activeElement !== term) {
        hidePopover();
      }
    });
    term.addEventListener("focus", function () {
      showPopover(term);
    });
    term.addEventListener("blur", hidePopover);
    term.addEventListener("click", function (event) {
      event.stopPropagation();
      if (activeTerm === term && !popover.hidden) {
        hidePopover();
      } else {
        showPopover(term);
      }
    });
  });

  document.addEventListener("click", function (event) {
    if (!event.target.closest(".glossary-term")) {
      hidePopover();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      hidePopover();
    }
  });

  window.addEventListener("scroll", function () {
    if (activeTerm && !popover.hidden) {
      positionPopover(activeTerm);
    }
  }, { passive: true });
})();
