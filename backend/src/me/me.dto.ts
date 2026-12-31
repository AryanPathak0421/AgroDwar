import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsLatitude, IsLongitude, IsOptional, Length, Matches } from 'class-validator';
import { AccountKind } from '../generated/prisma/enums.js';

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class ProfileDto {
  @ApiProperty({ example: 'Asha' })
  @Trim()
  @Length(1, 60, { message: 'Enter your name, up to 60 letters' })
  name: string;

  @ApiProperty({ enum: AccountKind })
  @IsEnum(AccountKind, { message: 'Choose Individual or Business' })
  kind: AccountKind;
}

export class AddressDto {
  @ApiProperty({ example: 'Home' })
  @Trim()
  @Length(1, 20, { message: 'Choose the kind of address' })
  kind: string;

  @ApiProperty({ example: '12 Test Road' })
  @Trim()
  @Length(1, 200, { message: 'Enter the address, up to 200 letters' })
  line: string;

  @ApiProperty({ example: 'Indore' })
  @Trim()
  @Length(1, 60, { message: 'Enter the city' })
  city: string;

  @ApiProperty({ example: '452001' })
  @Matches(/^[1-9]\d{5}$/, { message: 'Enter a valid 6 digit PIN code' })
  pin: string;

  @ApiProperty({ required: false, example: 22.72 })
  @IsOptional()
  @IsLatitude({ message: 'The location is not valid' })
  lat?: number;

  @ApiProperty({ required: false, example: 75.86 })
  @IsOptional()
  @IsLongitude({ message: 'The location is not valid' })
  lng?: number;
}
