import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaBaseService } from '../../common/service/prisma-base.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { assertEmailAvailable } from '../../common/utils/account-email/account-email.util';
import { CreateClientDto } from './dto/create-client.dto';

@Injectable()
export class ClientsService extends PrismaBaseService<'client'> {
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

    const { addresses, ...rest } = client as any;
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
      user: _user,
      ...clientData
    } = createClientDto as any;
    if (typeof clientData.email === 'string') {
      clientData.email = clientData.email.trim().toLowerCase();
      await assertEmailAvailable(this.prismaService.extended, clientData.email);
    }
    if (typeof clientData.dateOfBirth === 'string') {
      clientData.dateOfBirth = clientData.dateOfBirth.trim()
        ? new Date(`${clientData.dateOfBirth.slice(0, 10)}T00:00:00.000Z`)
        : null;
    }
    if (clientData.gender === '') {
      clientData.gender = null;
    }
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
