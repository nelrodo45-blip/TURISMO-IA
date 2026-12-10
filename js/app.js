let curriculumData;
let selectedYear = 3;

const subject = document.getElementById("subject");
const context = document.getElementById("context");
const summary = document.getElementById("curriculum-summary");
const field = document.getElementById("curriculum-field");
const profile = document.getElementById("profile");

function loadCurriculum() {
  // La biblioteca queda integrada en index.html: no depende de fetch ni de un servidor.
  const embeddedData = document.getElementById("curriculum-data");
  if (!embeddedData) {
    throw new Error("No se encontró la biblioteca curricular integrada.");
  }
  curriculumData = JSON.parse(embeddedData.textContent);
  updateSubjects();
}

function updateSummary() {
  const name = subject.value;
  const items = curriculumData.years[String(selectedYear)] || [];
  const item = items.find(x => x.name === name);
  field.textContent = item ? item.field : "";
  summary.textContent = curriculumData.summaries[name] ||
    "El documento curricular contiene los saberes y aprendizajes específicos de este espacio. La síntesis se incorporará luego de verificar su apartado correspondiente.";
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

document.querySelectorAll("[data-year]").forEach(button => {
  button.addEventListener("click", () => {
    selectedYear = Number(button.dataset.year);
    document.querySelectorAll("[data-year]").forEach(item =>
      item.classList.toggle("active", item === button)
    );
    updateSubjects();
  });
});

subject.addEventListener("change", () => {
  context.textContent = `${selectedYear}.º año · ${subject.value}`;
  updateSummary();
});

document.getElementById("form").addEventListener("submit", event => {
  event.preventDefault();
  const fieldInput = document.getElementById("question");
  const question = fieldInput.value.trim();
  if (!question) return;

  if (!subject.value) {
    subject.focus();
    summary.textContent = "Primero seleccioná un espacio curricular para contextualizar tu consulta.";
    return;
  }

  const messages = document.getElementById("messages");
  const userMessage = document.createElement("div");
  userMessage.className = "user";
  userMessage.textContent = question;
  messages.appendChild(userMessage);
  fieldInput.value = "";

  const assistantMessage = document.createElement("div");
  assistantMessage.className = "reply";
  const paragraph = document.createElement("p");
  paragraph.textContent = `Consulta registrada en ${selectedYear}.º año, espacio ${subject.value}. Esta versión muestra los contenidos curriculares de referencia. La conexión con IA permitirá responder a partir del DCP y de los materiales institucionales.`;
  assistantMessage.appendChild(paragraph);
  messages.appendChild(assistantMessage);
  messages.scrollTop = messages.scrollHeight;
});

try {
  loadCurriculum();
} catch (error) {
  subject.disabled = true;
  summary.textContent = "No se pudo cargar la biblioteca curricular integrada. Volvé a descargar el proyecto actualizado.";
  console.error(error);
}
