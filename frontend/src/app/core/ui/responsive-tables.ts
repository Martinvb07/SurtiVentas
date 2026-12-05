/**
 * On phones every Material table turns into a stack of cards (see the
 * "Responsive tables" block in styles/_components.scss). For that each cell
 * needs to know its column name, so this copies the header text into a
 * `data-label` attribute on every cell — globally, for all tables, including
 * rows added later (pagination, filters, live updates).
 */
export function installResponsiveTables(doc: Document = document): void {
  let scheduled = false;

  const label = () => {
    scheduled = false;
    doc.querySelectorAll<HTMLTableElement>('table.mat-mdc-table').forEach((table) => {
      const headers = Array.from(table.querySelectorAll<HTMLElement>('thead tr th, tr.mat-mdc-header-row th')).map((th) =>
        (th.textContent ?? '').trim(),
      );
      if (!headers.length) return;
      table.classList.add('sv-rtable');
      table.querySelectorAll<HTMLTableRowElement>('tr.mat-mdc-row').forEach((row) => {
        Array.from(row.cells).forEach((cell, i) => {
          const text = headers[i] ?? '';
          if (cell.getAttribute('data-label') !== text) cell.setAttribute('data-label', text);
        });
      });
    });
  };

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(label);
  };

  new MutationObserver(schedule).observe(doc.body, { childList: true, subtree: true });
  schedule();
}
