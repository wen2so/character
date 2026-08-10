/**
 * 未保存修改保护。
 *
 * 微信的 enableAlertBeforeUnload 只能拦截页面级返回（导航栏返回/手势返回），
 * 且其对话框无法取消返回动作——所以表单内"取消"按钮必须走 confirmDiscard
 * 的 showModal 二段确认，这才是防误触的主力。
 */

export function enablePageGuard(message: string) {
  const wxAny = wx as any;
  if (typeof wxAny.enableAlertBeforeUnload === "function") {
    wxAny.enableAlertBeforeUnload({ message });
  }
}

export function disablePageGuard() {
  const wxAny = wx as any;
  if (typeof wxAny.disableAlertBeforeUnload === "function") {
    wxAny.disableAlertBeforeUnload();
  }
}

/**
 * 表单内取消/关闭：有未保存修改时弹确认框，确认后才执行 onConfirm。
 * 无修改时直接执行。
 */
export function confirmDiscard(dirty: boolean, onConfirm: () => void, message = "有未保存的修改，确定放弃吗？") {
  if (!dirty) {
    onConfirm();
    return;
  }
  wx.showModal({
    title: "放弃修改",
    content: message,
    confirmText: "放弃",
    confirmColor: "#b0342a",
    success: (res) => {
      if (res.confirm) onConfirm();
    },
  });
}
