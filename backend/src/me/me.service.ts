import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import type { AddressDto, ProfileDto } from './me.dto.js';

const MAX_ADDRESSES = 20;
const addressFields = { id: true, kind: true, line: true, city: true, pin: true, lat: true, lng: true };
const userFields = {
  mobile: true,
  name: true,
  kind: true,
  defaultAddressId: true,
  addresses: { select: addressFields, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.UserSelect;

/** Everything here is limited to the user's own rows by userId. */
@Injectable()
export class MeService {
  constructor(private readonly prisma: PrismaService) {}

  get(userId: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: userFields });
  }

  updateProfile(userId: string, { name, kind }: ProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { name, kind },
      select: userFields,
    });
  }

  /** A new address is also the one in use, as in the app. */
  addAddress(userId: string, { kind, line, city, pin, lat, lng }: AddressDto) {
    return this.change(userId, async tx => {
      if ((await tx.address.count({ where: { userId } })) >= MAX_ADDRESSES) {
        throw new BadRequestException(`You can save up to ${MAX_ADDRESSES} addresses`);
      }
      const { id } = await tx.address.create({
        data: { userId, kind, line, city, pin, lat, lng },
      });
      await tx.user.update({ where: { id: userId }, data: { defaultAddressId: id } });
    });
  }

  useAddress(userId: string, id: string) {
    return this.change(userId, async tx => {
      if (!(await tx.address.findFirst({ where: { id, userId } }))) {
        throw new NotFoundException('This address was not found');
      }
      await tx.user.update({ where: { id: userId }, data: { defaultAddressId: id } });
    });
  }

  removeAddress(userId: string, id: string) {
    return this.change(userId, async tx => {
      const removed = await tx.address.deleteMany({ where: { id, userId } });
      if (removed.count === 0) {
        throw new NotFoundException('This address was not found');
      }
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (!user.defaultAddressId) {
        const first = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        });
        await tx.user.update({
          where: { id: userId },
          data: { defaultAddressId: first?.id ?? null },
        });
      }
    });
  }

  /** Runs one address change at a time per user and returns the new profile. */
  private change(userId: string, work: (tx: Prisma.TransactionClient) => Promise<void>) {
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      await work(tx);
      return tx.user.findUniqueOrThrow({ where: { id: userId }, select: userFields });
    });
  }
}
