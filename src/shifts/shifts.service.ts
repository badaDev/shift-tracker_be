import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BreakType, Company, Prisma, Shift } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateShiftDto } from "./dto/create-shift.dto";
import { UpdatePaymentStatusDto, UpdateShiftDto } from "./dto/update-shift.dto";

interface FindAllFilters {
  companyId?: string;
  paymentStatus?: string;
  startDate?: string;
  endDate?: string;
}

interface ShiftCalculationInput {
  startTime: Date;
  endTime: Date;
  breakMinutes: number;
  breakType: BreakType;
}

@Injectable()
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, createShiftDto: CreateShiftDto) {
    const company = await this.findUserCompany(
      userId,
      createShiftDto.companyId,
    );
    const startTime = new Date(createShiftDto.startTime);
    const endTime = new Date(createShiftDto.endTime);
    const calculation = this.calculateShift(company, {
      startTime,
      endTime,
      breakMinutes: createShiftDto.breakMinutes ?? 0,
      breakType: createShiftDto.breakType ?? BreakType.UNPAID,
    });

    return this.prisma.shift.create({
      data: {
        companyId: company.id,
        userId,
        date: new Date(createShiftDto.date),
        startTime,
        endTime,
        breakMinutes: createShiftDto.breakMinutes ?? 0,
        breakType: createShiftDto.breakType ?? BreakType.UNPAID,
        ...calculation,
      },
    });
  }

  findAll(userId: string, filters: FindAllFilters) {
    const where: Prisma.ShiftWhereInput = { userId };

    if (filters.companyId) {
      where.companyId = filters.companyId;
    }

    if (filters.paymentStatus) {
      where.paymentStatus =
        filters.paymentStatus as Prisma.EnumPaymentStatusFilter;
    }

    if (filters.startDate || filters.endDate) {
      where.date = {};

      if (filters.startDate) {
        where.date.gte = new Date(filters.startDate);
      }

      if (filters.endDate) {
        where.date.lte = new Date(filters.endDate);
      }
    }

    return this.prisma.shift.findMany({
      where,
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
      include: { company: true },
    });
  }

  async findOne(userId: string, id: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id, userId },
      include: { company: true },
    });

    if (!shift) {
      throw new NotFoundException("Shift not found");
    }

    return shift;
  }

  async update(userId: string, id: string, updateShiftDto: UpdateShiftDto) {
    const existingShift = await this.findOne(userId, id);
    const company = updateShiftDto.companyId
      ? await this.findUserCompany(userId, updateShiftDto.companyId)
      : existingShift.company;
    const startTime = updateShiftDto.startTime
      ? new Date(updateShiftDto.startTime)
      : existingShift.startTime;
    const endTime = updateShiftDto.endTime
      ? new Date(updateShiftDto.endTime)
      : existingShift.endTime;
    const breakMinutes =
      updateShiftDto.breakMinutes ?? existingShift.breakMinutes;
    const breakType = updateShiftDto.breakType ?? existingShift.breakType;
    const calculation = this.calculateShift(company, {
      startTime,
      endTime,
      breakMinutes,
      breakType,
    });

    return this.prisma.shift.update({
      where: { id },
      data: {
        companyId: company.id,
        date: updateShiftDto.date ? new Date(updateShiftDto.date) : undefined,
        startTime,
        endTime,
        breakMinutes,
        breakType,
        paymentStatus: updateShiftDto.paymentStatus,
        ...calculation,
      },
      include: { company: true },
    });
  }

  async updatePaymentStatus(
    userId: string,
    id: string,
    updatePaymentStatusDto: UpdatePaymentStatusDto,
  ) {
    await this.findOne(userId, id);

    return this.prisma.shift.update({
      where: { id },
      data: {
        paymentStatus: updatePaymentStatusDto.paymentStatus,
      },
      include: { company: true },
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);

    await this.prisma.shift.delete({
      where: { id },
    });

    return { deleted: true };
  }

  private async findUserCompany(userId: string, companyId: string) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId, userId },
    });

    if (!company) {
      throw new NotFoundException("Company not found");
    }

    return company;
  }

  private calculateShift(company: Company, input: ShiftCalculationInput) {
    if (input.endTime <= input.startTime) {
      throw new BadRequestException("endTime must be after startTime");
    }

    const rawHours =
      (input.endTime.getTime() - input.startTime.getTime()) / 1000 / 60 / 60;
    const breakHours =
      input.breakType === BreakType.PAID ? 0 : input.breakMinutes / 60;
    const totalHours = this.roundHours(rawHours - breakHours);

    if (totalHours < 0) {
      throw new BadRequestException("totalHours cannot be negative");
    }

    const regularHours = this.roundHours(
      Math.min(totalHours, company.overtimeThresholdHours),
    );
    const overtimeHours = this.roundHours(
      Math.max(totalHours - company.overtimeThresholdHours, 0),
    );
    const regularPay = this.roundMoney(
      new Prisma.Decimal(regularHours).mul(company.hourlyRate),
    );
    const overtimePay = this.roundMoney(
      new Prisma.Decimal(overtimeHours).mul(company.overtimeRate),
    );

    return {
      totalHours,
      regularHours,
      overtimeHours,
      regularPay,
      overtimePay,
      totalPay: this.roundMoney(regularPay.add(overtimePay)),
    };
  }

  private roundHours(value: number) {
    return Math.round(value * 100) / 100;
  }

  private roundMoney(value: Prisma.Decimal) {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
