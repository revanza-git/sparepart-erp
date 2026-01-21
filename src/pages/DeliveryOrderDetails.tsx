import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { CalendarIcon, ArrowLeft, Truck, Package, Loader2, CheckCircle, AlertCircle, FileText, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

import {
  useDeliveryOrderDetails,
  useDeliveryOrderLines,
  useUpdateDeliveryOrderStatus,
  useDeleteDeliveryOrder,
} from "@/hooks/useDeliveryOrders";
import EditDeliveryOrderDialog from "@/components/EditDeliveryOrderDialog";
import { DeliveryExpensesSection } from "@/components/DeliveryExpensesSection";

export default function DeliveryOrderDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: deliveryOrder, isLoading: loadingOrder } = useDeliveryOrderDetails(id);
  const { data: lines, isLoading: loadingLines } = useDeliveryOrderLines(id);
  const updateStatus = useUpdateDeliveryOrderStatus();
  const deleteOrder = useDeleteDeliveryOrder();

  const [actualDate, setActualDate] = useState<Date>();
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  // Set actual date from delivery order if already confirmed
  useEffect(() => {
    if (deliveryOrder?.actual_delivery_date) {
      setActualDate(new Date(deliveryOrder.actual_delivery_date));
    }
  }, [deliveryOrder?.actual_delivery_date]);

  const formatDate = (date: string | null) => {
    if (!date) return "-";
    return format(new Date(date), "dd-MM-yyyy", { locale: idLocale });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "draft":
        return <Badge variant="secondary">Draft</Badge>;
      case "confirmed":
        return <Badge variant="default">Dikonfirmasi</Badge>;
      case "delivered":
        return <Badge className="bg-green-600 text-white">Terkirim</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleConfirmDelivery = async () => {
    if (!deliveryOrder || !actualDate) return;

    setIsProcessing(true);
    try {
      // Update status to confirmed with planned actual date
      await updateStatus.mutateAsync({
        id: deliveryOrder.id,
        status: "confirmed",
        actual_delivery_date: format(actualDate, "yyyy-MM-dd"),
      });
      setShowConfirmDialog(false);
      toast({
        title: "Berhasil",
        description: "Surat Jalan berhasil dikonfirmasi",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCompleteDelivery = async () => {
    if (!deliveryOrder || !actualDate) return;

    setIsProcessing(true);
    try {
      // Get session for authorization
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Not authenticated");
      }

      // Call edge function to process delivery
      const { data, error } = await supabase.functions.invoke('process-delivery', {
        body: {
          delivery_order_id: deliveryOrder.id,
          actual_delivery_date: format(actualDate, "yyyy-MM-dd"),
        },
      });

      if (error) throw error;

      if (!data.success) {
        throw new Error(data.error || "Failed to process delivery");
      }

      queryClient.invalidateQueries({ queryKey: ["delivery-orders"] });
      queryClient.invalidateQueries({ queryKey: ["delivery-order", deliveryOrder.id] });
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      queryClient.invalidateQueries({ queryKey: ["inventory-transactions"] });

      toast({
        title: "Berhasil",
        description: `Pengiriman selesai. ${data.items_processed} item telah dikurangi dari stock.`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!deliveryOrder) return;

    try {
      await deleteOrder.mutateAsync(deliveryOrder.id);
      navigate("/delivery-orders");
    } catch (error) {
      // Error handled in hook
    }
  };

  const handlePrint = async () => {
    if (!deliveryOrder) return;

    setIsPrinting(true);
    try {
      const { data, error } = await supabase.functions.invoke('export-delivery-order', {
        body: { deliveryOrderId: deliveryOrder.id },
      });

      if (error) throw error;
      if (!data?.html) throw new Error("Failed to generate document");

      // Open print window
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(data.html);
        printWindow.document.close();
        printWindow.onload = () => {
          printWindow.print();
        };
      }

      toast({
        title: "Berhasil",
        description: "Dokumen siap dicetak",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsPrinting(false);
    }
  };

  if (loadingOrder || loadingLines) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!deliveryOrder) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => navigate("/delivery-orders")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Kembali
        </Button>
        <Card>
          <CardContent className="py-12">
            <div className="text-center text-muted-foreground">
              <AlertCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Surat Jalan tidak ditemukan</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate("/delivery-orders")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali
          </Button>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Truck className="h-6 w-6" />
              {deliveryOrder.delivery_number}
            </h1>
            <p className="text-muted-foreground">Detail Surat Jalan</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button 
            variant="outline" 
            onClick={handlePrint}
            disabled={isPrinting}
          >
            {isPrinting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Printer className="mr-2 h-4 w-4" />
            )}
            Cetak
          </Button>
          {getStatusBadge(deliveryOrder.status || "draft")}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Delivery Order Info */}
        <Card>
          <CardHeader>
            <CardTitle>Informasi Surat Jalan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">No. Surat Jalan</p>
                <p className="font-medium">{deliveryOrder.delivery_number}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                {getStatusBadge(deliveryOrder.status || "draft")}
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Tanggal Pengiriman</p>
                <p className="font-medium">{formatDate(deliveryOrder.delivery_date)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Tanggal Actual</p>
                <p className="font-medium">
                  {deliveryOrder.actual_delivery_date ? (
                    <span className="text-green-600">{formatDate(deliveryOrder.actual_delivery_date)}</span>
                  ) : (
                    <span className="text-muted-foreground">Belum terkirim</span>
                  )}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-sm text-muted-foreground">Dibuat Oleh</p>
                <p className="font-medium">{deliveryOrder.created_by_user?.full_name || "-"}</p>
              </div>
              {deliveryOrder.notes && (
                <div className="col-span-2">
                  <p className="text-sm text-muted-foreground">Catatan</p>
                  <p className="font-medium">{deliveryOrder.notes}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Purchase Order & Supplier Info */}
        <Card>
          <CardHeader>
            <CardTitle>Informasi PO & Supplier</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">No. Purchase Order</p>
              <Link
                to={`/purchase-orders/${deliveryOrder.purchase_order_id}`}
                className="font-medium text-primary hover:underline"
              >
                {deliveryOrder.purchase_order?.po_number || deliveryOrder.purchase_order_id.slice(0, 8)}
              </Link>
            </div>
            <Separator />
            <div>
              <p className="text-sm text-muted-foreground">Supplier</p>
              <p className="font-medium">{deliveryOrder.purchase_order?.supplier?.name || "-"}</p>
              {deliveryOrder.purchase_order?.supplier?.address && (
                <p className="text-sm text-muted-foreground mt-1">
                  {deliveryOrder.purchase_order.supplier.address}
                </p>
              )}
              {deliveryOrder.purchase_order?.supplier?.phone && (
                <p className="text-sm text-muted-foreground">
                  Tel: {deliveryOrder.purchase_order.supplier.phone}
                </p>
              )}
            </div>
            {deliveryOrder.customer && (
              <>
                <Separator />
                <div>
                  <p className="text-sm text-muted-foreground">Customer</p>
                  <p className="font-medium">{deliveryOrder.customer.name}</p>
                  {deliveryOrder.customer.address && (
                    <p className="text-sm text-muted-foreground mt-1">{deliveryOrder.customer.address}</p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Line Items */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Item Pengiriman
          </CardTitle>
          <CardDescription>Daftar barang yang akan dikirim</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Nama Item</TableHead>
                <TableHead>Gudang</TableHead>
                <TableHead className="text-right">Qty Order</TableHead>
                <TableHead className="text-right">Qty Kirim</TableHead>
                <TableHead>Satuan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines && lines.length > 0 ? (
                lines.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell className="font-medium">{line.item?.sku || "-"}</TableCell>
                    <TableCell>{line.item?.name || "-"}</TableCell>
                    <TableCell>{line.warehouse?.name || "-"}</TableCell>
                    <TableCell className="text-right">{line.qty_ordered}</TableCell>
                    <TableCell className="text-right font-medium">{line.qty_delivered}</TableCell>
                    <TableCell>{line.item?.uom || "unit"}</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    Tidak ada item
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Delivery Expenses Section */}
      <DeliveryExpensesSection
        deliveryOrderId={deliveryOrder.id}
        deliveryOrderStatus={deliveryOrder.status || "draft"}
        readOnly={deliveryOrder.status === "delivered"}
      />

      {/* Actions */}
      {deliveryOrder.status !== "delivered" && (
        <Card>
          <CardHeader>
            <CardTitle>Konfirmasi Pengiriman</CardTitle>
            <CardDescription>
              Masukkan tanggal pengiriman actual untuk menyelesaikan pengiriman dan mengurangi stock
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
              <div className="space-y-2">
                <label className="text-sm font-medium">Tanggal Pengiriman Actual *</label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-[240px] justify-start text-left font-normal",
                        !actualDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {actualDate ? format(actualDate, "dd-MM-yyyy") : "Pilih tanggal"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={actualDate}
                      onSelect={setActualDate}
                      initialFocus
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex gap-2">
                {deliveryOrder.status === "draft" && (
                  <Button
                    variant="outline"
                    onClick={() => setShowConfirmDialog(true)}
                    disabled={isProcessing || !actualDate}
                  >
                    Konfirmasi
                  </Button>
                )}
                {deliveryOrder.status === "confirmed" && (
                  <Button
                    onClick={handleCompleteDelivery}
                    disabled={!actualDate || isProcessing}
                  >
                    {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Selesaikan Pengiriman
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Delivered Status - Quick Actions */}
      {deliveryOrder.status === "delivered" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-green-600 flex items-center gap-2">
              <CheckCircle className="h-5 w-5" />
              Pengiriman Selesai
            </CardTitle>
            <CardDescription>
              Pengiriman telah diselesaikan pada {formatDate(deliveryOrder.actual_delivery_date)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to={`/purchase-orders/${deliveryOrder.purchase_order_id}`}>
                <FileText className="mr-2 h-4 w-4" />
                Lihat Detail PO & Invoice
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Edit & Delete Buttons for Draft */}
      {deliveryOrder.status === "draft" && lines && (
        <div className="flex justify-end gap-2">
          <EditDeliveryOrderDialog 
            deliveryOrder={deliveryOrder} 
            lines={lines} 
          />
          <Button variant="destructive" onClick={() => setShowDeleteDialog(true)}>
            Hapus Surat Jalan
          </Button>
        </div>
      )}

      {/* Confirm Dialog */}
      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Konfirmasi Surat Jalan?</AlertDialogTitle>
            <AlertDialogDescription>
              Anda yakin ingin mengkonfirmasi surat jalan ini? Status akan berubah menjadi "Dikonfirmasi".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelivery} disabled={isProcessing}>
              {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Konfirmasi
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Surat Jalan?</AlertDialogTitle>
            <AlertDialogDescription>
              Anda yakin ingin menghapus surat jalan ini? Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
