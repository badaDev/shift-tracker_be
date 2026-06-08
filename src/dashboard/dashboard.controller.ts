import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { DashboardService } from "./dashboard.service";
import { DashboardSummaryQueryDto } from "./dto/dashboard-summary-query.dto";

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@UseGuards(JwtAuthGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get("summary")
  getSummary(
    @Req() request: AuthenticatedRequest,
    @Query() query: DashboardSummaryQueryDto,
  ) {
    return this.dashboardService.getSummary(request.user.id, query);
  }
}
