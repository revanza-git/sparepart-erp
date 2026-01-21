import { useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, Loader2, Truck, Eye } from "lucide-react";
import { useDeliveryOrders } from "@/hooks/useDeliveryOrders";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { id } from "date-fns/locale";

export default function DeliveryOrders() {
  const [searchQuery, setSearchQuery] = useState("");
  const { data: deliveryOrders, isLoading } = useDeliveryOrders();

  const formatDate = (date: string | null) => {
    if (!date) return '-';
    return format(new Date(date), 'dd-MM-yyyy', { locale: id });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'draft':
        return <Badge variant="secondary">Draft</Badge>;
      case 'confirmed':
        return <Badge variant="default">Dikonfirmasi</Badge>;
      case 'delivered':
        return <Badge className="bg-success text-success-foreground">Terkirim</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const filteredOrders = deliveryOrders?.filter(order =>
    order.delivery_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    order.purchase_order?.po_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    order.purchase_order?.supplier?.name?.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  return (
    <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Surat Jalan</h1>
            <p className="text-muted-foreground">Daftar surat jalan pengiriman</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" />
              Daftar Surat Jalan
            </CardTitle>
            <CardDescription>Surat jalan dibuat dari Purchase Order</CardDescription>
            <div className="flex items-center gap-2 pt-4">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari nomor surat jalan, PO, atau supplier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="max-w-sm"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Truck className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Belum ada surat jalan</p>
                <p className="text-sm">Buat surat jalan dari halaman detail Purchase Order</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>No. Surat Jalan</TableHead>
                    <TableHead>No. PO</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Tgl Kirim</TableHead>
                    <TableHead>Tgl Actual</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dibuat Oleh</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-medium">{order.delivery_number}</TableCell>
                      <TableCell>
                        <Link to={`/purchase-orders/${order.purchase_order_id}`} className="text-primary hover:underline">
                          {order.purchase_order?.po_number || order.purchase_order_id.slice(0, 8)}
                        </Link>
                      </TableCell>
                      <TableCell>{order.purchase_order?.supplier?.name || '-'}</TableCell>
                      <TableCell>{order.customer?.name || '-'}</TableCell>
                      <TableCell>{formatDate(order.delivery_date)}</TableCell>
                      <TableCell>
                        {order.actual_delivery_date ? (
                          <span className="text-success">{formatDate(order.actual_delivery_date)}</span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>{getStatusBadge(order.status)}</TableCell>
                      <TableCell>{order.created_by_user?.full_name || '-'}</TableCell>
                      <TableCell className="text-right">
                        <Link to={`/delivery-orders/${order.id}`}>
                          <Button variant="ghost" size="icon">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
    </div>
  );
}
