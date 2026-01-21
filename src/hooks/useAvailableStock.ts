import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface AvailableStock {
  item_id: string;
  warehouse_id: string;
  on_hand: number;
  reserved: number;
  available: number;
}

export function useAvailableStock() {
  return useQuery({
    queryKey: ["available-stock"],
    queryFn: async () => {
      // Get on-hand quantities
      const { data: onHandData, error: onHandError } = await supabase
        .from("v_inventory_onhand")
        .select("*");

      if (onHandError) throw onHandError;

      // Get reservations
      const { data: reservations, error: reserveError } = await supabase
        .from("reservations")
        .select("item_id, warehouse_id, qty");

      if (reserveError) throw reserveError;

      // Calculate reserved quantities per item/warehouse
      const reservedMap = new Map<string, number>();
      reservations?.forEach((r) => {
        const key = `${r.item_id}-${r.warehouse_id}`;
        reservedMap.set(key, (reservedMap.get(key) || 0) + Number(r.qty));
      });

      // Combine data
      const availableStock: AvailableStock[] = (onHandData || []).map((inv) => {
        const key = `${inv.item_id}-${inv.warehouse_id}`;
        const reserved = reservedMap.get(key) || 0;
        const onHand = Number(inv.qty_onhand || 0);
        
        return {
          item_id: inv.item_id!,
          warehouse_id: inv.warehouse_id!,
          on_hand: onHand,
          reserved,
          available: onHand - reserved,
        };
      });

      return availableStock;
    },
  });
}

export function getAvailableQty(
  availableStock: AvailableStock[] | undefined,
  itemId: string,
  warehouseId: string
): { onHand: number; reserved: number; available: number } {
  const stock = availableStock?.find(
    (s) => s.item_id === itemId && s.warehouse_id === warehouseId
  );

  return {
    onHand: stock?.on_hand || 0,
    reserved: stock?.reserved || 0,
    available: stock?.available || 0,
  };
}
