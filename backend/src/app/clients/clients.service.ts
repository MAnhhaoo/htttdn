import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { PrismaBaseService } from '../../common/service/prisma-base.service';

import { PrismaService } from '../../common/prisma/prisma.service';

import {
  PaginationUtilService,
  paginatePrismaQuery,
} from '../../common/utils/paginaton-util/pagintion-util.service';

import { QueryUtilService } from '../../common/utils/query-util/query-util.service';

import { assertEmailAvailable } from '../../common/utils/account-email/account-email.util';

import { RealtimeService } from '../realtime/realtime.service';

import { CreateClientDto } from './dto/create-client.dto';

import { UpdateClientDto } from './dto/update-client.dto';

import { GetClientsPaginationDto } from './dto/get-client.dto';

@Injectable()
export class ClientsService extends PrismaBaseService<'client'> {
  private readonly logger = new Logger(ClientsService.name);

  constructor(
    prismaService: PrismaService,

    private readonly paginationUtilService: PaginationUtilService,

    private readonly queryUtil: QueryUtilService,

    @Optional() private readonly realtime?: RealtimeService,
  ) {
    super(prismaService, 'client');
  }

  async getClients({ status, ...query }: GetClientsPaginationDto) {
    return this.findClients(query, {
      ...(status ? { status } : {}),
    });
  }

  private async findClients(
    { page = 1, itemPerPage = 10, search }: GetClientsPaginationDto,
    scope: Prisma.ClientWhereInput,
  ) {
    const trimmedSearch = search?.trim();
    const baseSearch = this.queryUtil.createStringSearchCondition(
      trimmedSearch,
      ['fullName', 'email', 'phone'],
    ) as Prisma.ClientWhereInput;

    const searchCondition: Prisma.ClientWhereInput =
      trimmedSearch && baseSearch.OR
        ? {
            OR: [
              ...baseSearch.OR,
              {
                addresses: {
                  some: {
                    deletedAt: null,
                    addressLine: {
                      contains: trimmedSearch,
                      mode: 'insensitive',
                    },
                  },
                },
              },
            ],
          }
        : baseSearch;

    const where: Prisma.ClientWhereInput = {
      ...scope,
      ...searchCondition,
    };

    return paginatePrismaQuery(
      this.extended,
      { page, itemPerPage },
      {
        omit: { password: true },
        where,
        orderBy: {
          createdAt: 'desc',
        },
      },
    );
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

  async updateClient(params: {
    where: Prisma.ClientWhereUniqueInput;
    data: UpdateClientDto;
  }) {
    const { where, data: dataUpdate } = params;
    const { address, ...rawUpdate } = dataUpdate;
    const clientData: Prisma.ClientUpdateInput = {
      ...rawUpdate,
      ...(rawUpdate.status ? { deletedAt: null } : {}),
    };

    if (typeof rawUpdate.dateOfBirth === 'string') {
      clientData.dateOfBirth = rawUpdate.dateOfBirth.trim()
        ? new Date(`${rawUpdate.dateOfBirth.slice(0, 10)}T00:00:00.000Z`)
        : null;
    }
    if ((rawUpdate.gender as string | null | undefined) === '') {
      clientData.gender = null;
    }

    if (typeof rawUpdate.email === 'string') {
      const normalizedEmail = rawUpdate.email.trim().toLowerCase();
      clientData.email = normalizedEmail;
      const current = where.id
        ? { id: where.id }
        : await this.prismaService.extended.client.findUnique({
            where,
            select: { id: true },
          });
      await assertEmailAvailable(
        this.prismaService.extended,
        normalizedEmail,
        current ? { role: 'client', id: current.id } : undefined,
      );
    }

    const data = await this.extended.update({
      data: clientData,
      where,
      omit: { password: true },
    });

    if (rawUpdate.status === 'inactive') {
      this.realtime?.disconnectUser(data.id);
    }

    if (
      address !== undefined &&
      where.id &&
      this.prismaService.extended.clientAddress
    ) {
      if (address) {
        const defaultAddr =
          await this.prismaService.extended.clientAddress.findFirst({
            where: { clientId: where.id, isDefault: true, deletedAt: null },
          });
        if (defaultAddr) {
          await this.prismaService.extended.clientAddress.update({
            where: { id: defaultAddr.id },
            data: { addressLine: address },
          });
        } else {
          await this.prismaService.extended.clientAddress.create({
            data: {
              clientId: where.id,
              receiverName: data.fullName,
              phone: data.phone || '',
              addressLine: address,
              isDefault: true,
            },
          });
        }
      }
    }

    let resolvedAddress: string | null = address ?? null;
    if (
      address === undefined &&
      where.id &&
      this.prismaService.extended.clientAddress
    ) {
      const defaultAddr =
        await this.prismaService.extended.clientAddress.findFirst({
          where: { clientId: where.id, deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          select: { addressLine: true },
        });
      resolvedAddress = defaultAddr?.addressLine || null;
    }

    return { ...data, address: resolvedAddress };
  }

  /**
   * Tài khoản client chỉ khóa (status = inactive), không xóa.
   */
  async deleteClient(where: Prisma.ClientWhereUniqueInput) {
    const client = await this.extended.findUnique({
      where,
    });

    if (!client) {
      throw new NotFoundException('Client không tồn tại');
    }

    const updated = await this.extended.update({
      where,
      omit: { password: true },

      data: {
        status: 'inactive',
        deletedAt: null,
      },
    });

    this.realtime?.disconnectUser(client.id);
    return updated;
  }
}
