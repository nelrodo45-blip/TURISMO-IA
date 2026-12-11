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

function appendInline(parent, text) {
  text.split(/(\*\*[^*]+\*\*)/g).forEach(piece => {
    if (piece.startsWith("**") && piece.endsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = piece.slice(2, -2);
      parent.appendChild(strong);
    } else parent.appendChild(document.createTextNode(piece));
  });
}

function renderAnswer(container, text) {
  let paragraph = null;
  let list = null;
  const closeParagraph = () => { paragraph = null; };
  const closeList = () => { list = null; };
  String(text || "").replace(/\r/g, "").split("\n").forEach(rawLine => {
    const line = rawLine.trim();
    if (!line || line === "---") { closeParagraph(); closeList(); return; }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      closeParagraph(); closeList();
      const h = document.createElement(heading[1].length === 1 ? "h3" : "h4");
      appendInline(h, heading[2]); container.appendChild(h); return;
    }
    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      closeParagraph();
      const tag = numbered ? "OL" : "UL";
      if (!list || list.tagName !== tag) {
        list = document.createElement(numbered ? "ol" : "ul"); container.appendChild(list);
      }
      const li = document.createElement("li");
      appendInline(li, (bullet || numbered)[1]); list.appendChild(li); return;
    }
    closeList();
    if (!paragraph) { paragraph = document.createElement("p"); container.appendChild(paragraph); }
    else paragraph.appendChild(document.createTextNode(" "));
    appendInline(paragraph, line);
  });
}

function addMessage(role, text) {
  const message = document.createElement("div");
  message.className = role === "user" ? "user" : "reply";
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
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !data.answer) {
      throw new Error(data.detalle || data.error || `El servidor respondió con HTTP ${response.status}.`);
    }
    pending.replaceChildren();
    renderAnswer(pending, data.answer);
  } catch (error) {
    pending.replaceChildren();
    const title = document.createElement("strong"); title.textContent = "No se pudo obtener la respuesta.";
    const detail = document.createElement("p"); detail.textContent = `${error.message} Revisá la conexión y volvé a intentarlo.`;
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
