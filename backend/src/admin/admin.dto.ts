import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsISO8601, IsNumber, IsObject, IsOptional,
  IsString, Length, Matches, Max, Min, ValidateNested,
} from 'class-validator';
import { CHARGES, KINDS, METHODS, VENDOR_KINDS } from '../bookings/rules.js';
import { Lines, OneOf, OrNull, Rupees, SomeOf, Text, Trim, Whole } from '../validation.js';

const PHOTO = /^([\w-]+\.jpg|\/photos\/[\w-]+\.(jpg|png|webp)|https:\/\/\S{1,500})$/;
export const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class LoginDto {
  @Trim()
  @IsEmail({}, { message: 'Enter your email' })
  email: string;

  @IsString({ message: 'Enter your password' })
  @Length(1, 200, { message: 'Enter your password' })
  password: string;
}

export class PageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'This page does not exist' })
  @Min(0, { message: 'This page does not exist' })
  @Max(100_000, { message: 'This page does not exist' })
  page: number = 0;
}
export class CustomersDto extends PageDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 60, { message: 'The search text is too long' })
  q: string = '';
}
export class BookingsDto extends CustomersDto {
  /** Comma separated. */
  @Matches(/^[a-z0-9]+(,[a-z0-9]+)*$/, { message: 'Choose a kind of booking' })
  kinds: string;

  @OneOf('Status', ['', 'new', 'open', 'done', 'cancelled'])
  state: string = '';
}
export class RequestsDto extends PageDto {
  @OneOf('Status', ['', 'waiting', 'answered'])
  state: string = '';
}
/** The charts of the dashboard: so many days, today included. */
export class TrendsDto {
  @Type(() => Number)
  @IsIn([7, 30, 90], { message: 'Choose 7, 30 or 90 days' })
  days: number = 30;
}
export class PeriodDto {
  @Matches(DAY, { message: 'Choose the first day' })
  from: string;

  @Matches(DAY, { message: 'Choose the last day' })
  to: string;
}

/* ---------- Work on one booking ---------- */

/** Steps are counted from the one on the screen, so two admins never skip one. */
export class StepDto {
  @IsInt()
  from: number;
}
export class AssignDto {
  @OrNull()
  @IsString({ message: 'Choose a vendor' })
  vendorId: string | null;
}
export class VisitDto {
  @Text('Visit report', 500)
  text: string;
}
export class CancelDto {
  @Text('Reason', 200)
  reason: string;
}
class LineDto {
  @Text('Quotation line', 60)
  label: string;

  @Rupees('Amount')
  amount: number;
}
export class QuoteDto {
  @IsArray({ message: 'Enter the price lines' })
  @ArrayMinSize(1, { message: 'Enter at least one price line' })
  @ArrayMaxSize(20, { message: 'Up to 20 price lines' })
  @ValidateNested({ each: true })
  @Type(() => LineDto)
  bill: LineDto[];

  @Text('Note', 500)
  note: string;
}
export class MoneyDto {
  @Rupees('Amount')
  amount: number;

  @OneOf('Method', METHODS)
  method: string;

  @Text('Note', 200, 0)
  note: string;
}
export class PaymentDto extends MoneyDto {
  @OneOf('Payment', ['received', 'refund'])
  kind: 'received' | 'refund';
}
/** More to pay for a rental, taken from the deposit or added to the bill. */
export class ChargeDto {
  @OneOf('Reason', CHARGES)
  reason: string;

  @Rupees('Amount')
  amount: number;

  @Text('Note', 80, 0)
  note: string;

  @OneOf('Taken from', ['deposit', 'bill'])
  from: 'deposit' | 'bill';
}
export class PayoutDto extends MoneyDto {
  @IsString({ message: 'Choose a vendor' })
  vendorId: string;
}
class PaidDto {
  @OneOf('Method', METHODS)
  method: string;

  @Text('Note', 200, 0)
  note: string;
}
export class SubscribeDto {
  @IsString({ message: 'Choose a plan' })
  planId: string;

  @OneOf('Period', ['Monthly', 'Yearly'])
  period: 'Monthly' | 'Yearly';

  /** What the admin saw; a changed price is not taken silently. */
  @Rupees('Price')
  price: number;

  @Matches(DAY, { message: 'Choose the first day' })
  @IsISO8601({ strict: true }, { message: 'Choose the first day' })
  startsOn: string;

  /** All of it was paid; null: later. */
  @OrNull()
  @ValidateNested()
  @Type(() => PaidDto)
  @IsObject({ message: 'Choose if it is paid' })
  paid: PaidDto | null;
}
export class ReplyDto {
  @Text('Reply', 1000)
  text: string;
}
export class SettingsDto {
  @Rupees('Delivery charge', 0)
  deliveryFee: number;

  @Rupees('Free delivery from', 0)
  freeFrom: number;

  @Lines('Crops', 30, 1)
  crops: string[];

  @IsOptional()
  @Whole('Commission of new categories', 0, 100)
  vendorCommission?: number;

  @IsOptional()
  @Rupees('Smallest payout request')
  minWithdrawal?: number;

  @IsOptional()
  @Rupees('Commission a vendor may owe', 0)
  maxOwed?: number;
}

/* ---------- Lists that are edited ---------- */

class ItemDto {
  @Text('Name', 60)
  name: string;

  @Whole('List order', 0, 100_000)
  position: number;

  @IsBoolean({ message: 'Choose if it is shown in the app' })
  active: boolean;

  /** The version that was edited; a newer one is not overwritten. Needed for changes only. */
  @IsOptional()
  @IsISO8601({}, { message: 'Please open the item again' })
  updatedAt?: string;
}
class PhotoItemDto extends ItemDto {
  @OrNull()
  @Matches(PHOTO, { message: 'The photo is not valid' })
  photo: string | null;
}

class HomeItemDto extends PhotoItemDto {
  @OrNull()
  @IsInt({ message: 'Place on Home: enter a whole number or leave it empty' })
  @Min(1, { message: 'Place on Home: enter 1 or more, or leave it empty' })
  @Max(1000, { message: 'Place on Home is too high' })
  home: number | null;
}

export class ServiceDto extends HomeItemDto {
  @Text('Category', 30)
  group: string;

  @Rupees('Price')
  price: number;

  @Text('Price is for', 30)
  unit: string;

  @Text('About', 500)
  about: string;

  @Lines('What you get')
  includes: string[];
}

export class ProductDto extends HomeItemDto {
  @Text('Short note', 40)
  note: string;

  @Text('Category', 30)
  group: string;

  @Rupees('Price')
  price: number;

  @Rupees('MRP')
  mrp: number;

  @IsNumber({ maxDecimalPlaces: 1 }, { message: 'Rating: enter 0 to 5, such as 4.5' })
  @Min(0, { message: 'Rating: enter 0 to 5, such as 4.5' })
  @Max(5, { message: 'Rating: enter 0 to 5, such as 4.5' })
  rating: number;

  @Text('About', 500)
  about: string;

  @IsBoolean({ message: 'Choose if it is in stock' })
  soldOut: boolean;
}

export class MachineDto extends PhotoItemDto {
  @Text('Category', 30)
  group: string;

  /** May be empty when a vendor is chosen. */
  @Text('Owner', 60, 0)
  owner: string;

  @OrNull()
  @IsString({ message: 'Choose a vendor or none' })
  vendorId: string | null;

  @IsBoolean({ message: 'Choose if the papers are checked' })
  checked: boolean;

  @IsNumber({ maxDecimalPlaces: 1 }, { message: 'Distance: enter km, such as 3.2' })
  @Min(0, { message: 'Distance: enter km, such as 3.2' })
  @Max(1000, { message: 'Distance is too high' })
  km: number;

  @Rupees('Rent per hour')
  rateHour: number;

  @Rupees('Rent per day')
  rateDay: number;

  @Rupees('Rent per week')
  rateWeek: number;

  @Rupees('Rent per month')
  rateMonth: number;

  @Whole('Shortest rental', 1, 24)
  minHours: number;

  @Rupees('Operator per day', 0)
  driver: number;

  @Rupees('Delivery and pickup', 0)
  delivery: number;

  @Rupees('Deposit', 0)
  deposit: number;

  @Lines('Details')
  specs: string[];

  @IsBoolean({ message: 'Choose if it is available' })
  available: boolean;
}

export class PlanDto extends ItemDto {
  @Whole('Visits a month', 1, 31)
  visits: number;

  @Rupees('Monthly price')
  monthly: number;

  @Rupees('Quarterly price')
  quarterly: number;

  @Rupees('Yearly price')
  yearly: number;

  @Lines('What is included')
  points: string[];
}

export class VendorPlanDto extends ItemDto {
  @Rupees('Monthly price')
  monthly: number;

  @Rupees('Yearly price')
  yearly: number;

  @Lines('What the vendor gets')
  points: string[];
}

export class SprayDto extends ItemDto {
  @Rupees('Rate per acre')
  rate: number;

  @Text('About', 200)
  about: string;
}

export class CouponDto extends ItemDto {
  @Trim()
  @Matches(/^[A-Z0-9]{3,20}$/, { message: 'Code: 3 to 20 capital letters and numbers, without spaces' })
  declare name: string;

  @Text('Text in the app', 120)
  text: string;

  @SomeOf('Works on', KINDS.filter(k => k !== 'b2b'))
  kinds: string[];

  @Rupees('Needs a bill of', 0)
  min: number;

  @OrNull()
  @Whole('Percent off', 1, 100)
  percent: number | null;

  @OrNull()
  @Rupees('Rupees off')
  flat: number | null;

  @OrNull()
  @Rupees('Discount up to')
  max: number | null;

  @IsBoolean({ message: 'Choose if it can be used once' })
  once: boolean;

  @OrNull()
  @Matches(DAY, { message: 'Last day: choose a date or leave it empty' })
  endsOn: string | null;
}

export class VendorDto extends ItemDto {
  @Matches(/^[6-9]\d{9}$/, { message: 'Mobile number: enter 10 digits' })
  mobile: string;

  @Text('City', 60)
  city: string;

  @SomeOf('Takes', VENDOR_KINDS)
  kinds: string[];

  @IsBoolean({ message: 'Choose if the papers are checked' })
  checked: boolean;

  @Text('Note', 500, 0)
  note: string;
}

export class BannerDto extends PhotoItemDto {
  @Text('Text', 80)
  text: string;

  @Text('Button', 24)
  button: string;

  @OneOf('Place', ['top', 'amc'])
  place: string;

  @OneOf('Opens', ['Services', 'Shop', 'Amc', 'Rental', 'Drone', 'Business'])
  link: string;
}

export class BroadcastDto {
  @OneOf('Send to', ['customers', 'vendors', 'everyone'])
  audience: string;

  @Text('Title', 80)
  name: string;

  @Text('Message', 500)
  text: string;
}
export class ShownDto {
  @IsBoolean()
  active: boolean;
}

export class FaqDto extends ItemDto {
  @Text('Question', 120)
  declare name: string;

  @Text('Answer', 1000)
  answer: string;
}
