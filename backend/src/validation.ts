import { BadRequestException, type Type, ValidationPipe } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, Length, Max, Min, ValidateIf,
} from 'class-validator';

/** `message` is always one sentence that can be shown to the person. */
export const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: errors => {
    let error = errors[0];
    while (error && !error.constraints && error.children?.length) {
      error = error.children[0];
    }
    return new BadRequestException(
      Object.values(error?.constraints ?? {})[0] ?? 'Please check the details',
    );
  },
});
/** For bodies whose shape depends on something else in the request. */
export const check = <T>(metatype: Type<T>, body: unknown): Promise<T> =>
  pipe.transform(body ?? {}, { type: 'body', metatype });

export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** Null is allowed and means "none"; leaving the field out is not. */
export const OrNull = () => ValidateIf((_, value) => value !== null);

const all =
  (...decorators: PropertyDecorator[]): PropertyDecorator =>
  (target, key) =>
    decorators.forEach(decorate => decorate(target, key));

export const Text = (label: string, max: number, min = 1) =>
  all(
    Trim(),
    Length(min, max, {
      message: min ? `${label}: write 1 to ${max} letters` : `${label}: up to ${max} letters`,
    }),
  );
export function Whole(label: string, min: number, max: number) {
  const message = `${label}: enter a whole number, ${min} to ${max}`;
  return all(IsInt({ message }), Min(min, { message }), Max(max, { message }));
}
export function Rupees(label: string, min = 1) {
  const message = `${label}: enter whole rupees, ${min} or more`;
  return all(
    IsInt({ message }),
    Min(min, { message }),
    Max(10_000_000, { message: `${label} is too high` }),
  );
}
export const Lines = (label: string, max = 12, min = 0) =>
  all(
    IsArray({ message: `${label}: enter a list` }),
    ArrayMinSize(min, { message: `${label}: enter at least one` }),
    ArrayMaxSize(max, { message: `${label}: up to ${max} lines` }),
    Length(1, 80, { each: true, message: `${label}: each line can have 80 letters` }),
  );
export const OneOf = (label: string, values: readonly string[]) =>
  IsIn(values, { message: `${label}: choose one from the list` });
export const SomeOf = (label: string, values: readonly string[]) =>
  all(
    IsArray({ message: `${label}: choose at least one` }),
    ArrayMinSize(1, { message: `${label}: choose at least one` }),
    ArrayMaxSize(values.length, { message: `${label}: choose from the list` }),
    IsIn(values, { each: true, message: `${label}: choose from the list` }),
  );
