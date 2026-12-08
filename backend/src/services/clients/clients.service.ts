import { AppLogger as Logger } from '../../config/logger.config';
import { NotFoundException } from '../../errors/http.error';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../config/database.config';
import { PrismaBaseService } from '../../models/base.model';
import { assertEmailAvailable } from '../../utils/account-email.util';
import { CreateClientDto } from '../../validators/vendor.validator';export class ClientsService extends PrismaBaseService<'client'> {
  private readonly logger = new Logger(ClientsService.name);

  constructor(prismaService: PrismaService) {
    super(prismaService, 'client');
  }

  async getClient(where: Prisma.ClientWhereUniqueInput) {
    const client = await this.extended.findUnique({
      where,
      omit: { password: true },
      include: {
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          take: 1,
        },
      },
    });

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    const { addresses, ...rest } = client;
    return {
      ...rest,
      address: addresses?.[0]?.addressLine || null,
    };
  }

  async createClient(createClientDto: CreateClientDto) {
    const {
      address,
      id: _id,
      createdBy: _createdBy,
      ...rawClientData
    } = createClientDto;
    const normalizedEmail = rawClientData.email.trim().toLowerCase();
    await assertEmailAvailable(this.prismaService.extended, normalizedEmail);

    const parsedDob =
      typeof rawClientData.dateOfBirth === 'string'
        ? rawClientData.dateOfBirth.trim()
          ? new Date(`${rawClientData.dateOfBirth.slice(0, 10)}T00:00:00.000Z`)
          : null
        : rawClientData.dateOfBirth;
    const clientData: Prisma.ClientCreateInput = {
      ...rawClientData,
      email: normalizedEmail,
      dateOfBirth: parsedDob,
      gender:
        (rawClientData.gender as string | null | undefined) === ''
          ? null
          : rawClientData.gender,
    };

    const client = await this.extended.create({
      data: clientData,
    });

    if (
      address &&
      String(address).trim() &&
      this.prismaService.extended.clientAddress
    ) {
      await this.prismaService.extended.clientAddress
        .create({
          data: {
            clientId: client.id,
            receiverName: client.fullName,
            phone: client.phone || '',
            addressLine: String(address).trim(),
            isDefault: true,
          },
        })
        .catch((err) => {
          this.logger.warn(
            `Không thể tạo địa chỉ mặc định ban đầu cho client ${client.id}: ${(err as Error).message}`,
          );
        });
    }

    return {
      ...client,
      address: address ? String(address).trim() : null,
    };
  }
}
