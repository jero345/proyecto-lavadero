// Textos listos para escribirle al cliente por WhatsApp. Se pueden editar en
// WhatsApp antes de enviarlos.

import { formatCOP, formatFecha } from "./format";
import type { OrdenConEmpleado } from "@/hooks/queries";

/** Nombre comercial que ve el cliente en los mensajes. */
export const NEGOCIO_WHATSAPP = "TODO EN 1 AUTOMOTRIZ";

function cabecera(o: OrdenConEmpleado) {
  const saludo = o.cliente_nombre ? `Hola, ${o.cliente_nombre}` : "Hola";
  return `${saludo}. Le escribimos de ${NEGOCIO_WHATSAPP}.`;
}

function vehiculo(o: OrdenConEmpleado) {
  return o.placa ? ` (${o.placa})` : "";
}

/** El vehículo ya está listo: avisa que a las 2 horas empieza a cobrar parqueadero. */
export function mensajeListo(o: OrdenConEmpleado) {
  return [
    cabecera(o),
    `Su vehículo${vehiculo(o)} ya está listo. Puede pasar a recogerlo.`,
    "Importante: A partir de las dos (2) horas siguientes al envío de este mensaje, comenzará a generarse cobro por concepto de parqueadero.",
    "Agradecemos su pronta recogida.",
    "¡Muchas gracias por confiar en nosotros!",
  ].join("\n\n");
}

export function mensajeEnProceso(o: OrdenConEmpleado) {
  return `${cabecera(o)} Su vehículo${vehiculo(o)} está en proceso, le avisamos apenas esté listo.`;
}

export function mensajeEntregado() {
  return `Para ${NEGOCIO_WHATSAPP} es muy importante atender bien a nuestros clientes y brindar el mejor servicio posible. ¡Vuelve pronto!`;
}

/** Recordatorio amable de un servicio hecho que todavía no se ha pagado. */
export function mensajeRecordatorioPago(o: OrdenConEmpleado) {
  const servicio =
    o.servicios.length > 0 ? `el servicio de ${o.servicios.join(", ")}` : "el servicio";
  return [
    cabecera(o),
    `Le recordamos amablemente que tiene un saldo pendiente de *${formatCOP(o.total)}* por ${servicio} realizado a su vehículo${vehiculo(o)} el ${formatFecha(o.created_at)}.`,
    "Puede pagarlo en nuestras instalaciones, por transferencia o por QR. Si ya realizó el pago, por favor envíenos el comprobante y omita este mensaje.",
    "¡Muchas gracias por confiar en nosotros!",
  ].join("\n\n");
}
