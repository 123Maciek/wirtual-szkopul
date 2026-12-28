"use strict";

let statementRulesKey;

async function syncStatementRules(record) {
    const key = record?.status === 'active' ? record.id : null;
    if (key === statementRulesKey) return;

    const api = chrome.declarativeNetRequest;
    const existing = await api.getSessionRules();
    const rules = [];

    if (key) {
        // A navigation rule also covers native PDF viewers and CSV downloads,
        // which cannot run the page's content script.
        const base = `^https://szkopul\\.edu\\.pl${WVFirefoxNavigation.contestPath(record)}`;
        const condition = pattern => ({
            regexFilter: base + pattern,
            isUrlFilterCaseSensitive: true,
            resourceTypes: ['main_frame', 'sub_frame'],
        });
        rules.push({
            id: 1,
            priority: 1,
            action: {type: 'redirect', redirect: {url: WV.tasksURL(record)}},
            condition: condition('(?:[/?#]|$)'),
        });
        for (const allowed of WVFirefoxNavigation.allowedPaths(record)) {
            rules.push({
                id: rules.length + 1,
                priority: 2,
                action: {type: 'allow'},
                condition: condition(`/${allowed}(?:[?#]|$)`),
            });
        }
    }

    if (existing.length || rules.length) {
        await api.updateSessionRules({removeRuleIds: existing.map(rule => rule.id), addRules: rules});
    }
    statementRulesKey = key;
}
