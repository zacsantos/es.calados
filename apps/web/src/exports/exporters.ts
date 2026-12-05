import { atribuicoesDoDia, formatarData, linhasDaEscala, validarEscala, type DataISO, type Escala } from "@escalados/domain";
import { translate, type Locale, type TranslationKey } from "../i18n";

function baixar(data: string, nome: string) {
  const link = document.createElement("a");
  link.href = data; link.download = nome; link.click();
}

function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  baixar(url, nome);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function capturar(element: HTMLElement): Promise<string> {
  const holder = document.createElement("div");
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll<HTMLElement>("[data-export-ignore]").forEach(item => item.remove());
  const graphPlot = clone.querySelector<HTMLElement>(".graph-plot-area");
  let exportWidth = 0;
  if (graphPlot) {
    const graphCanvas = clone.querySelector<HTMLElement>(".graph-canvas");
    const width = Number(clone.dataset.exportWidth);
    const height = Number(clone.dataset.exportHeight);
    if (graphCanvas && width > 0 && height > 0) {
      graphCanvas.style.width = `${width}px`;
      graphCanvas.style.height = `${height}px`;
      const style = getComputedStyle(element);
      exportWidth = width + [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]
        .reduce((sum, value) => sum + (Number.parseFloat(value) || 0), 0);
    }
    graphPlot.style.inset = "0";
    graphPlot.style.overflow = "hidden";
    const space = graphPlot.querySelector<HTMLElement>(".graph-zoom-space");
    const plane = graphPlot.querySelector<HTMLElement>(".graph-zoom-plane");
    if (space) { space.style.width = "100%"; space.style.height = "100%"; }
    if (plane) { plane.style.width = "100%"; plane.style.height = "100%"; plane.style.transform = `scale(${plane.dataset.exportZoom ?? "1"})`; }
  }
  holder.style.position = "fixed";
  holder.style.left = "-100000px";
  holder.style.top = "0";
  holder.style.pointerEvents = "none";
  clone.style.position = "relative";
  clone.style.left = "auto";
  clone.style.top = "auto";
  clone.style.width = `${Math.max(element.scrollWidth, Number.parseFloat(element.style.width) || 0, exportWidth)}px`;
  clone.style.maxWidth = "none";
  clone.style.overflow = "visible";
  holder.appendChild(clone);
  document.body.appendChild(holder);
  try {
    await document.fonts.ready;
    const { toPng } = await import("html-to-image");
    return await toPng(clone, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true });
  } finally { holder.remove(); }
}

function nomeArquivo(escala: Escala, tipo: string, dia?: DataISO) {
  const base = escala.nome.trim().replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-|-$/g, "").toLocaleLowerCase("pt-BR") || "escala";
  return `${base}-${String(escala.mes).padStart(2, "0")}-${escala.ano}${dia ? `-${dia}` : ""}.${tipo}`;
}

function validarParaExportar(escala: Escala, data?: DataISO, permitirTabelaVazia = false): TranslationKey | "" {
  const problemas = validarEscala(escala);
  if (problemas.length) return "export.invalidSchedule";
  if (data && !atribuicoesDoDia(escala, data).length) return "export.noAssignments";
  if (!data && !permitirTabelaVazia && (!escala.dias.length || !escala.cargos.length)) return "export.needTableData";
  return "";
}

function dadosPlanilha(escala: Escala, locale: Locale) {
  const cargos = [...escala.cargos].sort((a, b) => a.ordem - b.ordem);
  const linhas = linhasDaEscala(escala);
  const grupos = [...escala.dias].sort().map(data => ({
    data: formatarData(data, { weekday: "short", day: "2-digit", month: "short", year: "numeric" }, locale),
    linhas: linhas.filter(linha => linha.data === data).map(linha => ({
      time: linha.vazia ? "—" : linha.timeId ? escala.times.find(item => item.id === linha.timeId)?.nome ?? "—" : "",
      valores: cargos.map(cargo => linha.atribuicoes.filter(item => item.cargoId === cargo.id)
        .map(item => escala.pessoas.find(pessoa => pessoa.id === item.pessoaId)?.nome)
        .filter((nome): nome is string => Boolean(nome)).join("\n") || "—"),
    })),
  }));
  return { cargos, grupos };
}

export async function exportarPng(element: HTMLElement | null, escala: Escala, dia?: DataISO, permitirTabelaVazia = false) {
  const aviso = validarParaExportar(escala, dia, permitirTabelaVazia);
  if (aviso) throw new Error(aviso);
  if (!element) throw new Error("export.notReady");
  const data = await capturar(element);
  baixar(data, nomeArquivo(escala, "png", dia));
}

export async function exportarPngPlanilha(escala: Escala, locale: Locale, permitirTabelaVazia = false) {
  const aviso = validarParaExportar(escala, undefined, permitirTabelaVazia);
  if (aviso) throw new Error(aviso);
  const { cargos, grupos } = dadosPlanilha(escala, locale);
  const root = document.createElement("div");
  root.style.cssText = `box-sizing:border-box;width:${Math.max(1032, (cargos.length + 2) * 170)}px;padding:24px 30px;background:#fff;color:#222;font:12px Arial,sans-serif`;
  const title = document.createElement("div");
  title.textContent = `${escala.nome} · ${String(escala.mes).padStart(2, "0")}/${escala.ano}`;
  title.style.cssText = "font-size:18px;margin-bottom:18px";
  root.appendChild(title);
  const table = document.createElement("table");
  table.style.cssText = "width:100%;border-collapse:collapse;table-layout:fixed";
  const header = table.createTHead().insertRow();
  for (const label of [translate(locale, "export.date"), translate(locale, "export.time"), ...cargos.map(cargo => cargo.nome)]) {
    const cell = document.createElement("th");
    cell.textContent = label;
    cell.style.cssText = "padding:8px;border:1px solid #c6c6c6;background:#1e2023;color:#fff;text-align:left;font-weight:bold;overflow-wrap:anywhere";
    header.appendChild(cell);
  }
  const body = table.createTBody();
  let rowIndex = 0;
  for (const grupo of grupos) {
    for (const [index, linha] of grupo.linhas.entries()) {
      const row = body.insertRow();
      const values = index === 0 ? [grupo.data, linha.time, ...linha.valores] : [linha.time, ...linha.valores];
      for (const [column, value] of values.entries()) {
        const cell = row.insertCell();
        cell.textContent = value;
        cell.style.cssText = `padding:8px;border:1px solid #c6c6c6;background:${rowIndex % 2 ? "#f7f7f5" : "#fff"};vertical-align:middle;white-space:pre-line;overflow-wrap:anywhere`;
        if (index === 0 && column === 0) cell.rowSpan = grupo.linhas.length;
      }
      rowIndex++;
    }
  }
  root.appendChild(table);
  const data = await capturar(root);
  baixar(data, nomeArquivo(escala, "png"));
}

export async function exportarPdfGrafo(element: HTMLElement | null, escala: Escala, dia: DataISO, locale: Locale) {
  const aviso = validarParaExportar(escala, dia);
  if (aviso) throw new Error(aviso);
  if (!element) throw new Error("export.notReady");
  const { jsPDF } = await import("jspdf");
  const image = await capturar(element);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = 12;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const height = pdf.internal.pageSize.getHeight() - margin * 2 - 12;
  const { width: imageWidth, height: imageHeight } = pdf.getImageProperties(image);
  const ratio = Math.min(width / imageWidth, height / imageHeight);
  pdf.setFontSize(13); pdf.text(`${escala.nome} · ${formatarData(dia, { day: "numeric", month: "long", year: "numeric" }, locale)}`, margin, 10);
  pdf.addImage(image, "PNG", margin, 16, imageWidth * ratio, imageHeight * ratio);
  pdf.save(nomeArquivo(escala, "pdf", dia));
}

export async function exportarPdfPlanilha(escala: Escala, locale: Locale, permitirTabelaVazia = false) {
  const aviso = validarParaExportar(escala, undefined, permitirTabelaVazia);
  if (aviso) throw new Error(aviso);
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  pdf.setFontSize(14); pdf.text(`${escala.nome} · ${String(escala.mes).padStart(2, "0")}/${escala.ano}`, 12, 12);
  const { cargos, grupos } = dadosPlanilha(escala, locale);
  const body = grupos.flatMap(grupo => grupo.linhas.map((linha, index) => index === 0
    ? [{ content: grupo.data, rowSpan: grupo.linhas.length, styles: { valign: "middle" as const } }, linha.time, ...linha.valores]
    : [linha.time, ...linha.valores]));
  autoTable(pdf, { startY: 18, head: [[translate(locale, "export.date"), translate(locale, "export.time"), ...cargos.map(c => c.nome)]], body, theme: "grid", styles: { font: "helvetica", fontSize: 8, cellPadding: 2, overflow: "linebreak" }, headStyles: { fillColor: [30, 32, 35], textColor: [255, 255, 255] }, alternateRowStyles: { fillColor: [247, 247, 245] }, showHead: "everyPage", pageBreak: "auto", rowPageBreak: "avoid", horizontalPageBreak: true, horizontalPageBreakRepeat: [0, 1], margin: { left: 12, right: 12, bottom: 12 } });
  pdf.save(nomeArquivo(escala, "pdf"));
}

export async function exportarExcel(escala: Escala, locale: Locale, permitirTabelaVazia = false) {
  const aviso = validarParaExportar(escala, undefined, permitirTabelaVazia);
  if (aviso) throw new Error(aviso);
  const { strToU8, zipSync } = await import("fflate");
  const cargos = [...escala.cargos].sort((a, b) => a.ordem - b.ordem);
  const lines = linhasDaEscala(escala);
  const colLetter = (column: number) => {
    let value = column + 1; let result = "";
    while (value > 0) { const remainder = (value - 1) % 26; result = String.fromCharCode(65 + remainder) + result; value = Math.floor((value - 1) / 26); }
    return result;
  };
  const xml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
  const rows = [[translate(locale, "export.date"), translate(locale, "export.time"), ...cargos.map(cargo => cargo.nome)]];
  const merges: string[] = [];
  for (const date of [...escala.dias].sort()) {
    const dateLines = lines.filter(line => line.data === date);
    const firstRow = rows.length + 1;
    for (const [index, line] of dateLines.entries()) {
      const team = line.vazia ? "—" : line.timeId ? escala.times.find(item => item.id === line.timeId)?.nome ?? "—" : "";
      rows.push([index === 0 ? formatarData(date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" }, locale) : "", team, ...cargos.map(cargo => line.atribuicoes.filter(item => item.cargoId === cargo.id).map(item => escala.pessoas.find(person => person.id === item.pessoaId)?.nome).filter((name): name is string => Boolean(name)).join("; ") || "—")]);
    }
    const lastRow = rows.length;
    if (lastRow > firstRow) merges.push(`A${firstRow}:A${lastRow}`);
  }
  const rowXml = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, colIndex) => `<c r="${colLetter(colIndex)}${rowIndex + 1}"${rowIndex === 0 ? " s=\"1\"" : ""} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`).join("")}</row>`).join("");
  const colXml = [23, 22, ...cargos.map(cargo => Math.max(16, Math.min(30, cargo.nome.length + 4)))].map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
  const mergeXml = merges.length ? `<mergeCells count="${merges.length}">${merges.map(ref => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>` : "";
  const files = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${xml(translate(locale, "export.sheetName"))}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF252728"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${colXml}</cols><sheetData>${rowXml}</sheetData>${mergeXml}</worksheet>`),
  };
  const archive = zipSync(files, { level: 6 });
  baixarBlob(new Blob([archive], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), nomeArquivo(escala, "xlsx"));
}
