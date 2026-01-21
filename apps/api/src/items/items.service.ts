import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateItemDto, UpdateItemDto } from './dto';

@Injectable()
export class ItemsService {
  constructor(private prisma: PrismaService) {}

  async findAll(orgId: string) {
    return this.prisma.items.findMany({
      where: { org_id: orgId },
      orderBy: { created_at: 'desc' },
    });
  }

  async findOne(id: string, orgId: string) {
    const item = await this.prisma.items.findFirst({
      where: { id, org_id: orgId },
    });

    if (!item) {
      throw new NotFoundException(`Item with ID ${id} not found`);
    }

    return item;
  }

  async create(createItemDto: CreateItemDto, orgId: string) {
    return this.prisma.items.create({
      data: {
        ...createItemDto,
        org_id: orgId,
      },
    });
  }

  async update(id: string, updateItemDto: UpdateItemDto, orgId: string) {
    // Verify item exists and belongs to org
    await this.findOne(id, orgId);

    return this.prisma.items.update({
      where: { id },
      data: updateItemDto,
    });
  }

  async remove(id: string, orgId: string) {
    // Verify item exists and belongs to org
    await this.findOne(id, orgId);

    await this.prisma.items.delete({
      where: { id },
    });

    return { success: true, message: 'Item deleted successfully' };
  }

  async findStockItems(orgId: string) {
    return this.prisma.items.findMany({
      where: { 
        org_id: orgId,
        is_stock: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async getInventorySummary(orgId: string) {
    return this.prisma.$queryRaw`
      SELECT i.id, i.sku, i.name, i.uom, i.base_cost, i.sale_price, i.is_stock,
             COALESCE(SUM(it.qty), 0) as current_stock
      FROM items i
      LEFT JOIN inventory_transactions it ON it.item_id = i.id
      WHERE i.org_id = ${orgId}::uuid
        AND i.is_stock = true
      GROUP BY i.id
      ORDER BY i.name
    `;
  }
}
