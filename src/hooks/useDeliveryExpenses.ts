import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface DeliveryExpense {
  id: string;
  org_id: string;
  delivery_order_id: string;
  expense_type_id: string;
  amount: number;
  notes: string | null;
  created_at: string;
  expense_type?: {
    id: string;
    code: string;
    name: string;
    gl_account_id: string | null;
  } | null;
}

export function useDeliveryExpenses(deliveryOrderId?: string) {
  return useQuery({
    queryKey: ["delivery-expenses", deliveryOrderId],
    queryFn: async () => {
      if (!deliveryOrderId) return [];

      const { data, error } = await supabase
        .from("delivery_expenses")
        .select(`
          *,
          expense_type:expense_types(id, code, name, gl_account_id)
        `)
        .eq("delivery_order_id", deliveryOrderId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return data as DeliveryExpense[];
    },
    enabled: !!deliveryOrderId,
  });
}

export function useDeliveryExpensesByPO(purchaseOrderId?: string) {
  return useQuery({
    queryKey: ["delivery-expenses-by-po", purchaseOrderId],
    queryFn: async () => {
      if (!purchaseOrderId) return [];

      // Get all delivery orders for this PO
      const { data: deliveryOrders, error: doError } = await supabase
        .from("delivery_orders")
        .select("id, delivery_number, status")
        .eq("purchase_order_id", purchaseOrderId);

      if (doError) throw doError;
      if (!deliveryOrders || deliveryOrders.length === 0) return [];

      const deliveryOrderIds = deliveryOrders.map((d) => d.id);

      // Get all expenses for these delivery orders
      const { data, error } = await supabase
        .from("delivery_expenses")
        .select(`
          *,
          expense_type:expense_types(id, code, name, gl_account_id),
          delivery_order:delivery_orders(id, delivery_number, status)
        `)
        .in("delivery_order_id", deliveryOrderIds)
        .order("created_at", { ascending: true });

      if (error) throw error;
      return data;
    },
    enabled: !!purchaseOrderId,
  });
}

export function useCreateDeliveryExpense() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: {
      delivery_order_id: string;
      expense_type_id: string;
      amount: number;
      notes?: string | null;
    }) => {
      const { data: orgId } = await supabase.rpc("get_user_org_id");
      if (!orgId) throw new Error("Organization not found");

      const { data: expense, error } = await supabase
        .from("delivery_expenses")
        .insert({
          org_id: orgId,
          delivery_order_id: data.delivery_order_id,
          expense_type_id: data.expense_type_id,
          amount: data.amount,
          notes: data.notes || null,
        })
        .select(`
          *,
          expense_type:expense_types(id, code, name, gl_account_id)
        `)
        .single();

      if (error) throw error;
      return expense;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["delivery-expenses", data.delivery_order_id],
      });
      queryClient.invalidateQueries({
        queryKey: ["delivery-expenses-by-po"],
      });
      toast({
        title: "Berhasil",
        description: "Beban berhasil ditambahkan",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useDeleteDeliveryExpense() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      id,
      deliveryOrderId,
    }: {
      id: string;
      deliveryOrderId: string;
    }) => {
      const { error } = await supabase
        .from("delivery_expenses")
        .delete()
        .eq("id", id);

      if (error) throw error;
      return { id, deliveryOrderId };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["delivery-expenses", data.deliveryOrderId],
      });
      queryClient.invalidateQueries({
        queryKey: ["delivery-expenses-by-po"],
      });
      toast({
        title: "Berhasil",
        description: "Beban berhasil dihapus",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}
