import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type Type,
} from '@nestjs/common';
import { RETURNED } from '../bookings/machines.js';
import { codeOf, stepsOf } from '../bookings/rules.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { check } from '../validation.js';
import {
  BannerDto, CouponDto, FaqDto, MachineDto, NoticeDto, PlanDto, ProductDto, ServiceDto, SprayDto, VendorDto,
  VendorPlanDto,
} from './admin.dto.js';

export const UPLOADS = 'uploads';
const inOrder = [{ position: 'asc' as const }, { id: 'asc' as const }];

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

/** The lists of the panel, with their table and what a row must look like. */
const lists = {
  products: { table: 'product', dto: ProductDto },
  services: { table: 'service', dto: ServiceDto },
  machines: { table: 'machine', dto: MachineDto },
  plans: { table: 'plan', dto: PlanDto },
  sprays: { table: 'spray', dto: SprayDto },
  coupons: { table: 'coupon', dto: CouponDto },
  vendors: { table: 'vendor', dto: VendorDto },
  vendorplans: { table: 'vendorPlan', dto: VendorPlanDto },
  banners: { table: 'banner', dto: BannerDto },
  notices: { table: 'notice', dto: NoticeDto },
  faqs: { table: 'faq', dto: FaqDto },
} as const;
type List = keyof typeof lists;
type Row = { name: string; active: boolean; checked?: boolean; updatedAt?: string };

@Injectable()
export class AdminCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  all(list: string): Promise<unknown[]> {
    return this.table(this.known(list)).findMany({
      orderBy: list === 'notices' ? { createdAt: 'desc' } : inOrder,
    });
  }

  async add(list: string, body: unknown) {
    const { updatedAt: _, ...data } = await this.read(this.known(list), body);
    this.approved(list as List, data);
    // The id never changes, so it is not only the name; bookings point to it.
    const words = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '');
    const id = `${words || 'item'}-${randomBytes(3).toString('hex')}`;
    return this.unique(this.table(list as List).create({ data: { ...data, id } }));
  }

  async change(list: string, id: string, body: unknown) {
    const { updatedAt, ...data } = await this.read(this.known(list), body);
    if (!updatedAt) {
      throw new BadRequestException('Please open the item again');
    }
    const table = this.table(list as List);
    // One that is in the app already can still be edited.
    if (list === 'machines' && !(await table.findUnique({ where: { id } }))?.active) {
      this.approved(list, data);
    }
    // The app cannot show its AMC or drone page without any.
    if (
      (list === 'plans' || list === 'sprays') &&
      !data.active &&
      (await table.count({ where: { active: true, id: { not: id } } })) === 0
    ) {
      throw new BadRequestException('Keep at least one in the app');
    }
    const changed = await this.unique(
      table.updateMany({ where: { id, updatedAt: new Date(updatedAt) }, data }),
    );
    const row = await table.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException('This item was not found');
    }
    if (changed.count === 0) {
      throw new ConflictException('Someone changed this item meanwhile. Please open it again');
    }
    if (list === 'vendors') {
      await this.prisma.machine.updateMany({
        where: { vendorId: id, owner: { not: data.name } },
        data: { owner: data.name },
      });
    }
    return row;
  }

  /** For good. Bookings keep the name and price they were made with. */
  async remove(list: string, id: string) {
    if (this.known(list) !== 'products' && list !== 'machines') {
      throw new BadRequestException('Only products and machines can be deleted. Hide this instead');
    }
    if (list === 'machines') {
      const rental = await this.prisma.booking.findFirst({
        where: { kind: 'rental', itemId: id, cancelled: false, step: { lt: stepsOf('rental').length - 1 } },
      });
      if (rental) {
        throw new ConflictException(`Finish or cancel ${codeOf(rental.number)} first, it is a rental of this machine`);
      }
    }
    const { count } = await this.table(list as List).deleteMany({ where: { id } });
    if (count === 0) {
      throw new NotFoundException('This item was not found');
    }
  }

  /** By machine: rentals so far, what came in without deposits, and who has it now. */
  async machineUse() {
    const rentals = await this.prisma.booking.findMany({
      where: { kind: 'rental', cancelled: false, itemId: { not: null } },
      orderBy: { number: 'asc' },
      select: { number: true, itemId: true, step: true, total: true, deposit: true, user: { select: { name: true } } },
    });
    const use: Record<string, { rentals: number; waiting: number; earned: number; now: { number: number; id: string; customer: string | null } | null }> = {};
    for (const b of rentals) {
      const m = (use[b.itemId!] ??= { rentals: 0, waiting: 0, earned: 0, now: null });
      m.rentals++;
      if (b.step === 0) {
        m.waiting++;
      } else if (b.step >= RETURNED) {
        m.earned += b.total - b.deposit;
      } else {
        m.now = { number: b.number, id: codeOf(b.number), customer: b.user.name };
      }
    }
    return use;
  }

  async savePhoto(photo: unknown) {
    if (!Buffer.isBuffer(photo)) {
      throw new BadRequestException('Choose a JPG, PNG or WebP photo');
    }
    const name = `${randomBytes(12).toString('hex')}.${kindOf(photo)}`;
    await mkdir(UPLOADS, { recursive: true });
    await writeFile(`${UPLOADS}/${name}`, photo);
    return { photo: `/photos/${name}` };
  }

  private known(list: string): List {
    if (!Object.hasOwn(lists, list)) {
      throw new NotFoundException('This list does not exist');
    }
    return list as List;
  }

  private async read(list: List, body: unknown): Promise<Row> {
    const row = await check<Row>(lists[list].dto as Type<Row>, body);
    if (row instanceof ProductDto && row.mrp < row.price) {
      throw new BadRequestException('MRP cannot be lower than the price');
    }
    if (row instanceof CouponDto && (row.percent === null) === (row.flat === null)) {
      throw new BadRequestException('Enter either percent off or rupees off');
    }
    if (row instanceof VendorDto && row.active && !row.checked) {
      throw new BadRequestException('Check the papers of this vendor before you approve');
    }
    if (row instanceof MachineDto) {
      if (row.vendorId) {
        const vendor = await this.prisma.vendor.findUnique({ where: { id: row.vendorId } });
        if (!vendor?.kinds.includes('rental')) {
          throw new BadRequestException('Choose a vendor that takes machine rentals');
        }
        row.owner = vendor.name;
      } else if (!row.owner) {
        throw new BadRequestException('Owner: choose a vendor or write a name');
      }
    }
    return row;
  }

  /** A machine is put in the app only after the owner's papers were seen. */
  private approved(list: List, row: Row) {
    if (list === 'machines' && row.active && !row.checked) {
      throw new BadRequestException("Check the owner's papers before you show this machine in the app");
    }
  }

  private async unique(work: Promise<any>) {
    try {
      return await work;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Another one already uses this code or mobile number');
      }
      throw error;
    }
  }

  /** The tables take the same calls, but their Prisma types do not mix. */
  private table(list: List): any {
    return this.prisma[lists[list].table];
  }
}
