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
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);

    if (bullet || numbered) {
      closeParagraph();
      const tag = numbered ? "OL" : "UL";

      if (!list || list.tagName !== tag) {
        closeList();
        list = document.createElement(numbered ? "ol" : "ul");
        container.appendChild(list);
      }

      const item = document.createElement("li");
      appendInline(item, (bullet || numbered)[1]);
      list.appendChild(item);
      continue;
    }

    closeList();
    addParagraphLine(line);
  }

  // Si el modelo dejó abierto un bloque de código, se conserva su contenido.
}

function buildExportDocument(contentNode, title) {
  const clone = contentNode.cloneNode(true);
  clone.querySelectorAll(".answer-actions").forEach(node => node.remove());
  const styles = `
    body{font-family:Arial,sans-serif;color:#203447;line-height:1.55;margin:32px}
    h1,h2,h3,h4{color:#173b50}
    table{width:100%;border-collapse:collapse;margin:14px 0;font-size:10pt}
    th{background:#173b50;color:#fff}
    th,td{border:1px solid #cbd8d3;padding:7px;text-align:left;vertical-align:top}
    tr:nth-child(even){background:#f0f6f4}
    blockquote{border-left:4px solid #398b82;padding:8px 14px;background:#eef7f3}
    code,pre{background:#f2f5f4;padding:3px}
    a{color:#176b65}
  `;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${styles}</style></head><body><h1>${escapeHtml(title)}</h1>${clone.innerHTML}</body></html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function addExportActions(container, answerText) {
  const actions = document.createElement("div");
  actions.className = "answer-actions";

  const wordButton = document.createElement("button");
  wordButton.type = "button";
  wordButton.textContent = "Descargar Word";
  wordButton.addEventListener("click", () => {
    const title = "Respuesta TURISMO-IA";
    const documentHtml = buildExportDocument(container, title);
    const blob = new Blob(["\ufeff", documentHtml], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "respuesta-turismo-ia.doc";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });

  const pdfButton = document.createElement("button");
  pdfButton.type = "button";
  pdfButton.textContent = "Guardar como PDF";
  pdfButton.addEventListener("click", () => {
    const title = "Respuesta TURISMO-IA";
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para descargar el PDF.");
      return;
    }
    printWindow.document.open();
    printWindow.document.write(buildExportDocument(container, title));
    printWindow.document.close();
    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
  });

  actions.append(wordButton, pdfButton);
  container.appendChild(actions);
}

function addMessage(role, text) {
  const message = document.createElement("div");
  message.className = role === "user" ? "user" : "reply markdown-content";
  if (role === "user") message.textContent = text;
  else renderAnswer(message, text);
  messages.appendChild(message);
  messages.scrollTop = messages.scrollHeight;
  return message;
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
    mode: mode.value,
    curriculum: currentCurriculumSummary()
  };
  setBusy(true);
  const pending = addMessage("assistant", "Estoy preparando una respuesta. Un momento, por favor…");
  try {
    let data = null;
    let lastError = null;

    // Hasta 3 intentos ante fallas transitorias de red o del servidor.
    for (let attempt = 1; attempt <= 3; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 45000);

      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.ok || !result.answer) {
          const error = new Error(result.detalle || result.error || `El servidor respondió con HTTP ${response.status}.`);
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
        renderAnswer(pending, `El servicio está tardando en responder. Reintentando (${attempt}/2)…`);
        await new Promise(resolve => setTimeout(resolve, attempt * 1800));
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (!data) throw lastError || new Error("No se pudo completar la consulta.");

    pending.replaceChildren();
    renderAnswer(pending, data.answer);
    addExportActions(pending, data.answer);
  } catch (error) {
    pending.replaceChildren();
    const title = document.createElement("strong"); title.textContent = "No se pudo obtener la respuesta.";
    const detail = document.createElement("p"); detail.textContent = `${error.name === "AbortError" ? "La consulta superó el tiempo de espera." : error.message} Revisá la conexión y volvé a intentarlo.`;
    pending.append(title, detail);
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
  });
});
subject.addEventListener("change", () => {
  context.textContent = `${selectedYear}.º año · ${subject.value}`;
  updateSummary();
});
profile.addEventListener("change", () => {
  if (profile.value === "docente" && ![...mode.options].some(option => option.value === "Planificar una propuesta docente")) {
    const option = document.createElement("option");
    option.value = "Planificar una propuesta docente";
    option.textContent = "Planificar una propuesta docente";
    mode.appendChild(option);
  }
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
  addMessage("user", question);
  questionInput.value = "";
  await sendQuestion(question);
});

try { loadCurriculum(); }
catch (error) {
  subject.disabled = true;
  summary.textContent = "No se pudo cargar la biblioteca curricular integrada. Revisá los archivos del proyecto.";
  console.error(error);
}
