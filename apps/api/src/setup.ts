import { INestApplication, ValidationPipe, BadRequestException } from '@nestjs/common';
import { ValidationError } from 'class-validator';

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) => {
        const msgs = errors.flatMap((e) => Object.values(e.constraints ?? {}));
        return new BadRequestException(msgs.length ? msgs : 'Dữ liệu không hợp lệ');
      },
    }),
  );
}
