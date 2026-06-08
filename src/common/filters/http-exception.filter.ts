import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { Request, Response } from "express";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message: this.getMessage(exception, status),
    });
  }

  private getMessage(exception: unknown, status: number) {
    if (!(exception instanceof HttpException)) {
      return "Internal server error";
    }

    const response = exception.getResponse();

    if (typeof response === "string") {
      return response;
    }

    if (
      response &&
      typeof response === "object" &&
      "message" in response &&
      typeof response.message !== "undefined"
    ) {
      return response.message;
    }

    if (status === HttpStatus.NOT_FOUND) {
      return "Route not found";
    }

    return exception.message;
  }
}
