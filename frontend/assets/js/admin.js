function triggerCleanReportPrint() {
    if (!dom.printSheet) {
        window.print();
        return;
    }

    const payload = buildReportPayload();
    const statsHtml = payload.stats
        .map((s) => `<div class="print-stat"><span>${esc(s.label)}</span><strong>${esc(s.value)}</strong></div>`)
        .join("");
    const headersHtml = payload.headers
        .map((h) => `<th>${esc(h)}</th>`)
        .join("");

    dom.printSheet.innerHTML = `
        <div class="print-header">
            <h1 class="print-title">${esc(payload.title)}</h1>
            <div class="print-meta">${esc(payload.meta)}</div>
        </div>
        <div class="print-stats">${statsHtml}</div>
        <table class="print-table">
            <thead>
                <tr>${headersHtml}</tr>
            </thead>
            <tbody>${payload.printRowsHtml}</tbody>
        </table>
    `;

    const cleanup = () => {
        document.body.classList.remove("printing-report");
        if (dom.printSheet) dom.printSheet.innerHTML = "";
        window.removeEventListener("afterprint", cleanup);
    };

    document.body.classList.add("printing-report");
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1200);
}