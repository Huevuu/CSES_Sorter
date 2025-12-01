// ==UserScript==
// @name         CSES Problem Sorter (Tampermonkey)
// @namespace    https://cses.fi/
// @version      1.0
// @description  Sort CSES problemset by number solved or solved/attempted (works as userscript for Tampermonkey)
// @match        https://cses.fi/problemset/*
// @match        file:///*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // Inject CSS for the control panel
    const css = `
    #cses-sorter-panel { position: fixed; top: 80px; right: 16px; z-index: 99999; background: rgba(255,255,255,0.98); border: 1px solid #ccc; padding: 10px; font-family: Arial, sans-serif; font-size: 13px; box-shadow: 0 4px 10px rgba(0,0,0,0.12); border-radius: 6px; width: 260px; }
    #cses-sorter-panel h4{margin:0 0 8px 0;font-size:14px}
    #cses-sorter-panel label{display:block;margin:6px 0}
    #cses-sorter-panel .row{display:flex;gap:6px;align-items:center}
    #cses-sorter-panel select, #cses-sorter-panel button{font-size:13px}
    .category-label{display:inline-block;margin-left:8px;color:#666;font-size:12px}
    .cses-sorted-highlight{animation: cses-fade 1s ease both}
    @keyframes cses-fade{from{background:#ffffcc}to{background:transparent}}
    `;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    // Hold original snapshot
    let originalSnapshot = null;

    function captureOriginal() {
        const content = document.querySelector('.content');
        originalSnapshot = content ? content.innerHTML : document.body.innerHTML;
    }

    function parsePage() {
        const content = document.querySelector('.content');
        if (!content) return {categories: []};
        const res = [];
        const children = Array.from(content.children);
        let i = 0;
        while (i < children.length) {
            const node = children[i];
            if (node.tagName === 'H2') {
                const cat = node.textContent.trim();
                const next = children[i+1];
                if (next && next.classList && next.classList.contains('task-list')) {
                    const tasks = Array.from(next.querySelectorAll('li.task'))
                        .map(li => {
                            const a = li.querySelector('a');
                            const detail = li.querySelector('.detail');
                            let solved = 0, tried = 0;
                            if (detail) {
                                const parts = detail.textContent.split('/').map(s=>s.trim());
                                if (parts[0]) solved = parseInt(parts[0].replace(/[^0-9]/g,'')) || 0;
                                if (parts[1]) tried = parseInt(parts[1].replace(/[^0-9]/g,'')) || 0;
                            }
                            const scoreEl = li.querySelector('.task-score');
                            const completed = scoreEl && ((' '+scoreEl.className+' ').indexOf(' full ')>-1 || scoreEl.className.indexOf('full')>-1);
                            return {
                                li: li,
                                clone: li.cloneNode(true),
                                title: a ? a.textContent.trim() : li.textContent.trim(),
                                url: a ? a.href : null,
                                solved,
                                tried,
                                ratio: tried>0 ? solved / tried : 0,
                                category: cat,
                                completed
                            };
                        });
                    res.push({category: cat, h2: node, ul: next, tasks});
                    i += 2; continue;
                }
            }
            i++;
        }
        return {categories: res};
    }

    function createPanel() {
        // remove existing if any
        const existing = document.getElementById('cses-sorter-panel');
        if (existing) existing.remove();
        const panel = document.createElement('div');
        panel.id = 'cses-sorter-panel';
        panel.innerHTML = `
            <h4>Sorter</h4>
            <div>
                <label><input type="radio" name="mode" value="withcat" checked> With categories</label>
                <label><input type="radio" name="mode" value="nocat"> Without categories</label>
            </div>
            <div style="margin-top:6px">
                <label>Sort by:</label>
                <div class="row"><select id="cses-sort-by"><option value="solved">Number solved</option><option value="ratio">Solved/Attempted</option></select>
                <select id="cses-order"><option value="desc">Descending</option><option value="asc">Ascending</option></select></div>
            </div>
            <div style="margin-top:8px" class="row">
                <button id="cses-apply">Apply</button>
                <button id="cses-reset">Reset</button>
            </div>
        `;
        document.body.appendChild(panel);
        panel.querySelector('#cses-apply').addEventListener('click', applySort);
        panel.querySelector('#cses-reset').addEventListener('click', resetPage);
    }

    function applySort() {
        // Reset before applying to avoid double-apply bugs
        resetPage();
        const parsed = parsePage();
        const mode = document.querySelector('#cses-sorter-panel input[name=mode]:checked').value;
        const sortBy = document.getElementById('cses-sort-by').value;
        const order = document.getElementById('cses-order').value;
        const dir = order === 'asc' ? 1 : -1;

        if (mode === 'nocat') {
            const all = parsed.categories.flatMap(c=>c.tasks.map(t=>Object.assign({}, t)));
            all.sort((a,b)=>{
                const av = sortBy === 'solved' ? a.solved : a.ratio;
                const bv = sortBy === 'solved' ? b.solved : b.ratio;
                if (av < bv) return -1 * dir;
                if (av > bv) return 1 * dir;
                return a.title.localeCompare(b.title);
            });

            // remove existing category headers and lists
            parsed.categories.forEach(c=>{ try { c.h2.remove(); c.ul.remove(); } catch(e){} });

            const content = document.querySelector('.content');
            const wrapper = document.createElement('div');
            const h = document.createElement('h2'); h.textContent = 'Sorted Problems'; wrapper.appendChild(h);
            const ul = document.createElement('ul'); ul.className = 'task-list';
            all.forEach(item=>{
                const li = item.clone ? item.clone.cloneNode(true) : document.createElement('li');
                if (!item.clone) {
                    li.className='task';
                    const a = document.createElement('a'); a.href=item.url; a.textContent=item.title; li.appendChild(a);
                    const d = document.createElement('span'); d.className='detail'; d.textContent = item.solved+ ' / ' + item.tried; li.appendChild(d);
                }
                const catLabel = document.createElement('span'); catLabel.className='category-label'; catLabel.textContent = item.category; 
                li.querySelector('a')?.after(catLabel);
                li.classList.add('cses-sorted-highlight');
                ul.appendChild(li);
            });
            wrapper.appendChild(ul);
            content.appendChild(wrapper);
        } else {
            parsed.categories.forEach(c=>{
                const tasks = c.tasks.map(t=>Object.assign({}, t));
                tasks.sort((a,b)=>{
                    const av = sortBy === 'solved' ? a.solved : a.ratio;
                    const bv = sortBy === 'solved' ? b.solved : b.ratio;
                    if (av < bv) return -1 * dir;
                    if (av > bv) return 1 * dir;
                    return a.title.localeCompare(b.title);
                });
                c.ul.innerHTML = '';
                tasks.forEach(item=>{
                    const li = item.clone ? item.clone.cloneNode(true) : item.li.cloneNode(true);
                    li.classList.add('cses-sorted-highlight');
                    c.ul.appendChild(li);
                });
            });
        }
    }

    function resetPage() {
        const content = document.querySelector('.content');
        if (content && originalSnapshot !== null) content.innerHTML = originalSnapshot;
        else if (originalSnapshot !== null) document.body.innerHTML = originalSnapshot;
    }

    function init() {
        // capture snapshot now (if DOM already ready) or when loaded
        captureOriginal();
        createPanel();
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
