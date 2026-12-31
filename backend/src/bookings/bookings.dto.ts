import {
  IsBoolean, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, Min,
} from 'class-validator';
import { OneOf, Text, Trim, Whole } from '../validation.js';
import { METHODS, TOPICS } from './rules.js';

const yesNo = { message: 'Please check the details' };

class BookingDto {
  @Length(8, 60)
  key: string;

  @IsUUID(undefined, { message: 'Add address to continue' })
  addressId: string;
}

class PaidDto extends BookingDto {
  @OneOf('Payment', METHODS)
  payment: string;

  @IsOptional()
  @Trim()
  @Length(1, 30, { message: 'Coupon not found' })
  coupon?: string;

  /** What the app showed. A different sum is not booked. */
  @IsInt()
  total: number;
}

class TimedDto extends PaidDto {
  @Text('Date', 40)
  when: string;
}

export class ServiceBookingDto extends TimedDto {
  @IsString()
  serviceId: string;

  @IsOptional()
  @IsString()
  vendorId?: string;

  @IsOptional()
  @Text('Note', 500, 0)
  note?: string;
}

export const PERIODS = ['Monthly', 'Quarterly', 'Yearly'] as const;
export class AmcBookingDto extends TimedDto {
  @IsString()
  planId: string;

  @OneOf('Plan', PERIODS)
  period: (typeof PERIODS)[number];
}

export class OrderBookingDto extends PaidDto {
  @IsObject({ message: 'Your cart is empty' })
  items: Record<string, number>;
}

export const UNITS = ['Hour', 'Day', 'Week', 'Month'] as const;
export class RentalBookingDto extends TimedDto {
  @IsString()
  machineId: string;

  @OneOf('Rent by', UNITS)
  unit: (typeof UNITS)[number];

  @Whole('Rent period', 1, 500)
  count: number;

  @IsBoolean(yesNo)
  driver: boolean;

  @IsBoolean(yesNo)
  delivery: boolean;
}

export class DroneBookingDto extends TimedDto {
  @IsString()
  sprayId: string;

  @Text('Crop', 40)
  crop: string;

  @OneOf('Farm area', ['Acre', 'Hectare'])
  unit: string;

  @IsNumber({}, { message: 'Enter farm area' })
  @Min(0.01, { message: 'Enter farm area' })
  @Max(10_000, { message: 'This farm area is too large' })
  area: number;
}

export class B2bBookingDto extends BookingDto {
  @Text('Need', 40)
  need: string;

  @Text('Type of place', 40)
  place: string;

  @Text('Your requirement', 1000)
  detail: string;

  @IsBoolean(yesNo)
  visit: boolean;
}

export class QuoteAnswerDto {
  @OneOf('Answer', ['approve', 'change', 'decline'])
  answer: 'approve' | 'change' | 'decline';

  /** The quotation that was on the screen. */
  @IsInt()
  version: number;

  @IsOptional()
  @OneOf('Payment', METHODS)
  payment?: string;

  @IsOptional()
  @Text('What should change', 500)
  message?: string;
}

export class ReviewDto {
  @Whole('Stars', 1, 5)
  rating: number;

  @Text('Review', 500, 0)
  review: string;
}

export class RequestDto {
  @OneOf('Topic', TOPICS)
  topic: string;

  @Text('Message', 500)
  text: string;

  @IsOptional()
  @IsString()
  bookingId?: string;
}
