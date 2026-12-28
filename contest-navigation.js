"use strict";

const WVFirefoxNavigation = (() => {
    const tabs = '(?:p|files|submit|submissions)/?';
    const supportPages = [
        's/\\d+(?:/(?:source|download))?/?',
        '(?:ca|pa)/\\d+/?',
        'tests/\\d+/(?:in|out)/?',
    ];
    const contestPath = record => `/c/${record.contest}`;
    const pathMatchers = new WeakMap();

    function allowedPaths(record) {
        return [tabs, ...supportPages, ...record.tasks.flatMap(task => [
            `p/${task.code}(?:/\\d+(?:/[^?#]*)?)?/?`,
            `submit/${task.pi}/?`,
        ])];
    }

    function inContest(path, record) {
        const base = contestPath(record);
        return path === base || path.startsWith(base + '/');
    }

    function restricted(path, record) {
        if (!inContest(path, record)) return false;
        const rest = path.slice(contestPath(record).length + 1);
        if (!pathMatchers.has(record)) {
            pathMatchers.set(record, new RegExp(`^(?:${allowedPaths(record).join('|')})$`));
        }
        return !pathMatchers.get(record).test(rest);
    }

    function isTab(path, record) {
        return new RegExp(`^${contestPath(record)}/${tabs}$`).test(path);
    }

    return {contestPath, allowedPaths, restricted, isTab};
})();
