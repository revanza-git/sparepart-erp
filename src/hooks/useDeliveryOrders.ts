import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { deliveryOrdersApi } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

export interface DeliveryOrderLine {
  id: string;
  delivery_order_id: string;
  po_line_id?: string;
  item_id: string;
  qty_ordered: number;
  qty_delivered: number;
  warehouse_id: string;
  items?: any;
  warehouses?: any;
}

export interface DeliveryOrder {
  id: string;
  delivery_number: string;
  purchase_order_id: string;
  customer_id?: string;
  status: string;
  delivery_date: string;
  actual_delivery_date?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  org_id: string;
  purchase_orders?: any;
  customers?: any;
  delivery_order_lines?: DeliveryOrderLine[];
  delivery_expenses?: any[];
}

export function useDeliveryOrders() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: deliveryOrders = [], isLoading, error } = useQuery({
    queryKey: ['delivery-orders'],
    queryFn: () => deliveryOrdersApi.getAll(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => deliveryOrdersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-orders'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast({ title: 'Delivery Order created successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Error creating Delivery Order',
        description: error.response?.data?.message || error.message,
        variant: 'destructive',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...data }: Partial<DeliveryOrder> & { id: string }) =>
      deliveryOrdersApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-orders'] });
      toast({ title: 'Delivery Order updated successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Error updating Delivery Order',
        description: error.response?.data?.message || error.message,
        variant: 'destructive',
      });
    },
  });

  /**
   * Process Delivery - This replaces the Supabase edge function call
   * Performs: stock out, release reservations, auto-journal, update statuses
   */
  const processMutation = useMutation({
    mutationFn: ({ id, actualDeliveryDate }: { id: string; actualDeliveryDate: string }) =>
      deliveryOrdersApi.process(id, actualDeliveryDate),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-orders'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      toast({ title: 'Delivery processed successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Error processing delivery',
        description: error.response?.data?.message || error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deliveryOrdersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-orders'] });
      toast({ title: 'Delivery Order deleted successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Error deleting Delivery Order',
        description: error.response?.data?.message || error.message,
        variant: 'destructive',
      });
    },
  });

  return {
    deliveryOrders,
    isLoading,
    error,
    createDeliveryOrder: createMutation.mutate,
    updateDeliveryOrder: updateMutation.mutate,
    processDelivery: processMutation.mutate,
    deleteDeliveryOrder: deleteMutation.mutate,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isProcessing: processMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}

export function useDeliveryOrder(id: string) {
  return useQuery({
    queryKey: ['delivery-orders', id],
    queryFn: () => deliveryOrdersApi.getOne(id),
    enabled: !!id,
  });
}

export const useCreateDeliveryOrder = () => {
  const { createDeliveryOrder } = useDeliveryOrders();
  return { mutate: createDeliveryOrder };
};

export const useUpdateDeliveryOrder = () => {
  const { updateDeliveryOrder } = useDeliveryOrders();
  return { mutate: updateDeliveryOrder };
};

export const useDeliveryOrderDetails = (id: string) => useDeliveryOrder(id);

export const useDeliveryOrderLines = (id: string) =>
  useQuery({
    queryKey: ['delivery-orders', id, 'lines'],
    queryFn: async () => {
      const order = await deliveryOrdersApi.getOne(id);
      return order?.delivery_order_lines ?? [];
    },
    enabled: !!id,
  });

export const useUpdateDeliveryOrderStatus = () => {
  const { processDelivery } = useDeliveryOrders();
  return { mutate: processDelivery };
};

export const useDeleteDeliveryOrder = () => {
  const { deleteDeliveryOrder } = useDeliveryOrders();
  return { mutate: deleteDeliveryOrder };
};

export const useDeliveryOrdersByPO = (purchaseOrderId: string) =>
  useQuery({
    queryKey: ['delivery-orders', 'purchase-order', purchaseOrderId],
    queryFn: () => deliveryOrdersApi.getAll(),
    enabled: !!purchaseOrderId,
  });
