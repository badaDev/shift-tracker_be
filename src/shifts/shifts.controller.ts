import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateShiftDto } from "./dto/create-shift.dto";
import { FindShiftsQueryDto } from "./dto/find-shifts-query.dto";
import { UpdatePaymentStatusDto, UpdateShiftDto } from "./dto/update-shift.dto";
import { ShiftsService } from "./shifts.service";

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@UseGuards(JwtAuthGuard)
@Controller("shifts")
export class ShiftsController {
  constructor(private readonly shiftsService: ShiftsService) {}

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Body() createShiftDto: CreateShiftDto,
  ) {
    return this.shiftsService.create(request.user.id, createShiftDto);
  }

  @Get()
  findAll(
    @Req() request: AuthenticatedRequest,
    @Query() filters: FindShiftsQueryDto,
  ) {
    return this.shiftsService.findAll(request.user.id, filters);
  }

  @Get(":id")
  findOne(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.shiftsService.findOne(request.user.id, id);
  }

  @Patch(":id")
  update(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() updateShiftDto: UpdateShiftDto,
  ) {
    return this.shiftsService.update(request.user.id, id, updateShiftDto);
  }

  @Patch(":id/payment-status")
  updatePaymentStatus(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() updatePaymentStatusDto: UpdatePaymentStatusDto,
  ) {
    return this.shiftsService.updatePaymentStatus(
      request.user.id,
      id,
      updatePaymentStatusDto,
    );
  }

  @Delete(":id")
  remove(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.shiftsService.remove(request.user.id, id);
  }
}
