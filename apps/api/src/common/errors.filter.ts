import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { BookingTransitionError } from '@charger/core';
import * as Sentry from '@sentry/node';

/** Turns known errors into clean JSON and logs the rest. */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      return res.status(exception.getStatus()).json(typeof body === 'string' ? { message: body } : body);
    }
    if (exception instanceof BookingTransitionError) {
      return res.status(HttpStatus.CONFLICT).json({ message: exception.message, code: 'INVALID_BOOKING_STATE' });
    }
    if (exception instanceof RangeError) {
      return res.status(HttpStatus.BAD_REQUEST).json({ message: exception.message });
    }
    this.log.error(exception);
    Sentry.captureException(exception);
    return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ message: 'Something went wrong. Please try again.' });
  }
}
