import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { ItemsService } from './items.service';
import { CreateItemDto, UpdateItemDto } from './dto';
import { JwtAuthGuard, RolesGuard } from '../auth/guards';
import { CurrentUser, Roles } from '../auth/decorators';
import type { CurrentUserPayload } from '../auth/decorators';

@Controller('items')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Get()
  findAll(@CurrentUser() user: CurrentUserPayload) {
    return this.itemsService.findAll(user.org_id);
  }

  @Get('stock')
  findStockItems(@CurrentUser() user: CurrentUserPayload) {
    return this.itemsService.findStockItems(user.org_id);
  }

  @Get('inventory-summary')
  getInventorySummary(@CurrentUser() user: CurrentUserPayload) {
    return this.itemsService.getInventorySummary(user.org_id);
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.itemsService.findOne(id, user.org_id);
  }

  @Post()
  @Roles('admin', 'procurement')
  create(
    @Body() createItemDto: CreateItemDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.itemsService.create(createItemDto, user.org_id);
  }

  @Put(':id')
  @Roles('admin', 'procurement')
  update(
    @Param('id') id: string,
    @Body() updateItemDto: UpdateItemDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.itemsService.update(id, updateItemDto, user.org_id);
  }

  @Delete(':id')
  @Roles('admin')
  remove(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.itemsService.remove(id, user.org_id);
  }
}
