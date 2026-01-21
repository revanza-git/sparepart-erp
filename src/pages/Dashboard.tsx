import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Package, FileText, Loader2, ShoppingCart, TrendingUp, Clock, CheckCircle, Truck } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { usePurchaseOrders } from "@/hooks/usePurchaseOrders";
import { useItems, useInventoryOnHand } from "@/hooks/useItems";
import { useCashflowEntries } from "@/hooks/useCashflowEntries";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import { format, startOfWeek, endOfWeek } from "date-fns";
import { id } from "date-fns/locale";
import { ResetDataDialog } from "@/components/ResetDataDialog";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export default function Dashboard() {
  const { data: currentUser } = useCurrentUser();
  const { data: stats, isLoading: statsLoading } = useDashboardStats();
  const { data: purchaseOrders, isLoading: poLoading } = usePurchaseOrders();
  const { data: items } = useItems();
  const { data: inventory } = useInventoryOnHand();
  const { data: cashflowEntries } = useCashflowEntries();

  const isAdmin = currentUser?.role === 'admin';

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const formatDate = (date: string) => {
    return format(new Date(date), 'dd-MM-yyyy', { locale: id });
  };

  // Calculate dashboard metrics by status
  const draftPOs = purchaseOrders?.filter(po => po.status === 'draft') || [];
  const sentPOs = purchaseOrders?.filter(po => po.status === 'sent') || [];
  const approvedPOs = purchaseOrders?.filter(po => po.status === 'approved') || [];
  const receivedPOs = purchaseOrders?.filter(po => po.status === 'received' || po.status === 'partial_received') || [];
  const recentPOs = purchaseOrders?.slice(0, 5) || [];

  // POs needing approval (sent status)
  const pendingApprovalPOs = sentPOs.slice(0, 5);

  // Low stock items - item dengan stok 0 atau < min_stock dianggap low stock
  const lowStockItems = items
    ?.map(item => {
      const itemInventory = inventory?.filter(inv => inv.item_id === item.id) || [];
      const qty = itemInventory.reduce((sum, inv) => sum + (Number(inv.qty_onhand) || 0), 0);
      const minStock = Number((item as Record<string, unknown>).min_stock) || 0;
      return { ...item, qty, minStock };
    })
    .filter(item => item.is_stock && (item.qty <= 0 || item.qty < item.minStock)) || [];

  // Cash-out planned this week
  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(today, { weekStartsOn: 1 });
  
  const plannedCashOutThisWeek = cashflowEntries?.filter(entry => {
    if (entry.type !== 'cash_out' || entry.status !== 'planned') return false;
    const plannedDate = entry.planned_date ? new Date(entry.planned_date) : null;
    if (!plannedDate) return false;
    return plannedDate >= weekStart && plannedDate <= weekEnd;
  }) || [];

  const totalPlannedCashOut = plannedCashOutThisWeek.reduce((sum, e) => sum + Number(e.amount), 0);

  // Calculate total PO value by status
  const totalApprovedValue = approvedPOs.reduce((sum, po) => sum + 0, 0); // Would need PO lines to calculate

  if (statsLoading || poLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Ringkasan operasi procurement dan inventory</p>
        </div>
        {isAdmin && <ResetDataDialog />}
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">PO Draft</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{draftPOs.length}</div>
            <p className="text-xs text-muted-foreground">
              Belum disubmit
            </p>
          </CardContent>
        </Card>

        <Card className={sentPOs.length > 0 ? "border-yellow-500/50" : ""}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Menunggu Approval</CardTitle>
            <Clock className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">{sentPOs.length}</div>
            <p className="text-xs text-muted-foreground">Perlu diapprove</p>
          </CardContent>
        </Card>

        <Card className={approvedPOs.length > 0 ? "border-green-500/50" : ""}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">PO Approved</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{approvedPOs.length}</div>
            <p className="text-xs text-muted-foreground">Siap diproses</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">PO Terkirim</CardTitle>
            <Truck className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{receivedPOs.length}</div>
            <p className="text-xs text-muted-foreground">Barang diterima</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Invoice Unpaid</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(stats?.pendingInvoices?.amount || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              {stats?.pendingInvoices?.count || 0} invoice
            </p>
          </CardContent>
        </Card>

        <Card className={lowStockItems.length > 0 ? "border-red-500/50" : ""}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low Stock</CardTitle>
            <AlertCircle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{lowStockItems.length}</div>
            <p className="text-xs text-muted-foreground">Perlu reorder</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* PO Pending Approval - High Priority */}
        {pendingApprovalPOs.length > 0 && (
          <Card className="border-yellow-500/50">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-yellow-500" />
                  <div>
                    <CardTitle>Menunggu Approval</CardTitle>
                    <CardDescription>PO yang perlu diapprove</CardDescription>
                  </div>
                </div>
                <Link to="/purchase-orders">
                  <Badge variant="outline" className="cursor-pointer hover:bg-accent">
                    Lihat Semua
                  </Badge>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {pendingApprovalPOs.map((po) => (
                  <Link key={po.id} to={`/purchase-orders/${po.id}`}>
                    <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0 hover:bg-muted/50 -mx-2 px-2 py-1 rounded cursor-pointer">
                      <div>
                        <p className="font-medium">{(po as Record<string, unknown>).po_number as string || po.id.slice(0, 8)}</p>
                        <p className="text-sm text-muted-foreground">{po.supplier?.name}</p>
                      </div>
                      <Badge variant="outline" className="text-yellow-600 border-yellow-600">
                        Perlu Approval
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recent Purchase Orders */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Purchase Order Terbaru</CardTitle>
                <CardDescription>5 PO terakhir dibuat</CardDescription>
              </div>
              <Link to="/purchase-orders">
                <Badge variant="outline" className="cursor-pointer hover:bg-accent">
                  Lihat Semua
                </Badge>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentPOs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Belum ada Purchase Order. Buat PO pertama Anda.
              </p>
            ) : (
              <div className="space-y-4">
                {recentPOs.map((po) => (
                  <Link key={po.id} to={`/purchase-orders/${po.id}`}>
                    <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0 hover:bg-muted/50 -mx-2 px-2 py-1 rounded cursor-pointer">
                      <div>
                        <p className="font-medium">{(po as Record<string, unknown>).po_number as string || po.id.slice(0, 8)}</p>
                        <p className="text-sm text-muted-foreground">{po.supplier?.name}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(po.created_at)}</p>
                      </div>
                      <StatusBadge status={po.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Low Stock Alerts */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-warning" />
                <div>
                  <CardTitle>Peringatan Stock Rendah</CardTitle>
                  <CardDescription>Item di bawah minimum stock</CardDescription>
                </div>
              </div>
              <Link to="/inventory">
                <Badge variant="outline" className="cursor-pointer hover:bg-accent">
                  Lihat Semua
                </Badge>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {lowStockItems.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Semua item terstok dengan baik!
              </p>
            ) : (
              <div className="space-y-4">
                {lowStockItems.map((item) => (
                  <div key={item.sku} className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-sm text-muted-foreground">{item.sku}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-destructive">Qty: {item.qty}</p>
                      <p className="text-xs text-muted-foreground">Min: {item.minStock}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Planned Cash-out This Week */}
        {plannedCashOutThisWeek.length > 0 && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  <div>
                    <CardTitle>Rencana Pembayaran Minggu Ini</CardTitle>
                    <CardDescription>Cash-out yang dijadwalkan</CardDescription>
                  </div>
                </div>
                <Link to="/cashflow">
                  <Badge variant="outline" className="cursor-pointer hover:bg-accent">
                    Lihat Semua
                  </Badge>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {plannedCashOutThisWeek.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium">{entry.description || entry.entry_number}</p>
                      <p className="text-sm text-muted-foreground">
                        {entry.planned_date ? formatDate(entry.planned_date) : '-'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-destructive">
                        {formatCurrency(Number(entry.amount))}
                      </p>
                      <Badge variant="outline" className="text-xs">
                        {entry.payment_method || 'Transfer'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
