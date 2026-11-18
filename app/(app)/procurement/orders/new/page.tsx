import type { Metadata } from "next";
import { procurementGate } from "@/components/procurement/gate";
import { OrderEditor } from "@/components/procurement/order-editor";
import { getNewOrderContext } from "@/lib/procurement-data";
import { addDays, isUuid } from "@/lib/procurement";

export const metadata: Metadata = { title: "New purchase order" };

export const instant = false;

/** `/procurement/orders/new?supplier=<uuid>` starts the order with that supplier chosen. */
export default async function Page({ searchParams }: PageProps<"/procurement/orders/new">) {
  const { supplier } = await searchParams;
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const ctx = await getNewOrderContext();
  const chosen = isUuid(supplier) ? ctx.suppliers.find((s) => s.id === supplier && s.active) : undefined;
  return (
    <OrderEditor
      key={gate.clinicId}
      initial={{
        id: null,
        number: null,
        supplierId: chosen?.id ?? "",
        state: "draft",
        orderDate: ctx.today,
        expectedDate: chosen ? addDays(ctx.today, chosen.leadTimeDays) : null,
        notes: "",
        lines: [],
      }}
      history={null}
      products={ctx.products}
      suppliers={ctx.suppliers}
      canApprove={ctx.canApprove}
      today={ctx.today}
    />
  );
}
