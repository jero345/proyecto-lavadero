// Genera un recibo de venta en formato tirilla (80mm) y lo manda a imprimir.
// El navegador abre su diálogo de impresión: desde ahí se imprime en la
// impresora térmica O se elige "Guardar como PDF". Sin librerías externas.

import { formatCOP, formatFechaHora } from "./format";
import { LABEL_METODO_PAGO } from "./dominio";
import { NEGOCIO } from "./negocio";
import type { MetodoPago, Orden } from "@/types/database.types";

export interface ReciboItem {
  nombre: string;
  precio: number;
}

/** Escapa texto para insertarlo de forma segura en el HTML del recibo. */
export function esc(valor: string | null | undefined): string {
  return String(valor ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** Número corto y estable de recibo, derivado de un id (orden o venta). */
export function numeroRecibo(idOrOrden: string | Orden): string {
  const id = typeof idOrOrden === "string" ? idOrOrden : idOrOrden.id;
  return id.replace(/-/g, "").slice(-6).toUpperCase();
}

/**
 * Envuelve un cuerpo en el documento completo de tirilla 80mm: estilos, datos
 * del negocio arriba y pie abajo. Lo comparten todos los impresos (órdenes,
 * ventas de inventario y comprobantes de nómina) para que salgan idénticos.
 */
export function documentoTirilla(titulo: string, cuerpo: string): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<title>${esc(titulo)}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: "Courier New", ui-monospace, monospace; color: #000; }
  .recibo { width: 80mm; padding: 4mm 5mm; font-size: 12px; line-height: 1.35; }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .big { font-size: 16px; letter-spacing: 1px; }
  .small { font-size: 11px; }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .row .r { text-align: right; white-space: nowrap; }
  table { width: 100%; border-collapse: collapse; }
  td { font-size: 12px; vertical-align: top; padding: 1px 0; }
  td.precio { text-align: right; white-space: nowrap; padding-left: 8px; }
  .total { font-size: 14px; }
  .firma { border-top: 1px solid #000; margin-top: 14mm; padding-top: 2px; }
  /* Separa un bloque del siguiente (líneas agrupadas de a dos). */
  td.pb { padding-bottom: 4px; }
</style></head>
<body>
  <div class="recibo">
    <div class="center bold big">${esc(NEGOCIO.nombre)}</div>
    <div class="center">${esc(NEGOCIO.eslogan)}</div>
    <div class="center small">NIT ${esc(NEGOCIO.nit)}</div>
    <div class="center small">${esc(NEGOCIO.direccion)}</div>
    <div class="center small">Tel ${esc(NEGOCIO.telefono)}</div>
${cuerpo}
    <div class="sep"></div>
    <div class="center small">${esc(NEGOCIO.pie)}</div>
    <div class="center small">${esc(NEGOCIO.nombre)} · ${esc(NEGOCIO.eslogan)}</div>
  </div>
</body></html>`;
}

/**
 * Arma el documento HTML completo de un recibo (tirilla 80mm). Es genérico:
 * lo usan tanto las órdenes de lavado como las ventas de inventario.
 */
function construirHTML(opts: {
  numero: string;
  fecha: string;
  fechaLabel?: string;
  horaSalida?: string | null;
  lineaRef?: string;
  items: ReciboItem[];
  total: number;
  metodo: MetodoPago | null;
  /** Lo que se anotó en la orden (rayones, objetos, pedidos del cliente…). */
  observaciones?: string | null;
}): string {
  const { numero, fecha, fechaLabel, horaSalida, lineaRef, items, total, metodo } = opts;
  const obs = opts.observaciones?.trim();

  const filas = items
    .map(
      (it) =>
        `<tr><td>${esc(it.nombre)}</td><td class="precio">${formatCOP(it.precio)}</td></tr>`,
    )
    .join("");

  const lineaPago = metodo
    ? `<div class="row"><span>Pago: ${esc(LABEL_METODO_PAGO[metodo])}</span><span class="r">${formatCOP(total)}</span></div>`
    : `<div class="row bold"><span>** PENDIENTE DE PAGO **</span><span class="r"></span></div>`;

  const filaRef = lineaRef ? `<div class="small">${esc(lineaRef)}</div>` : "";
  const textoFecha = fechaLabel ? `${esc(fechaLabel)}: ${esc(fecha)}` : esc(fecha);
  const filaSalida = horaSalida
    ? `<div class="small">Salida: ${esc(horaSalida)}</div>`
    : "";

  return documentoTirilla(
    `Recibo ${numero}`,
    `
    <div class="sep"></div>
    <div class="center bold">RECIBO DE VENTA</div>
    <div class="center small">N° ${esc(numero)}</div>
    <div class="small">${textoFecha}</div>
    ${filaSalida}
    ${filaRef}

    <div class="sep"></div>
    <table>${filas}</table>

    <div class="sep"></div>
    <div class="row total bold"><span>TOTAL</span><span class="r">${formatCOP(total)}</span></div>
    ${lineaPago}
    ${
      obs
        ? `<div class="sep"></div>
    <div class="bold">OBSERVACIONES</div>
    <div class="small" style="white-space: pre-wrap; word-break: break-word;">${esc(obs)}</div>`
        : ""
    }
`,
  );
}

/**
 * Imprime un HTML usando un iframe oculto (no abre ventanas emergentes ni
 * navega fuera de la app). Tras imprimir, limpia el iframe.
 */
export function imprimirHTML(html: string) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  // Fuera de pantalla pero con ancho real (80mm) para medir bien el alto.
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "80mm";
  iframe.style.height = "auto";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const win = iframe.contentWindow!;
  let limpiado = false;
  const limpiar = () => {
    if (limpiado) return;
    limpiado = true;
    iframe.remove();
  };

  const lanzar = () => {
    // Fija el alto de página al alto real del recibo para que la impresora
    // térmica no avance papel de más (96px CSS = 25.4mm). +3mm de respiro.
    const el = doc.querySelector(".recibo");
    const alturaPx = el ? el.getBoundingClientRect().height : doc.body.scrollHeight;
    if (alturaPx > 20) {
      const alturaMm = Math.ceil((alturaPx * 25.4) / 96) + 3;
      const style = doc.createElement("style");
      style.textContent = `@page { size: 80mm ${alturaMm}mm; margin: 0; }`;
      doc.head.appendChild(style);
    }
    win.focus();
    win.onafterprint = limpiar;
    win.print();
    // Respaldo por si onafterprint no dispara (algunos navegadores).
    setTimeout(limpiar, 60_000);
  };

  if (doc.readyState === "complete") {
    setTimeout(lanzar, 50);
  } else {
    win.onload = () => setTimeout(lanzar, 50);
  }
}

/** Genera e imprime el recibo de una orden de lavado. */
export function imprimirReciboOrden(opts: {
  orden: Orden;
  items: ReciboItem[];
  atendio?: string | null;
}) {
  imprimirHTML(
    construirHTML({
      numero: numeroRecibo(opts.orden),
      fecha: formatFechaHora(opts.orden.created_at),
      fechaLabel: "Entrada",
      horaSalida: opts.orden.entregado_at
        ? formatFechaHora(opts.orden.entregado_at)
        : null,
      lineaRef: `Placa: ${opts.orden.placa || "—"}`,
      items: opts.items,
      total: Number(opts.orden.total),
      metodo: opts.orden.metodo_pago,
      observaciones: opts.orden.observaciones,
    }),
  );
}

/** Una línea de la tirilla de venta de inventario. */
export interface LineaVenta {
  producto_nombre: string;
  cantidad: number;
  precio_unitario: number;
  total: number;
}

/**
 * Genera e imprime el recibo de una venta de inventario. Puede llevar VARIOS
 * productos (carrito): una sola tirilla con todas las líneas y un total.
 */
export function imprimirReciboVenta(opts: {
  /** Id de la venta o del grupo del carrito: de ahí sale el número de recibo. */
  id: string;
  fecha: string;
  items: LineaVenta[];
  total: number;
  metodo: MetodoPago;
}) {
  imprimirHTML(
    construirHTML({
      numero: numeroRecibo(opts.id),
      fecha: formatFechaHora(opts.fecha),
      items: opts.items.map((it) => {
        const cantidad = Number(it.cantidad);
        const unitario = Number(it.precio_unitario);
        return {
          // Con más de una unidad se muestra "producto (3 x $7.000)".
          nombre:
            cantidad > 1
              ? `${it.producto_nombre} (${cantidad} x ${formatCOP(unitario)})`
              : it.producto_nombre,
          precio: Number(it.total),
        };
      }),
      total: opts.total,
      metodo: opts.metodo,
    }),
  );
}
