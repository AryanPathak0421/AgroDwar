import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserId } from '../auth/auth.guard.js';
import { PlaceDto, PointDto, SearchDto } from './maps.dto.js';
import { MapsService } from './maps.service.js';

/** POST, so that nobody's location stands in an address line or a log. */
@ApiTags('Map')
@ApiBearerAuth()
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('maps')
export class MapsController {
  constructor(private readonly maps: MapsService) {}

  @Post('address')
  @HttpCode(200)
  address(@UserId() userId: string, @Body() body: PointDto) {
    return this.maps.address(userId, body);
  }

  @Post('search')
  @HttpCode(200)
  search(@UserId() userId: string, @Body() body: SearchDto) {
    return this.maps.search(userId, body);
  }

  @Post('place')
  @HttpCode(200)
  place(@UserId() userId: string, @Body() body: PlaceDto) {
    return this.maps.place(userId, body);
  }
}
