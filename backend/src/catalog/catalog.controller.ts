import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/auth.guard.js';
import { CatalogService } from './catalog.service.js';

@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** All services, products and machines that are on sale. */
  @Public()
  @Get()
  get() {
    return this.catalog.get();
  }
}
