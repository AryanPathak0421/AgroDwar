import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import type { BroadcastDto, PageDto } from './admin.dto.js';

const PAGE = 50;
const AGAIN = 2 * 60_000;

/** Messages of the office to all customers, all approved vendors or both. They show inside the apps. */
@Injectable()
export class AdminBroadcastsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ page }: PageDto) {
    const [total, rows, customers, vendors] = await Promise.all([
      this.prisma.notice.count(),
      this.prisma.notice.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: page * PAGE,
        take: PAGE,
        omit: { position: true, updatedAt: true },
      }),
      this.prisma.user.count(),
      this.prisma.vendor.count({ where: { active: true } }),
    ]);
    return { total, rows, reach: { customers, vendors } };
  }

  async send({ audience, name, text }: BroadcastDto, sentBy: string) {
    const same = await this.prisma.notice.findFirst({
      where: { audience, name, text, createdAt: { gt: new Date(Date.now() - AGAIN) } },
    });
    if (same) {
      throw new ConflictException('This was sent just now');
    }
    return this.prisma.notice.create({
      data: { id: crypto.randomUUID(), audience, name, text, sentBy, position: 0 },
    });
  }

  async show(id: string, active: boolean) {
    const { count } = await this.prisma.notice.updateMany({ where: { id }, data: { active } });
    this.found(count);
    return { ok: true };
  }

  async remove(id: string) {
    const { count } = await this.prisma.notice.deleteMany({ where: { id } });
    this.found(count);
  }

  private found(count: number) {
    if (count === 0) {
      throw new NotFoundException('This broadcast was not found');
    }
  }
}
