import { IsBoolean, IsISO8601, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { METHODS } from '../bookings/rules.js';
import { OneOf, OrNull, Rupees, Text, Whole } from '../validation.js';
import { CustomersDto, PageDto } from './admin.dto.js';

export class VendorsDto extends CustomersDto {
  @OneOf('Status', ['', 'review', 'approved', 'rejected', 'suspended', 'registering'])
  state: string = '';
}
export class DecidedDto extends PageDto {
  @OneOf('Status', ['', 'pending', 'approved', 'rejected', 'paid', 'open'])
  state: string = '';
}
class DecisionDto {
  @IsOptional()
  @Text('Reason', 300, 0)
  reason?: string;
}
export class VendorDecisionDto extends DecisionDto {
  @OneOf('Decision', ['approve', 'reject', 'suspend'])
  decision: 'approve' | 'reject' | 'suspend';

  /** Percent of this vendor in place of those of the categories; null: none. Left out: as it was. */
  @IsOptional()
  @Whole('Special commission', 0, 100)
  specialRate?: number | null;

  /** The version on the screen, so papers that were sent meanwhile are not approved unseen. */
  @IsISO8601({}, { message: 'Please open the vendor again' })
  updatedAt: string;
}
export class CommissionDto {
  @OrNull()
  @Whole('Special commission', 0, 100)
  specialRate: number | null;
}
export class ItemDecisionDto extends DecisionDto {
  @IsBoolean({ message: 'Approve or refuse' })
  approve: boolean;

  @IsISO8601({}, { message: 'Please open the list again' })
  updatedAt: string;

  /** Machines only: shown to the customer. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 }, { message: 'Distance: enter km, such as 3.2' })
  @Min(0, { message: 'Distance: enter km, such as 3.2' })
  @Max(1000, { message: 'Distance is too high' })
  km?: number;
}
export class WithdrawalDecisionDto extends DecisionDto {
  @IsBoolean({ message: 'Pay or refuse' })
  pay: boolean;

  @IsOptional()
  @OneOf('Method', METHODS)
  method?: string;

  /** UTR or transaction number. */
  @IsOptional()
  @Text('Transaction number', 100, 0)
  reference?: string;
}
export class PayinDto {
  @Rupees('Amount')
  amount: number;

  @OneOf('Method', METHODS)
  method: string;

  @Text('Note', 200, 0)
  note: string;
}
