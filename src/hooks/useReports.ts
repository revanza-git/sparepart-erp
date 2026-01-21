import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, eachMonthOfInterval } from "date-fns";
import { id as idLocale } from "date-fns/locale";

// Cashflow Report Hook
export function useCashflowReport(startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ["cashflow-report", startDate, endDate],
    queryFn: async () => {
      // Get cashflow entries in date range
      const { data: entries, error } = await supabase
        .from("cashflow_entries")
        .select("*")
        .gte("entry_date", format(startDate, "yyyy-MM-dd"))
        .lte("entry_date", format(endDate, "yyyy-MM-dd"))
        .order("entry_date", { ascending: true });

      if (error) throw error;

      // Filter only PAID entries for financial reports (planned should not be included)
      const paidEntries = entries?.filter(e => e.status === "paid") || [];
      const plannedEntries = entries?.filter(e => e.status === "planned") || [];

      // Calculate totals - ONLY from paid entries
      const totalCashIn = paidEntries.filter(e => e.type === "cash_in")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const totalCashOut = paidEntries.filter(e => e.type === "cash_out")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const netCashflow = totalCashIn - totalCashOut;

      // Planned totals (for info only, not included in main report)
      const plannedCashIn = plannedEntries.filter(e => e.type === "cash_in")
        .reduce((sum, e) => sum + Number(e.amount), 0);
      const plannedCashOut = plannedEntries.filter(e => e.type === "cash_out")
        .reduce((sum, e) => sum + Number(e.amount), 0);

      // Group by category - ONLY paid entries
      const byCategory = paidEntries.reduce((acc, entry) => {
        const category = entry.category || "Lainnya";
        if (!acc[category]) {
          acc[category] = { category, cashIn: 0, cashOut: 0 };
        }
        if (entry.type === "cash_in") {
          acc[category].cashIn += Number(entry.amount);
        } else {
          acc[category].cashOut += Number(entry.amount);
        }
        return acc;
      }, {} as Record<string, { category: string; cashIn: number; cashOut: number }>);

      // Group by month - ONLY paid entries
      const months = eachMonthOfInterval({ start: startDate, end: endDate });
      const byMonth = months.map(month => {
        const monthStr = format(month, "yyyy-MM");
        const monthEntries = paidEntries.filter(e => 
          e.entry_date.startsWith(monthStr)
        );
        
        const cashIn = monthEntries.filter(e => e.type === "cash_in")
          .reduce((sum, e) => sum + Number(e.amount), 0);
        const cashOut = monthEntries.filter(e => e.type === "cash_out")
          .reduce((sum, e) => sum + Number(e.amount), 0);
        
        return {
          month: format(month, "MMM yyyy", { locale: idLocale }),
          cashIn,
          cashOut,
          net: cashIn - cashOut,
        };
      });

      // Summary totals
      const plannedTotal = plannedCashIn + plannedCashOut;
      const paidTotal = totalCashIn + totalCashOut;

      return {
        entries: entries || [],
        paidEntries,
        plannedEntries,
        totalCashIn,
        totalCashOut,
        netCashflow,
        plannedCashIn,
        plannedCashOut,
        byCategory: Object.values(byCategory),
        byMonth,
        plannedTotal,
        paidTotal,
      };
    },
  });
}

// Balance Sheet (Neraca) Hook
export function useBalanceSheet(asOfDate: Date) {
  return useQuery({
    queryKey: ["balance-sheet", asOfDate],
    queryFn: async () => {
      // Get GL accounts
      const { data: accounts, error: accError } = await supabase
        .from("gl_accounts")
        .select("*")
        .order("code");

      if (accError) throw accError;

      // Get journal lines for balance calculations
      const { data: journalLines, error: jlError } = await supabase
        .from("journal_lines")
        .select(`
          *,
          entry:journal_entries(posted_at),
          account:gl_accounts(id, code, name, type)
        `)
        .lte("entry.posted_at", asOfDate.toISOString());

      if (jlError) throw jlError;

      // Calculate balances per account
      const balances = (accounts || []).map(account => {
        const accountLines = journalLines?.filter(jl => jl.gl_account_id === account.id) || [];
        const debit = accountLines.reduce((sum, jl) => sum + Number(jl.dr || 0), 0);
        const credit = accountLines.reduce((sum, jl) => sum + Number(jl.cr || 0), 0);
        
        // For assets and expenses, balance = debit - credit
        // For liabilities, equity, revenue, balance = credit - debit
        let balance = 0;
        if (account.type === "asset" || account.type === "expense") {
          balance = debit - credit;
        } else {
          balance = credit - debit;
        }

        return {
          ...account,
          debit,
          credit,
          balance,
        };
      });

      // Group by type - only accounts with balance
      const assets = balances.filter(a => a.type === "asset" && a.balance !== 0);
      const liabilities = balances.filter(a => a.type === "liability" && a.balance !== 0);
      const equityAccounts = balances.filter(a => a.type === "equity" && a.balance !== 0);
      
      // Calculate Retained Earnings (Laba Ditahan) from Revenue - Expenses
      const revenueAccounts = balances.filter(a => a.type === "revenue");
      const expenseAccounts = balances.filter(a => a.type === "expense");
      
      const totalRevenue = revenueAccounts.reduce((sum, a) => sum + a.balance, 0);
      const totalExpenses = expenseAccounts.reduce((sum, a) => sum + a.balance, 0);
      const retainedEarnings = totalRevenue - totalExpenses;

      // Add retained earnings as a synthetic equity item if non-zero
      const equity = [...equityAccounts];
      if (Math.abs(retainedEarnings) > 0.01) {
        equity.push({
          id: 'retained-earnings',
          code: '-',
          name: 'Laba Ditahan (Periode Berjalan)',
          type: 'equity' as const,
          org_id: '',
          debit: 0,
          credit: 0,
          balance: retainedEarnings,
        });
      }

      const totalAssets = assets.reduce((sum, a) => sum + a.balance, 0);
      const totalLiabilities = liabilities.reduce((sum, a) => sum + a.balance, 0);
      const totalEquity = equity.reduce((sum, a) => sum + a.balance, 0);
      
      const difference = totalAssets - (totalLiabilities + totalEquity);

      return {
        assets,
        liabilities,
        equity,
        totalAssets,
        totalLiabilities,
        totalEquity,
        retainedEarnings,
        difference,
        isBalanced: Math.abs(difference) < 0.01,
        isEmpty: (accounts || []).length === 0,
      };
    },
  });
}

// Income Statement (Laba Rugi) Hook
export function useIncomeStatement(startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ["income-statement", startDate, endDate],
    queryFn: async () => {
      // Get GL accounts for categorization
      const { data: glAccounts, error: glError } = await supabase
        .from("gl_accounts")
        .select("*");

      if (glError) throw glError;

      // Get journal entries within date range
      const { data: journalEntries, error: jeError } = await supabase
        .from("journal_entries")
        .select("id, posted_at, memo")
        .gte("posted_at", startDate.toISOString())
        .lte("posted_at", endDate.toISOString());

      if (jeError) throw jeError;

      const entryIds = journalEntries?.map(je => je.id) || [];

      // Get journal lines for those entries
      const { data: journalLines, error: jlError } = await supabase
        .from("journal_lines")
        .select("*")
        .in("entry_id", entryIds.length > 0 ? entryIds : ["00000000-0000-0000-0000-000000000000"]);

      if (jlError) throw jlError;

      // Create GL account lookup map
      const glAccountMap = new Map(glAccounts?.map(acc => [acc.id, acc]) || []);

      // Calculate Revenue (Credit dari akun type 'revenue')
      const revenueAccounts = glAccounts?.filter(acc => acc.type === "revenue") || [];
      const revenueAccountIds = new Set(revenueAccounts.map(acc => acc.id));
      
      const totalRevenue = journalLines
        ?.filter(jl => revenueAccountIds.has(jl.gl_account_id))
        .reduce((sum, jl) => sum + Number(jl.cr || 0) - Number(jl.dr || 0), 0) || 0;

      // Calculate Expenses (Debit dari akun type 'expense')
      const expenseAccounts = glAccounts?.filter(acc => acc.type === "expense") || [];
      const expenseAccountIds = new Set(expenseAccounts.map(acc => acc.id));

      // Group expenses by account
      const expensesByAccount = journalLines
        ?.filter(jl => expenseAccountIds.has(jl.gl_account_id))
        .reduce((acc, jl) => {
          const account = glAccountMap.get(jl.gl_account_id);
          const accountName = account?.name || "Beban Lainnya";
          const accountCode = account?.code || "0";
          
          if (!acc[accountName]) {
            acc[accountName] = { category: accountName, code: accountCode, amount: 0 };
          }
          acc[accountName].amount += Number(jl.dr || 0) - Number(jl.cr || 0);
          return acc;
        }, {} as Record<string, { category: string; code: string; amount: number }>) || {};

      // Separate COGS from Operating Expenses
      // COGS typically has code starting with 5-500 (HPP)
      const cogsEntries = Object.values(expensesByAccount).filter(exp => 
        exp.code.startsWith("5-500") || exp.category.toLowerCase().includes("hpp") || exp.category.toLowerCase().includes("harga pokok")
      );
      const operatingExpenseEntries = Object.values(expensesByAccount).filter(exp => 
        !exp.code.startsWith("5-500") && !exp.category.toLowerCase().includes("hpp") && !exp.category.toLowerCase().includes("harga pokok")
      );

      const costOfGoods = cogsEntries.reduce((sum, exp) => sum + exp.amount, 0);
      const grossProfit = totalRevenue - costOfGoods;

      const totalOperatingExpenses = operatingExpenseEntries.reduce((sum, exp) => sum + exp.amount, 0);
      const operatingIncome = grossProfit - totalOperatingExpenses;

      // Revenue by month from journal entries
      const months = eachMonthOfInterval({ start: startDate, end: endDate });
      const revenueByMonth = months.map(month => {
        const monthStr = format(month, "yyyy-MM");
        const monthEntries = journalEntries?.filter(je => 
          je.posted_at.startsWith(monthStr)
        ) || [];
        const monthEntryIds = new Set(monthEntries.map(je => je.id));
        
        const monthRevenue = journalLines
          ?.filter(jl => monthEntryIds.has(jl.entry_id) && revenueAccountIds.has(jl.gl_account_id))
          .reduce((sum, jl) => sum + Number(jl.cr || 0) - Number(jl.dr || 0), 0) || 0;
        
        return {
          month: format(month, "MMM yyyy", { locale: idLocale }),
          revenue: monthRevenue,
        };
      });

      return {
        totalRevenue,
        costOfGoods,
        grossProfit,
        grossProfitMargin: totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0,
        operatingExpenses: operatingExpenseEntries.map(exp => ({ category: exp.category, amount: exp.amount })),
        totalOperatingExpenses,
        operatingIncome,
        operatingMargin: totalRevenue > 0 ? (operatingIncome / totalRevenue) * 100 : 0,
        revenueByMonth,
        journalEntryCount: journalEntries?.length || 0,
        cogsDetails: cogsEntries.map(exp => ({ category: exp.category, amount: exp.amount })),
      };
    },
  });
}

// Net Profit Report Hook
export function useNetProfitReport(startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ["net-profit-report", startDate, endDate],
    queryFn: async () => {
      // Get all cashflow entries
      const { data: cashflowEntries, error: cfError } = await supabase
        .from("cashflow_entries")
        .select("*")
        .eq("status", "paid")
        .gte("entry_date", format(startDate, "yyyy-MM-dd"))
        .lte("entry_date", format(endDate, "yyyy-MM-dd"));

      if (cfError) throw cfError;

      // Get invoices with payment status
      const { data: invoices, error: invError } = await supabase
        .from("invoices")
        .select("*")
        .eq("status", "paid")
        .gte("issued_at", startDate.toISOString())
        .lte("issued_at", endDate.toISOString());

      if (invError) throw invError;

      // Calculate actual cash in (paid invoices + other cash in)
      const invoiceRevenue = invoices?.reduce((sum, inv) => 
        sum + Number(inv.grand_total || 0), 0
      ) || 0;

      const otherCashIn = cashflowEntries?.filter(e => e.type === "cash_in")
        .reduce((sum, e) => sum + Number(e.amount), 0) || 0;

      const totalCashIn = invoiceRevenue + otherCashIn;

      // Calculate actual cash out
      const totalCashOut = cashflowEntries?.filter(e => e.type === "cash_out")
        .reduce((sum, e) => sum + Number(e.amount), 0) || 0;

      const netProfit = totalCashIn - totalCashOut;
      const profitMargin = totalCashIn > 0 ? (netProfit / totalCashIn) * 100 : 0;

      // Monthly breakdown
      const months = eachMonthOfInterval({ start: startDate, end: endDate });
      const monthlyData = months.map(month => {
        const monthStr = format(month, "yyyy-MM");
        
        const monthInvoices = invoices?.filter(inv => 
          inv.issued_at.startsWith(monthStr)
        ) || [];
        const monthRevenue = monthInvoices.reduce((sum, inv) => 
          sum + Number(inv.grand_total || 0), 0
        );

        const monthCashIn = cashflowEntries?.filter(e => 
          e.entry_date.startsWith(monthStr) && e.type === "cash_in"
        ).reduce((sum, e) => sum + Number(e.amount), 0) || 0;

        const monthCashOut = cashflowEntries?.filter(e => 
          e.entry_date.startsWith(monthStr) && e.type === "cash_out"
        ).reduce((sum, e) => sum + Number(e.amount), 0) || 0;

        const monthTotal = monthRevenue + monthCashIn;
        const monthNetProfit = monthTotal - monthCashOut;

        return {
          month: format(month, "MMM yyyy", { locale: idLocale }),
          revenue: monthRevenue,
          cashIn: monthCashIn,
          cashOut: monthCashOut,
          netProfit: monthNetProfit,
        };
      });

      // Expense breakdown
      const expenseBreakdown = cashflowEntries?.filter(e => e.type === "cash_out")
        .reduce((acc, e) => {
          const category = e.category || "Lainnya";
          if (!acc[category]) {
            acc[category] = { category, amount: 0 };
          }
          acc[category].amount += Number(e.amount);
          return acc;
        }, {} as Record<string, { category: string; amount: number }>);

      return {
        totalCashIn,
        invoiceRevenue,
        otherCashIn,
        totalCashOut,
        netProfit,
        profitMargin,
        monthlyData,
        expenseBreakdown: Object.values(expenseBreakdown || {}),
        isProfitable: netProfit > 0,
      };
    },
  });
}

// Keep old hooks for backwards compatibility
export function useInventoryReport(startDate?: Date, endDate?: Date) {
  return useQuery({
    queryKey: ["inventory-report", startDate, endDate],
    queryFn: async () => {
      const { data: onHand, error: onHandError } = await supabase
        .from("v_inventory_onhand")
        .select("*, item:items(id, sku, name, uom, base_cost), warehouse:warehouses(name)");

      if (onHandError) throw onHandError;

      const { data: reservations, error: reserveError } = await supabase
        .from("reservations")
        .select("item_id, warehouse_id, qty");

      if (reserveError) throw reserveError;

      const reservedMap = new Map<string, number>();
      reservations?.forEach((r) => {
        const key = `${r.item_id}-${r.warehouse_id}`;
        reservedMap.set(key, (reservedMap.get(key) || 0) + Number(r.qty));
      });

      let movementsQuery = supabase
        .from("inventory_transactions")
        .select("*, item:items(name, sku), warehouse:warehouses(name)")
        .order("created_at", { ascending: false });

      if (startDate) {
        movementsQuery = movementsQuery.gte("created_at", startDate.toISOString());
      }
      if (endDate) {
        movementsQuery = movementsQuery.lte("created_at", endDate.toISOString());
      }

      const { data: movements, error: movementsError } = await movementsQuery;
      if (movementsError) throw movementsError;

      const stockLevels = onHand?.map((stock) => {
        const key = `${stock.item_id}-${stock.warehouse_id}`;
        const reserved = reservedMap.get(key) || 0;
        const onHandQty = Number(stock.qty_onhand || 0);
        const value = onHandQty * Number(stock.item?.base_cost || 0);

        return {
          item_id: stock.item_id,
          item_name: stock.item?.name,
          item_sku: stock.item?.sku,
          warehouse: stock.warehouse?.name,
          on_hand: onHandQty,
          reserved,
          available: onHandQty - reserved,
          unit_price: Number(stock.item?.base_cost || 0),
          total_value: value,
          uom: stock.item?.uom,
        };
      });

      const lowStock = stockLevels?.filter(s => s.available < 10 && s.available > 0) || [];
      const outOfStock = stockLevels?.filter(s => s.on_hand <= 0) || [];
      const overReserved = stockLevels?.filter(s => s.available < 0) || [];

      return {
        stockLevels: stockLevels || [],
        movements: movements || [],
        lowStock,
        outOfStock,
        overReserved,
        totalValue: stockLevels?.reduce((sum, s) => sum + s.total_value, 0) || 0,
      };
    },
  });
}

export function useFinancialReport(startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ["financial-report", startDate, endDate],
    queryFn: async () => {
      const { data: invoices, error: invError } = await supabase
        .from("invoices")
        .select("*, customer:customers(name), lines:invoice_lines(*)")
        .gte("issued_at", startDate.toISOString())
        .lte("issued_at", endDate.toISOString())
        .order("issued_at", { ascending: false });

      if (invError) throw invError;

      const { data: purchaseOrders, error: poError } = await supabase
        .from("purchase_orders")
        .select("*, lines:po_lines(qty, unit_cost)")
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString());

      if (poError) throw poError;

      const totalRevenue = invoices?.reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0) || 0;
      const paidRevenue = invoices?.filter(i => i.status === "paid").reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0) || 0;
      const pendingRevenue = invoices?.filter(i => i.status !== "paid").reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0) || 0;

      const totalPurchases = purchaseOrders?.reduce((sum, po) => {
        const poTotal = po.lines?.reduce((lineSum, line) => lineSum + (Number(line.qty) * Number(line.unit_cost)), 0) || 0;
        return sum + poTotal;
      }, 0) || 0;

      const salesByCustomer = invoices?.reduce((acc, inv) => {
        const customerName = inv.customer?.name || "Unknown";
        if (!acc[customerName]) {
          acc[customerName] = { name: customerName, revenue: 0, count: 0 };
        }
        acc[customerName].revenue += Number(inv.grand_total || 0);
        acc[customerName].count += 1;
        return acc;
      }, {} as Record<string, { name: string; revenue: number; count: number }>);

      const revenueByMonth = invoices?.reduce((acc, inv) => {
        const month = format(new Date(inv.issued_at), "MMM yyyy");
        if (!acc[month]) {
          acc[month] = 0;
        }
        acc[month] += Number(inv.grand_total || 0);
        return acc;
      }, {} as Record<string, number>);

      return {
        totalRevenue,
        paidRevenue,
        pendingRevenue,
        totalPurchases,
        grossProfit: paidRevenue - totalPurchases,
        profitMargin: paidRevenue > 0 ? ((paidRevenue - totalPurchases) / paidRevenue) * 100 : 0,
        invoices: invoices || [],
        invoiceCount: invoices?.length || 0,
        salesByCustomer: Object.values(salesByCustomer || {}),
        revenueByMonth: Object.entries(revenueByMonth || {}).map(([month, revenue]) => ({ month, revenue })),
      };
    },
  });
}

export function useWorkOrderAnalytics(startDate: Date, endDate: Date) {
  return useQuery({
    queryKey: ["work-order-analytics", startDate, endDate],
    queryFn: async () => {
      return {
        totalWorkOrders: 0,
        statusCounts: [],
        completionRate: 0,
        avgCompletionTime: 0,
        techPerformance: [],
        workOrdersByDay: [],
        workOrders: [],
      };
    },
  });
}
