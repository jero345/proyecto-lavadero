import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Car,
  DollarSign,
  Loader2,
  MessageCircle,
  Printer,
  Search,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CobrarOrdenDialog } from "@/components/CobrarOrdenDialog";
import { ContactoCliente } from "@/components/ContactoCliente";
import { linkWhatsApp } from "@/lib/contacto";
import { formatCOP, formatFechaHora } from "@/lib/format";
import { mensajeRecordatorioPago } from "@/lib/mensajes-whatsapp";
import { imprimirReciboDeOrden } from "@/lib/recibo-orden";
import { supabase } from "@/lib/supabase";
import { CLASE_ESTADO, LABEL_ESTADO } from "@/lib/dominio";
import {
  aplanarEmpleado,
  SELECT_ORDEN_CON_EMPLEADO,
  type OrdenConEmpleado,
} from "@/hooks/queries";
import { useRealtimeOrdenes } from "@/hooks/useRealtimeOrdenes";
import type { Orden } from "@/types/database.types";

// Pagos pendientes: servicios que se hicieron y se dejaron para pagar después
// (órdenes sin método de pago). Desde aquí se le recuerda al cliente por
// WhatsApp y se cobra cuando paga.

/** Días completos desde la fecha de la orden (0 = hoy). */
function diasDesde(fecha: string) {
  const inicio = new Date(fecha);
  inicio.setHours(0, 0, 0, 0);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((hoy.getTime() - inicio.getTime()) / 86_400_000));
}

function textoDias(dias: number) {
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Hace 1 día";
  return `Hace ${dias} días`;
}

export default function PagosPendientes() {
  useRealtimeOrdenes();
  const [busqueda, setBusqueda] = useState("");
  const [cobrarDe, setCobrarDe] = useState<Orden | null>(null);
  const [imprimiendoId, setImprimiendoId] = useState<string | null>(null);

  // Clave bajo ["ordenes"]: al cobrar se invalida y la orden sale de la lista.
  const { data: pendientes = [], isLoading } = useQuery({
    queryKey: ["ordenes", "pagos-pendientes"],
    queryFn: async (): Promise<OrdenConEmpleado[]> => {
      const { data, error } = await supabase
        .from("ordenes")
        .select(SELECT_ORDEN_CON_EMPLEADO)
        .is("metodo_pago", null)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(aplanarEmpleado);
    },
  });

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return pendientes;
    return pendientes.filter(
      (o) =>
        (o.placa ?? "").toLowerCase().includes(q) ||
        (o.cliente_nombre ?? "").toLowerCase().includes(q) ||
        (o.cliente_telefono ?? "").includes(q),
    );
  }, [pendientes, busqueda]);

  const total = useMemo(
    () => filtradas.reduce((acc, o) => acc + Number(o.total), 0),
    [filtradas],
  );
  const masVieja = filtradas.length > 0 ? diasDesde(filtradas[0].created_at) : 0;

  async function imprimir(orden: Orden) {
    setImprimiendoId(orden.id);
    try {
      await imprimirReciboDeOrden(orden);
    } catch (e) {
      toast.error("No se pudo generar el recibo", {
        description: e instanceof Error ? e.message : "",
      });
    } finally {
      setImprimiendoId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Pagos pendientes</h2>
        <span className="text-sm text-muted-foreground">
          Servicios hechos que el cliente dejó para pagar después
        </span>
      </div>

      {/* Resumen */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Resumen titulo="Por cobrar" valor={formatCOP(total)} destacado />
        <Resumen
          titulo="Órdenes pendientes"
          valor={filtradas.length.toString()}
        />
        <Resumen
          titulo="La más antigua"
          valor={filtradas.length > 0 ? textoDias(masVieja) : "—"}
        />
      </div>

      <div className="relative sm:max-w-xs">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por placa, cliente o teléfono…"
          className="pl-8"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : filtradas.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {pendientes.length === 0
              ? "No hay pagos pendientes. ¡Todo está cobrado!"
              : "Ningún pago pendiente coincide con la búsqueda."}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtradas.map((o) => {
            const dias = diasDesde(o.created_at);
            const whatsapp = linkWhatsApp(o.cliente_telefono, mensajeRecordatorioPago(o));
            return (
              <Card key={o.id} className={dias >= 7 ? "border-red-300" : undefined}>
                <CardContent className="flex h-full flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <Car className="h-4 w-4 shrink-0 text-muted-foreground" />
                        {o.placa || "Sin placa"}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">
                        {o.cliente_nombre ?? "Sin cliente"}
                        {o.cliente_telefono ? ` · ${o.cliente_telefono}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-amber-700">{formatCOP(o.total)}</p>
                      <Badge
                        variant="outline"
                        className={
                          dias >= 7
                            ? "border-red-300 bg-red-50 text-red-700"
                            : "border-amber-300 bg-amber-50 text-amber-800"
                        }
                      >
                        {textoDias(dias)}
                      </Badge>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {formatFechaHora(o.created_at)} ·{" "}
                    <span className={`rounded px-1.5 py-0.5 ${CLASE_ESTADO[o.estado]}`}>
                      {LABEL_ESTADO[o.estado]}
                    </span>
                  </p>

                  {o.servicios.length > 0 && (
                    <p className="flex gap-1 text-sm font-medium text-primary">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{o.servicios.join(", ")}</span>
                    </p>
                  )}
                  {o.observaciones && (
                    <p className="flex gap-1 text-sm text-muted-foreground">
                      <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="whitespace-pre-line">{o.observaciones}</span>
                    </p>
                  )}

                  <div className="mt-auto space-y-2 pt-2">
                    {whatsapp ? (
                      <Button
                        asChild
                        size="sm"
                        className="w-full bg-[#25D366] text-white hover:bg-[#1DA851]"
                      >
                        <a href={whatsapp} target="_blank" rel="noreferrer">
                          <MessageCircle className="h-4 w-4" />
                          Recordar pago por WhatsApp
                        </a>
                      </Button>
                    ) : (
                      // Sin teléfono: deja guardarlo aquí mismo para poder escribirle.
                      <ContactoCliente orden={o} />
                    )}
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setCobrarDe(o)}
                      >
                        <DollarSign className="h-4 w-4" />
                        Cobrar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        title="Imprimir factura"
                        disabled={imprimiendoId === o.id}
                        onClick={() => void imprimir(o)}
                      >
                        {imprimiendoId === o.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Printer className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {cobrarDe && (
        <CobrarOrdenDialog key={cobrarDe.id} orden={cobrarDe} onClose={() => setCobrarDe(null)} />
      )}
    </div>
  );
}

function Resumen({
  titulo,
  valor,
  destacado = false,
}: {
  titulo: string;
  valor: string;
  destacado?: boolean;
}) {
  return (
    <Card className={destacado ? "border-amber-300 bg-amber-50" : undefined}>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{titulo}</p>
        <p className={`text-xl font-bold ${destacado ? "text-amber-800" : ""}`}>{valor}</p>
      </CardContent>
    </Card>
  );
}
