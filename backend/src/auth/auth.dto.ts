import { Matches } from 'class-validator';

export class SendOtpDto {
  /** @example 9000000000 */
  @Matches(/^[6-9]\d{9}$/, { message: 'Enter a valid 10 digit mobile number' })
  mobile: string;
}

export class VerifyOtpDto extends SendOtpDto {
  /** @example 1234 */
  @Matches(/^\d{4}$/, { message: 'Enter the 4 digit OTP' })
  code: string;
}
