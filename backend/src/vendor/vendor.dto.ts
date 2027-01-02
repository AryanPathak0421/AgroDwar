import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, Length, Matches, ValidateNested,
} from 'class-validator';
import { VENDOR_KINDS } from '../bookings/rules.js';
import { Lines, OneOf, Rupees, SomeOf, Text, Trim, Whole } from '../validation.js';

const PHOTO = /^\/photos\/[0-9a-f]{24}\.(jpg|png|webp)$/;
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export class ProfileDto {
  @Text('Your name', 60)
  ownerName: string;

  @Text('Business name', 60)
  name: string;

  @SomeOf('What you offer', VENDOR_KINDS)
  kinds: string[];

  @Text('Business address', 120)
  address: string;

  @Text('City', 60)
  city: string;

  @Matches(/^[1-9]\d{5}$/, { message: 'PIN code has 6 digits' })
  pin: string;

  @Whole('I work within', 1, 500)
  radius: number;

  @SomeOf('Working days', DAYS)
  days: string[];

  @Text('Work starts at', 10)
  opens: string;

  @Text('Work ends at', 10)
  closes: string;

  /** File name by paper, as given by POST /vendor/papers. */
  @IsObject({ message: 'Add the papers' })
  papers: Record<string, string>;

  @Text('Account holder name', 80)
  holder: string;

  @Matches(/^\d{9,18}$/, { message: 'Account number has 9 to 18 digits' })
  account: string;

  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, { message: 'IFSC has 11 letters and numbers, such as ABCD0123456' })
  ifsc: string;

  @Trim()
  @Matches(/^(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d])?$/, { message: 'Check the GST number, or leave it empty' })
  gst: string;
}

/** Where the office sends the money: a bank account, a UPI ID or both. */
export class PayDetailsDto {
  @Text('Account holder name', 80)
  holder: string;

  @Trim()
  @Matches(/^(\d{9,18})?$/, { message: 'Account number has 9 to 18 digits' })
  account: string;

  @Trim()
  @Matches(/^([A-Z]{4}0[A-Z0-9]{6})?$/, { message: 'IFSC has 11 letters and numbers, such as ABCD0123456' })
  ifsc: string;

  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile number has 10 digits' })
  mobile: string;

  @Trim()
  @Matches(/^([\w.-]{2,60}@[a-zA-Z][a-zA-Z0-9.]{1,30})?$/, { message: 'UPI ID looks like name@bank' })
  upi: string;

  /** File name, as given by POST /vendor/papers. */
  @IsString({ message: 'Add the photo of the QR code again' })
  qr: string;
}

export class OnlineDto {
  @IsBoolean({ message: 'Choose online or offline' })
  online: boolean;
}
export class AvailableDto {
  @IsBoolean({ message: 'Choose if it is available' })
  available: boolean;
}

/* ---------- What a vendor offers ---------- */

/** An own rate for a service or spraying that the admin has made. */
export class RateDto {
  @IsString({ message: 'Choose one from the list' })
  @Length(1, 80, { message: 'Choose one from the list' })
  baseId: string;

  @Rupees('Your rate')
  price: number;
}
class OwnItemDto {
  @Text('Name', 60)
  name: string;

  @Text('Category', 30)
  group: string;

  @Matches(PHOTO, { message: 'Add a photo' })
  photo: string;
}
/** A service that the office does not have. */
export class ServiceItemDto extends OwnItemDto {
  @Rupees('Price')
  price: number;

  @Text('Price is for', 30)
  unit: string;

  @Text('Description', 500)
  about: string;

  @Lines('What the customer gets', 12, 1)
  includes: string[];
}
export class ProductItemDto extends OwnItemDto {
  @Text('Size or weight', 40)
  note: string;

  @Rupees('Selling price')
  price: number;

  @Rupees('MRP')
  mrp: number;

  @Whole('Pieces in stock', 0, 100_000)
  stock: number;

  @Text('Description', 500)
  about: string;
}
export class MachineItemDto extends OwnItemDto {
  @Rupees('Rent per hour')
  rateHour: number;

  @Rupees('Rent per day')
  rateDay: number;

  @Rupees('Rent per week')
  rateWeek: number;

  @Rupees('Rent per month')
  rateMonth: number;

  @Whole('Shortest rental in hours', 1, 24)
  minHours: number;

  @Rupees('Operator per day', 0)
  driver: number;

  @Rupees('Delivery and pickup', 0)
  delivery: number;

  @Rupees('Security deposit', 0)
  deposit: number;

  @Lines('Specifications', 12, 1)
  specs: string[];
}

/* ---------- Jobs ---------- */

export const REJECT_REASONS = ['Busy at that time', 'Too far away', 'Not available', 'Price is too low'];
export class RejectDto {
  @OneOf('Reason', REJECT_REASONS)
  reason: string;
}
class DamageDto {
  @Rupees('Damage charge')
  amount: number;

  @Text('What is damaged', 60)
  text: string;
}
/** The step that is on the screen, so a second tap does nothing. */
export class VendorStepDto {
  @IsInt()
  from: number;

  /** Told by the customer; needed for the last step of most jobs. */
  @IsOptional()
  @Matches(/^\d{4}$/, { message: 'The code has 4 digits' })
  code?: string;

  /** Machine is back: taken from the deposit. */
  @IsOptional()
  @ValidateNested()
  @Type(() => DamageDto)
  damage?: DamageDto;
}
export class JobPhotosDto {
  @IsArray({ message: 'Choose photos' })
  @ArrayMaxSize(10, { message: 'Up to 10 photos' })
  @Matches(PHOTO, { each: true, message: 'The photo is not valid' })
  photos: string[];
}
export class WithdrawDto {
  @Rupees('Amount')
  amount: number;

  /** Left out: as they were saved before. */
  @IsOptional()
  @ValidateNested()
  @Type(() => PayDetailsDto)
  details?: PayDetailsDto;
}
