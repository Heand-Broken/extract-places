declare const __FIREFOX__: boolean;

/** Firefox 没有 sidePanel API，用 sidebarAction 兜底；与 Shelf 系列保持一致。 */
function initSidebar(): void {
  if (__FIREFOX__) return;
  try {
    chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  } catch {
    /* 旧版本不支持时忽略 */
  }
}

chrome.runtime.onInstalled.addListener(() => initSidebar());
chrome.runtime.onStartup.addListener(() => initSidebar());

if (__FIREFOX__) {
  try {
    chrome.action.onClicked.addListener(() => {
      const g = globalThis as unknown as { browser?: { sidebarAction?: { open?: () => Promise<void> } } };
      g.browser?.sidebarAction?.open?.().catch(() => {});
    });
  } catch {
    /* 不支持时忽略 */
  }
}

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'open-panel') return;
  if (__FIREFOX__) {
    const g = globalThis as unknown as { browser?: { sidebarAction?: { open?: () => Promise<void> } } };
    void g.browser?.sidebarAction?.open?.().catch(() => {});
    return;
  }
  void (async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (tab?.id !== undefined) await chrome.sidePanel.open({ tabId: tab.id });
    } catch {
      /* 快捷键在非用户手势场景可能失败，忽略 */
    }
  })();
});
