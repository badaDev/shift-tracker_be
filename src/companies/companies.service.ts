import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateCompanyDto } from "./dto/create-company.dto";
import { UpdateCompanyDto } from "./dto/update-company.dto";

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, createCompanyDto: CreateCompanyDto) {
    return this.prisma.company.create({
      data: {
        ...createCompanyDto,
        userId,
      },
    });
  }

  findAll(userId: string) {
    return this.prisma.company.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(userId: string, id: string) {
    const company = await this.prisma.company.findFirst({
      where: { id, userId },
    });

    if (!company) {
      throw new NotFoundException("Company not found");
    }

    return company;
  }

  async update(userId: string, id: string, updateCompanyDto: UpdateCompanyDto) {
    await this.findOne(userId, id);

    return this.prisma.company.update({
      where: { id },
      data: updateCompanyDto,
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);

    await this.prisma.company.delete({
      where: { id },
    });

    return { deleted: true };
  }
}
