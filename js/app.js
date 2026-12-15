// TURISMO-IA 2.4 · Historial persistente local y recuperación del contexto.
let curriculumData;
let selectedYear = 3;
const API_URL = "https://turismo-ia-api.nelrodo45.workers.dev/chat";

const subject = document.getElementById("subject");
const context = document.getElementById("context");
const summary = document.getElementById("curriculum-summary");
const field = document.getElementById("curriculum-field");
const profile = document.getElementById("profile");
const mode = document.getElementById("mode");
const messages = document.getElementById("messages");
const form = document.getElementById("form");
const questionInput = document.getElementById("question");
const sendButton = form.querySelector("button");
const teacherAccess = document.getElementById("teacher-access");
const teacherKeyInput = document.getElementById("teacher-key");

function updateTeacherAccess() {
  const isTeacher = profile.value === "docente";
  if (teacherAccess) teacherAccess.hidden = !isTeacher;
  if (!isTeacher && teacherKeyInput) teacherKeyInput.value = "";
}

function loadCurriculum() {
  const embeddedData = document.getElementById("curriculum-data");
  if (!embeddedData) throw new Error("No se encontró la biblioteca curricular integrada.");
  curriculumData = JSON.parse(embeddedData.textContent);
  updateSubjects();
}

function currentCurriculumSummary() {
  return curriculumData.summaries[subject.value] ||
    "No hay una síntesis disponible para este espacio. No inventes contenidos curriculares; pedí el programa o material correspondiente.";
}

function updateSummary() {
  const items = curriculumData.years[String(selectedYear)] || [];
  const item = items.find(x => x.name === subject.value);
  field.textContent = item ? item.field : "";
  summary.textContent = currentCurriculumSummary();
}

function updateSubjects() {
  const items = curriculumData.years[String(selectedYear)] || [];
  subject.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Seleccioná un espacio curricular...";
  placeholder.disabled = true;
  placeholder.selected = true;
  subject.appendChild(placeholder);
  ["Formación General", "Formación Específica"].forEach(groupName => {
    const groupItems = items.filter(item => item.field === groupName);
    if (!groupItems.length) return;
    const group = document.createElement("optgroup");
    group.label = groupName;
    groupItems.forEach(item => {
      const option = document.createElement("option");
      option.value = item.name;
      option.textContent = item.name;
      group.appendChild(option);
    });
    subject.appendChild(group);
  });
  subject.disabled = items.length === 0;
  context.textContent = `${selectedYear}.º año · Seleccioná un espacio`;
  field.textContent = "";
  summary.textContent = "Elegí un espacio curricular para consultar sus contenidos y aprendizajes.";
}

// Convierte texto Markdown en nodos HTML seguros.
// No utiliza innerHTML: el contenido de Gemini se agrega mediante APIs del DOM.
function appendInline(parent, source) {
  // Normaliza saltos HTML que algunos modelos devuelven como entidades.
  const text = String(source || "").replace(/&lt;br\s*\/?&gt;/gi, "<br>");
  const tokenPattern = /(<br\s*\/?\s*>|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\((https?:\/\/[^\s)]+)\))/gi;
  let lastIndex = 0;
  let match;

  while ((match = tokenPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const token = match[0];

    if (/^<br\s*\/?\s*>$/i.test(token)) {
      parent.appendChild(document.createElement("br"));
    } else if (token.startsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else if (token.startsWith("*") || token.startsWith("_")) {
      const emphasis = document.createElement("em");
      emphasis.textContent = token.slice(1, -1);
      parent.appendChild(emphasis);
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        const link = document.createElement("a");
        link.textContent = linkMatch[1];
        link.href = linkMatch[2];
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        parent.appendChild(link);
      } else {
        parent.appendChild(document.createTextNode(token));
      }
    }

    lastIndex = tokenPattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderAnswer(container, text) {
  container.classList.add("markdown-content");

  const lines = String(text || "").replace(/\r/g, "").split("\n");
  let paragraph = null;
  let list = null;
  let codeBlock = null;
  let table = null;
  let tableColumnCount = 0;

  const closeParagraph = () => { paragraph = null; };
  const closeList = () => { list = null; };
  const closeTable = () => { table = null; tableColumnCount = 0; };

  const addParagraphLine = line => {
    if (!paragraph) {
      paragraph = document.createElement("p");
      container.appendChild(paragraph);
    } else {
      paragraph.appendChild(document.createTextNode(" "));
    }
    appendInline(paragraph, line);
  };

  const isTableRow = line => line.includes("|") && /^\s*\|?.+\|.+\|?\s*$/.test(line);
  const isTableSeparator = line =>
    isTableRow(line) && /^\s*\|?[\s:|-]+\|[\s:|-]*\|?\s*$/.test(line) &&
    line.replace(/\|/g, "").replace(/:/g, "").replace(/-/g, "").trim() === "";

  const splitTableRow = line => {
    let value = line.trim();
    if (value.startsWith("|")) value = value.slice(1);
    if (value.endsWith("|")) value = value.slice(0, -1);
    return value.split("|").map(cell => cell.trim());
  };

  const appendTableRow = (row, isHeader = false) => {
    const tr = document.createElement("tr");
    const normalizedRow = row.slice(0, tableColumnCount);
    while (normalizedRow.length < tableColumnCount) normalizedRow.push("");
    normalizedRow.forEach(cellText => {
      const cell = document.createElement(isHeader ? "th" : "td");
      if (cellText.trim()) appendInline(cell, cellText);
      else {
        cell.textContent = "—";
        cell.className = "empty-cell";
        cell.setAttribute("aria-label", "Sin información en la respuesta");
      }
      tr.appendChild(cell);
    });
    (isHeader ? table.querySelector("thead") : table.querySelector("tbody")).appendChild(tr);
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    // Bloques de código delimitados por tres comillas invertidas.
    if (line.startsWith("```")) {
      closeParagraph();
      closeList();
      closeTable();

      if (!codeBlock) {
        codeBlock = document.createElement("pre");
        const code = document.createElement("code");
        const language = line.slice(3).trim();
        if (language) code.dataset.language = language;
        codeBlock.appendChild(code);
        container.appendChild(codeBlock);
      } else {
        codeBlock = null;
      }
      continue;
    }

    if (codeBlock) {
      codeBlock.querySelector("code").appendChild(
        document.createTextNode(rawLine + (i < lines.length - 1 ? "\n" : ""))
      );
      continue;
    }

    if (!line) {
      closeParagraph();
      closeList();
      closeTable();
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(line.replace(/\s/g, ""))) {
      closeParagraph();
      closeList();
      closeTable();
      container.appendChild(document.createElement("hr"));
      continue;
    }

    // Títulos Markdown: #, ##, ###, ####, etc.
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      closeParagraph();
      closeList();
      closeTable();
      const level = Math.min(6, Math.max(3, heading[1].length + 2));
      const title = document.createElement(`h${level}`);
      appendInline(title, heading[2].replace(/\s+#+$/, ""));
      container.appendChild(title);
      continue;
    }

    // Citas o destacados.
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      closeParagraph();
      closeList();
      closeTable();
      const blockquote = document.createElement("blockquote");
      appendInline(blockquote, quote[1]);
      container.appendChild(blockquote);
      continue;
    }

    // Tablas Markdown: fila de encabezado seguida por separador.
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      closeParagraph();
      closeList();
      closeTable();

      table = document.createElement("table");
      tableColumnCount = splitTableRow(line).length;
      table.className = "response-table";
      const thead = document.createElement("thead");
      const tbody = document.createElement("tbody");
      table.append(thead, tbody);
      const tableWrapper = document.createElement("div");
      tableWrapper.className = "table-scroll";
      tableWrapper.appendChild(table);
      container.appendChild(tableWrapper);

      appendTableRow(splitTableRow(line), true);
      i++; // Saltear la línea separadora.
      continue;
    }

    if (table && isTableRow(line)) {
      appendTableRow(splitTableRow(line), false);
      continue;
    } else {
      closeTable();
    }

    // Listas con viñetas y listas numeradas.
    const bullet = line.match(/^[-*+•]\s+(.+)$/);
    const numbered = line.match(/^(\d+)[.)]\s+(.+)$/);

    if (bullet || numbered) {
      closeParagraph();
      const tag = numbered ? "OL" : "UL";

      if (!list || list.tagName !== tag) {
        closeList();
        list = document.createElement(numbered ? "ol" : "ul");
        container.appendChild(list);
      }

      const item = document.createElement("li");
      if (numbered) item.dataset.listNumber = numbered[1];
      appendInline(item, (bullet || numbered)[numbered ? 2 : 1]);
      list.appendChild(item);
      continue;
    }

    closeList();
    addParagraphLine(line);
  }

  // Si el modelo dejó abierto un bloque de código, se conserva su contenido.
}

function buildExportDocument(contentNode, title, metadata = {}) {
  const clone = contentNode.cloneNode(true);
  clone.querySelectorAll(".answer-actions, .export-actions, .completion-warning").forEach(node => node.remove());
  clone.querySelectorAll(".table-scroll").forEach(wrapper => {
    wrapper.style.overflow = "visible";
    wrapper.style.width = "100%";
  });
  const styles = `
    @page { size: A4; margin: 18mm 16mm 19mm; @bottom-center { content: "TURISMO-IA · Página " counter(page) " de " counter(pages); color: #526A7B; font: 8pt Arial, sans-serif; } }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; color: #24364B; line-height: 1.48; font-size: 10.5pt; }
    main { width: 100%; }
    main > .reply, main > .markdown-content { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important; max-width: none !important; }
    .institution { background: #17365D; color: #fff; border-bottom: 5px solid #80C7E8; padding: 15px 17px 13px; margin: 0 0 20px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .institution .brand { color: #fff; font-size: 21pt; font-weight: 800; letter-spacing: 1.2px; }
    .institution .school { color: #D9F0FC; font-size: 9pt; font-weight: 700; margin-top: 5px; letter-spacing: .25px; }
    .institution .credit { color: #E8F4FA; font-size: 8pt; margin-top: 5px; }
    h1 { color: #17365D; font-size: 20pt; line-height: 1.2; margin: 0 0 12px; padding-bottom: 8px; border-bottom: 2px solid #80C7E8; }
    h2,h3,h4,h5,h6 { color: #245B83; line-height: 1.25; margin: 16px 0 7px; page-break-after: avoid; break-after: avoid; }
    h2 { font-size: 16pt; } h3 { font-size: 13pt; } h4 { font-size: 11.5pt; }
    p { margin: 6px 0 9px; orphans: 3; widows: 3; break-inside: avoid; }
    ul,ol { padding-left: 23px; margin: 7px 0 12px; }
    li { margin: 4px 0; padding-left: 2px; break-inside: avoid; }
    h1,h2,h3,h4,h5,h6 { break-after: avoid-page; page-break-after: avoid; }
    .table-scroll, blockquote, pre { break-inside: avoid-page; }
    .metadata div { line-height: 1.45; }
    .metadata { background: #EEF7FC; border: 1px solid #C8E3F1; border-left: 5px solid #2877A8; padding: 11px 13px; margin: 13px 0 20px; font-size: 9pt; page-break-inside: avoid; break-inside: avoid; }
    .metadata div { margin: 3px 0; }
    .table-scroll { width: 100%; overflow: visible; margin: 12px 0 15px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 0; font-size: 8.2pt; page-break-inside: auto; break-inside: auto; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th { background: #17365D !important; color: #fff !important; font-weight: bold; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    th,td { border: 1px solid #B8CBD8; padding: 6px 7px; text-align: left; vertical-align: top; overflow-wrap: anywhere; word-break: normal; }
    tr:nth-child(even) td { background: #F2F7FA; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    blockquote { border-left: 4px solid #80C7E8; padding: 8px 13px; background: #EEF7FC; margin: 12px 0; page-break-inside: avoid; break-inside: avoid; }
    code,pre { background: #F1F5F8; white-space: pre-wrap; overflow-wrap: anywhere; font-family: Consolas, monospace; }
    pre { padding: 10px; border: 1px solid #D6E2EA; }
    a { color: #245B83; text-decoration: underline; }
    .footer { border-top: 2px solid #80C7E8; margin-top: 25px; padding-top: 8px; color: #526A7B; font-size: 8pt; break-inside: avoid; }
    @media print {
      html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      a { color: #245B83; }
      .answer-actions, .export-actions, .completion-warning { display: none !important; }
    }
  `;
  const meta = [
    `<div><b>Año:</b> ${escapeHtml(metadata.year || `${selectedYear}.º`)}</div>`,
    `<div><b>Espacio curricular:</b> ${escapeHtml(metadata.subject || subject.value || "No especificado")}</div>`,
    `<div><b>Perfil:</b> ${escapeHtml(metadata.profile || profile.value || "No especificado")}</div>`,
    `<div><b>Tipo de acompañamiento:</b> ${escapeHtml(metadata.mode || mode.value || "No especificado")}</div>`,
    `<div><b>Fecha de elaboración:</b> ${escapeHtml(new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" }))}</div>`
  ].join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${styles}</style></head><body>
    <header class="institution"><div class="brand">TURISMO-IA</div><div class="school">ESCUELA N.º 4-100 · VILLA 25 DE MAYO · SAN RAFAEL, MENDOZA</div><div class="credit">Asistente educativo · Diseño y Programación: Profesor en Ciencias de la Computación · Nelson Garro</div></header>
    <h1>${escapeHtml(title)}</h1><section class="metadata">${meta}</section>
    <main>${clone.innerHTML}</main>
    <div class="footer">Documento generado con TURISMO-IA · Escuela N.º 4-100 «Villa 25 de Mayo»</div>
  </body></html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function xmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  }[char]));
}

function wordRun(text, options = {}) {
  const props = [];
  if (options.bold) props.push("<w:b/>");
  if (options.italic) props.push("<w:i/>");
  if (options.color) props.push(`<w:color w:val="${options.color}"/>`);
  if (options.size) props.push(`<w:sz w:val="${options.size}"/>`);
  const preserve = /^\s|\s$|\s{2,}/.test(text) ? ' xml:space="preserve"' : "";
  return `<w:r>${props.length ? `<w:rPr>${props.join("")}</w:rPr>` : ""}<w:t${preserve}>${xmlEscape(text)}</w:t></w:r>`;
}

function wordParagraph(text, options = {}) {
  const pPr = [];
  if (options.style) pPr.push(`<w:pStyle w:val="${options.style}"/>`);
  if (options.align) pPr.push(`<w:jc w:val="${options.align}"/>`);
  if (options.keep) pPr.push("<w:keepNext/>");
  if (options.keepLines) pPr.push("<w:keepLines/>");
  if (options.indent) pPr.push(`<w:ind w:left="${options.indent}"/>`);
  if (options.numbering) pPr.push(`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${options.numbering}"/></w:numPr>`);
  return `<w:p>${pPr.length ? `<w:pPr>${pPr.join("")}</w:pPr>` : ""}${text || "<w:r><w:t></w:t></w:r>"}</w:p>`;
}

function wordInline(node, inherited = {}) {
  if (node.nodeType === Node.TEXT_NODE) return wordRun(node.nodeValue || "", inherited);
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const tag = node.tagName.toLowerCase();
  const opts = { ...inherited };
  if (tag === "strong" || tag === "b") opts.bold = true;
  if (tag === "em" || tag === "i") opts.italic = true;
  if (tag === "code") opts.color = "245B83";
  if (tag === "br") return "<w:r><w:br/></w:r>";
  return [...node.childNodes].map(child => wordInline(child, opts)).join("");
}

function wordBlock(node) {
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const tag = node.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) {
    const level = Math.min(3, Number(tag.slice(1)) - 2);
    return wordParagraph([...node.childNodes].map(n => wordInline(n, { bold: true, color: "245B83" })).join(""), { style: `Heading${Math.max(1, level)}`, keep: true });
  }
  if (tag === "p") return wordParagraph([...node.childNodes].map(n => wordInline(n)).join(""), { keepLines: true });
  if (tag === "blockquote") return wordParagraph([...node.childNodes].map(n => wordInline(n)).join(""), { style: "Quote", keepLines: true });
  if (tag === "pre") return wordParagraph(wordRun(node.textContent || "", { color: "40545F" }), { style: "CodeBlock" });
  if (tag === "ul") {
    return [...node.children].map(li => wordParagraph(wordRun("• ", { color: "245B83", bold: true }) + [...li.childNodes].map(n => wordInline(n)).join(""), { indent: 360, keepLines: true })).join("");
  }
  if (tag === "ol") {
    return [...node.children].map((li, index) => {
      const number = li.dataset.listNumber || String(index + 1);
      const prefix = wordRun(`${number}. `, { bold: true, color: "17365D" });
      return wordParagraph(prefix + [...li.childNodes].map(n => wordInline(n)).join(""), { indent: 360, keepLines: true });
    }).join("");
  }
  if (tag === "div" && node.classList.contains("table-scroll")) {
    const table = node.querySelector("table");
    return table ? wordTable(table) : [...node.childNodes].map(wordBlock).join("");
  }
  if (tag === "table") return wordTable(node);
  if (tag === "hr") return wordParagraph(wordRun(" "), { style: "Normal" });
  return [...node.childNodes].map(child => child.nodeType === Node.ELEMENT_NODE ? wordBlock(child) : "").join("");
}

function wordTable(table) {
  const rows = [...table.querySelectorAll("tr")];
  if (!rows.length) return "";
  const colCount = Math.max(1, ...rows.map(row => row.children.length));
  // Distribución equilibrada: en planificaciones de cinco columnas se reserva
  // más espacio a actividades y evaluación para evitar celdas excesivamente estrechas.
  const widthSets = {
    2: [4680, 4680],
    3: [2200, 3600, 3560],
    4: [1700, 2300, 3000, 2360],
    5: [1450, 1650, 2500, 1700, 2060],
    6: [1250, 1450, 2050, 1500, 1550, 1560]
  };
  const widths = widthSets[colCount] || (() => {
    const base = Math.floor(9360 / colCount);
    const result = Array.from({ length: colCount }, () => base);
    result[result.length - 1] += 9360 - base * colCount;
    return result;
  })();
  const rowXml = rows.map((row, rowIndex) => {
    const cells = [...row.children];
    let cellXml = "";
    for (let i = 0; i < colCount; i++) {
      const cell = cells[i];
      const isHeader = rowIndex === 0 && (!!table.querySelector("thead") || cells.some(item => item.tagName.toLowerCase() === "th"));
      const content = cell ? [...cell.childNodes].map(n => wordInline(n, { bold: isHeader, color: isHeader ? "FFFFFF" : undefined })).join("") : wordRun("—");
      const shading = isHeader ? '<w:shd w:fill="17365D"/>' : (rowIndex % 2 ? '<w:shd w:fill="F1F6FA"/>' : "");
      const cellWidth = widths[i] || Math.floor(9360 / colCount);
      cellXml += `<w:tc><w:tcPr><w:tcW w:w="${cellWidth}" w:type="dxa"/>${shading}<w:vAlign w:val="top"/><w:tcMar><w:top w:w="90" w:type="dxa"/><w:start w:w="100" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:end w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${wordParagraph(content)}</w:tc>`;
    }
    const header = rowIndex === 0 ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>';
    return `<w:tr>${header}${cellXml}</w:tr>`;
  }).join("");
  const grid = widths.map(w => `<w:gridCol w:w="${w}"/>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="5" w:color="B8CBD8"/><w:left w:val="single" w:sz="5" w:color="B8CBD8"/><w:bottom w:val="single" w:sz="5" w:color="B8CBD8"/><w:right w:val="single" w:sz="5" w:color="B8CBD8"/><w:insideH w:val="single" w:sz="5" w:color="B8CBD8"/><w:insideV w:val="single" w:sz="5" w:color="B8CBD8"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:start w:w="100" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:end w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowXml}</w:tbl>`;
}

function wordInfoTable(info) {
  const rows = info.map(([label, value]) => {
    const left = `<w:tc><w:tcPr><w:tcW w:w="2600" w:type="dxa"/><w:shd w:fill="EAF4FA"/><w:vAlign w:val="center"/></w:tcPr>${wordParagraph(wordRun(label, { bold: true, color: "17365D", size: 18 }), { keepLines: true })}</w:tc>`;
    const right = `<w:tc><w:tcPr><w:tcW w:w="6760" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${wordParagraph(wordRun(value, { color: "263746", size: 18 }), { keepLines: true })}</w:tc>`;
    return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${left}${right}</w:tr>`;
  }).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="6" w:color="C8E3F1"/><w:left w:val="single" w:sz="6" w:color="C8E3F1"/><w:bottom w:val="single" w:sz="6" w:color="C8E3F1"/><w:right w:val="single" w:sz="6" w:color="C8E3F1"/><w:insideH w:val="single" w:sz="4" w:color="D7E8F1"/><w:insideV w:val="single" w:sz="4" w:color="D7E8F1"/></w:tblBorders><w:tblCellMar><w:top w:w="95" w:type="dxa"/><w:start w:w="130" w:type="dxa"/><w:bottom w:w="95" w:type="dxa"/><w:end w:w="130" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="2600"/><w:gridCol w:w="6760"/></w:tblGrid>${rows}</w:tbl>`;
}

async function buildRealDocx(contentNode, title, metadata = {}) {
  if (!window.JSZip) throw new Error("No se pudo cargar el componente para generar Word. Revisá tu conexión a Internet y volvé a intentarlo.");
  const clone = contentNode.cloneNode(true);
  clone.querySelectorAll(".answer-actions, .export-actions, .completion-warning").forEach(node => node.remove());
  const today = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" });
  const info = [
    ["Año", metadata.year || `${selectedYear}.º año`],
    ["Espacio curricular", metadata.subject || subject.value || "No especificado"],
    ["Perfil", metadata.profile || profile.value || "No especificado"],
    ["Tipo de acompañamiento", metadata.mode || mode.value || "No especificado"],
    ["Fecha de elaboración", today]
  ];
  let body = wordParagraph(wordRun(title, { bold: true, color: "17365D", size: 30 }), { style: "Heading1", keep: true });
  body += wordParagraph(wordRun("Asistente educativo · Diseño y Programación: Profesor en Ciencias de la Computación · Nelson Garro", { color: "526A7B", size: 16 }));
  body += wordInfoTable(info);
  body += wordParagraph(wordRun(" "));
  body += [...clone.childNodes].map(wordBlock).join("");
  body += wordParagraph(wordRun("Documento generado con TURISMO IA · Escuela N.º 4-100 «Villa 25 de Mayo»", { color: "60727D", size: 16 }), { style: "FooterText" });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/><w:pgMar w:top="1180" w:right="900" w:bottom="1180" w:left="900" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="21"/><w:color w:val="263746"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:spacing w:after="80"/></w:pPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="260" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="17365D"/><w:sz w:val="30"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:color w:val="245B83"/><w:sz w:val="26"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:b/><w:color w:val="245B83"/><w:sz w:val="23"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:ind w:left="360"/><w:shd w:fill="EEF7F3"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:pPr><w:shd w:fill="F2F5F4"/><w:ind w:left="180"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="FooterText"><w:name w:val="Footer Text"/><w:pPr><w:pBdr><w:top w:val="single" w:sz="5" w:color="CBD8D3"/></w:pBdr><w:spacing w:before="260"/></w:pPr><w:rPr><w:color w:val="60727D"/><w:sz w:val="16"/></w:rPr></w:style>
  </w:styles>`;
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0"><w:nsid w:val="11AA11AA"/><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="1"><w:nsid w:val="22BB22BB"/><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
  const zip = new window.JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  zip.folder("_rels").file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
  const word = zip.folder("word");
  word.file("document.xml", documentXml);
  word.file("styles.xml", stylesXml);
  word.file("numbering.xml", numberingXml);
  word.file("header1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="17365D"/><w:spacing w:before="70" w:after="70"/><w:ind w:left="120" w:right="120"/><w:pBdr><w:bottom w:val="single" w:sz="16" w:color="80C7E8" w:space="5"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="19"/></w:rPr><w:t>TURISMO-IA  ·  ESCUELA N.º 4-100  ·  VILLA 25 DE MAYO</w:t></w:r></w:p></w:hdr>`);
  word.file("footer1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/><w:pBdr><w:top w:val="single" w:sz="6" w:color="80C7E8" w:space="5"/></w:pBdr></w:pPr><w:r><w:rPr><w:color w:val="526A7B"/><w:sz w:val="16"/></w:rPr><w:t>Documento educativo institucional · Página </w:t></w:r><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`);
  word.folder("_rels").file("document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`);
  zip.folder("docProps").file("core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEscape(title)}</dc:title><dc:creator>TURISMO IA · Escuela N.º 4-100</dc:creator><dc:subject>${xmlEscape(metadata.subject || subject.value || "")}</dc:subject></cp:coreProperties>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

function addExportActions(container, answerText, responseData = {}) {
  const actions = document.createElement("div");
  actions.className = "answer-actions";
  const label = document.createElement("span");
  label.className = "export-label";
  label.textContent = "Exportar esta respuesta:";

  const title = /planificaci[oó]n|secuencia did[aá]ctica|cronograma/i.test(answerText)
    ? "Planificación didáctica TURISMO-IA"
    : "Respuesta TURISMO-IA";
  const metadata = {
    year: typeof responseData.year === "number"
      ? `${responseData.year}.º año`
      : (responseData.year || responseData.yearLabel || `${selectedYear}.º año`),
    subject: responseData.subject || subject.value,
    profile: responseData.profile === "docente" ? "Docente" :
      (responseData.profile === "estudiante" ? "Estudiante" :
      (responseData.profile || (profile.value === "docente" ? "Docente" : "Estudiante"))),
    mode: responseData.mode || mode.value
  };

  const wordButton = document.createElement("button");
  wordButton.type = "button";
  wordButton.textContent = "Descargar Word (.docx)";
  wordButton.addEventListener("click", async () => {
    const originalText = wordButton.textContent;
    wordButton.disabled = true;
    wordButton.textContent = "Preparando Word…";
    try {
      const blob = await buildRealDocx(container, title, metadata);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeFileName(`${title}-${subject.value}-${selectedYear}ano`)}.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (error) {
      console.error("Error al generar DOCX:", error);
      alert(error.message || "No se pudo generar el documento Word.");
    } finally {
      wordButton.disabled = false;
      wordButton.textContent = originalText;
    }
  });

  const pdfButton = document.createElement("button");
  pdfButton.type = "button";
  pdfButton.textContent = "Imprimir / Guardar PDF";
  pdfButton.addEventListener("click", () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para guardar el PDF.");
      return;
    }
    printWindow.document.open();
    printWindow.document.write(buildExportDocument(container, title, metadata));
    printWindow.document.close();
    printWindow.document.title = title;
    const doPrint = () => {
      if (printWindow.closed) return;
      printWindow.focus();
      printWindow.addEventListener("afterprint", () => {
        // La ventana queda abierta para que el usuario pueda revisar el documento.
      }, { once: true });
      printWindow.print();
    };
    if (printWindow.document.fonts && printWindow.document.fonts.ready) {
      printWindow.document.fonts.ready.then(() => setTimeout(doPrint, 250));
    } else {
      printWindow.addEventListener("load", () => setTimeout(doPrint, 350), { once: true });
      setTimeout(doPrint, 900);
    }
  });

  actions.append(label, wordButton, pdfButton);
  container.appendChild(actions);
}

function safeFileName(value) {
  return String(value || "turismo-ia")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// TURISMO-IA 2.4: historial persistente en este navegador.
// No se envía a Gemini ni al Worker. En equipos compartidos, borrar el historial
// al finalizar la actividad para evitar que otras personas vean consultas anteriores.
const HISTORY_KEY = "turismo-ia-history-v3";
const LEGACY_HISTORY_KEY = "turismo-ia-session-v2";
const HISTORY_LIMIT = 40;

function addMessage(role, text, options = {}) {
  const message = document.createElement("div");
  message.className = role === "user" ? "user" : "reply markdown-content";
  message.dataset.role = role;
  message.dataset.rawText = String(text || "");
  message.dataset.context = JSON.stringify(getConversationContext());
  if (role === "user") message.textContent = text;
  else renderAnswer(message, text);
  messages.appendChild(message);
  if (!options.silent) messages.scrollTop = messages.scrollHeight;
  return message;
}

function getConversationContext() {
  return {
    year: selectedYear,
    subject: subject.value || "",
    profile: profile.value || "estudiante",
    mode: mode.value || "Explicarme un tema"
  };
}

function persistConversation() {
  try {
    const items = [...messages.children]
      .filter(node =>
        (node.dataset.role === "user" || node.dataset.role === "assistant") &&
        node.dataset.pending !== "true"
      )
      .slice(-HISTORY_LIMIT)
      .map(node => ({
        role: node.dataset.role,
        text: node.dataset.rawText || node.textContent || "",
        context: (() => { try { return JSON.parse(node.dataset.context || "null"); } catch { return null; } })(),
        exportable: node.dataset.exportable === "true"
      }));

    const record = {
      version: 3,
      updatedAt: new Date().toISOString(),
      context: getConversationContext(),
      messages: items
    };
    localStorage.setItem(HISTORY_KEY, JSON.stringify(record));
  } catch (error) {
    console.warn("No se pudo guardar el historial local de TURISMO-IA:", error);
  }
}

function readSavedConversation() {
  try {
    const current = localStorage.getItem(HISTORY_KEY);
    if (current) {
      const parsed = JSON.parse(current);
      if (Array.isArray(parsed)) return { version: 2, context: null, messages: parsed };
      if (parsed && Array.isArray(parsed.messages)) return parsed;
    }
  } catch (error) {
    console.warn("No se pudo leer el historial persistente:", error);
  }

  // Migración transparente del historial de la versión 2.3.x (sessionStorage).
  try {
    const legacy = JSON.parse(sessionStorage.getItem(LEGACY_HISTORY_KEY) || "null");
    if (Array.isArray(legacy) && legacy.length) {
      const migrated = {
        version: 3,
        updatedAt: new Date().toISOString(),
        context: null,
        messages: legacy
      };
      localStorage.setItem(HISTORY_KEY, JSON.stringify(migrated));
      sessionStorage.removeItem(LEGACY_HISTORY_KEY);
      return migrated;
    }
  } catch (error) {
    console.warn("No se pudo migrar el historial anterior:", error);
  }
  return null;
}

function restoreConversation() {
  const saved = readSavedConversation();
  if (!saved || !Array.isArray(saved.messages) || !saved.messages.length) return;

  try {
    const savedContext = saved.context || {};
    const year = Number(savedContext.year);
    if (Number.isInteger(year) && curriculumData.years[String(year)]) {
      selectedYear = year;
      document.querySelectorAll("[data-year]").forEach(button => {
        button.classList.toggle("active", Number(button.dataset.year) === selectedYear);
      });
      updateSubjects();
    }

    if (savedContext.subject && [...subject.options].some(option => option.value === savedContext.subject)) {
      subject.value = savedContext.subject;
      updateSummary();
      context.textContent = `${selectedYear}.º año · ${subject.value}`;
    }

    if (savedContext.profile && [...profile.options].some(option => option.value === savedContext.profile)) {
      profile.value = savedContext.profile;
      profile.dispatchEvent(new Event("change"));
    }
    if (savedContext.mode && [...mode.options].some(option => option.value === savedContext.mode)) {
      mode.value = savedContext.mode;
    }

    const validMessages = saved.messages
      .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.text === "string")
      .slice(-HISTORY_LIMIT);
    if (!validMessages.length) return;

    messages.replaceChildren();
    validMessages.forEach(item => {
      const message = addMessage(item.role, item.text, { silent: true });
      if (item.context) message.dataset.context = JSON.stringify(item.context);
      if (item.role === "assistant" && item.exportable) {
        message.dataset.exportable = "true";
        addExportActions(message, item.text, item.context || savedContext);
      }
    });
    messages.scrollTop = messages.scrollHeight;
    // Actualiza el formato guardado y completa la migración si venía de una versión anterior.
    persistConversation();
  } catch (error) {
    console.warn("No se pudo recuperar el historial:", error);
  }
}

function clearConversation() {
  messages.replaceChildren();
  const welcome = document.createElement("div");
  welcome.className = "reply";
  welcome.innerHTML = "<b>¡Hola! Bienvenido/a a TURISMO IA.</b><p>Elegí tu año y espacio curricular. Después escribí qué necesitás aprender, investigar o preparar.</p>";
  messages.appendChild(welcome);
  localStorage.removeItem(HISTORY_KEY);
  sessionStorage.removeItem(LEGACY_HISTORY_KEY);
}

function setBusy(busy) {
  sendButton.disabled = busy;
  sendButton.textContent = busy ? "Consultando…" : "Enviar ➤";
  questionInput.disabled = busy;
}

async function sendQuestion(question) {
  const payload = {
    question,
    year: `${selectedYear}.º año`,
    subject: subject.value,
    profile: profile.value,
    teacherKey: profile.value === "docente" ? (teacherKeyInput?.value || "").trim() : "",
    mode: mode.value,
    curriculum: currentCurriculumSummary()
  };
  if (profile.value === "docente" && !(teacherKeyInput?.value || "").trim()) {
    const notice = "Para utilizar el perfil docente, ingresá primero la clave de acceso proporcionada por la institución.";
    addMessage("assistant", notice);
    teacherKeyInput?.focus();
    return;
  }
  setBusy(true);
  const pending = addMessage("assistant", "Estoy preparando una respuesta. Un momento, por favor…");
  pending.dataset.pending = "true";
  persistConversation();
  try {
    let data = null;
    let lastError = null;

    // Hasta 3 intentos ante fallas transitorias de red o del servidor.
    for (let attempt = 1; attempt <= 3; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);

      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.ok || !result.answer) {
          let message = result.error || `El servidor respondió con HTTP ${response.status}.`;
          if ([429, 500, 502, 503, 504].includes(response.status)) {
            message = "Gemini está temporalmente saturado o demorando la respuesta. TURISMO-IA volverá a intentarlo automáticamente.";
          } else if (result.detalle && response.status !== 401 && response.status !== 403) {
            message = result.detalle;
          }
          const error = new Error(message);
          error.status = response.status;
          throw error;
        }

        data = result;
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        const isClientError = error.status >= 400 && error.status < 500;
        if (isClientError || attempt === 3) break;

        pending.replaceChildren();
        pending.dataset.rawText = `El servicio está tardando en responder. Reintentando (${attempt}/2)…`;
        renderAnswer(pending, pending.dataset.rawText);
        persistConversation();
        await new Promise(resolve => setTimeout(resolve, attempt * 1800));
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (!data) throw lastError || new Error("No se pudo completar la consulta.");

    pending.dataset.pending = "false";
    pending.dataset.exportable = "true";
    pending.dataset.context = JSON.stringify(getConversationContext());
    pending.replaceChildren();
    pending.dataset.rawText = data.answer;
    renderAnswer(pending, data.answer);
    if (data.complete === false) {
      const warning = document.createElement("p");
      warning.className = "completion-warning";
      warning.textContent = "Atención: Gemini indicó que esta respuesta podría estar incompleta. Revisala antes de utilizarla o exportarla.";
      pending.appendChild(warning);
    }
    addExportActions(pending, data.answer, { ...data, ...getConversationContext(), year: `${selectedYear}.º año` });
    persistConversation();
  } catch (error) {
    pending.dataset.pending = "false";
    pending.replaceChildren();
    pending.dataset.rawText = `No se pudo obtener la respuesta. ${error.name === "AbortError" ? "La consulta superó el tiempo de espera." : error.message}`;
    const title = document.createElement("strong"); title.textContent = "No se pudo obtener la respuesta.";
    const detail = document.createElement("p"); detail.textContent = `${error.name === "AbortError" ? "La consulta superó el tiempo de espera." : error.message} Revisá la conexión y volvé a intentarlo.`;
    pending.append(title, detail);
    persistConversation();
    console.error("Error consultando TURISMO IA:", error);
  } finally {
    setBusy(false); questionInput.focus(); messages.scrollTop = messages.scrollHeight;
  }
}

document.querySelectorAll("[data-year]").forEach(button => {
  button.addEventListener("click", () => {
    selectedYear = Number(button.dataset.year);
    document.querySelectorAll("[data-year]").forEach(item => item.classList.toggle("active", item === button));
    updateSubjects();
    if (messages.querySelector('[data-role="user"], [data-role="assistant"]')) persistConversation();
  });
});
subject.addEventListener("change", () => {
  context.textContent = `${selectedYear}.º año · ${subject.value}`;
  updateSummary();
  if (messages.querySelector('[data-role="user"], [data-role="assistant"]')) persistConversation();
});
profile.addEventListener("change", () => {
  updateTeacherAccess();
  if (profile.value === "docente" && ![...mode.options].some(option => option.value === "Planificar una propuesta docente")) {
    const option = document.createElement("option");
    option.value = "Planificar una propuesta docente";
    option.textContent = "Planificar una propuesta docente";
    mode.appendChild(option);
  }
  if (messages.querySelector('[data-role="user"], [data-role="assistant"]')) persistConversation();
});

mode.addEventListener("change", () => {
  if (messages.querySelector('[data-role="user"], [data-role="assistant"]')) persistConversation();
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  const question = questionInput.value.trim();
  if (!question) return;
  if (!subject.value) {
    subject.focus();
    summary.textContent = "Primero seleccioná un espacio curricular para contextualizar tu consulta.";
    return;
  }
  if (profile.value === "docente" && !(teacherKeyInput?.value || "").trim()) {
    alert("Para utilizar el perfil docente, ingresá primero la clave de acceso proporcionada por la institución.");
    teacherKeyInput?.focus();
    return;
  }
  addMessage("user", question);
  persistConversation();
  questionInput.value = "";
  await sendQuestion(question);
});

const clearHistoryButton = document.getElementById("clear-history");
if (clearHistoryButton) clearHistoryButton.addEventListener("click", clearConversation);

try { loadCurriculum();
  restoreConversation();
  updateTeacherAccess();
}
catch (error) {
  subject.disabled = true;
  summary.textContent = "No se pudo cargar la biblioteca curricular integrada. Revisá los archivos del proyecto.";
  console.error(error);
}
