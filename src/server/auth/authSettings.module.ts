import { type DynamicModule, Module } from '@nestjs/common';

import { AUTH_SETTINGS, type AuthSettings } from './authSettings.models.ts';

/**
 * Настройки входа на всё приложение: глобальный модуль, который подключает корень (`AppModule.forRoot`,
 * контекст учёток). `AuthModule` статический, поэтому значение времени запуска получает отсюда.
 */
@Module({})
export class AuthSettingsModule {
  static forRoot(settings: AuthSettings): DynamicModule {
    return {
      module: AuthSettingsModule,
      global: true,
      providers: [{ provide: AUTH_SETTINGS, useValue: settings }],
      exports: [AUTH_SETTINGS]
    };
  }
}
