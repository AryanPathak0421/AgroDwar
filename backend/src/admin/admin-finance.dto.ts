import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, Length, Matches } from 'class-validator';
import { KINDS } from '../bookings/rules.js';
import { OneOf, Rupees, Text, Trim, Whole } from '../validation.js';
import { CustomersDto, DAY } from './admin.dto.js';
import { MIN_PASSWORD } from './password.js';
import { ROLES } from './roles.js';

export class CategoryDto {
  @OneOf('Kind', KINDS)
  kind: string;

  @Text('Name', 30)
  name: string;

  @Whole('Commission', 0, 100)
  commission: number;
}
export class ChangeCategoryDto {
  @Whole('Commission', 0, 100)
  commission: number;

  @IsBoolean({ message: 'Choose if vendors can use it' })
  active: boolean;

  /** What the admin saw; a percent that someone else changed is not overwritten. */
  @Whole('Commission before', 0, 100)
  before: number;
}

export const ENTRIES = ['received', 'refund', 'sale', 'payout', 'payin', 'offset', 'subscription'];
export class LedgerDto extends CustomersDto {
  @OneOf('Kind', ['', ...ENTRIES])
  type: string = '';

  @IsOptional()
  @IsString()
  vendorId: string = '';

  @IsOptional()
  @Matches(DAY, { message: 'Choose the first day' })
  from?: string;

  @IsOptional()
  @Matches(DAY, { message: 'Choose the last day' })
  to?: string;

  /** 1: as many as fit in a file, not one page. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  all: number = 0;
}
export class OffsetDto {
  @Rupees('Amount')
  amount: number;
}
export class RefundDto {
  @Rupees('Amount')
  amount: number;

  @Text('Reason', 200)
  reason: string;
}

const role = () => OneOf('Role', Object.keys(ROLES));
const LONG = { message: `Password: ${MIN_PASSWORD} letters or more` };
export class AddAdminDto {
  @Trim()
  @IsEmail({}, { message: 'Enter the email' })
  email: string;

  @IsString(LONG)
  @Length(MIN_PASSWORD, 200, LONG)
  password: string;

  @role()
  role: string;
}
export class ChangeAdminDto {
  @role()
  role: string;

  @IsBoolean({ message: 'Choose if this admin can log in' })
  active: boolean;

  @IsOptional()
  @IsString(LONG)
  @Length(MIN_PASSWORD, 200, LONG)
  password?: string;
}
export class AuditDto extends CustomersDto {}
