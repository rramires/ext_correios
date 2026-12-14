const WIDTH = 794;
const HEIGHT = 1123;
const MARGIN = 52;
const CONTENT_END = HEIGHT - 70;
const FONT = "system-ui, sans-serif";
const COLORS = { ink: "#192d32", accent: "#075d58", muted: "#52696d", border: "#bfd9d4", pale: "#edf6f3" };

export function loadIcon(source) {
  if (typeof source !== "string" || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(source) || source.length > 32_768) return;
  const image = new Image(28, 28);
  image.alt = "";
  image.src = source;
  return image;
}

function wrap(context, text, width) {
  const output = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const candidate = line ? line + " " + word : word;
    if (context.measureText(candidate).width <= width) {
      line = candidate;
      continue;
    }
    if (line) output.push(line);
    line = "";
    for (const character of word) {
      if (line && context.measureText(line + character).width > width) {
        output.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line) output.push(line);
  return output;
}

export async function createPdf(record) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title: record.code + " - Histórico de rastreamento", creator: "Rastro em Lote" });
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * 2;
  canvas.height = HEIGHT * 2;
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.scale(2, 2);
  ctx.textBaseline = "top";

  const icons = await Promise.all(record.events.map(async (event) => {
    const icon = loadIcon(event.image);
    await icon?.decode().catch(() => {});
    return icon?.naturalWidth ? icon : null;
  }));

  let page = 0;
  let y;
  const stamp = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short"
  }).format(record.queriedAt);

  function font(size, bold, color) {
    ctx.font = (bold ? "700 " : "400 ") + size + "px " + FONT;
    ctx.fillStyle = color;
  }

  function beginPage() {
    page++;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(0, 0, WIDTH, 10);
    font(16, true, COLORS.accent);
    ctx.fillText("Rastro em Lote", MARGIN, 40);
    font(32, true, COLORS.ink);
    ctx.fillText(record.code, MARGIN, 68);
    font(15, false, COLORS.muted);
    ctx.fillText(page === 1 ? "Histórico de rastreamento" : "Histórico de rastreamento · continuação", MARGIN, 111);
    y = 152;
  }

  function savePage() {
    ctx.fillStyle = COLORS.border;
    ctx.fillRect(MARGIN, HEIGHT - 57, WIDTH - 2 * MARGIN, 1);
    font(11, false, COLORS.muted);
    ctx.fillText("Fonte: rastreamento.correios.com.br · Consulta em " + stamp + " (Brasília)", MARGIN, HEIGHT - 43);
    ctx.textAlign = "right";
    ctx.fillText(String(page), WIDTH - MARGIN, HEIGHT - 43);
    ctx.textAlign = "left";
    if (page > 1) pdf.addPage();
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297);
  }

  function ensureRoom(height) {
    if (y + height <= CONTENT_END) return;
    savePage();
    beginPage();
  }

  function write(text, x, { size = 16, bold = false, color = COLORS.ink } = {}) {
    font(size, bold, color);
    const lineHeight = Math.ceil(size * 1.44);
    for (const line of wrap(ctx, text, WIDTH - MARGIN - x)) {
      ensureRoom(lineHeight);
      font(size, bold, color);
      ctx.fillText(line, x, y);
      y += lineHeight;
    }
  }

  beginPage();
  if (record.status[0]) write(record.status[0], MARGIN, { size: 19, bold: true });
  for (const line of record.status.slice(1)) write(line, MARGIN, { color: COLORS.muted });
  if (record.date) {
    const dateLabel = record.group === "delivered" ? "Entrega: " : "Previsão de entrega: ";
    write(dateLabel + record.date, MARGIN, { color: COLORS.muted });
  }
  for (const line of record.category) write(line, MARGIN, { color: COLORS.muted });
  y += 18;

  for (const [index, event] of record.events.entries()) {
    ensureRoom(60);
    ctx.fillStyle = COLORS.pale;
    ctx.beginPath();
    ctx.arc(MARGIN + 16, y + 16, 16, 0, Math.PI * 2);
    ctx.fill();
    if (icons[index]) {
      ctx.drawImage(icons[index], MARGIN + 3, y + 3, 26, 26);
    } else {
      ctx.fillStyle = COLORS.accent;
      ctx.beginPath();
      ctx.arc(MARGIN + 16, y + 16, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    write(event.title, MARGIN + 48, { size: 17, bold: true, color: COLORS.accent });
    for (const line of event.lines) write(line, MARGIN + 48);
    y += 18;
  }

  savePage();
  return new Uint8Array(pdf.output("arraybuffer"));
}

export function saveFile(bytes, name, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function createZip(rows, progress) {
  const files = Object.create(null);
  const names = new Set();
  for (const [index, row] of rows.entries()) {
    progress(index + 1);
    const base = row.filename.slice(0, -4);
    let name = row.filename;
    for (let version = 2; names.has(name.toLowerCase()); version++) {
      name = `${base} (${version}).pdf`;
    }
    names.add(name.toLowerCase());
    files[name] = await createPdf(row.record);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return window.fflate.zipSync(files, { level: 0 });
}
