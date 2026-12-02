/* 雪落机 · 系统侧滑返回 = App 内返回一步（ADR-0006）。
   只用 History API：在桌面以外时保留本站历史记录，popstate 时点当前界面自己的返回按钮。 */
(function () {
  'use strict';

  if (/[?&]preview=/.test(location.search)) return;

  const activeScreen = () => document.querySelector('section.screen.active');
  let previousActiveId = activeScreen()?.id;
  let handling = false;
  let settleTimer;
  let unwinding = false;
  let unwindTimer;

  function depth() {
    const value = history.state?.snowNav;
    return Number.isInteger(value) && value >= 0 ? value : 0;
  }

  let lastDepth = depth();

  function push() {
    history.pushState({ ...(history.state || {}), snowNav: depth() + 1 }, '');
    lastDepth = depth();
  }

  function unwind(steps) {
    if (unwinding) return;
    unwinding = true;
    unwindTimer = setTimeout(() => {
      unwinding = false;
    }, 1500);
    history.go(-steps);
  }

  function backStep() {
    const dialogs = document.querySelectorAll('dialog[open]');
    if (dialogs.length) {
      dialogs[dialogs.length - 1].close();
      return;
    }

    const menu = document.getElementById('commMenu');
    if (menu && !menu.hidden) {
      menu.hidden = true;
      document.getElementById('commPlus')?.setAttribute('aria-expanded', 'false');
      return;
    }

    const screen = activeScreen();
    if (screen?.id === 'communications' && typeof commTab !== 'undefined' && commTab !== 'messages') {
      const messagesTab = document.querySelector('[data-comm-tab="messages"]');
      if (messagesTab) {
        messagesTab.click();
        return;
      }
    }

    if (screen) {
      for (const selector of [
        'header .back',
        'header [aria-label^="返回"]',
        '.back',
        '[aria-label^="返回"]'
      ]) {
        for (const control of screen.querySelectorAll(selector)) {
          if (control.getClientRects().length &&
              !control.matches(':disabled, [disabled]') &&
              !control.closest('[hidden]')) {
            control.click();
            return;
          }
        }
      }
    }

    if (typeof go === 'function') go('home');
  }

  function back() {
    handling = true;
    try {
      backStep();
    } finally {
      clearTimeout(settleTimer);
      // Keep handling set through the MutationObserver delivery.
      settleTimer = setTimeout(() => {
        handling = false;
        const id = activeScreen()?.id;
        const currentDepth = depth();
        if (id === 'home') {
          if (currentDepth > 0) unwind(currentDepth);
        } else if (id && currentDepth === 0) {
          push();
        }
      }, 0);
    }
  }

  const observer = new MutationObserver(() => {
    const id = activeScreen()?.id;
    if (id === previousActiveId) return;
    previousActiveId = id;
    if (handling || !id) return;

    if (id === 'home') {
      const currentDepth = depth();
      if (currentDepth > 0) unwind(currentDepth);
    } else {
      push();
    }
  });
  observer.observe(document.querySelector('main.phone') || document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  });

  // 在某个 App 里点击、但没有切换界面（例如打开设置的子页面）时，趁用户手势补一条记录，
  // 让下一次侧滑先回到 App 内的上一页。最多保持 2 层，回到桌面时会全部退掉。
  document.addEventListener('click', event => {
    if (!event.isTrusted || handling) return;
    const startId = activeScreen()?.id;
    if (!startId || startId === 'home') return;
    setTimeout(() => {
      if (handling) return;
      const id = activeScreen()?.id;
      if (id === startId && depth() < 2) push();
    }, 0);
  }, true);

  window.addEventListener('popstate', () => {
    const currentDepth = depth();

    if (unwinding && currentDepth === 0) {
      unwinding = false;
      clearTimeout(unwindTimer);
      lastDepth = 0;
      return;
    }

    if (currentDepth > lastDepth) {
      lastDepth = currentDepth;
      return;
    }

    lastDepth = currentDepth;
    back();
  });

  const restoredDepth = depth();
  if (restoredDepth > 0) {
    unwind(restoredDepth);
  } else {
    history.replaceState({ ...history.state, snowNav: 0 }, '');
    lastDepth = depth();
  }

  window.snowHistoryNav = { depth, back };
})();
