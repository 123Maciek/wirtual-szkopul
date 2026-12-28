"use strict";
// OIOIOI notifications.js calls new Notification with the judged result in both
// title and body. Intercept it in the page world, before site scripts capture it.
(() => {
  const blocked = () => !document.documentElement?.hasAttribute('data-wv-ready') || document.documentElement.hasAttribute('data-wv-active');
  // OIOIOI's notification client logs the original judge payload in debug mode.
  const nativeLog = console.log;
  console.log = function (...args) {
    const type = args[1]?.type;
    if (blocked() && args[0] === 'Received message:' && (type === 'submission_judged' || type === 'initial_results')) {
      args[1] = -1;
    }
    return Reflect.apply(nativeLog, this, args);
  };
  const open = new Set();
  if (typeof window.Notification === 'function') {
    const Original = window.Notification;
    let Wrapped;
    Wrapped = new Proxy(Original, {
      construct(target, args, newTarget) {
        if (blocked()) {
          const muted = new EventTarget();
          Object.assign(muted, {close() {}, title: '', body: '', tag: ''});
          return muted;
        }
        const notification = Reflect.construct(target, args, newTarget === Wrapped ? Original : newTarget);
        open.add(notification); notification.addEventListener('close', () => open.delete(notification), {once: true});
        return notification;
      },
      get(target, key) {
        if (key === 'requestPermission') return (...args) => blocked() ? Promise.resolve('denied') : Original.requestPermission(...args);
        return Reflect.get(target, key);
      }
    });
    window.Notification = Wrapped;
  }
  const proto = window.ServiceWorkerRegistration?.prototype;
  if (proto?.showNotification) {
    const original = proto.showNotification;
    proto.showNotification = function (...args) {return blocked() ? Promise.resolve() : original.apply(this, args);};
  }
  const attach = () => {
    if (!document.documentElement) return false;
    new MutationObserver(() => {
      if (blocked()) {for (const notification of open) {try {notification.close();} catch {}} open.clear();}
    }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-wv-active', 'data-wv-ready']});
    return true;
  };
  if (!attach()) {
    const observer = new MutationObserver(() => {if (attach()) observer.disconnect();});
    observer.observe(document, {childList: true});
  }
})();
