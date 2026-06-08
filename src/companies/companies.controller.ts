import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CompaniesService } from "./companies.service";
import { CreateCompanyDto } from "./dto/create-company.dto";
import { UpdateCompanyDto } from "./dto/update-company.dto";

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@UseGuards(JwtAuthGuard)
@Controller("companies")
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Body() createCompanyDto: CreateCompanyDto,
  ) {
    return this.companiesService.create(request.user.id, createCompanyDto);
  }

  @Get()
  findAll(@Req() request: AuthenticatedRequest) {
    return this.companiesService.findAll(request.user.id);
  }

  @Get(":id")
  findOne(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.companiesService.findOne(request.user.id, id);
  }

  @Patch(":id")
  update(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() updateCompanyDto: UpdateCompanyDto,
  ) {
    return this.companiesService.update(request.user.id, id, updateCompanyDto);
  }

  @Delete(":id")
  remove(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.companiesService.remove(request.user.id, id);
  }
}
