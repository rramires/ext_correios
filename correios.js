(() => {
  const form = document.querySelector("#form-rastreamento");
  const input = form?.querySelector("#objeto");
  const submit = form?.querySelector("#b-pesquisar");
  const results = document.querySelector("#tabs-rastreamento");
  if (!input || !submit || !results || location.pathname !== "/app/index.php") return;

  const panel = document.createElement("iframe");
  panel.title = "Rastro em Lote";
  panel.src = chrome.runtime.getURL("panel.html");
  panel.style.cssText = "display:block;width:100%;height:360px;border:0;";
  const panelOrigin = new URL(panel.src).origin;
  const security = form.querySelector("#captcha")?.closest(".campo");
  let running = false;

  const send = (message) => panel.contentWindow?.postMessage(message, panelOrigin);
  const normalizeCode = (text) => text?.replace(/\s/g, "").toUpperCase() ?? "";

  // Read text from all the portal's result tabs, including the collapsed histories.
  function lines(element) {
    if (!element) return [];
    const copy = element.cloneNode(true);
    copy.querySelectorAll("button, script, style").forEach((node) => node.remove());
    copy.querySelectorAll("br").forEach((node) => node.replaceWith("\n"));
    copy.querySelectorAll("p, div").forEach((node) => node.after("\n"));
    return copy.textContent.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  }

  function history(container) {
    const category = lines(container?.querySelector(".cabecalho-content"));
    const events = [...(container?.querySelectorAll(".ship-steps .step:has(.step-content)") ?? [])]
      .map((step) => ({
        title: lines(step.querySelector(".step-content .text-head"))[0] ?? "",
        lines: [...step.querySelectorAll(".step-content p")].slice(1).flatMap(lines)
          .concat(lines(step.querySelector(".step-token"))),
        image: step.querySelector("img.circle-img")
      }));
    return { category, events };
  }

  function readBatch() {
    const records = [...results.querySelectorAll("td:has(.objeto-info)")].map((cell) => {
      const delivered = cell.closest('[role="tabpanel"]')?.id === "consulta-entregue-painel";
      const detail = history(cell.querySelector('[data-name="rastrosUnicos"]'));
      return {
        code: normalizeCode(cell.querySelector('[data-th="Objeto"]')?.textContent),
        status: lines(cell.querySelector(".status-info")),
        date: lines(cell.querySelector(".prazoEntrega-info")).join(" "),
        group: detail.events.length ? (delivered ? "delivered" : "transit") : "unavailable",
        ...detail
      };
    });
    for (const item of results.querySelectorAll(".rastro-indisponivel")) {
      records.push({
        code: normalizeCode(item.querySelector("strong")?.textContent),
        status: lines(item.querySelector("span")),
        date: "",
        group: "unavailable",
        category: [],
        events: []
      });
    }
    return records;
  }

  function readSingle(code) {
    const detail = history(results.querySelector("#ver-rastro-unico") ?? results);
    const latest = detail.events[0];
    if (!latest) return null;
    const delivered = /^objeto entregue\b/i.test(latest.title);
    const when = latest.lines.find((line) => /^\d{2}\/\d{2}\/\d{4}\b/.test(line)) ?? "";
    const forecast = detail.category.find((line) => /^Previsão de Entrega\s*:/i.test(line)) ?? "";
    return {
      code,
      status: [latest.title, ...latest.lines.filter(Boolean)],
      date: delivered ? when.slice(0, 10) : forecast.replace(/^Previsão de Entrega\s*:\s*/i, ""),
      group: delivered ? "delivered" : "transit",
      ...detail
    };
  }

  async function prepareImages(records) {
    const events = records.flatMap((record) => record.events);
    const images = [...new Set(events.map((event) => event.image).filter(Boolean))];
    if (images.length) {
      let timer;
      await Promise.race([
        Promise.allSettled(images.map((image) => image.decode())),
        new Promise((resolve) => { timer = setTimeout(resolve, 700); })
      ]);
      clearTimeout(timer);
    }

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d");
    const icons = new Map();
    for (const event of events) {
      const image = event.image;
      if (image?.complete && image.naturalWidth && !icons.has(image.src)) {
        try {
          const scale = 60 / Math.max(image.naturalWidth, image.naturalHeight);
          const width = image.naturalWidth * scale;
          const height = image.naturalHeight * scale;
          context.clearRect(0, 0, 64, 64);
          context.drawImage(image, (64 - width) / 2, (64 - height) / 2, width, height);
          icons.set(image.src, canvas.toDataURL("image/png"));
        } catch {
          icons.set(image.src, "");
          canvas.width = 64;
        }
      }
      event.image = icons.get(image?.src) ?? "";
    }
    return records;
  }

  function submitBatch(codes, id) {
    return new Promise((resolve, reject) => {
      const initialResult = results.firstElementChild;
      const fieldMessage = input.closest(".campo")?.querySelector(".mensagem");
      const securityMessage = security?.querySelector(".mensagem");
      const alert = document.querySelector("#alerta");
      const previousAlert = alert?.querySelector(".msg")?.firstChild;
      let previousSecurity = "";

      function finish(handler, value) {
        clearTimeout(timeout);
        observer.disconnect();
        handler(value);
      }

      function inspect() {
        const content = results.firstElementChild;
        const changed = content && content !== initialResult;
        if (changed && codes.length > 1 && content.matches(".rastro-painel")) {
          const records = readBatch().filter((record) => codes.includes(record.code));
          if (records.length) finish(resolve, records);
          else finish(reject, new Error("O portal retornou uma lista que a extensão não conseguiu ler."));
          return;
        }
        if (changed && codes.length === 1 &&
            normalizeCode(document.querySelector("#titulo-pagina h3")?.textContent) === codes[0]) {
          const record = readSingle(codes[0]);
          if (record) {
            finish(resolve, [record]);
            return;
          }
        }

        const fieldError = fieldMessage?.textContent.trim();
        const securityText = securityMessage?.textContent.trim() ?? "";
        const alertNode = alert?.querySelector(".msg")?.firstChild;
        const message = alertNode !== previousAlert ? alertNode?.textContent.trim() : "";
        if (fieldError || /não foi possível/i.test(securityText) || (message && !/^Buscando\.{0,3}$/i.test(message))) {
          const error = fieldError || (/não foi possível/i.test(securityText) ? securityText : message);
          if (codes.length === 1 && /(?:objeto|rastro).*?(?:não (?:encontrad[oa]|localizad[oa])|indisponível)|sem rastro/i.test(error)) {
            finish(resolve, [{
              code: codes[0], status: [error], date: "", group: "unavailable", category: [], events: []
            }]);
          } else {
            finish(reject, new Error(error));
          }
        } else if (securityText !== previousSecurity) {
          previousSecurity = securityText;
          send({ type: "security", id, required: Boolean(securityText) });
        }
      }

      const observer = new MutationObserver(inspect);
      const observe = { childList: true, characterData: true, subtree: true };
      for (const target of [results, document.querySelector("#titulo-pagina"), fieldMessage, securityMessage, alert]) {
        if (target) observer.observe(target, observe);
      }
      const timeout = setTimeout(() => {
        finish(reject, new Error("Os Correios demoraram para responder. Confira a consulta no portal e tente novamente."));
      }, 65_000);

      input.value = codes.join(" ");
      submit.click();
      inspect();
    });
  }

  window.addEventListener("message", async ({ origin, source, data }) => {
    if (source !== panel.contentWindow || origin !== panelOrigin || !data) return;
    if (data.type === "resize" && Number.isFinite(data.height)) {
      panel.style.height = Math.min(1_000_000, Math.max(100, Math.ceil(data.height))) + "px";
      return;
    }
    if (data.type === "show-security") {
      (security ?? form).scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (data.type !== "lookup" || typeof data.id !== "string" || !Array.isArray(data.codes)) return;
    const { id, codes } = data;
    if (!codes.length || !codes.every((code) => typeof code === "string" && /^[A-Z]{2}[0-9]{9}[A-Z]{2}$/.test(code))) return;

    if (running || submit.disabled) {
      send({ type: "done", id, error: "Há uma consulta em andamento no portal. Tente novamente quando ela terminar." });
      return;
    }

    running = true;
    let error = "";
    try {
      const total = Math.ceil(codes.length / 20);
      for (let index = 0; index < total; index++) {
        send({ type: "progress", id, current: index + 1, total });
        const records = await submitBatch(codes.slice(index * 20, (index + 1) * 20), id);
        send({ type: "records", id, records: await prepareImages(records) });
      }
    } catch (failure) {
      error = failure.message;
    } finally {
      running = false;
      send({ type: "done", id, error });
    }
  });

  form.after(panel);
})();
