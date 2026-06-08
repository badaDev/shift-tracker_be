import { IsNumber, IsOptional, IsPositive, IsString } from "class-validator";

export class UpdateCompanyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  hourlyRate?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  overtimeRate?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  overtimeThresholdHours?: number;
}
