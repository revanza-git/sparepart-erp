import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useDashboardStats() {
  return useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      // Get PO counts by status
      const { data: poCounts, error: poError } = await supabase
        .from("purchase_orders")
        .select("status");

      if (poError) throw poError;

      // Get items with min_stock
      const { data: itemsData, error: itemsError } = await supabase
        .from("items")
        .select("id, min_stock, is_stock");

      if (itemsError) throw itemsError;

      // Get inventory on hand
      const { data: inventory, error: invError } = await supabase
        .from("v_inventory_onhand")
        .select("item_id, qty_onhand");

      if (invError) throw invError;

      // Calculate low stock: item dengan stok 0 atau < min_stock dianggap low stock
      const lowStockCount = itemsData?.filter(item => {
        if (!item.is_stock) return false;
        const itemInventory = inventory?.filter(inv => inv.item_id === item.id) || [];
        const qty = itemInventory.reduce((sum, inv) => sum + (Number(inv.qty_onhand) || 0), 0);
        return qty <= 0 || qty < (item.min_stock || 0);
      }).length || 0;

      // Get pending invoices
      const { data: invoices, error: invStatError } = await supabase
        .from("invoices")
        .select("status, grand_total")
        .in("status", ["open", "partial"]);

      if (invStatError) throw invStatError;

      const pendingAmount = invoices?.reduce(
        (sum, inv) => sum + Number(inv.grand_total || 0), 
        0
      ) || 0;

      // Get this month's cashflow
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const { data: cashflow, error: cfError } = await supabase
        .from("cashflow_entries")
        .select("type, amount, status")
        .gte("entry_date", startOfMonth.toISOString().split('T')[0]);

      if (cfError) throw cfError;

      const monthCashIn = cashflow?.filter(cf => cf.type === 'cash_in' && cf.status === 'paid')
        .reduce((sum, cf) => sum + Number(cf.amount || 0), 0) || 0;
      
      const monthCashOut = cashflow?.filter(cf => cf.type === 'cash_out' && cf.status === 'paid')
        .reduce((sum, cf) => sum + Number(cf.amount || 0), 0) || 0;

      const pendingPoCount = poCounts?.filter(po => 
        po.status === "draft" || po.status === "sent"
      ).length || 0;

      const approvedPoCount = poCounts?.filter(po => 
        po.status === "approved"
      ).length || 0;

      return {
        pendingPurchaseOrders: pendingPoCount,
        approvedPurchaseOrders: approvedPoCount,
        lowStockItems: lowStockCount,
        pendingInvoices: {
          amount: pendingAmount,
          count: invoices?.length || 0,
        },
        monthCashIn,
        monthCashOut,
        netCashflow: monthCashIn - monthCashOut,
      };
    },
  });
}
