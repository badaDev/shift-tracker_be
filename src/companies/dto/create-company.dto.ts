import { IsNumber, IsPositive, IsString } from "class-validator";

export class CreateCompanyDto {
  @IsString()
  name!: string;

  @IsNumber()
  @IsPositive()
  hourlyRate!: number;

  @IsNumber()
  @IsPositive()
  overtimeRate!: number;

  @IsNumber()
  @IsPositive()
  overtimeThresholdHours!: number;
}
