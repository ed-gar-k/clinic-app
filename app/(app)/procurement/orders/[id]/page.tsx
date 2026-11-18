import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { procurementGate } from "@/components/procurement/gate";
import { OrderEditor } from "@/components/procurement/order-editor";
import { getOrder } from "@/lib/procurement-data";
import { isUuid } from "@/lib/procurement";

export const metadata: Metadata = { title: "Purchase order" };

export const instant = false;

export default async function Page({ params }: PageProps<"/procurement/orders/[id]">) {
  const { id } = await params;
  const gate = await procurementGate();
  if ("notice" in gate) return gate.notice;
  const data = isUuid(id) ? await getOrder(id) : null;
  if (!data) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <ClipboardList className="size-10 text-muted/60" aria-hidden="true" />
        <h2 className="font-display text-xl font-bold">Purchase order not found</h2>
        <p className="text-sm text-muted">It may have been a draft that was deleted, or it belongs to another clinic. Switch clinic from the top bar to check.</p>
        <Link href="/procurement/orders" className="inline-flex h-9 items-center rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-ink hover:opacity-90">
          Back to purchase orders
        </Link>
      </div>
    );
  }
  return (
    <OrderEditor
      initial={data.order}
      history={data.history}
      products={data.products}
      suppliers={data.suppliers}
      canApprove={data.canApprove}
      today={data.today}
    />
  );
}
