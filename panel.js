import { parseInput, pdfName } from "./input.js";
import { createPdf, createZip, loadIcon, saveFile } from "./export.js";

const PORTAL = "https://rastreamento.correios.com.br";
const $ = (id) => document.getElementById(id);
const form = $("lookup");
const input = $("codes");
const search = $("search");
const security = $("security");
const status = $("status");
const confirm = $("confirm");
const downloadAll = $("download-all");

let job;
let rows = [];
let exporting = false;

function send(message) {
  window.parent.postMessage(message, PORTAL);
}

function setStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

function element(tag, text, css) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (css) node.className = css;
  return node;
}

function confirmMissing(total, missing) {
  $("confirm-message").textContent = missing === total
    ? "Os PDFs serão salvos somente com o código de rastreamento."
    : `${missing} de ${total} linhas estão sem nome de arquivo. Nesses casos, o PDF ficará somente com o código.`;
  confirm.returnValue = "no";
  confirm.showModal();
  return new Promise((resolve) => {
    confirm.addEventListener("close", () => resolve(confirm.returnValue === "yes"), { once: true });
  });
}

function makeDetails(record) {
  const cell = element("td", "", "detail-cell");
  cell.colSpan = 4;
  for (const line of record.category) cell.append(element("p", line, "category"));
  const timeline = element("ol", "", "timeline");
  for (const event of record.events) {
    const item = element("li");
    const icon = loadIcon(event.image) ?? element("span", "", "event-dot");
    icon.classList.add("event-icon");
    item.append(icon, element("strong", event.title));
    for (const line of event.lines) item.append(element("p", line));
    timeline.append(item);
  }
  cell.append(timeline);
  const detail = element("tr");
  detail.append(cell);
  detail.hidden = true;
  return detail;
}

function makeRow(row, index) {
  const { code, record, filename } = row;
  const item = element("tr", "", "record");
  const object = element("td");
  const summary = element("td");
  const date = element("td", record?.date || "—");
  const file = element("td", "—");
  item.append(object, summary, date, file);

  const lines = record?.status.length ? record.status : ["Consulta sem resultado"];
  lines.forEach((line) => summary.append(element("p", line)));
  if (!record?.events.length) {
    object.append(element("span", code, "object"));
    return [item];
  }

  const detail = makeDetails(record);
  detail.id = "history-" + index;
  const toggle = element("button", "", "expand");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", detail.id);
  toggle.setAttribute("aria-expanded", "false");
  const symbol = element("span", "+", "toggle");
  symbol.setAttribute("aria-hidden", "true");
  toggle.append(symbol, code);
  toggle.addEventListener("click", () => {
    detail.hidden = !detail.hidden;
    toggle.setAttribute("aria-expanded", String(!detail.hidden));
    symbol.textContent = detail.hidden ? "+" : "−";
    fileContents.hidden = !detail.hidden;
  });
  object.append(toggle);

  const pdf = element("button", "Baixar PDF", "button secondary");
  pdf.type = "button";
  pdf.setAttribute("aria-label", "Baixar PDF de " + code);
  pdf.addEventListener("click", async () => {
    pdf.disabled = true;
    try {
      saveFile(await createPdf(record), filename, "application/pdf");
    } catch {
      setStatus("Não foi possível gerar o PDF de " + code + ".", true);
    } finally {
      pdf.disabled = false;
    }
  });
  const fileContents = element("div");
  fileContents.append(pdf, element("small", filename));
  file.replaceChildren(fileContents);
  return [item, detail];
}

function renderResults() {
  $("rows").replaceChildren(...rows.flatMap(makeRow));
  const found = rows.filter((row) => row.record?.events.length).length;
  $("count").textContent = `${found} de ${rows.length} com histórico disponível`;
  $("results").hidden = false;
  downloadAll.disabled = !found;
}

function updateOverflow(entries) {
  const codes = [...new Set(entries.map(({ code }) => code))];
  const pending = new Set(codes.slice(20));
  $("overflow").hidden = !pending.size;
  $("overflow-message").textContent = pending.size
    ? `${codes.length} códigos distintos. Os Correios aceitam 20 por consulta. Os ${pending.size} restantes seguem nos próximos lotes.`
    : "";
  $("remaining").value = entries.filter(({ code }) => pending.has(code)).map(({ code, name }) => {
    return name ? code + '\t"' + name.replaceAll('"', '""') + '"' : code;
  }).join("\n");
}

input.addEventListener("input", () => updateOverflow(parseInput(input.value)));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (job || exporting) return;

  const entries = parseInput(input.value);
  updateOverflow(entries);
  if (!entries.length) {
    setStatus("Nenhum código encontrado. Confira o formato AA000000001BR.", true);
    input.focus();
    return;
  }
  const missing = entries.filter(({ code, name }) => pdfName(code, name) === code + ".pdf").length;
  if (missing && !await confirmMissing(entries.length, missing)) {
    input.focus();
    return;
  }

  job = { id: crypto.randomUUID(), entries, records: new Map() };
  $("results").hidden = true;
  search.disabled = true;
  input.readOnly = true;
  setStatus("Consultando os Correios…");
  send({ type: "lookup", id: job.id, codes: [...new Set(entries.map(({ code }) => code))] });
});

security.addEventListener("click", () => send({ type: "show-security" }));

window.addEventListener("message", ({ origin, source, data }) => {
  if (origin !== PORTAL || source !== window.parent || !job || data?.id !== job.id) return;
  if (data.type === "progress") {
    security.hidden = true;
    setStatus(`Consultando os Correios · lote ${data.current} de ${data.total}…`);
  } else if (data.type === "security") {
    security.hidden = !data.required;
  } else if (data.type === "records") {
    for (const record of data.records) {
      job.records.set(record.code, { ...record, queriedAt: Date.now() });
    }
  } else if (data.type === "done") {
    rows = job.entries.map(({ code, name }) => ({
      code,
      filename: pdfName(code, name),
      record: job.records.get(code)
    }));
    job = null;
    security.hidden = true;
    search.disabled = false;
    input.readOnly = false;
    if (data.error) setStatus(data.error, true);
    else setStatus("Consulta concluída.");
    renderResults();
    $("results-title").scrollIntoView({ block: "nearest" });
  }
});

downloadAll.addEventListener("click", async () => {
  if (exporting) return;
  exporting = true;
  downloadAll.disabled = true;
  search.disabled = true;
  const available = rows.filter((row) => row.record?.events.length);
  try {
    const zip = await createZip(available, (count) => {
      downloadAll.textContent = `Gerando PDF ${count} de ${available.length}…`;
    });
    saveFile(zip, "rastreios-correios.zip", "application/zip");
  } catch {
    setStatus("Não foi possível gerar o ZIP. Tente novamente.", true);
  } finally {
    exporting = false;
    downloadAll.disabled = false;
    downloadAll.textContent = "Baixar todos (.zip)";
    search.disabled = false;
  }
});

new ResizeObserver(([entry]) => {
  send({ type: "resize", height: entry.borderBoxSize[0].blockSize });
}).observe(document.querySelector("main"));
