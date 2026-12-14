const CODE = /[a-z]{2}[0-9]{9}[a-z]{2}|[a-z]{2} +[0-9]{3} +[0-9]{3} +[0-9]{3} +[a-z]{2}/gi;

function spreadsheetRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"' && (index === 0 || text[index - 1] === "\n" || text[index - 1] === "\t")) {
      const match = /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(text.slice(index));
      if (match) {
        cell = match[1].replaceAll('""', '"');
        index += match[0].length - 1;
        continue;
      }
    }
    if (char === "\t" || char === "\n") {
      row.push(cell);
      cell = "";
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else {
      cell += char;
    }
  }

  rows.push([...row, cell]);
  return rows;
}

function findCodes(text) {
  return [...text.matchAll(CODE)].map(([code]) => code.replaceAll(" ", "").toUpperCase());
}

export function parseInput(text) {
  return spreadsheetRows(text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ")).flatMap((cells) => {
    const codes = findCodes(cells[0]);
    const name = cells[1]?.replace(/\s+/g, " ").trim() ?? "";
    if (codes.length === 1 && name && !/^[a-z]{2}\s*[0-9]{3}\s*[0-9]{3}\s*[0-9]{3}\s*[a-z]{2}$/i.test(name)) {
      return [{ code: codes[0], name }];
    }
    return cells.flatMap((cell) => findCodes(cell).map((code) => ({ code, name: "" })));
  });
}

export function pdfName(code, name) {
  // Limit by UTF-8 bytes so the name fits common file systems, including Windows.
  const encoder = new TextEncoder();
  let suffix = name.normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "_")
    .replace(/[. ]+$/g, "").trim();
  if (encoder.encode(suffix).length > 200) {
    const characters = [];
    let bytes = 0;
    for (const character of suffix) {
      bytes += encoder.encode(character).length;
      if (bytes > 200) break;
      characters.push(character);
    }
    suffix = characters.join("");
  }
  suffix = suffix.replace(/[. ]+$/g, "");
  return (suffix ? `${code} - ${suffix}` : code) + ".pdf";
}
