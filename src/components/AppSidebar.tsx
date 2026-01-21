import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  FileText, 
  DollarSign, 
  Users, 
  Warehouse, 
  UserCog, 
  BarChart3, 
  Percent,
  Truck,
  Building2,
  BookOpen,
  Boxes,
  Settings,
  Wallet
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const menuItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
];

const masterDataItems = [
  { title: "Item / Material", url: "/items", icon: Package },
  { title: "Gudang", url: "/warehouses", icon: Warehouse },
  { title: "Supplier", url: "/suppliers", icon: Building2 },
  { title: "Customer", url: "/customers", icon: Users },
  { title: "Master Beban", url: "/expense-types", icon: Wallet },
  { title: "Chart of Accounts", url: "/coa", icon: BookOpen },
  { title: "Pengaturan Akun", url: "/account-settings", icon: Settings },
  { title: "Kode Pajak", url: "/tax-codes", icon: Percent },
  { title: "Users", url: "/users", icon: UserCog },
];

const transactionItems = [
  { title: "Purchase Order", url: "/purchase-orders", icon: ShoppingCart },
  { title: "Surat Jalan", url: "/delivery-orders", icon: Truck },
  { title: "Invoice", url: "/invoices", icon: FileText },
  { title: "Inventory", url: "/inventory", icon: Boxes },
  { title: "Cashflow", url: "/cashflow", icon: DollarSign },
];

const reportItems = [
  { title: "Laporan", url: "/reports", icon: BarChart3 },
];

export function AppSidebar() {
  const { open } = useSidebar();
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  const renderMenuItems = (items: typeof menuItems) => (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.title}>
          <SidebarMenuButton asChild isActive={isActive(item.url)}>
            <NavLink 
              to={item.url} 
              end={item.url === "/"}
              className="flex items-center gap-3"
            >
              <item.icon className="h-4 w-4" />
              {open && <span>{item.title}</span>}
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

  return (
    <Sidebar className={open ? "w-60" : "w-16"} collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-primary font-semibold text-lg px-3 py-4">
            {open ? "Procurement ERP" : "PE"}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderMenuItems(menuItems)}
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/70 text-xs uppercase tracking-wider px-3 pt-4">
            {open ? "Master Data" : ""}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderMenuItems(masterDataItems)}
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/70 text-xs uppercase tracking-wider px-3 pt-4">
            {open ? "Transaksi" : ""}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderMenuItems(transactionItems)}
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/70 text-xs uppercase tracking-wider px-3 pt-4">
            {open ? "Laporan" : ""}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderMenuItems(reportItems)}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
