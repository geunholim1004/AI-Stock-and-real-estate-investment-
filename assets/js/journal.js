/* ===== 투자 저널 ===== */
Modules.journal = (() => {
  const KEY = 'ailab_journal_v2';
  let items = Store.get(KEY, []);
  const save = () => { Store.set(KEY, items); render(); if (Modules.home.refresh) Modules.home.refresh(); };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function addScenario(tab) {
    const m = Modules[tab];
    const state = m.getState ? m.getState() : captureInputs(tab);
    items.unshift({ id: Date.now(), kind: 'scenario', tab, title: m.title, at: new Date().toISOString(), summary: m.summary ? m.summary() : '', state, note: '' });
    save(); toast('저널에 저장했습니다');
  }
  function render() {
    $('#jr-count').textContent = `${items.length}건`;
    $('#jr-list').innerHTML = items.length ? items.map(it => `<div class="journal-item" data-id="${it.id}">
      <div class="btn-row"><b>${esc(it.title)}</b>${it.kind === 'scenario' ? '<span class="tag info">시나리오</span>' : '<span class="tag ok">메모</span>'}<span class="meta">${new Date(it.at).toLocaleString('ko-KR')}</span><span style="flex:1"></span>
      ${it.kind === 'scenario' ? `<button class="btn ghost sm" data-act="load">불러오기</button>` : ''}<button class="btn ghost sm" data-act="del">삭제</button></div>
      <div class="sum">${esc(it.summary)}</div>
      <textarea data-act="note" placeholder="판단 근거, 검증 메모…">${esc(it.note)}</textarea></div>`).join('') : '<div class="muted">아직 저장된 항목이 없습니다. 각 탭의 💾 버튼으로 시나리오를 저장하세요.</div>';
  }
  function init() {
    render();
    $('#jr-add').onclick = () => {
      const t = $('#jr-title').value.trim(), b = $('#jr-body').value.trim();
      if (!t && !b) return toast('제목이나 내용을 입력하세요');
      items.unshift({ id: Date.now(), kind: 'memo', title: t || '메모', at: new Date().toISOString(), summary: b, note: '' });
      $('#jr-title').value = ''; $('#jr-body').value = ''; save();
    };
    $('#jr-list').addEventListener('click', e => {
      const act = e.target.dataset.act; if (!act) return;
      const id = +e.target.closest('.journal-item').dataset.id, it = items.find(x => x.id === id);
      if (act === 'del') { if (confirm('이 항목을 삭제할까요?')) { items = items.filter(x => x.id !== id); save(); } }
      if (act === 'load') {
        const m = Modules[it.tab];
        go(it.tab);
        if (m.setState) m.setState(it.state); else { restoreInputs(it.state); m.compute(); }
        toast('시나리오를 불러왔습니다');
      }
    });
    $('#jr-list').addEventListener('input', e => {
      if (e.target.dataset.act !== 'note') return;
      const id = +e.target.closest('.journal-item').dataset.id; items.find(x => x.id === id).note = e.target.value; Store.set(KEY, items);
    });
    $('#jr-export').onclick = () => download(`ailab_journal_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(items, null, 2), 'application/json');
    $('#jr-import').onchange = e => readFile(e.target, t => {
      try { const arr = JSON.parse(t.replace(/^﻿/, '')); if (!Array.isArray(arr)) throw 0; const ids = new Set(items.map(x => x.id)); items = [...arr.filter(x => !ids.has(x.id)), ...items]; save(); toast(`${arr.length}건 가져옴`); }
      catch (err) { toast('올바른 저널 JSON이 아닙니다'); }
    });
    $$('[data-save]').forEach(b => b.onclick = () => addScenario(b.dataset.save));
  }
  return { title: '투자 저널', init, compute() { render(); }, count: () => items.length, recent: () => items.slice(0, 5) };
})();
