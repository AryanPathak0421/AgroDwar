import { ApiProperty } from '@nestjs/swagger';
import { IsLatitude, IsLongitude, Matches } from 'class-validator';
import { Text } from '../validation.js';

export class PointDto {
  @ApiProperty({ example: 22.72 })
  @IsLatitude({ message: 'The location is not valid' })
  lat: number;

  @ApiProperty({ example: 75.86 })
  @IsLongitude({ message: 'The location is not valid' })
  lng: number;
}

const SESSION = /^[\w-]{8,36}$/;

export class SearchDto extends PointDto {
  @ApiProperty({ example: 'Rajwada' })
  @Text('Search', 100)
  input: string;

  /** Made by the app; ties the typing and the choice together, so that Google counts one search. */
  @ApiProperty({ example: 'mk3x9a-7f2b1c' })
  @Matches(SESSION, { message: 'Please search again' })
  session: string;
}

export class PlaceDto {
  @ApiProperty({ example: 'ChIJk-MbltviDDkRrhDd5l7vx_Y' })
  @Matches(/^[\w-]{5,400}$/, { message: 'This place was not found. Choose another one.' })
  id: string;

  @ApiProperty({ example: 'mk3x9a-7f2b1c' })
  @Matches(SESSION, { message: 'Please search again' })
  session: string;
}
