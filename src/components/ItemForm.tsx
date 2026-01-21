import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";

const itemSchema = z.object({
  sku: z.string().min(1, "SKU is required").max(50),
  name: z.string().min(1, "Name is required").max(200),
  is_stock: z.boolean(),
  uom: z.string().min(1, "Unit of measure is required").max(20),
  base_cost: z.string().min(0),
  tax_code_id: z.string().optional(),
});

type ItemFormValues = z.infer<typeof itemSchema>;

interface ItemFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: any;
}

export function ItemForm({ open, onOpenChange, item }: ItemFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: taxCodes } = useQuery({
    queryKey: ["tax-codes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tax_codes")
        .select("*")
        .order("code");
      if (error) throw error;
      return data;
    },
  });

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      sku: "",
      name: "",
      is_stock: true,
      uom: "unit",
      base_cost: "0",
      tax_code_id: "",
    },
  });

  // Watch values for sell price preview
  const watchBaseCost = form.watch("base_cost");
  const watchTaxCodeId = form.watch("tax_code_id");
  
  const selectedTaxRate = taxCodes?.find(tc => tc.id === watchTaxCodeId)?.rate || 0;
  const baseCostNum = parseFloat(watchBaseCost) || 0;
  const calculatedSellPrice = baseCostNum + (baseCostNum * selectedTaxRate / 100);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  // Reset form values when item changes or modal opens
  useEffect(() => {
    if (open && item) {
      form.reset({
        sku: item.sku,
        name: item.name,
        is_stock: item.is_stock,
        uom: item.uom,
        base_cost: (item.base_cost || 0).toString(),
        tax_code_id: item.tax_code_id || "",
      });
    } else if (open && !item) {
      form.reset({
        sku: "",
        name: "",
        is_stock: true,
        uom: "unit",
        base_cost: "0",
        tax_code_id: "",
      });
    }
  }, [open, item, form]);

  const onSubmit = async (values: ItemFormValues) => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Not authenticated");

      const { data: userOrg } = await supabase
        .from("users")
        .select("org_id")
        .eq("id", userData.user.id)
        .single();

      if (!userOrg) throw new Error("Organization not found");

      if (item) {
        // Update existing item
        const { error } = await supabase
          .from("items")
          .update({
            sku: values.sku,
            name: values.name,
            is_stock: values.is_stock,
            uom: values.uom,
            base_cost: parseFloat(values.base_cost),
            tax_code_id: values.tax_code_id || null,
          })
          .eq("id", item.id);

        if (error) throw error;

        toast({
          title: "Success",
          description: "Item updated successfully",
        });
      } else {
        // Create new item
        const { error } = await supabase.from("items").insert({
          org_id: userOrg.org_id,
          sku: values.sku,
          name: values.name,
          is_stock: values.is_stock,
          uom: values.uom,
          base_cost: parseFloat(values.base_cost),
          tax_code_id: values.tax_code_id || null,
        });

        if (error) throw error;

        toast({
          title: "Success",
          description: "Item created successfully",
        });
      }

      queryClient.invalidateQueries({ queryKey: ["items"] });
      form.reset();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create item",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? "Edit Item" : "Add Item"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="sku"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>SKU</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g., PART-001" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Item name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="is_stock"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select
                      onValueChange={(value) => field.onChange(value === "true")}
                      defaultValue={field.value ? "true" : "false"}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="true">Stock Item</SelectItem>
                        <SelectItem value="false">Service</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="uom"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unit of Measure</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g., unit, pcs, liter" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="base_cost"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Base Cost (Harga Dasar)</FormLabel>
                  <FormControl>
                    <Input {...field} type="number" step="0.01" min="0" placeholder="0" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Sell Price Preview */}
            <div className="rounded-lg border bg-muted/50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Sell Price (Harga Jual)</p>
                  <p className="text-xs text-muted-foreground">Base Cost + Tax ({selectedTaxRate}%)</p>
                </div>
                <p className="text-xl font-bold">{formatCurrency(calculatedSellPrice)}</p>
              </div>
            </div>

            <FormField
              control={form.control}
              name="tax_code_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tax Code (Optional)</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select tax code" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {taxCodes?.map((taxCode) => (
                        <SelectItem key={taxCode.id} value={taxCode.id}>
                          {taxCode.code} ({taxCode.rate}%)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit">{item ? "Update Item" : "Create Item"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
