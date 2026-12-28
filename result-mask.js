"use strict";

const WVFirefoxResultMask = (() => {
    const sentinel = '-1';
    const marker = 'data-wv-redacted';
    const metadata = [
        'title', 'aria-label', 'data-bs-title', 'data-bs-original-title', 'data-original-title',
        'data-score', 'data-result', 'data-points', 'data-verdict', 'data-status',
        'data-submission-score', 'data-final-score', 'data-max-score', 'value',
    ];
    const scoreAttributes = ['data-score', 'data-result', 'data-points', 'data-verdict', 'data-submission-score', 'data-final-score'];
    const scoreMetadata = scoreAttributes.map(name=>`[${name}]`).join(',');
    const panels = '#notifications_panel,#notifications_table,#hidden-reports';
    const snapshots = new WeakMap();
    let activeId = null;

    function snapshot(node) {
        let saved = snapshots.get(node);
        if (!saved) {
            saved = {children: null, attributes: new Map()};
            snapshots.set(node, saved);
            node.setAttribute(marker, '');
        }
        return saved;
    }

    function changeAttribute(node, name, replacement) {
        const original = node.getAttribute(name);
        if (original === replacement) return;
        snapshot(node).attributes.set(name, {original, replacement});
        if (replacement === null) node.removeAttribute(name);
        else node.setAttribute(name, replacement);
    }

    function cleanMetadata(node) {
        for (const name of metadata) {
            if (node.hasAttribute(name)) changeAttribute(node, name, sentinel);
        }
        const classes = node.getAttribute('class');
        if (classes) {
            const names = classes.trim().split(/\s+/);
            const remaining = names.filter(name=>!/^(?:submission--|(?:text-|bg-|text-bg-)(?:success|warning|danger)$)/.test(name));
            if (remaining.length !== names.length) changeAttribute(node, 'class', remaining.join(' '));
        }
        if (node.hasAttribute('style')) changeAttribute(node, 'style', null);
    }

    const olympicWrapper = '[data-szo-score-content]';
    const taskNameMarker = 'data-wv-task-name-column';
    function isSentinel(node) {
        if (node.childNodes.length !== 1) return false;
        const content = node.firstElementChild?.matches(olympicWrapper) ? node.firstElementChild : node;
        return content.childNodes.length === 1 && content.firstChild.nodeType === Node.TEXT_NODE && content.firstChild.data === sentinel;
    }

    function erase(node) {
        if (!node.isConnected) return;
        cleanMetadata(node);
        if (!isSentinel(node)) {
            const saved = snapshot(node);
            const original = Array.from(node.childNodes).flatMap(child=>child === saved.placeholder ? saved.children : [child]);
            const wrapper = node.closest('#submission-status-table') && node.querySelector(`:scope > ${olympicWrapper}`);
            saved.children = original;
            const placeholder = document.createTextNode(sentinel);
            if (wrapper) {
                saved.placeholder = document.createElement('span');
                saved.placeholder.setAttribute('data-szo-score-content', '');
                saved.placeholder.append(placeholder);
            } else {
                saved.placeholder = placeholder;
            }
            node.replaceChildren(saved.placeholder);
        }
    }

    function restore(node) {
        const saved = snapshots.get(node);
        if (!saved) return;
        if (saved.children && isSentinel(node)) node.replaceChildren(...saved.children);
        for (const [name, {original, replacement}] of saved.attributes) {
            if (node.getAttribute(name) !== replacement) continue;
            if (original === null) node.removeAttribute(name);
            else node.setAttribute(name, original);
        }
        node.removeAttribute(taskNameMarker);
        node.removeAttribute(marker);
        snapshots.delete(node);
        // A redacted report can contain previously masked cells that were detached.
        for (const child of node.querySelectorAll(`[${marker}]`)) restore(child);
    }

    function session(id) {
        if (id === activeId) return;
        activeId = id;
        for (const node of document.querySelectorAll(`[${marker}]`)) restore(node);
    }

    function table(table, wholeContest) {
        if (table.matches('.table-report')) return;
        const name = wholeContest && document.documentElement.hasAttribute('data-szo-mode')
            && table.tHead?.querySelector('th.problem-name-column');
        if (name) {
            // This header class only controls width on Szkopuł. Use our
            // equivalent so the other add-on stops recreating score badges.
            name.setAttribute(taskNameMarker, '');
            const classes = Array.from(name.classList).filter(item => item !== 'problem-name-column');
            changeAttribute(name, 'class', classes.length ? classes.join(' ') : null);
        }
        if (!wholeContest) {
            for (const node of table.querySelectorAll(`[${marker}]`)) {
                if (node.closest('table') === table && !node.closest('[data-wv-active-row]')) restore(node);
            }
        }
        const candidates = table.querySelectorAll('[data-wv-score],td[id^="submission"][id$="-score"],[data-wv-task-status],[data-wv-status],.submission__margin');
        for (const node of candidates) {
            if (node.closest('table') !== table || (!wholeContest && !node.closest('[data-wv-active-row]'))) continue;
            if (node.matches('.submission__margin,[data-wv-safe-status]')) {
                cleanMetadata(node);
                for (const child of node.querySelectorAll('*')) cleanMetadata(child);
            } else {
                erase(node);
            }
        }
        for (const node of table.querySelectorAll(scoreMetadata)) {
            if (node.closest('table') !== table || (!wholeContest && !node.closest('[data-wv-active-row]'))) continue;
            for (const name of scoreAttributes) {
                if (node.hasAttribute(name)) changeAttribute(node, name, sentinel);
            }
        }
    }

    function report(article) {
        if (article.matches('[data-wv-report="final"],[data-wv-report="unknown"]')) erase(article);
    }

    function extraPanels(root) {
        const parent = root.closest?.(panels);
        if (parent) erase(parent);
        for (const node of root.querySelectorAll(panels)) erase(node);
    }

    function restrictedPage() {
        const main = document.querySelector('.main-content, #main-content, main');
        if (main) erase(main);
    }

    return {session, table, report, extraPanels, restrictedPage, metadata, panels, marker};
})();
