(() => {
  // store snapshot to allow reset
  const originalSnapshot = document.querySelector('.content')?.innerHTML || document.body.innerHTML;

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
        // next element usually is a ul.task-list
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
    if (document.getElementById('cses-sorter-panel')) return;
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
    // Reset to original snapshot first to avoid duplicate/apply bugs
    resetPage();
    const parsed = parsePage();
    const mode = document.querySelector('#cses-sorter-panel input[name=mode]:checked').value;
    const sortBy = document.getElementById('cses-sort-by').value;
    const order = document.getElementById('cses-order').value;
    const dir = order === 'asc' ? 1 : -1;

    if (mode === 'nocat') {
      // flatten tasks
      const all = parsed.categories.flatMap(c=>c.tasks.map(t=>Object.assign({}, t)));
      all.sort((a,b)=>{
        const av = sortBy === 'solved' ? a.solved : a.ratio;
        const bv = sortBy === 'solved' ? b.solved : b.ratio;
        if (av < bv) return -1 * dir;
        if (av > bv) return 1 * dir;
        return a.title.localeCompare(b.title);
      });

      // remove existing category headers and lists
      parsed.categories.forEach(c=>{ c.h2.remove(); c.ul.remove(); });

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
        // append a small category label
        const catLabel = document.createElement('span'); catLabel.className='category-label'; catLabel.textContent = item.category; 
        li.querySelector('a')?.after(catLabel);
        li.classList.add('cses-sorted-highlight');
        ul.appendChild(li);
      });
      wrapper.appendChild(ul);
      content.appendChild(wrapper);
    } else {
      // with category: sort inside each ul
      parsed.categories.forEach(c=>{
        const tasks = c.tasks.map(t=>Object.assign({}, t));
        tasks.sort((a,b)=>{
          const av = sortBy === 'solved' ? a.solved : a.ratio;
          const bv = sortBy === 'solved' ? b.solved : b.ratio;
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
          return a.title.localeCompare(b.title);
        });
        // clear ul and append in new order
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
    if (content) content.innerHTML = originalSnapshot;
    else document.body.innerHTML = originalSnapshot;
  }

  // wait for DOM to be ready then add UI
  function init() {
    createPanel();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
