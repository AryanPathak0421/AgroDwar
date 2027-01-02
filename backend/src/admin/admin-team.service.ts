import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { PAGE } from './admin-bookings.service.js';
import type { AddAdminDto, AuditDto, ChangeAdminDto } from './admin-finance.dto.js';
import { hashPassword } from './password.js';
import { areasOf, ROLES } from './roles.js';

const shown = { id: true, email: true, role: true, active: true, createdAt: true } as const;

/** Who works in the panel, and what they did. */
@Injectable()
export class AdminTeamService {
  constructor(private readonly prisma: PrismaService) {}

  async all() {
    return {
      admins: await this.prisma.admin.findMany({ orderBy: { createdAt: 'asc' }, select: shown }),
      roles: Object.keys(ROLES).map(role => ({ role, areas: areasOf(role) })),
    };
  }

  async add({ email, password, role }: AddAdminDto) {
    const name = email.toLowerCase();
    if (await this.prisma.admin.findUnique({ where: { email: name } })) {
      throw new ConflictException('This email is an admin already');
    }
    await this.prisma.admin.create({ data: { email: name, role, passwordHash: await hashPassword(password) } });
    return this.all();
  }

  /** Any change ends the logins of that admin. */
  async change(id: string, { role, active, password }: ChangeAdminDto, by: string) {
    const passwordHash = password ? await hashPassword(password) : undefined;
    await this.prisma.$transaction(async tx => {
      // One at a time, so there is always a super admin left.
      await tx.$queryRaw`SELECT 1 FROM "Admin" FOR UPDATE`;
      const admin = await tx.admin.findUnique({ where: { id } });
      if (!admin) {
        throw new NotFoundException('This admin was not found');
      }
      if (admin.email === by && (role !== admin.role || !active)) {
        throw new BadRequestException('Another super admin must change this for you');
      }
      await tx.admin.update({
        where: { id },
        data: {
          role, active, ...(passwordHash && { passwordHash, wrongTries: 0, lockedUntil: null }),
          ...(admin.email !== by && { sessions: { deleteMany: {} } }),
        },
      });
      if (!(await tx.admin.count({ where: { role: 'super', active: true } }))) {
        throw new BadRequestException('Keep at least one super admin');
      }
    });
    return this.all();
  }

  async audit({ q, page }: AuditDto) {
    const contains = { contains: q, mode: 'insensitive' as const };
    const where = q ? { OR: [{ by: contains }, { action: contains }, { target: contains }] } : {};
    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip: page * PAGE, take: PAGE }),
    ]);
    return { total, rows };
  }
}
