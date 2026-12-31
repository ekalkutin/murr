import { SetMetadata, type CustomDecorator } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Открывает маршрут без входа: остальные закрывает глобальный `SessionGuard`. */
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC_KEY, true);
