import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserId } from '../auth/auth.guard.js';
import { AddressDto, ProfileDto } from './me.dto.js';
import { MeService } from './me.service.js';

/** Every call answers with the whole profile, so the app always shows the latest. */
@ApiTags('Profile and addresses')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get()
  get(@UserId() userId: string) {
    return this.me.get(userId);
  }

  @Put('profile')
  updateProfile(@UserId() userId: string, @Body() body: ProfileDto) {
    return this.me.updateProfile(userId, body);
  }

  @Post('addresses')
  addAddress(@UserId() userId: string, @Body() body: AddressDto) {
    return this.me.addAddress(userId, body);
  }

  @Put('addresses/:id/default')
  useAddress(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.me.useAddress(userId, id);
  }

  @Delete('addresses/:id')
  removeAddress(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.me.removeAddress(userId, id);
  }
}
