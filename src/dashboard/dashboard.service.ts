import { BadRequestException, Injectable } from "@nestjs/common";
import { PaymentStatus, Prisma, Shift } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { DashboardSummaryQueryDto } from "./dto/dashboard-summary-query.dto";

type ShiftWithCompany = Shift & {
  company: {
    id: string;
    name: string;
    hourlyRate: Prisma.Decimal;
    overtimeRate: Prisma.Decimal;
    overtimeThresholdHours: number;
  };
};

interface CalculatedDashboardShift {
  companyId: string;
  companyName: string;
  paymentStatus: PaymentStatus;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  totalPay: Prisma.Decimal;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(userId: string, query: DashboardSummaryQueryDto) {
    const now = new Date();
    const weekRange = this.getDateRange(
      query.startDate,
      query.endDate,
      this.getStartOfWeek(now),
      this.getEndOfWeek(now),
    );
    const monthRange = this.getDateRange(
      query.startDate,
      query.endDate,
      this.getStartOfMonth(now),
      this.getEndOfMonth(now),
    );

    const [weekShifts, monthShifts, recentShifts] = await Promise.all([
      this.findShiftsForRange(userId, weekRange.startDate, weekRange.endDate),
      this.findShiftsForRange(userId, monthRange.startDate, monthRange.endDate),
      this.prisma.shift.findMany({
        where: { userId },
        orderBy: [{ date: "desc" }, { startTime: "desc" }],
        take: 5,
        include: {
          company: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
    ]);

    return {
      currentWeek: this.summarizeShifts(weekShifts),
      currentMonth: this.summarizeShifts(monthShifts),
      companyBreakdown: this.buildCompanyBreakdown(monthShifts),
      recentShifts: recentShifts.map((shift) => ({
        id: shift.id,
        date: shift.date,
        startTime: shift.startTime,
        endTime: shift.endTime,
        breakMinutes: shift.breakMinutes,
        breakType: shift.breakType,
        totalHours: shift.totalHours,
        regularHours: shift.regularHours,
        overtimeHours: shift.overtimeHours,
        regularPay: this.toMoneyNumber(shift.regularPay),
        overtimePay: this.toMoneyNumber(shift.overtimePay),
        totalPay: this.toMoneyNumber(shift.totalPay),
        paymentStatus: shift.paymentStatus,
        companyId: shift.companyId,
        companyName: shift.company.name,
        createdAt: shift.createdAt,
        updatedAt: shift.updatedAt,
      })),
    };
  }

  private findShiftsForRange(userId: string, startDate: Date, endDate: Date) {
    return this.prisma.shift.findMany({
      where: {
        userId,
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            hourlyRate: true,
            overtimeRate: true,
            overtimeThresholdHours: true,
          },
        },
      },
    });
  }

  private summarizeShifts(shifts: ShiftWithCompany[]) {
    const calculatedShifts = this.calculateWeeklyShiftPay(shifts);
    const totals = calculatedShifts.reduce(
      (summary, shift) => ({
        totalHours: summary.totalHours + shift.totalHours,
        regularHours: summary.regularHours + shift.regularHours,
        overtimeHours: summary.overtimeHours + shift.overtimeHours,
        totalEarnings: summary.totalEarnings.add(shift.totalPay),
        pendingAmount:
          shift.paymentStatus === PaymentStatus.PENDING
            ? summary.pendingAmount.add(shift.totalPay)
            : summary.pendingAmount,
        paidAmount:
          shift.paymentStatus === PaymentStatus.PAID
            ? summary.paidAmount.add(shift.totalPay)
            : summary.paidAmount,
      }),
      {
        totalHours: 0,
        regularHours: 0,
        overtimeHours: 0,
        totalEarnings: new Prisma.Decimal(0),
        pendingAmount: new Prisma.Decimal(0),
        paidAmount: new Prisma.Decimal(0),
      },
    );

    return {
      totalHours: this.roundNumber(totals.totalHours),
      regularHours: this.roundNumber(totals.regularHours),
      overtimeHours: this.roundNumber(totals.overtimeHours),
      totalEarnings: this.toMoneyNumber(totals.totalEarnings),
      pendingAmount: this.toMoneyNumber(totals.pendingAmount),
      paidAmount: this.toMoneyNumber(totals.paidAmount),
    };
  }

  private buildCompanyBreakdown(shifts: ShiftWithCompany[]) {
    const calculatedShifts = this.calculateWeeklyShiftPay(shifts);
    const breakdown = new Map<
      string,
      {
        companyId: string;
        companyName: string;
        totalHours: number;
        totalEarnings: Prisma.Decimal;
        pendingAmount: Prisma.Decimal;
        paidAmount: Prisma.Decimal;
      }
    >();

    for (const shift of calculatedShifts) {
      const existing = breakdown.get(shift.companyId) ?? {
        companyId: shift.companyId,
        companyName: shift.companyName,
        totalHours: 0,
        totalEarnings: new Prisma.Decimal(0),
        pendingAmount: new Prisma.Decimal(0),
        paidAmount: new Prisma.Decimal(0),
      };

      existing.totalHours += shift.totalHours;
      existing.totalEarnings = existing.totalEarnings.add(shift.totalPay);

      if (shift.paymentStatus === PaymentStatus.PENDING) {
        existing.pendingAmount = existing.pendingAmount.add(shift.totalPay);
      }

      if (shift.paymentStatus === PaymentStatus.PAID) {
        existing.paidAmount = existing.paidAmount.add(shift.totalPay);
      }

      breakdown.set(shift.companyId, existing);
    }

    return Array.from(breakdown.values()).map((company) => ({
      companyId: company.companyId,
      companyName: company.companyName,
      totalHours: this.roundNumber(company.totalHours),
      totalEarnings: this.toMoneyNumber(company.totalEarnings),
      pendingAmount: this.toMoneyNumber(company.pendingAmount),
      paidAmount: this.toMoneyNumber(company.paidAmount),
    }));
  }

  private calculateWeeklyShiftPay(
    shifts: ShiftWithCompany[],
  ): CalculatedDashboardShift[] {
    const shiftsByCompanyWeek = new Map<string, ShiftWithCompany[]>();

    for (const shift of shifts) {
      const key = `${shift.companyId}:${this.getStartOfWeek(shift.date).toISOString()}`;
      const companyWeekShifts = shiftsByCompanyWeek.get(key) ?? [];
      companyWeekShifts.push(shift);
      shiftsByCompanyWeek.set(key, companyWeekShifts);
    }

    const calculatedShifts: CalculatedDashboardShift[] = [];

    for (const companyWeekShifts of shiftsByCompanyWeek.values()) {
      const orderedShifts = [...companyWeekShifts].sort(
        (left, right) =>
          left.startTime.getTime() - right.startTime.getTime() ||
          left.createdAt.getTime() - right.createdAt.getTime(),
      );
      let regularHoursUsed = 0;

      for (const shift of orderedShifts) {
        const threshold = shift.company.overtimeThresholdHours;
        const remainingRegularHours = Math.max(threshold - regularHoursUsed, 0);
        const regularHours = this.roundNumber(
          Math.min(shift.totalHours, remainingRegularHours),
        );
        const overtimeHours = this.roundNumber(
          Math.max(shift.totalHours - regularHours, 0),
        );
        const regularPay = new Prisma.Decimal(regularHours).mul(
          shift.company.hourlyRate,
        );
        const overtimePay = new Prisma.Decimal(overtimeHours).mul(
          shift.company.overtimeRate,
        );

        calculatedShifts.push({
          companyId: shift.companyId,
          companyName: shift.company.name,
          paymentStatus: shift.paymentStatus,
          totalHours: shift.totalHours,
          regularHours,
          overtimeHours,
          totalPay: this.roundMoney(regularPay.add(overtimePay)),
        });

        regularHoursUsed = this.roundNumber(
          regularHoursUsed + shift.totalHours,
        );
      }
    }

    return calculatedShifts;
  }

  private getDateRange(
    startDateQuery: string | undefined,
    endDateQuery: string | undefined,
    defaultStartDate: Date,
    defaultEndDate: Date,
  ) {
    const startDate = startDateQuery
      ? this.getStartOfDay(new Date(startDateQuery))
      : defaultStartDate;
    const endDate = endDateQuery
      ? this.getEndOfDay(new Date(endDateQuery))
      : defaultEndDate;

    if (endDate < startDate) {
      throw new BadRequestException("endDate must be after startDate");
    }

    return { startDate, endDate };
  }

  private getStartOfWeek(date: Date) {
    const start = this.getStartOfDay(date);
    const day = start.getDay();
    const daysFromMonday = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - daysFromMonday);

    return start;
  }

  private getEndOfWeek(date: Date) {
    const end = this.getStartOfWeek(date);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    return end;
  }

  private getStartOfMonth(date: Date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  private getEndOfMonth(date: Date) {
    return new Date(
      date.getFullYear(),
      date.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
  }

  private getStartOfDay(date: Date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private getEndOfDay(date: Date) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      23,
      59,
      59,
      999,
    );
  }

  private roundNumber(value: number) {
    return Math.round(value * 100) / 100;
  }

  private toMoneyNumber(value: Prisma.Decimal) {
    return Number(value.toFixed(2));
  }

  private roundMoney(value: Prisma.Decimal) {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
