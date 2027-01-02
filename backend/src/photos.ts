import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { BadRequestException } from '@nestjs/common';

/** Everybody can open these. */
export const UPLOADS = 'uploads';
/** Identity and business papers of vendors: only that vendor and admins get them. */
export const PRIVATE = 'private';
export const FILE = /^[0-9a-f]{24}\.(jpg|png|webp)$/;

/** Trusts the bytes, not the name or type that was sent. */
function kindOf(photo: Buffer) {
  if (photo.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return 'jpg';
  }
  if (photo.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    return 'png';
  }
  if (photo.toString('latin1', 0, 4) === 'RIFF' && photo.toString('latin1', 8, 12) === 'WEBP') {
    return 'webp';
  }
  throw new BadRequestException('Choose a JPG, PNG or WebP photo');
}

/** Saves a photo and gives the new file name. */
export async function storePhoto(photo: unknown, folder: string) {
  if (!Buffer.isBuffer(photo)) {
    throw new BadRequestException('Choose a JPG, PNG or WebP photo');
  }
  const name = `${randomBytes(12).toString('hex')}.${kindOf(photo)}`;
  await mkdir(folder, { recursive: true });
  await writeFile(`${folder}/${name}`, photo);
  return name;
}
